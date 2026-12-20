# Persistent Trivia Program — Living Plan & Roadmap

This document tracks project milestones, verification status, open architectural decisions, and upcoming tasks. Keep it updated as features ship and decisions are finalized.

---

## Milestone Tracker

### Milestone 1: Local Docker Prototype — **Completed (2026-12-20)**
- [x] Scaffold FastAPI project structure (`app/`, `data/`, `tests/`, Docker files).
- [x] Implement clock-synced Attract Mode (`:00`–`:49` question, `:50`–`:59` reveal) with late-join sync.
- [x] Seed `data/questions.json` with 28 questions across 4 categories.
- [x] Build dark-mode high-contrast views: `/` (TV Display), `/play` (Mobile Controller), `/admin` (Control Panel).
- [x] Verify container build, `/health`, WebSocket broadcasts, Admin CRUD/import, and `ADMIN_PIN` in Docker.

### Milestone 2: Custom Game Mode & LAN Mobile Testing — **Completed (2026-12-20)**
- [x] Implement Custom Game configurator in `/play` (timers, question count, category filters, Early Reveal).
- [x] Implement automatic return to clock-synced Attract Mode at the next `:00` after final scoreboard (plus idle timeout).
- [x] Implement dynamic `/api/qr` (PNG/SVG) and `/api/join-info` supporting `PUBLIC_BASE_URL` and proxy headers.
- [x] Verify Custom Game + Early Reveal + Scoreboard end-to-end inside Docker.
- [x] Perform physical LAN phone scan test using `PUBLIC_BASE_URL=http://<lan-ip>:8080` and confirm mobile UX on physical device.

### Milestone 3: GitHub & Google Cloud Run Continuous Deployment — **Next Up**
- [x] Initialize Git repository on `main` and push initial prototype to `https://github.com/jalabianca90/trivia-program-repo`.
- [x] Add `README.md`, `CHANGELOG.md`, `BUGLOG.md`, and `PLAN.md`.
- [ ] Connect GitHub repository to **Google Cloud Run** (Cloud Build trigger on push to `main`).
- [ ] Configure Cloud Run service settings:
  - **Concurrency / Instances:** Set `--max-instances=1` (and optionally `--min-instances=1` if ambient clock should stay warm) while state is in-memory so all WebSocket clients share a single room instance.
  - **Session / Timeout:** Increase request timeout (e.g. `3600s`) so long-lived WebSocket connections stay open cleanly.
  - **Env Vars:** Set `ADMIN_PIN` (via Secret Manager or env var); leave `PUBLIC_BASE_URL` empty (auto-detect) or set to the `https://...run.app` service URL.
- [ ] Smoke-test live `https://...run.app` deployment (`wss://` WebSockets, QR code scan on cellular/Wi-Fi, `/admin` PIN gate).

---

## Backlog & Future Enhancements (Post-Milestone 3)

### 1. Persistent Question & Settings Storage
Currently `QuestionRepository` persists edits to `data/questions.json`. On Cloud Run, container filesystem writes are ephemeral and reset on new revisions or cold starts.
- **Decision needed:** Choose between:
  - **Option A — Cloud Firestore:** Best for multi-admin real-time edits, rich querying, and future multi-room support.
  - **Option B — Google Cloud Storage (GCS) JSON bucket:** Simplest drop-in replacement for `data/questions.json` with minimal cost and zero schema migration.

### 2. Display UX, Layout & Attract Mode Polish
- **Configurable Attract Mode Timing:** Add `/admin` controls to customize question and reveal durations for the continuous Attract Mode loop (e.g., 45s/15s, 50s/10s, or shorter clock-aligned cycles).
- **Main Display (`/`) Layout & QR Prominence:** Refine the TV display layout to make the QR code larger and more prominent onscreen for effortless across-the-room scanning, as part of a broader visual/layout iteration phase.
- **Audio & Ambient Polish:** Optional toggleable sound effects on `/` (subtle clock tick on final 5–10 seconds, lock-in chime, reveal fanfare) controlled from `/admin` or a mute button on the display, plus an optional fullscreen kiosk button.

### 3. Gameplay & Engagement Enhancements
- All-time / daily session leaderboard or streak badges in Attract Mode.
- Difficulty tiers (`Easy`, `Medium`, `Hard`) and AI/pack generator helper for `/admin`.
- Multi-room support (room codes like `ABCD`) if scaling beyond a single shared display instance.

---

## Maintenance Checklist (Per Release)
1. Run `tests/verify_e2e.py` against the local Docker container before pushing to `main`.
2. Update `CHANGELOG.md` with any added, changed, or fixed behavior (and move resolved items in `BUGLOG.md` to *Fixed Bugs*).
3. Update milestone checkboxes and open decisions in `PLAN.md`.
4. Keep `README.md` environment variables and routes in sync with `app/main.py`.
