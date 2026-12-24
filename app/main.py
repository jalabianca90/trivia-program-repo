"""FastAPI application for the Persistent/Continuous Trivia Program."""

from __future__ import annotations

import asyncio
import io
import logging
import os
import secrets
import socket
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import AsyncIterator

import qrcode
import qrcode.image.svg
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request, WebSocket, WebSocketDisconnect, status
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError

from app.models import (
    AttractSettings,
    BulkImportRequest,
    CategoryToggleRequest,
    CustomGameConfig,
    PlayerStatsSeed,
    QuestionCreate,
    QuestionUpdate,
    ThemeConfig,
)
from app.state import GameEngine, NameConflictError

load_dotenv()

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

STATIC_DIR = Path(__file__).resolve().parent / "static"

engine = GameEngine()


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    tick_task = asyncio.create_task(engine.run_loop())
    try:
        yield
    finally:
        engine.stop()
        tick_task.cancel()
        try:
            await tick_task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="Persistent Trivia Program",
    version="0.1.0",
    lifespan=lifespan,
)

app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

DESIGN_DIR = Path(__file__).resolve().parent.parent / "design"
if DESIGN_DIR.is_dir():
    app.mount("/design", StaticFiles(directory=str(DESIGN_DIR), html=True), name="design")


@app.middleware("http")
async def add_cache_revalidation_headers(request: Request, call_next):
    response = await call_next(request)
    path = request.url.path
    if path.startswith("/static/") or path.startswith("/design/") or path in ("/", "/home", "/play", "/admin"):
        response.headers.setdefault("Cache-Control", "no-cache")
    return response


# ------------------------------------------------------------------
# Helpers & auth
# ------------------------------------------------------------------

def _get_admin_pin() -> str:
    return os.getenv("ADMIN_PIN", "").strip()


def verify_admin_pin(x_admin_pin: str | None = Header(default=None, alias="X-Admin-Pin")) -> None:
    required_pin = _get_admin_pin()
    if not required_pin:
        return
    provided = (x_admin_pin or "").strip()
    if not secrets.compare_digest(provided, required_pin):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing admin PIN.",
        )


def _detect_lan_ip() -> str | None:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            ip = s.getsockname()[0]
            if ip and not ip.startswith("127."):
                return ip
    except OSError:
        pass
    return None


def resolve_join_url(request: Request) -> str:
    public_base = os.getenv("PUBLIC_BASE_URL", "").strip().rstrip("/")
    if public_base:
        return f"{public_base}/play"
    forwarded_proto = request.headers.get("x-forwarded-proto", "").split(",")[0].strip()
    forwarded_host = request.headers.get("x-forwarded-host", "").split(",")[0].strip()
    if forwarded_host:
        proto = forwarded_proto or request.url.scheme
        return f"{proto}://{forwarded_host}/play"
    host = request.url.hostname or ""
    if host in ("localhost", "127.0.0.1"):
        lan_ip = _detect_lan_ip()
        if lan_ip:
            port = request.url.port or int(os.getenv("PORT", "8080") or 8080)
            return f"{request.url.scheme}://{lan_ip}:{port}/play"
    return f"{str(request.base_url).rstrip('/')}/play"


# ------------------------------------------------------------------
# Page & utility routes
# ------------------------------------------------------------------

@app.get("/", include_in_schema=False)
async def display_page() -> FileResponse:
    return FileResponse(STATIC_DIR / "display.html")


@app.get("/home", include_in_schema=False)
async def home_page() -> FileResponse:
    return FileResponse(STATIC_DIR / "home.html")


@app.get("/play", include_in_schema=False)
async def play_page() -> FileResponse:
    return FileResponse(STATIC_DIR / "play.html")


@app.get("/admin", include_in_schema=False)
async def admin_page() -> FileResponse:
    return FileResponse(STATIC_DIR / "admin.html")


@app.get("/health")
async def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/state")
async def get_state() -> JSONResponse:
    return JSONResponse(engine.build_snapshot().model_dump())


@app.get("/api/join-info")
async def get_join_info(request: Request) -> dict[str, str]:
    return {
        "join_url": resolve_join_url(request),
        "qr_url": "/api/qr",
    }


@app.get("/api/qr")
async def get_qr_code(
    request: Request,
    fmt: str = Query(default="png", alias="format", pattern="^(png|svg)$"),
) -> Response:
    join_url = resolve_join_url(request)
    if fmt == "svg":
        factory = qrcode.image.svg.SvgPathImage
        qr = qrcode.QRCode(
            version=None,
            error_correction=qrcode.constants.ERROR_CORRECT_M,
            box_size=10,
            border=2,
            image_factory=factory,
        )
        qr.add_data(join_url)
        qr.make(fit=True)
        img = qr.make_image()
        buf = io.BytesIO()
        img.save(buf)
        return Response(
            content=buf.getvalue(),
            media_type="image/svg+xml",
            headers={"Cache-Control": "no-store"},
        )

    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=10,
        border=2,
    )
    qr.add_data(join_url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#0b1020", back_color="#ffffff")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return Response(
        content=buf.getvalue(),
        media_type="image/png",
        headers={"Cache-Control": "no-store"},
    )


# ------------------------------------------------------------------
# WebSocket endpoint
# ------------------------------------------------------------------

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket) -> None:
    await websocket.accept()
    role = websocket.query_params.get("role", "display")
    player_id: str | None = websocket.query_params.get("player_id") or None
    engine.manager.add(websocket, role=role, player_id=player_id)

    try:
        # Immediately sync late-joining clients with exact server clock & state
        await engine.manager.send_to(
            websocket,
            {
                "type": "state_update",
                "state": engine.build_snapshot().model_dump(),
            },
        )

        while True:
            message = await websocket.receive_json()
            if not isinstance(message, dict):
                continue
            msg_type = str(message.get("type", "")).strip()

            if msg_type == "ping":
                await engine.manager.send_to(
                    websocket,
                    {"type": "pong", "server_time": time.time()},
                )
            elif msg_type == "join":
                name = message.get("name")
                requested_id = message["player_id"] if "player_id" in message else player_id
                allow_similar = bool(message.get("allow_similar", False))
                stats_seed: PlayerStatsSeed | None = None
                raw_stats = message.get("stats")
                if isinstance(raw_stats, dict):
                    try:
                        stats_seed = PlayerStatsSeed.model_validate(raw_stats)
                    except ValidationError:
                        stats_seed = None
                prev_player_id = player_id
                try:
                    player = await engine.join_player(
                        name=name,
                        player_id=requested_id,
                        ws=websocket,
                        stats_seed=stats_seed,
                        allow_similar=allow_similar,
                    )
                except NameConflictError as exc:
                    await engine.manager.send_to(
                        websocket,
                        {
                            "type": "error",
                            "code": exc.code,
                            "message": exc.message,
                            "existing_player": exc.existing_player,
                            "attempted_name": (name or "").strip()[:24],
                        },
                    )
                    continue
                player_id = player.id
                if prev_player_id and prev_player_id != player_id:
                    await engine.mark_player_disconnected(prev_player_id)
                await engine.manager.send_to(
                    websocket,
                    {
                        "type": "joined",
                        "player": {
                            "id": player.id,
                            "name": player.name,
                            "score": player.score,
                            "total_score": player.total_score,
                            "correct_count": player.correct_count,
                            "answered_count": player.answered_count,
                            "unanswered_count": player.unanswered_count,
                            "unanswered_offline_count": player.unanswered_offline_count,
                            "time_bonus": player.time_bonus,
                            "streak": player.streak,
                            "answer_history": {
                                qid: rec.model_dump()
                                for qid, rec in player.answer_history.items()
                            },
                        },
                        "state": engine.build_snapshot().model_dump(),
                    },
                )
                initial_reveal = await engine.get_player_reveal(player.id)
                if initial_reveal is not None:
                    await engine.manager.send_to(websocket, initial_reveal)
            elif msg_type == "submit_answer":
                if not player_id:
                    await engine.manager.send_to(
                        websocket,
                        {"type": "error", "message": "Please join the game first."},
                    )
                    continue
                try:
                    choice_index = int(message.get("choice_index"))
                except (TypeError, ValueError):
                    await engine.manager.send_to(
                        websocket,
                        {"type": "error", "message": "Invalid choice index."},
                    )
                    continue
                result = await engine.submit_answer(player_id, choice_index)
                if not result.get("ok"):
                    await engine.manager.send_to(
                        websocket,
                        {
                            "type": "error",
                            "code": result.get("code"),
                            "message": result.get("error", "Answer rejected."),
                        },
                    )
                    if result.get("code") == "already_answered":
                        prev_reveal = await engine.get_player_reveal(player_id)
                        if prev_reveal is not None:
                            await engine.manager.send_to(websocket, prev_reveal)
                else:
                    await engine.manager.send_to(
                        websocket,
                        {"type": "answer_ack", **result},
                    )
            elif msg_type == "start_custom_game":
                raw_cfg = message.get("config") or {}
                try:
                    cfg = CustomGameConfig.model_validate(raw_cfg)
                except ValidationError as exc:
                    await engine.manager.send_to(
                        websocket,
                        {"type": "error", "message": f"Invalid game config: {exc.errors()[0]['msg']}"},
                    )
                    continue
                result = await engine.start_custom_game(cfg)
                if not result.get("ok"):
                    await engine.manager.send_to(
                        websocket,
                        {"type": "error", "message": result.get("error", "Could not start custom game.")},
                    )
            elif msg_type == "leave":
                if player_id:
                    leaving_id = player_id
                    player_id = None
                    await engine.leave_player(leaving_id)
    except WebSocketDisconnect:
        pass
    except Exception:
        logger.debug("WebSocket closed with error", exc_info=True)
    finally:
        info = engine.manager.remove(websocket)
        bound_id = info.player_id if info else player_id
        if bound_id:
            await engine.mark_player_disconnected(bound_id)


# ------------------------------------------------------------------
# Admin REST APIs
# ------------------------------------------------------------------

@app.get("/api/admin/auth-status")
async def admin_auth_status() -> dict[str, bool]:
    return {"pin_required": bool(_get_admin_pin())}


@app.post("/api/admin/verify-pin", dependencies=[Depends(verify_admin_pin)])
async def admin_verify_pin() -> dict[str, bool]:
    return {"ok": True}


@app.get("/api/admin/questions", dependencies=[Depends(verify_admin_pin)])
async def admin_list_questions() -> dict[str, object]:
    questions = [q.model_dump() for q in engine.repo.list_all()]
    categories = [c.model_dump() for c in engine.repo.get_category_summaries(engine.settings.disabled_categories)]
    return {"questions": questions, "categories": categories}


@app.post("/api/admin/questions", status_code=status.HTTP_201_CREATED, dependencies=[Depends(verify_admin_pin)])
async def admin_create_question(payload: QuestionCreate) -> dict[str, object]:
    try:
        question = engine.repo.create(payload)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    await engine.broadcast_state()
    return question.model_dump()


@app.put("/api/admin/questions/{question_id}", dependencies=[Depends(verify_admin_pin)])
async def admin_update_question(question_id: str, payload: QuestionUpdate) -> dict[str, object]:
    try:
        question = engine.repo.update(question_id, payload)
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    await engine.broadcast_state()
    return question.model_dump()


@app.delete("/api/admin/questions/{question_id}", dependencies=[Depends(verify_admin_pin)])
async def admin_delete_question(question_id: str) -> dict[str, bool]:
    try:
        engine.repo.delete(question_id)
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    await engine.broadcast_state()
    return {"ok": True}


@app.post("/api/admin/categories/toggle", dependencies=[Depends(verify_admin_pin)])
async def admin_toggle_category(payload: CategoryToggleRequest) -> dict[str, object]:
    categories = await engine.toggle_category(payload.category, payload.enabled)
    return {"categories": [c.model_dump() for c in categories]}


@app.post("/api/admin/questions/import", dependencies=[Depends(verify_admin_pin)])
async def admin_import_questions(payload: BulkImportRequest) -> dict[str, object]:
    try:
        if payload.format == "json":
            added, errors = engine.repo.import_json(payload.content)
        else:
            added, errors = engine.repo.import_csv(payload.content)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    await engine.broadcast_state()
    return {"added": added, "errors": errors, "total": len(engine.repo.list_all())}


@app.get("/api/admin/settings", dependencies=[Depends(verify_admin_pin)])
async def admin_get_settings() -> dict[str, object]:
    return engine.settings.model_dump()


@app.put("/api/admin/settings", dependencies=[Depends(verify_admin_pin)])
async def admin_update_settings(payload: AttractSettings) -> dict[str, object]:
    updated = await engine.update_settings(payload)
    return updated.model_dump()


@app.get("/api/admin/theme", dependencies=[Depends(verify_admin_pin)])
async def admin_get_theme() -> dict[str, object]:
    return engine.settings.theme_config.model_dump()


@app.put("/api/admin/theme", dependencies=[Depends(verify_admin_pin)])
async def admin_update_theme(payload: ThemeConfig) -> dict[str, object]:
    updated = await engine.update_theme_config(payload)
    return updated.model_dump()


@app.post("/api/admin/session/skip", dependencies=[Depends(verify_admin_pin)])
async def admin_skip_question() -> dict[str, object]:
    snapshot = await engine.skip_question()
    return snapshot.model_dump()


@app.post("/api/admin/session/pool/reset", dependencies=[Depends(verify_admin_pin)])
async def admin_reset_question_pool() -> dict[str, object]:
    snapshot = await engine.reset_question_pool()
    return snapshot.model_dump()


@app.post("/api/admin/session/attract", dependencies=[Depends(verify_admin_pin)])
async def admin_force_attract() -> dict[str, object]:
    snapshot = await engine.force_attract_mode()
    return snapshot.model_dump()


@app.post("/api/admin/session/players/clear", dependencies=[Depends(verify_admin_pin)])
async def admin_clear_players() -> dict[str, object]:
    snapshot = await engine.clear_players()
    return snapshot.model_dump()


@app.post("/api/admin/session/players/{player_id}/reset-stats", dependencies=[Depends(verify_admin_pin)])
async def admin_reset_player_stats(player_id: str) -> dict[str, bool]:
    ok = await engine.reset_player_stats(player_id)
    if not ok:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Player not found.")
    return {"ok": True}


@app.delete("/api/admin/session/players/{player_id}", dependencies=[Depends(verify_admin_pin)])
async def admin_kick_player(player_id: str) -> dict[str, bool]:
    removed = await engine.kick_player(player_id)
    if not removed:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Player not found.")
    return {"ok": True}
