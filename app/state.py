"""In-memory game engine, clock-synced Attract Mode loop, and question repository."""

from __future__ import annotations

import asyncio
import csv
import io
import json
import logging
import math
import os
import random
import re
import tempfile
import time
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from fastapi import WebSocket

from app.models import (
    AnswerBucket,
    AnsweredQuestionRecord,
    AttractSettings,
    CategorySummary,
    CustomGameConfig,
    CustomGameSummary,
    GameMode,
    GamePhase,
    Player,
    PlayerStatsSeed,
    PreviousAnswerSummary,
    PublicPlayer,
    PublicQuestion,
    Question,
    QuestionCreate,
    QuestionUpdate,
    ScoreboardEntry,
    StateSnapshot,
    ThemeConfig,
)

logger = logging.getLogger(__name__)

DEFAULT_QUESTIONS_PATH = Path(__file__).resolve().parent.parent / "data" / "questions.json"
DEFAULT_THEME_PATH = Path(__file__).resolve().parent.parent / "data" / "theme.json"

GUEST_ADJECTIVES = (
    "Cosmic",
    "Neon",
    "Velvet",
    "Quantum",
    "Solar",
    "Clever",
    "Swift",
    "Pixel",
    "Stellar",
    "Turbo",
    "Bright",
    "Lucky",
)

GUEST_NOUNS = (
    "Fox",
    "Otter",
    "Falcon",
    "Panda",
    "Comet",
    "Owl",
    "Lynx",
    "Badger",
    "Raven",
    "Tiger",
    "Koala",
    "Spark",
)

FALLBACK_QUESTION = Question(
    id="fallback-000",
    category="General",
    prompt="No active questions are currently enabled. Add or enable questions in /admin to keep playing!",
    choices=["Open /admin", "Enable a category", "Import JSON/CSV", "Have fun"],
    correct_index=0,
    fun_fact="You can manage, toggle, and bulk-import trivia packs anytime from the host control panel at /admin.",
    enabled=True,
)


BASE_CORRECT_POINTS = 10


def compute_time_bonus(elapsed: float, duration: float) -> int:
    """Award tiered speed bonus based on elapsed fraction of the question countdown.

    0% - 25% elapsed:  +5 pts
    25% - 50% elapsed: +3 pts
    50% - 75% elapsed: +1 pt
    75% - 100% elapsed: +0 pts
    """
    safe_duration = max(duration, 1.0)
    elapsed_ratio = min(1.0, max(0.0, elapsed / safe_duration))
    if elapsed_ratio <= 0.25:
        return 5
    if elapsed_ratio <= 0.50:
        return 3
    if elapsed_ratio <= 0.75:
        return 1
    return 0


def _normalize_name_key(name: str) -> str:
    """Canonical comparison key ignoring case, whitespace, and punctuation."""
    return re.sub(r"[^a-z0-9]+", "", name.casefold())


class NameConflictError(Exception):
    """Raised when a new player name matches or closely resembles an existing player."""

    def __init__(self, code: str, message: str, existing_player: dict[str, str]) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.existing_player = existing_player


def _slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return slug[:12] or "q"


def _parse_correct_index(raw: Any) -> int:
    if isinstance(raw, int) and 0 <= raw <= 3:
        return raw
    s = str(raw).strip().upper()
    letter_map = {"A": 0, "B": 1, "C": 2, "D": 3}
    if s in letter_map:
        return letter_map[s]
    idx = int(s)
    if not (0 <= idx <= 3):
        raise ValueError(f"correct_index must be 0-3 or A-D, got {raw!r}")
    return idx


def _parse_bool(raw: Any, default: bool = True) -> bool:
    if raw is None or raw == "":
        return default
    if isinstance(raw, bool):
        return raw
    s = str(raw).strip().lower()
    if s in {"true", "1", "yes", "y", "on"}:
        return True
    if s in {"false", "0", "no", "n", "off"}:
        return False
    return default


class QuestionRepository:
    """File-backed question repository (swappable for Firestore later)."""

    def __init__(self, path: Path | None = None) -> None:
        self.path = path or DEFAULT_QUESTIONS_PATH
        self._questions: list[Question] = []
        self._load()

    def _load(self) -> None:
        if not self.path.exists():
            logger.warning("Question bank not found at %s; starting empty.", self.path)
            self._questions = []
            return
        try:
            raw_items = json.loads(self.path.read_text(encoding="utf-8"))
            self._questions = [Question.model_validate(item) for item in raw_items]
            logger.info("Loaded %d questions from %s", len(self._questions), self.path)
        except Exception:
            logger.exception("Failed to load questions from %s", self.path)
            self._questions = []

    def _persist(self) -> None:
        """Atomically persist questions to JSON; best-effort on read-only filesystems."""
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            payload = json.dumps(
                [q.model_dump() for q in self._questions],
                indent=2,
                ensure_ascii=False,
            )
            fd, tmp_name = tempfile.mkstemp(
                prefix=".questions-", suffix=".tmp", dir=str(self.path.parent)
            )
            try:
                with os.fdopen(fd, "w", encoding="utf-8") as tmp_file:
                    tmp_file.write(payload)
                os.replace(tmp_name, self.path)
            except Exception:
                if os.path.exists(tmp_name):
                    os.unlink(tmp_name)
                raise
        except OSError as exc:
            logger.warning("Could not persist questions to %s: %s", self.path, exc)

    def _generate_id(self, category: str) -> str:
        prefix = _slugify(category)[:3] or "trv"
        existing = {q.id for q in self._questions}
        for _ in range(100):
            candidate = f"{prefix}-{uuid.uuid4().hex[:6]}"
            if candidate not in existing:
                return candidate
        return f"{prefix}-{uuid.uuid4().hex}"

    def list_all(self) -> list[Question]:
        return list(self._questions)

    def get(self, question_id: str) -> Question | None:
        for q in self._questions:
            if q.id == question_id:
                return q
        return None

    def get_active_pool(
        self,
        disabled_categories: list[str] | None = None,
        filter_categories: list[str] | None = None,
    ) -> list[Question]:
        disabled = {c.casefold() for c in (disabled_categories or [])}
        wanted = {c.casefold() for c in (filter_categories or []) if c.strip()}
        pool: list[Question] = []
        for q in self._questions:
            if not q.enabled:
                continue
            cat_key = q.category.casefold()
            if wanted:
                if cat_key in wanted:
                    pool.append(q)
            elif cat_key not in disabled:
                pool.append(q)
        return pool

    def get_category_summaries(self, disabled_categories: list[str]) -> list[CategorySummary]:
        disabled = {c.casefold() for c in disabled_categories}
        counts: dict[str, list[int]] = {}
        for q in self._questions:
            entry = counts.setdefault(q.category, [0, 0])
            entry[0] += 1
            if q.enabled:
                entry[1] += 1
        return [
            CategorySummary(
                name=name,
                total_count=totals[0],
                enabled_count=totals[1],
                active=(name.casefold() not in disabled and totals[1] > 0),
            )
            for name, totals in sorted(counts.items(), key=lambda kv: kv[0].casefold())
        ]

    def create(self, payload: QuestionCreate) -> Question:
        qid = (payload.id or "").strip() or self._generate_id(payload.category)
        if any(q.id == qid for q in self._questions):
            raise ValueError(f"Question ID '{qid}' already exists.")
        question = Question(
            id=qid,
            category=payload.category,
            prompt=payload.prompt,
            choices=payload.choices,
            correct_index=payload.correct_index,
            fun_fact=payload.fun_fact,
            enabled=payload.enabled,
        )
        self._questions.append(question)
        self._persist()
        return question

    def update(self, question_id: str, payload: QuestionUpdate) -> Question:
        for idx, existing in enumerate(self._questions):
            if existing.id == question_id:
                data = existing.model_dump()
                updates = payload.model_dump(exclude_unset=True, exclude_none=True)
                data.update(updates)
                updated = Question.model_validate(data)
                self._questions[idx] = updated
                self._persist()
                return updated
        raise KeyError(f"Question '{question_id}' not found.")

    def delete(self, question_id: str) -> None:
        for idx, existing in enumerate(self._questions):
            if existing.id == question_id:
                self._questions.pop(idx)
                self._persist()
                return
        raise KeyError(f"Question '{question_id}' not found.")

    def import_json(self, raw_content: str) -> tuple[int, list[str]]:
        data = json.loads(raw_content)
        if isinstance(data, dict) and "questions" in data:
            items = data["questions"]
        elif isinstance(data, list):
            items = data
        else:
            raise ValueError("JSON must be an array of questions or {'questions': [...]}.")

        added = 0
        errors: list[str] = []
        existing_ids = {q.id for q in self._questions}
        for i, item in enumerate(items, start=1):
            try:
                if not isinstance(item, dict):
                    raise ValueError("Item must be a JSON object.")
                choices = item.get("choices")
                if not isinstance(choices, list):
                    choices = [
                        item.get("choice_a", ""),
                        item.get("choice_b", ""),
                        item.get("choice_c", ""),
                        item.get("choice_d", ""),
                    ]
                qid = str(item.get("id") or "").strip() or self._generate_id(
                    str(item.get("category") or "General")
                )
                if qid in existing_ids:
                    qid = self._generate_id(str(item.get("category") or "General"))
                question = Question(
                    id=qid,
                    category=str(item.get("category") or "General"),
                    prompt=str(item.get("prompt") or item.get("question") or ""),
                    choices=[str(c) for c in choices],
                    correct_index=_parse_correct_index(
                        item.get("correct_index", item.get("answer", 0))
                    ),
                    fun_fact=str(item.get("fun_fact") or ""),
                    enabled=_parse_bool(item.get("enabled"), default=True),
                )
                self._questions.append(question)
                existing_ids.add(question.id)
                added += 1
            except Exception as exc:
                errors.append(f"Row {i}: {exc}")

        if added:
            self._persist()
        return added, errors

    def import_csv(self, raw_content: str) -> tuple[int, list[str]]:
        reader = csv.DictReader(io.StringIO(raw_content.strip()))
        if not reader.fieldnames:
            raise ValueError("CSV is empty or missing header row.")

        added = 0
        errors: list[str] = []
        existing_ids = {q.id for q in self._questions}
        for row_num, raw_row in enumerate(reader, start=2):
            row = {(k or "").strip().lower(): (v or "").strip() for k, v in raw_row.items()}
            try:
                category = row.get("category") or "General"
                prompt = row.get("prompt") or row.get("question") or ""
                if "choices" in row and "|" in row["choices"]:
                    choices = [c.strip() for c in row["choices"].split("|")]
                else:
                    choices = [
                        row.get("choice_a") or row.get("choice_0") or row.get("a") or "",
                        row.get("choice_b") or row.get("choice_1") or row.get("b") or "",
                        row.get("choice_c") or row.get("choice_2") or row.get("c") or "",
                        row.get("choice_d") or row.get("choice_3") or row.get("d") or "",
                    ]
                correct_raw = row.get("correct_index") or row.get("correct") or row.get("answer") or ""
                qid = row.get("id") or self._generate_id(category)
                if qid in existing_ids:
                    qid = self._generate_id(category)
                question = Question(
                    id=qid,
                    category=category,
                    prompt=prompt,
                    choices=choices,
                    correct_index=_parse_correct_index(correct_raw),
                    fun_fact=row.get("fun_fact", ""),
                    enabled=_parse_bool(row.get("enabled"), default=True),
                )
                self._questions.append(question)
                existing_ids.add(question.id)
                added += 1
            except Exception as exc:
                errors.append(f"Row {row_num}: {exc}")

        if added:
            self._persist()
        return added, errors


@dataclass
class ConnectionInfo:
    websocket: WebSocket
    role: str = "display"
    player_id: str | None = None


class ConnectionManager:
    """Tracks live WebSocket connections and broadcasts JSON payloads safely."""

    def __init__(self) -> None:
        self._connections: dict[WebSocket, ConnectionInfo] = {}

    def add(self, ws: WebSocket, role: str = "display", player_id: str | None = None) -> None:
        self._connections[ws] = ConnectionInfo(websocket=ws, role=role, player_id=player_id)

    def bind_player(self, ws: WebSocket, player_id: str) -> None:
        info = self._connections.get(ws)
        if info:
            info.player_id = player_id
            info.role = "player"

    def remove(self, ws: WebSocket) -> ConnectionInfo | None:
        return self._connections.pop(ws, None)

    def count_player_sockets(self, player_id: str) -> int:
        return sum(1 for info in self._connections.values() if info.player_id == player_id)

    def active_count(self) -> int:
        return len(self._connections)

    async def send_to(self, ws: WebSocket, payload: dict[str, Any]) -> bool:
        try:
            await ws.send_json(payload)
            return True
        except Exception:
            self._connections.pop(ws, None)
            return False

    async def send_to_player(self, player_id: str, payload: dict[str, Any]) -> None:
        targets = [
            ws for ws, info in list(self._connections.items()) if info.player_id == player_id
        ]
        if targets:
            await asyncio.gather(*(self.send_to(ws, payload) for ws in targets), return_exceptions=True)

    async def broadcast(self, payload: dict[str, Any]) -> None:
        targets = list(self._connections.keys())
        if targets:
            await asyncio.gather(*(self.send_to(ws, payload) for ws in targets), return_exceptions=True)


class GameEngine:
    """Manages clock-synced Attract Mode, Custom Game rounds, players, and broadcasts."""

    ATTRACT_QUESTION_SECONDS = 45.0
    ATTRACT_CYCLE_SECONDS = 60.0
    HEARTBEAT_INTERVAL = 5.0
    TICK_INTERVAL = 0.2
    SCOREBOARD_MIN_SECONDS = 12.0
    CUSTOM_EMPTY_GRACE_SECONDS = 30.0

    def __init__(
        self,
        repository: QuestionRepository | None = None,
        manager: ConnectionManager | None = None,
        theme_path: Path | None = None,
    ) -> None:
        self.repo = repository or QuestionRepository()
        self.manager = manager or ConnectionManager()
        self.theme_path = theme_path or DEFAULT_THEME_PATH
        self.settings = AttractSettings()
        self._load_theme_config()
        self.players: dict[str, Player] = {}

        q_secs = max(5.0, float(os.getenv("ATTRACT_QUESTION_SECONDS", "45") or 45))
        r_secs = max(3.0, float(os.getenv("ATTRACT_REVEAL_SECONDS", "15") or 15))
        pool_limit = max(0, int(os.getenv("ATTRACT_POOL_LIMIT", "0") or 0))
        self.ATTRACT_QUESTION_SECONDS = q_secs
        self.ATTRACT_CYCLE_SECONDS = q_secs + r_secs
        self.ATTRACT_POOL_LIMIT = pool_limit
        logger.info(
            "Attract config: question=%.0fs reveal=%.0fs cycle=%.0fs pool_limit=%s",
            self.ATTRACT_QUESTION_SECONDS,
            r_secs,
            self.ATTRACT_CYCLE_SECONDS,
            self.ATTRACT_POOL_LIMIT or "all",
        )

        self._lock = asyncio.Lock()
        self._stop_event = asyncio.Event()
        self._last_heartbeat_at = 0.0

        # Mode / round state
        self.mode: GameMode = "attract"
        self.phase: GamePhase = "question"
        self.round_id: str = ""
        self.phase_started_at: float = 0.0
        self.phase_ends_at: float = 0.0
        self.phase_duration: float = self.ATTRACT_QUESTION_SECONDS
        self.current_question: Question = FALLBACK_QUESTION
        self.question_index: int = 0
        self.total_questions: int = 0
        self.custom_config: CustomGameConfig | None = None

        self._attract_deck: list[str] = []
        self._attract_minute: int = -1
        self._attract_pool_pos: int = 0
        self._attract_pool_size: int = 0
        self._custom_deck: list[Question] = []
        self._saved_attract_stats: dict[str, PlayerStatsSeed] = {}
        self.last_custom_summary: CustomGameSummary | None = None
        self._scored_round_id: str | None = None
        self._attract_phase_override: bool = False
        self._last_activity_at: float = time.time()
        self._empty_since: float | None = None

        self._sync_attract_clock(time.time(), force_new_round=True)

    # ------------------------------------------------------------------
    # Theme JSON persistence
    # ------------------------------------------------------------------

    def _load_theme_config(self) -> None:
        if not self.theme_path.exists():
            return
        try:
            raw = json.loads(self.theme_path.read_text(encoding="utf-8"))
            cfg = ThemeConfig.model_validate(raw)
            self.settings.theme_config = cfg
            self.settings.theme = cfg.preset
            logger.info("Loaded theme config (%s) from %s", cfg.preset, self.theme_path)
        except Exception:
            logger.exception("Failed to load theme config from %s", self.theme_path)

    def _persist_theme_config(self) -> None:
        """Atomically persist theme config to JSON; best-effort on read-only filesystems."""
        try:
            self.theme_path.parent.mkdir(parents=True, exist_ok=True)
            data = json.dumps(
                self.settings.theme_config.model_dump(),
                indent=2,
                ensure_ascii=False,
            ) + "\n"
            fd, tmp_name = tempfile.mkstemp(
                prefix=".theme-", suffix=".tmp", dir=str(self.theme_path.parent)
            )
            try:
                with os.fdopen(fd, "w", encoding="utf-8") as handle:
                    handle.write(data)
                os.replace(tmp_name, self.theme_path)
            except Exception:
                if os.path.exists(tmp_name):
                    os.unlink(tmp_name)
                raise
        except Exception as exc:
            logger.warning("Could not persist theme config to %s: %s", self.theme_path, exc)

    # ------------------------------------------------------------------
    # Deck & clock helpers
    # ------------------------------------------------------------------

    def _get_attract_pool(self) -> list[Question]:
        pool = self.repo.get_active_pool(self.settings.disabled_categories)
        if self.ATTRACT_POOL_LIMIT > 0:
            pool = pool[: self.ATTRACT_POOL_LIMIT]
        return pool

    def _next_attract_question(self, exclude_id: str | None = None) -> Question:
        pool = self._get_attract_pool()
        if not pool:
            self._attract_pool_pos = 0
            self._attract_pool_size = 0
            return FALLBACK_QUESTION

        pool_by_id = {q.id: q for q in pool}
        self._attract_deck = [qid for qid in self._attract_deck if qid in pool_by_id]

        if not self._attract_deck:
            ids = list(pool_by_id.keys())
            random.shuffle(ids)
            if exclude_id and len(ids) > 1 and ids[0] == exclude_id:
                ids.append(ids.pop(0))
            self._attract_deck = ids

        next_id = self._attract_deck.pop(0)
        self._attract_pool_size = len(pool)
        self._attract_pool_pos = max(1, len(pool) - len(self._attract_deck))
        return pool_by_id[next_id]

    def _reset_round_answers(self) -> None:
        for player in self.players.values():
            player.current_answer = None
            player.answered_round_id = None
            player.scored_round_id = None
            player.answered_at = None
            player.last_points_earned = 0
            player.last_time_bonus = 0

    def _snapshot_attract_stats(self) -> None:
        for player in self.players.values():
            self._saved_attract_stats[player.id] = PlayerStatsSeed(
                total_score=player.total_score,
                correct_count=player.correct_count,
                answered_count=player.answered_count,
                unanswered_count=player.unanswered_count,
                unanswered_offline_count=player.unanswered_offline_count,
                time_bonus=player.time_bonus,
                streak=player.streak,
                answer_history={
                    qid: rec.model_copy(deep=True)
                    for qid, rec in player.answer_history.items()
                },
            )

    def _restore_attract_stats(self) -> None:
        if not self._saved_attract_stats:
            return
        for player in self.players.values():
            seed = self._saved_attract_stats.pop(player.id, None)
            if seed is not None:
                player.score = seed.total_score
                player.total_score = seed.total_score
                player.correct_count = seed.correct_count
                player.answered_count = seed.answered_count
                player.unanswered_count = seed.unanswered_count
                player.unanswered_offline_count = seed.unanswered_offline_count
                player.time_bonus = seed.time_bonus
                player.streak = seed.streak
                player.answer_history = {
                    qid: rec.model_copy(deep=True)
                    for qid, rec in seed.answer_history.items()
                }
                player.last_points_earned = 0
                player.last_time_bonus = 0
        self._saved_attract_stats.clear()

    def _score_player_for_round(self, player: Player) -> None:
        if player.scored_round_id == self.round_id:
            return
        player.scored_round_id = self.round_id
        if self.current_question.id == FALLBACK_QUESTION.id:
            return

        correct_idx = self.current_question.correct_index
        if player.answered_round_id == self.round_id and player.current_answer is not None:
            player.answered_count += 1
            answered_at = player.answered_at or self.phase_ends_at
            is_correct = player.current_answer == correct_idx
            if is_correct:
                elapsed = max(0.0, answered_at - self.phase_started_at)
                speed_bonus = compute_time_bonus(elapsed, self.phase_duration)
                points = BASE_CORRECT_POINTS + speed_bonus
                player.score += points
                player.total_score = player.score
                player.correct_count += 1
                player.time_bonus += speed_bonus
                player.last_points_earned = points
                player.last_time_bonus = speed_bonus
                player.streak += 1
            else:
                speed_bonus = 0
                points = 0
                player.last_points_earned = 0
                player.last_time_bonus = 0
                player.streak = 0

            if self.mode == "attract":
                player.answer_history[self.current_question.id] = AnsweredQuestionRecord(
                    choice_index=player.current_answer,
                    correct=is_correct,
                    points=points,
                    time_bonus=speed_bonus,
                    correct_index=correct_idx,
                    answered_at=answered_at,
                )
        elif self.mode == "attract" and self.current_question.id in player.answer_history:
            # Previously answered question — keep streak & miss counts untouched.
            player.last_points_earned = 0
            player.last_time_bonus = 0
        else:
            player.last_points_earned = 0
            player.last_time_bonus = 0
            if player.connected:
                player.unanswered_count += 1
            else:
                player.unanswered_offline_count += 1
            player.streak = 0

    def _score_current_round(self) -> None:
        if self._scored_round_id == self.round_id:
            return
        self._scored_round_id = self.round_id
        if self.current_question.id == FALLBACK_QUESTION.id:
            return

        for player in self.players.values():
            self._score_player_for_round(player)

    def _build_player_reveal_payload(self, player: Player) -> dict[str, Any] | None:
        if self.current_question.id == FALLBACK_QUESTION.id:
            return None
        fun_fact = self.current_question.fun_fact if self.settings.show_fun_fact else ""
        if player.answered_round_id == self.round_id and player.current_answer is not None:
            if self.phase == "reveal" or self.settings.reveal_on_answer:
                return {
                    "type": "question_reveal",
                    "round_id": self.round_id,
                    "question_id": self.current_question.id,
                    "correct_index": self.current_question.correct_index,
                    "fun_fact": fun_fact,
                    "my_choice": player.current_answer,
                    "correct": player.current_answer == self.current_question.correct_index,
                    "points": player.last_points_earned,
                    "time_bonus": player.last_time_bonus,
                    "already_answered": False,
                    "unranked": False,
                }
            return None
        if self.mode == "attract":
            rec = player.answer_history.get(self.current_question.id)
            if rec is not None:
                return {
                    "type": "question_reveal",
                    "round_id": self.round_id,
                    "question_id": self.current_question.id,
                    "correct_index": self.current_question.correct_index,
                    "fun_fact": fun_fact,
                    "my_choice": rec.choice_index,
                    "correct": rec.correct,
                    "points": rec.points,
                    "time_bonus": rec.time_bonus,
                    "already_answered": True,
                    "unranked": False,
                }
        return None

    def _collect_reveal_messages(self) -> list[tuple[str, dict[str, Any]]]:
        items: list[tuple[str, dict[str, Any]]] = []
        for player in self.players.values():
            payload = self._build_player_reveal_payload(player)
            if payload is not None:
                items.append((player.id, payload))
        return items

    async def _send_reveal_messages(self, items: list[tuple[str, dict[str, Any]]]) -> None:
        if not items:
            return
        await asyncio.gather(
            *(self.manager.send_to_player(pid, payload) for pid, payload in items),
            return_exceptions=True,
        )

    async def get_player_reveal(self, player_id: str) -> dict[str, Any] | None:
        async with self._lock:
            player = self.players.get(player_id)
            if not player:
                return None
            return self._build_player_reveal_payload(player)

    def _sync_attract_clock(self, now: float, *, force_new_round: bool = False) -> bool:
        if self._attract_phase_override and self.mode == "attract" and not force_new_round:
            if now < self.phase_ends_at:
                return False
            if self.phase == "reveal":
                prev_id = self.current_question.id if self.current_question else None
                self._attract_minute += 1
                self.round_id = f"attract-{self._attract_minute}"
                self.current_question = self._next_attract_question(exclude_id=prev_id)
                self._reset_round_answers()
                self._scored_round_id = None
                self.phase = "question"
                self.phase_started_at = now
                self.phase_ends_at = now + self.ATTRACT_QUESTION_SECONDS
                self.phase_duration = self.ATTRACT_QUESTION_SECONDS
            else:
                reveal_secs = max(3.0, self.ATTRACT_CYCLE_SECONDS - self.ATTRACT_QUESTION_SECONDS)
                self._score_current_round()
                self.phase = "reveal"
                self.phase_started_at = now
                self.phase_ends_at = now + reveal_secs
                self.phase_duration = reveal_secs
            return True

        self._attract_phase_override = False
        cycle_sec = int(self.ATTRACT_CYCLE_SECONDS)
        q_sec = int(self.ATTRACT_QUESTION_SECONDS)
        cycle_index = int(now // cycle_sec)
        cycle_start = cycle_index * float(cycle_sec)
        sec_in_cycle = int(now) % cycle_sec
        target_phase: GamePhase = "question" if sec_in_cycle < q_sec else "reveal"
        changed = False

        if force_new_round or cycle_index != self._attract_minute or self.mode != "attract":
            was_custom = self.mode == "custom"
            prev_id = self.current_question.id if self.current_question else None
            self.mode = "attract"
            self.custom_config = None
            self._custom_deck = []
            if was_custom:
                self._restore_attract_stats()
            self._attract_minute = cycle_index
            self.round_id = f"attract-{cycle_index}"
            self.current_question = self._next_attract_question(exclude_id=prev_id)
            self.question_index = 0
            self.total_questions = 0
            self._reset_round_answers()
            self._scored_round_id = None
            self.phase = target_phase
            if target_phase == "question":
                self.phase_started_at = cycle_start
                self.phase_ends_at = cycle_start + self.ATTRACT_QUESTION_SECONDS
                self.phase_duration = self.ATTRACT_QUESTION_SECONDS
            else:
                self.phase_started_at = cycle_start + self.ATTRACT_QUESTION_SECONDS
                self.phase_ends_at = cycle_start + self.ATTRACT_CYCLE_SECONDS
                self.phase_duration = self.ATTRACT_CYCLE_SECONDS - self.ATTRACT_QUESTION_SECONDS
            changed = True
        elif target_phase != self.phase:
            self.phase = target_phase
            if target_phase == "reveal":
                self._score_current_round()
                self.phase_started_at = cycle_start + self.ATTRACT_QUESTION_SECONDS
                self.phase_ends_at = cycle_start + self.ATTRACT_CYCLE_SECONDS
                self.phase_duration = self.ATTRACT_CYCLE_SECONDS - self.ATTRACT_QUESTION_SECONDS
            else:
                self.phase_started_at = cycle_start
                self.phase_ends_at = cycle_start + self.ATTRACT_QUESTION_SECONDS
                self.phase_duration = self.ATTRACT_QUESTION_SECONDS
            changed = True

        return changed

    def _should_early_reveal(self) -> bool:
        if self.phase != "question":
            return False
        if self.mode == "custom":
            return (
                self.custom_config is not None
                and self.custom_config.early_reveal
                and self._all_connected_players_locked_in()
            )
        return self.settings.early_reveal and self._all_connected_players_locked_in()

    def _enter_early_reveal(self, now: float) -> None:
        if self.mode == "custom":
            self._enter_custom_reveal(now)
            return
        reveal_secs = max(3.0, self.ATTRACT_CYCLE_SECONDS - self.ATTRACT_QUESTION_SECONDS)
        self._score_current_round()
        self.phase = "reveal"
        self.phase_started_at = now
        self.phase_ends_at = now + reveal_secs
        self.phase_duration = reveal_secs
        self._attract_phase_override = True

    def _enter_custom_reveal(self, now: float) -> None:
        assert self.custom_config is not None
        self._score_current_round()
        self.phase = "reveal"
        self.phase_started_at = now
        self.phase_ends_at = now + self.custom_config.reveal_duration
        self.phase_duration = float(self.custom_config.reveal_duration)

    def _build_scoreboard_entries(self) -> list[ScoreboardEntry]:
        ranked = sorted(self.players.values(), key=lambda x: (-x.score, -x.streak, x.name.casefold()))
        return [
            ScoreboardEntry(
                rank=rank,
                player_id=p.id,
                name=p.name,
                score=p.score,
                total_score=p.total_score,
                correct_count=p.correct_count,
                answered_count=p.answered_count,
                time_bonus=p.time_bonus,
                streak=p.streak,
                connected=p.connected,
            )
            for rank, p in enumerate(ranked, start=1)
        ]

    def _enter_custom_scoreboard(self, now: float) -> None:
        self.phase = "scoreboard"
        self.phase_started_at = now
        min_end = now + self.SCOREBOARD_MIN_SECONDS
        next_top = math.ceil(min_end / 60.0) * 60.0
        self.phase_ends_at = next_top
        self.phase_duration = max(1.0, next_top - now)
        if self.custom_config is not None:
            self.last_custom_summary = CustomGameSummary(
                completed_at=now,
                question_count=self.total_questions,
                question_duration=self.custom_config.question_duration,
                reveal_duration=self.custom_config.reveal_duration,
                categories=list(self.custom_config.categories),
                early_reveal=self.custom_config.early_reveal,
                scoreboard=self._build_scoreboard_entries(),
            )

    def _advance_custom_after_reveal(self, now: float) -> None:
        assert self.custom_config is not None
        if self.question_index < len(self._custom_deck):
            self.question_index += 1
            self.current_question = self._custom_deck[self.question_index - 1]
            self.round_id = f"custom-{int(now * 1000)}-{self.question_index}"
            self._reset_round_answers()
            self._scored_round_id = None
            self.phase = "question"
            self.phase_started_at = now
            self.phase_ends_at = now + self.custom_config.question_duration
            self.phase_duration = float(self.custom_config.question_duration)
        else:
            self._enter_custom_scoreboard(now)

    def _all_connected_players_locked_in(self) -> bool:
        connected = [p for p in self.players.values() if p.connected]
        if not connected:
            return False
        return all(p.answered_round_id == self.round_id for p in connected)

    def _generate_guest_name(self) -> str:
        existing = {p.name.casefold() for p in self.players.values()}
        for _ in range(50):
            name = f"{random.choice(GUEST_ADJECTIVES)} {random.choice(GUEST_NOUNS)} {random.randint(10, 99)}"
            if name.casefold() not in existing:
                return name
        return f"Guest {random.randint(1000, 9999)}"

    # ------------------------------------------------------------------
    # Snapshots
    # ------------------------------------------------------------------

    def build_snapshot(self, now: float | None = None) -> StateSnapshot:
        ts = time.time() if now is None else now
        is_reveal = self.phase == "reveal"
        expose_public_reveal = is_reveal and not self.settings.hidden_answers
        show_guesses = self.settings.show_player_guesses or self.mode == "custom"
        show_fun_fact = self.settings.show_fun_fact

        public_question = PublicQuestion(
            id=self.current_question.id,
            category=self.current_question.category,
            prompt=self.current_question.prompt,
            choices=self.current_question.choices,
            correct_index=self.current_question.correct_index if expose_public_reveal else None,
            fun_fact=(
                self.current_question.fun_fact
                if (expose_public_reveal and show_fun_fact)
                else None
            ),
        )

        buckets: list[AnswerBucket] = []
        if expose_public_reveal and show_guesses:
            for idx in range(4):
                voters = [
                    p.name
                    for p in self.players.values()
                    if p.answered_round_id == self.round_id and p.current_answer == idx
                ]
                buckets.append(AnswerBucket(choice_index=idx, count=len(voters), players=voters))

        if self.mode == "attract":
            active_pool = self._get_attract_pool()
            active_pool_ids = {q.id for q in active_pool}
            pool_size = len(active_pool)
            pool_q_num = min(pool_size, self._attract_pool_pos) if pool_size > 0 else 0
        else:
            active_pool_ids = set()
            pool_size = self.total_questions
            pool_q_num = self.question_index

        public_players: list[PublicPlayer] = []
        locked_in_count = 0
        connected_count = 0
        for p in sorted(self.players.values(), key=lambda x: (-x.score, x.name.casefold())):
            locked = p.answered_round_id == self.round_id
            prev_rec = (
                p.answer_history.get(self.current_question.id)
                if (self.mode == "attract" and not locked)
                else None
            )
            if locked:
                locked_in_count += 1
            if p.connected:
                connected_count += 1
            pool_answered = (
                sum(1 for qid in active_pool_ids if qid in p.answer_history)
                if self.mode == "attract"
                else p.answered_count
            )
            current_res = (
                PreviousAnswerSummary(
                    correct=(p.current_answer == self.current_question.correct_index),
                    points=p.last_points_earned,
                    time_bonus=p.last_time_bonus,
                )
                if (is_reveal and locked and p.scored_round_id == self.round_id)
                else None
            )
            public_players.append(
                PublicPlayer(
                    id=p.id,
                    name=p.name,
                    score=p.score,
                    total_score=p.total_score,
                    correct_count=p.correct_count,
                    answered_count=p.answered_count,
                    unanswered_count=p.unanswered_count,
                    unanswered_offline_count=p.unanswered_offline_count,
                    time_bonus=p.time_bonus,
                    last_points_earned=p.last_points_earned,
                    last_time_bonus=p.last_time_bonus,
                    streak=p.streak,
                    connected=p.connected,
                    locked_in=locked,
                    current_answer=(
                        p.current_answer if (expose_public_reveal and show_guesses and locked) else None
                    ),
                    previous_answer=(
                        PreviousAnswerSummary(
                            correct=prev_rec.correct,
                            points=prev_rec.points,
                            time_bonus=prev_rec.time_bonus,
                        )
                        if prev_rec is not None
                        else None
                    ),
                    current_result=current_res,
                    pool_answered_count=pool_answered,
                )
            )

        scoreboard: list[ScoreboardEntry] = []
        if self.phase == "scoreboard" or self.mode == "custom":
            scoreboard = self._build_scoreboard_entries()

        remaining = max(0.0, self.phase_ends_at - ts)

        return StateSnapshot(
            server_time=ts,
            mode=self.mode,
            phase=self.phase,
            round_id=self.round_id,
            phase_started_at=self.phase_started_at,
            phase_ends_at=self.phase_ends_at,
            phase_duration=self.phase_duration,
            remaining_seconds=remaining,
            question_index=self.question_index,
            total_questions=self.total_questions,
            pool_question_number=pool_q_num,
            pool_size=pool_size,
            question=public_question,
            answer_breakdown=buckets,
            players=public_players,
            locked_in_count=locked_in_count,
            connected_player_count=connected_count,
            settings=self.settings.model_copy(deep=True),
            custom_config=self.custom_config.model_copy(deep=True) if self.custom_config else None,
            categories=self.repo.get_category_summaries(self.settings.disabled_categories),
            scoreboard=scoreboard,
            last_custom_summary=(
                self.last_custom_summary.model_copy(deep=True)
                if self.last_custom_summary is not None
                else None
            ),
        )

    async def _broadcast_event(self, event_type: str, extra: dict[str, Any] | None = None) -> None:
        payload: dict[str, Any] = {
            "type": event_type,
            "state": self.build_snapshot().model_dump(),
        }
        if extra:
            payload.update(extra)
        await self.manager.broadcast(payload)

    async def broadcast_state(self) -> None:
        async with self._lock:
            snap = self.build_snapshot()
        await self.manager.broadcast({"type": "state_update", "state": snap.model_dump()})

    # ------------------------------------------------------------------
    # Background tick loop
    # ------------------------------------------------------------------

    def stop(self) -> None:
        self._stop_event.set()

    async def run_loop(self) -> None:
        logger.info("Game engine tick loop started.")
        self._last_heartbeat_at = time.time()
        while not self._stop_event.is_set():
            try:
                await asyncio.sleep(self.TICK_INTERVAL)
                now = time.time()
                event_to_send: tuple[str, dict[str, Any]] | None = None
                reveals_to_send: list[tuple[str, dict[str, Any]]] = []

                async with self._lock:
                    if self.mode == "attract":
                        if self._sync_attract_clock(now):
                            event_to_send = (
                                "phase_change",
                                {"state": self.build_snapshot(now).model_dump()},
                            )
                            reveals_to_send = self._collect_reveal_messages()
                    else:
                        assert self.custom_config is not None
                        connected_count = sum(1 for p in self.players.values() if p.connected)
                        if connected_count == 0:
                            if self._empty_since is None:
                                self._empty_since = now
                        else:
                            self._empty_since = None

                        idle_expired = (now - self._last_activity_at) > self.custom_config.idle_timeout_seconds
                        empty_expired = (
                            self._empty_since is not None
                            and (now - self._empty_since) > self.CUSTOM_EMPTY_GRACE_SECONDS
                        )

                        if idle_expired or empty_expired:
                            self._empty_since = None
                            self._sync_attract_clock(now, force_new_round=True)
                            event_to_send = (
                                "phase_change",
                                {
                                    "state": self.build_snapshot(now).model_dump(),
                                    "reason": "idle_return",
                                },
                            )
                            reveals_to_send = self._collect_reveal_messages()
                        elif now >= self.phase_ends_at:
                            if self.phase == "question":
                                self._enter_custom_reveal(now)
                            elif self.phase == "reveal":
                                self._advance_custom_after_reveal(now)
                            elif self.phase == "scoreboard":
                                self._sync_attract_clock(now, force_new_round=True)
                            event_to_send = (
                                "phase_change",
                                {"state": self.build_snapshot(now).model_dump()},
                            )
                            reveals_to_send = self._collect_reveal_messages()

                    if event_to_send is None and (now - self._last_heartbeat_at) >= self.HEARTBEAT_INTERVAL:
                        self._last_heartbeat_at = now
                        event_to_send = (
                            "state_update",
                            {"state": self.build_snapshot(now).model_dump()},
                        )

                if event_to_send is not None:
                    evt_type, body = event_to_send
                    self._last_heartbeat_at = now
                    await self.manager.broadcast({"type": evt_type, **body})
                    if reveals_to_send:
                        await self._send_reveal_messages(reveals_to_send)
            except asyncio.CancelledError:
                break
            except Exception:
                logger.exception("Error inside game engine tick loop")

        logger.info("Game engine tick loop stopped.")

    # ------------------------------------------------------------------
    # Player actions
    # ------------------------------------------------------------------

    async def join_player(
        self,
        name: str | None = None,
        player_id: str | None = None,
        ws: WebSocket | None = None,
        stats_seed: PlayerStatsSeed | None = None,
        allow_similar: bool = False,
    ) -> Player:
        now = time.time()
        clean_name = (name or "").strip()[:24]

        async with self._lock:
            existing = self.players.get(player_id) if player_id else None
            if existing is not None:
                if clean_name:
                    existing.name = clean_name
                if stats_seed is not None and stats_seed.answer_history:
                    for qid, rec in stats_seed.answer_history.items():
                        existing.answer_history.setdefault(qid, rec.model_copy(deep=True))
                existing.connected = True
                existing.last_seen = now
                player = existing
            else:
                pid = (player_id or "").strip() or uuid.uuid4().hex[:12]
                if not clean_name:
                    clean_name = self._generate_guest_name()
                else:
                    candidate_key = _normalize_name_key(clean_name)
                    similar_match: Player | None = None
                    for other in self.players.values():
                        if other.id == pid:
                            continue
                        if other.name.strip() == clean_name:
                            raise NameConflictError(
                                "name_exact_match",
                                f'The name "{clean_name}" is already in use. Please choose a different name.',
                                {"id": other.id, "name": other.name},
                            )
                        if (
                            similar_match is None
                            and candidate_key
                            and _normalize_name_key(other.name) == candidate_key
                        ):
                            similar_match = other
                    if similar_match is not None and not allow_similar:
                        raise NameConflictError(
                            "name_similar_match",
                            f'"{clean_name}" is very similar to existing player "{similar_match.name}".',
                            {"id": similar_match.id, "name": similar_match.name},
                        )

                seed = stats_seed if (stats_seed is not None and self.mode == "attract") else None
                player = Player(
                    id=pid,
                    name=clean_name,
                    score=seed.total_score if seed else 0,
                    total_score=seed.total_score if seed else 0,
                    correct_count=seed.correct_count if seed else 0,
                    answered_count=seed.answered_count if seed else 0,
                    unanswered_count=seed.unanswered_count if seed else 0,
                    unanswered_offline_count=seed.unanswered_offline_count if seed else 0,
                    time_bonus=seed.time_bonus if seed else 0,
                    streak=seed.streak if seed else 0,
                    answer_history=(
                        {qid: rec.model_copy(deep=True) for qid, rec in seed.answer_history.items()}
                        if seed
                        else {}
                    ),
                    connected=True,
                    last_seen=now,
                )
                self.players[pid] = player

            if ws is not None:
                self.manager.bind_player(ws, player.id)

            self._last_activity_at = now
            self._empty_since = None
            snapshot = self.build_snapshot(now).model_dump()

        await self.manager.broadcast(
            {
                "type": "player_joined",
                "player": {"id": player.id, "name": player.name},
                "state": snapshot,
            }
        )
        return player

    async def mark_player_disconnected(self, player_id: str) -> None:
        now = time.time()
        events: list[dict[str, Any]] = []

        async with self._lock:
            player = self.players.get(player_id)
            if not player:
                return
            if self.manager.count_player_sockets(player_id) > 0:
                return
            player.connected = False
            player.last_seen = now

            if self._should_early_reveal():
                self._enter_early_reveal(now)
                events.append(
                    {
                        "type": "phase_change",
                        "reason": "early_reveal",
                        "state": self.build_snapshot(now).model_dump(),
                    }
                )
                reveals_to_send = self._collect_reveal_messages()
            else:
                events.append(
                    {
                        "type": "state_update",
                        "state": self.build_snapshot(now).model_dump(),
                    }
                )
                reveals_to_send = []

        for evt in events:
            await self.manager.broadcast(evt)
        if reveals_to_send:
            await self._send_reveal_messages(reveals_to_send)

    async def leave_player(self, player_id: str) -> None:
        await self.kick_player(player_id, send_kicked_notice=False)

    async def submit_answer(self, player_id: str, choice_index: int) -> dict[str, Any]:
        if choice_index not in (0, 1, 2, 3):
            return {"ok": False, "error": "Choice index must be between 0 and 3."}

        now = time.time()
        early_reveal_triggered = False
        personal_reveal: dict[str, Any] | None = None
        reveals_to_send: list[tuple[str, dict[str, Any]]] = []

        async with self._lock:
            player = self.players.get(player_id)
            if not player:
                return {"ok": False, "error": "Player session not found. Please join again."}
            if self.phase != "question":
                return {"ok": False, "error": "Answers are closed for this phase."}
            if self.mode == "attract" and self.current_question.id in player.answer_history and player.answered_round_id != self.round_id:
                return {
                    "ok": False,
                    "code": "already_answered",
                    "error": "You already answered this question previously.",
                }
            if player.answered_round_id == self.round_id:
                if player.scored_round_id == self.round_id:
                    return {
                        "ok": False,
                        "error": "Answer already revealed and locked in for this question.",
                    }
                if not self.settings.allow_answer_changes:
                    return {"ok": False, "error": "Answer already locked in for this question."}
                if player.current_answer == choice_index:
                    # Toggle off / unselect the player's current choice
                    player.current_answer = None
                    player.answered_round_id = None
                    player.answered_at = None
                    player.last_seen = now
                    player.connected = True
                    self._last_activity_at = now
                    unselect_snapshot = self.build_snapshot(now).model_dump()
                    await self.manager.broadcast(
                        {
                            "type": "answer_submitted",
                            "player_id": player_id,
                            "round_id": unselect_snapshot["round_id"],
                            "unselected": True,
                            "state": unselect_snapshot,
                        }
                    )
                    return {
                        "ok": True,
                        "choice_index": None,
                        "unselected": True,
                        "changed": True,
                        "early_reveal": False,
                    }
                changed_answer = True
            else:
                changed_answer = False

            player.current_answer = choice_index
            player.answered_round_id = self.round_id
            player.answered_at = now
            player.last_seen = now
            player.connected = True
            self._last_activity_at = now

            if self.settings.reveal_on_answer:
                self._score_player_for_round(player)
                personal_reveal = self._build_player_reveal_payload(player)

            answer_snapshot = self.build_snapshot(now).model_dump()

            if self._should_early_reveal():
                self._enter_early_reveal(now)
                early_reveal_triggered = True
                reveal_snapshot = self.build_snapshot(now).model_dump()
                reveals_to_send = self._collect_reveal_messages()
            else:
                reveal_snapshot = None

        await self.manager.broadcast(
            {
                "type": "answer_submitted",
                "player_id": player_id,
                "round_id": answer_snapshot["round_id"],
                "state": answer_snapshot,
            }
        )
        if personal_reveal is not None:
            await self.manager.send_to_player(player_id, personal_reveal)
        if early_reveal_triggered and reveal_snapshot is not None:
            await self.manager.broadcast(
                {
                    "type": "phase_change",
                    "reason": "early_reveal",
                    "state": reveal_snapshot,
                }
            )
            if reveals_to_send:
                await self._send_reveal_messages(reveals_to_send)
        return {
            "ok": True,
            "choice_index": choice_index,
            "changed": changed_answer,
            "early_reveal": early_reveal_triggered,
            "revealed": personal_reveal is not None,
        }

    async def start_custom_game(self, config: CustomGameConfig) -> dict[str, Any]:
        now = time.time()
        async with self._lock:
            pool = self.repo.get_active_pool(
                disabled_categories=self.settings.disabled_categories,
                filter_categories=config.categories,
            )
            if not pool:
                return {
                    "ok": False,
                    "error": "No enabled questions match the selected categories.",
                }

            random.shuffle(pool)
            deck = pool[: config.question_count]

            if self.mode == "attract":
                self._snapshot_attract_stats()

            self.mode = "custom"
            self.custom_config = config.model_copy(deep=True)
            self._custom_deck = deck
            self.question_index = 1
            self.total_questions = len(deck)
            self.current_question = deck[0]
            self.round_id = f"custom-{int(now * 1000)}-1"
            self._scored_round_id = None
            self.phase = "question"
            self.phase_started_at = now
            self.phase_ends_at = now + config.question_duration
            self.phase_duration = float(config.question_duration)
            self._last_activity_at = now
            self._empty_since = None

            for player in self.players.values():
                player.score = 0
                player.total_score = 0
                player.correct_count = 0
                player.answered_count = 0
                player.unanswered_count = 0
                player.unanswered_offline_count = 0
                player.time_bonus = 0
                player.last_points_earned = 0
                player.last_time_bonus = 0
                player.streak = 0
                player.current_answer = None
                player.answered_round_id = None
                player.scored_round_id = None
                player.answered_at = None

            snapshot = self.build_snapshot(now).model_dump()

        await self.manager.broadcast(
            {
                "type": "phase_change",
                "reason": "custom_game_started",
                "state": snapshot,
            }
        )
        return {"ok": True, "question_count": len(deck)}

    # ------------------------------------------------------------------
    # Admin actions
    # ------------------------------------------------------------------

    async def reset_question_pool(self) -> StateSnapshot:
        """Reset Attract Mode deck to the top of the active pool in order and start Q1."""
        now = time.time()
        async with self._lock:
            was_custom = self.mode == "custom"
            self.mode = "attract"
            self.custom_config = None
            self._custom_deck = []
            self._empty_since = None
            if was_custom:
                self._restore_attract_stats()

            pool = self._get_attract_pool()
            if pool:
                self._attract_deck = [q.id for q in pool]
                self.current_question = pool[0]
                self._attract_deck.pop(0)
                self._attract_pool_size = len(pool)
                self._attract_pool_pos = 1
            else:
                self._attract_deck = []
                self.current_question = FALLBACK_QUESTION
                self._attract_pool_size = 0
                self._attract_pool_pos = 0

            self._attract_phase_override = False
            cycle_sec = int(self.ATTRACT_CYCLE_SECONDS)
            q_sec = int(self.ATTRACT_QUESTION_SECONDS)
            cycle_index = int(now // cycle_sec)
            cycle_start = cycle_index * float(cycle_sec)
            self._attract_minute = cycle_index
            self.question_index = 0
            self.total_questions = 0
            self.round_id = f"attract-{cycle_index}-r{int(now * 1000)}"
            self._scored_round_id = None
            self._reset_round_answers()
            self.phase = "question" if (int(now) % cycle_sec) < q_sec else "reveal"
            if self.phase == "question":
                self.phase_started_at = cycle_start
                self.phase_ends_at = cycle_start + self.ATTRACT_QUESTION_SECONDS
                self.phase_duration = self.ATTRACT_QUESTION_SECONDS
            else:
                self.phase_started_at = cycle_start + self.ATTRACT_QUESTION_SECONDS
                self.phase_ends_at = cycle_start + self.ATTRACT_CYCLE_SECONDS
                self.phase_duration = self.ATTRACT_CYCLE_SECONDS - self.ATTRACT_QUESTION_SECONDS

            snapshot = self.build_snapshot(now)
            reveals_to_send = self._collect_reveal_messages()

        await self.manager.broadcast(
            {"type": "phase_change", "reason": "admin_reset_pool", "state": snapshot.model_dump()}
        )
        if reveals_to_send:
            await self._send_reveal_messages(reveals_to_send)
        return snapshot

    async def skip_question(self) -> StateSnapshot:
        now = time.time()
        async with self._lock:
            if self.mode == "attract":
                self._attract_phase_override = False
                prev_id = self.current_question.id
                cycle_sec = int(self.ATTRACT_CYCLE_SECONDS)
                q_sec = int(self.ATTRACT_QUESTION_SECONDS)
                cycle_index = int(now // cycle_sec)
                cycle_start = cycle_index * float(cycle_sec)
                self._attract_minute = cycle_index
                self.current_question = self._next_attract_question(exclude_id=prev_id)
                self.round_id = f"attract-{cycle_index}-s{int(now * 1000)}"
                self._scored_round_id = None
                self._reset_round_answers()
                self.phase = "question" if (int(now) % cycle_sec) < q_sec else "reveal"
                if self.phase == "question":
                    self.phase_started_at = cycle_start
                    self.phase_ends_at = cycle_start + self.ATTRACT_QUESTION_SECONDS
                    self.phase_duration = self.ATTRACT_QUESTION_SECONDS
                else:
                    self.phase_started_at = cycle_start + self.ATTRACT_QUESTION_SECONDS
                    self.phase_ends_at = cycle_start + self.ATTRACT_CYCLE_SECONDS
                    self.phase_duration = self.ATTRACT_CYCLE_SECONDS - self.ATTRACT_QUESTION_SECONDS
            else:
                if self.phase == "question":
                    self._enter_custom_reveal(now)
                elif self.phase == "reveal":
                    self._advance_custom_after_reveal(now)
                else:
                    self._sync_attract_clock(now, force_new_round=True)

            snapshot = self.build_snapshot(now)
            reveals_to_send = self._collect_reveal_messages()

        await self.manager.broadcast(
            {"type": "phase_change", "reason": "admin_skip", "state": snapshot.model_dump()}
        )
        if reveals_to_send:
            await self._send_reveal_messages(reveals_to_send)
        return snapshot

    async def force_attract_mode(self) -> StateSnapshot:
        now = time.time()
        async with self._lock:
            self._empty_since = None
            self._sync_attract_clock(now, force_new_round=True)
            snapshot = self.build_snapshot(now)
            reveals_to_send = self._collect_reveal_messages()
        await self.manager.broadcast(
            {"type": "phase_change", "reason": "admin_attract", "state": snapshot.model_dump()}
        )
        if reveals_to_send:
            await self._send_reveal_messages(reveals_to_send)
        return snapshot

    async def reset_player_stats(self, player_id: str) -> bool:
        """Wipe all scores, counts, and answer history for a player without removing them."""
        now = time.time()
        async with self._lock:
            player = self.players.get(player_id)
            if player is None:
                return False
            player.score = 0
            player.total_score = 0
            player.correct_count = 0
            player.answered_count = 0
            player.unanswered_count = 0
            player.unanswered_offline_count = 0
            player.time_bonus = 0
            player.last_points_earned = 0
            player.last_time_bonus = 0
            player.streak = 0
            player.current_answer = None
            player.answered_round_id = None
            player.scored_round_id = None
            player.answered_at = None
            player.answer_history = {}
            self._saved_attract_stats.pop(player_id, None)
            snapshot = self.build_snapshot(now).model_dump()

        await self.manager.send_to_player(
            player_id, {"type": "stats_reset", "reason": "Your stats were wiped by the host."}
        )
        await self.manager.broadcast({"type": "state_update", "state": snapshot})
        return True

    async def kick_player(self, player_id: str, *, send_kicked_notice: bool = True) -> bool:
        now = time.time()
        early_reveal = False
        reveals_to_send: list[tuple[str, dict[str, Any]]] = []
        async with self._lock:
            removed = self.players.pop(player_id, None)
            if removed is None:
                return False
            if self._should_early_reveal():
                self._enter_early_reveal(now)
                early_reveal = True
                reveals_to_send = self._collect_reveal_messages()
            snapshot = self.build_snapshot(now).model_dump()

        if send_kicked_notice:
            await self.manager.send_to_player(
                player_id, {"type": "kicked", "reason": "Removed by host."}
            )
        await self.manager.broadcast(
            {
                "type": "phase_change" if early_reveal else "state_update",
                "state": snapshot,
            }
        )
        if reveals_to_send:
            await self._send_reveal_messages(reveals_to_send)
        return True

    async def clear_players(self) -> StateSnapshot:
        now = time.time()
        async with self._lock:
            player_ids = list(self.players.keys())
            self.players.clear()
            snapshot = self.build_snapshot(now)

        for pid in player_ids:
            await self.manager.send_to_player(
                pid, {"type": "kicked", "reason": "All players cleared by host."}
            )
        await self.manager.broadcast({"type": "state_update", "state": snapshot.model_dump()})
        return snapshot

    async def update_settings(self, new_settings: AttractSettings) -> AttractSettings:
        now = time.time()
        early_reveal_triggered = False
        reveals_to_send: list[tuple[str, dict[str, Any]]] = []
        async with self._lock:
            prev_theme = self.settings.theme
            prev_preset = self.settings.theme_config.preset
            updated = new_settings.model_copy(deep=True)
            if updated.theme != prev_theme and updated.theme_config.preset == prev_preset:
                updated.theme_config.preset = updated.theme
            else:
                updated.theme = updated.theme_config.preset
            self.settings = updated
            self._persist_theme_config()
            if self.mode == "attract" and self._should_early_reveal():
                self._enter_early_reveal(now)
                early_reveal_triggered = True
                reveals_to_send = self._collect_reveal_messages()
            snapshot = self.build_snapshot(now)
        await self.manager.broadcast(
            {
                "type": "phase_change" if early_reveal_triggered else "state_update",
                **({"reason": "early_reveal"} if early_reveal_triggered else {}),
                "state": snapshot.model_dump(),
            }
        )
        if reveals_to_send:
            await self._send_reveal_messages(reveals_to_send)
        return self.settings

    async def update_theme_config(self, config: ThemeConfig) -> ThemeConfig:
        now = time.time()
        async with self._lock:
            cfg = config.model_copy(deep=True)
            self.settings.theme_config = cfg
            self.settings.theme = cfg.preset
            self._persist_theme_config()
            snapshot = self.build_snapshot(now)
        await self.manager.broadcast({"type": "state_update", "state": snapshot.model_dump()})
        return self.settings.theme_config

    async def toggle_category(self, category: str, enabled: bool) -> list[CategorySummary]:
        async with self._lock:
            current = [c for c in self.settings.disabled_categories if c.casefold() != category.casefold()]
            if not enabled:
                current.append(category)
            self.settings.disabled_categories = current
            snapshot = self.build_snapshot()
        await self.manager.broadcast({"type": "state_update", "state": snapshot.model_dump()})
        return snapshot.categories
