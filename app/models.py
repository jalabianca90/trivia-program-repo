"""Pydantic v2 schemas for questions, players, settings, and state snapshots."""

from __future__ import annotations

import re
from typing import Literal
from pydantic import BaseModel, Field, field_validator, model_validator


GameMode = Literal["attract", "custom"]
GamePhase = Literal["question", "reveal", "scoreboard"]
ClockFormat = Literal["12h", "24h"]
ThemeName = Literal[
    "midnight",
    "amber-studio",
    "high-contrast",
    "arcade-crt",
    "emerald-pub",
    "cobalt-console",
    "daylight-paper",
    "christmas-classic",
    "christmas-hearth",
    "christmas-aurora",
    "christmas-gingerbread",
    "christmas-unified",
]
ThemeFont = Literal["system", "geometric", "editorial", "arcade"]
ThemeRadius = Literal["6px", "12px", "16px", "24px"]
BackgroundEffect = Literal["none", "snow", "embers", "aurora"]
ProgressStyle = Literal["default", "peppermint", "gold-ribbon", "aurora", "gingerbread"]
CardFrame = Literal["default", "frost-vignette", "string-lights", "icing"]
CardTopper = Literal["none", "snowdrifts", "frost", "icing"]
QuestionFrame = CardFrame
CardTrim = CardTopper
ChoiceBadgeStyle = Literal["rounded", "ornaments-gold", "ornaments-silver"]
HeaderWidget = Literal["pool_count", "category", "clock", "none"]

ALLOWED_THEME_TOKENS = frozenset(
    {
        "--bg",
        "--bg-elev",
        "--bg-card",
        "--bg-card-hover",
        "--border",
        "--border-strong",
        "--text",
        "--text-muted",
        "--accent",
        "--accent-2",
        "--success",
        "--danger",
        "--choice-a",
        "--choice-b",
        "--choice-c",
        "--choice-d",
        "--banner-bg",
        "--banner-border",
        "--banner-heading",
        "--banner-fact-bg",
        "--banner-fact-border",
        "--banner-btn",
        "--banner-btn-text",
    }
)
_COLOR_VALUE_RE = re.compile(r"^(?:#[0-9a-fA-F]{3,8}|rgba?\([0-9.,%\s/]+\))$")


def _validate_choices(values: list[str]) -> list[str]:
    if len(values) != 4:
        raise ValueError("Exactly 4 answer choices are required.")
    cleaned = [str(v).strip() for v in values]
    if any(not c for c in cleaned):
        raise ValueError("All 4 answer choices must be non-empty.")
    return cleaned


class QuestionBase(BaseModel):
    category: str = Field(min_length=1, max_length=64)
    prompt: str = Field(min_length=1, max_length=500)
    choices: list[str]
    correct_index: int = Field(ge=0, le=3)
    fun_fact: str = Field(default="", max_length=500)
    enabled: bool = True

    @field_validator("category", "prompt", "fun_fact", mode="before")
    @classmethod
    def strip_text(cls, value: object) -> str:
        return "" if value is None else str(value).strip()

    @field_validator("choices")
    @classmethod
    def check_choices(cls, value: list[str]) -> list[str]:
        return _validate_choices(value)


class QuestionCreate(QuestionBase):
    id: str | None = Field(default=None, max_length=64)


class QuestionUpdate(BaseModel):
    category: str | None = Field(default=None, min_length=1, max_length=64)
    prompt: str | None = Field(default=None, min_length=1, max_length=500)
    choices: list[str] | None = None
    correct_index: int | None = Field(default=None, ge=0, le=3)
    fun_fact: str | None = Field(default=None, max_length=500)
    enabled: bool | None = None

    @field_validator("category", "prompt", "fun_fact", mode="before")
    @classmethod
    def strip_optional(cls, value: object) -> str | None:
        if value is None:
            return None
        return str(value).strip()

    @field_validator("choices")
    @classmethod
    def check_optional_choices(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        return _validate_choices(value)


class Question(QuestionBase):
    id: str = Field(min_length=1, max_length=64)


class CategoryToggleRequest(BaseModel):
    category: str = Field(min_length=1, max_length=64)
    enabled: bool


class BulkImportRequest(BaseModel):
    format: Literal["json", "csv"]
    content: str = Field(min_length=1)


class ThemeConfig(BaseModel):
    preset: ThemeName = "midnight"
    tokens: dict[str, str] = Field(default_factory=dict)
    font: ThemeFont = "system"
    radius_md: ThemeRadius = "16px"
    background_effect: BackgroundEffect = "none"
    progress_style: ProgressStyle = "default"
    question_frame: CardFrame = "default"
    question_topper: CardTopper = "none"
    answer_frame: CardFrame = "default"
    answer_topper: CardTopper = "none"
    banner_frame: CardFrame = "default"
    banner_topper: CardTopper = "none"
    choice_badges: ChoiceBadgeStyle = "rounded"

    @model_validator(mode="before")
    @classmethod
    def migrate_legacy_fields(cls, data: object) -> object:
        if isinstance(data, dict):
            migrated = dict(data)
            if "answer_topper" not in migrated and "card_trim" in migrated:
                migrated["answer_topper"] = migrated.pop("card_trim")
            return migrated
        return data

    @field_validator("tokens")
    @classmethod
    def validate_tokens(cls, values: dict[str, str]) -> dict[str, str]:
        cleaned: dict[str, str] = {}
        for key, raw_val in (values or {}).items():
            k = str(key).strip()
            if k not in ALLOWED_THEME_TOKENS:
                raise ValueError(f"Unsupported theme token: {k}")
            v = str(raw_val).strip()
            if not v:
                continue
            if not _COLOR_VALUE_RE.match(v):
                raise ValueError(f"Invalid color value for {k}: {v}")
            cleaned[k] = v
        return cleaned


class AttractSettings(BaseModel):
    clock_format: ClockFormat = "12h"
    theme: ThemeName = "midnight"
    theme_config: ThemeConfig = Field(default_factory=ThemeConfig)
    show_fun_fact: bool = True
    show_player_guesses: bool = True
    show_qr_code: bool = True
    show_player_sidebar: bool = True
    allow_answer_changes: bool = True
    hidden_answers: bool = True
    reveal_on_answer: bool = False
    early_reveal: bool = False
    header_widget: HeaderWidget = "pool_count"
    disabled_categories: list[str] = Field(default_factory=list)


class CustomGameConfig(BaseModel):
    question_duration: int = Field(default=30, ge=10, le=60)
    reveal_duration: int = Field(default=10, ge=3, le=20)
    question_count: int = Field(default=10, ge=1, le=50)
    categories: list[str] = Field(default_factory=list)
    early_reveal: bool = True
    idle_timeout_seconds: int = Field(default=180, ge=30, le=900)


class AnsweredQuestionRecord(BaseModel):
    choice_index: int = Field(ge=0, le=3)
    correct: bool
    points: int = Field(default=0, ge=0)
    time_bonus: int = Field(default=0, ge=0)
    correct_index: int = Field(ge=0, le=3)
    answered_at: float = 0.0


class PreviousAnswerSummary(BaseModel):
    correct: bool
    points: int = 0
    time_bonus: int = 0


class PlayerStatsSeed(BaseModel):
    total_score: int = Field(default=0, ge=0)
    correct_count: int = Field(default=0, ge=0)
    answered_count: int = Field(default=0, ge=0)
    unanswered_count: int = Field(default=0, ge=0)
    unanswered_offline_count: int = Field(default=0, ge=0)
    time_bonus: int = Field(default=0, ge=0)
    streak: int = Field(default=0, ge=0)
    answer_history: dict[str, AnsweredQuestionRecord] = Field(default_factory=dict)


class Player(BaseModel):
    id: str
    name: str
    score: int = 0
    total_score: int = 0
    correct_count: int = 0
    answered_count: int = 0
    unanswered_count: int = 0
    unanswered_offline_count: int = 0
    time_bonus: int = 0
    last_points_earned: int = 0
    last_time_bonus: int = 0
    streak: int = 0
    connected: bool = True
    current_answer: int | None = None
    answered_round_id: str | None = None
    scored_round_id: str | None = None
    answered_at: float | None = None
    answer_history: dict[str, AnsweredQuestionRecord] = Field(default_factory=dict)
    last_seen: float = 0.0


class PublicPlayer(BaseModel):
    id: str
    name: str
    score: int
    total_score: int = 0
    correct_count: int = 0
    answered_count: int = 0
    unanswered_count: int = 0
    unanswered_offline_count: int = 0
    time_bonus: int = 0
    last_points_earned: int = 0
    last_time_bonus: int = 0
    streak: int
    connected: bool
    locked_in: bool
    current_answer: int | None = None
    previous_answer: PreviousAnswerSummary | None = None
    current_result: PreviousAnswerSummary | None = None
    pool_answered_count: int = 0


class PublicQuestion(BaseModel):
    id: str
    category: str
    prompt: str
    choices: list[str]
    correct_index: int | None = None
    fun_fact: str | None = None


class AnswerBucket(BaseModel):
    choice_index: int
    count: int
    players: list[str] = Field(default_factory=list)


class CategorySummary(BaseModel):
    name: str
    total_count: int
    enabled_count: int
    active: bool


class ScoreboardEntry(BaseModel):
    rank: int
    player_id: str
    name: str
    score: int
    total_score: int = 0
    correct_count: int = 0
    answered_count: int = 0
    time_bonus: int = 0
    streak: int
    connected: bool


class CustomGameSummary(BaseModel):
    completed_at: float
    question_count: int
    question_duration: int
    reveal_duration: int
    categories: list[str] = Field(default_factory=list)
    early_reveal: bool = True
    scoreboard: list[ScoreboardEntry] = Field(default_factory=list)


class StateSnapshot(BaseModel):
    server_time: float
    mode: GameMode
    phase: GamePhase
    round_id: str
    phase_started_at: float
    phase_ends_at: float
    phase_duration: float
    remaining_seconds: float
    question_index: int
    total_questions: int
    pool_question_number: int = 0
    pool_size: int = 0
    question: PublicQuestion
    answer_breakdown: list[AnswerBucket] = Field(default_factory=list)
    players: list[PublicPlayer] = Field(default_factory=list)
    locked_in_count: int = 0
    connected_player_count: int = 0
    settings: AttractSettings
    custom_config: CustomGameConfig | None = None
    categories: list[CategorySummary] = Field(default_factory=list)
    scoreboard: list[ScoreboardEntry] = Field(default_factory=list)
    last_custom_summary: CustomGameSummary | None = None
