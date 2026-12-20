# Changelog

All notable changes to the **Persistent Trivia Program** are recorded here in reverse chronological order.

---

## [v0.1.2] — 2026-12-20
### Deployed
- **Milestone 3 Complete:** Deployed to Google Cloud Run (`https://trivia-program-782176357235.us-central1.run.app/`) with GitHub continuous deployment on `main`.
- Verified live HTTPS join URL auto-detection, `/api/qr` PNG generation, `wss://` WebSocket clock sync, and `/admin` `ADMIN_PIN` protection on the production Cloud Run service.

---

## [v0.1.1] — 2026-12-20
### Added
- Project documentation suite: `README.md`, `CHANGELOG.md`, `BUGLOG.md`, and `PLAN.md` to track milestones, bugs, operational notes, and architecture decisions heading into Milestone 3 (Cloud Run CD).
- `.gitignore` configured for Python, virtual environments, local `.env` files, and test caches.

### Changed
- Updated `.dockerignore` to exclude markdown planning/documentation files from Docker build contexts.
- Initialized Git repository on `main` and connected to `https://github.com/jalabianca90/trivia-program-repo.git`.
- Completed Milestone 2 physical LAN phone QR scan verification and added configurable Attract Mode timing and main display QR prominence to `PLAN.md`.

---

## [v0.1.0] — 2026-12-20
### Added
- **FastAPI Backend (`app/main.py`, `app/state.py`, `app/models.py`):**
  - Clock-synced **Attract Mode** locked to server epoch seconds (`:00`–`:49` question, `:50`–`:59` reveal) with zero-drift late joining and server-time offset sync.
  - **Quick Join** with custom nickname or auto-generated guest names and seamless `localStorage` reconnection.
  - **Custom Game Mode** with configurable question/reveal durations, question count, category filters, **Early Reveal** when all connected players lock in, final scoreboard, automatic return to Attract Mode at the next `:00`, and idle timeout safeguards.
  - **WebSocket Engine (`/ws`):** Single endpoint broadcasting `state_update`, `player_joined`, `answer_submitted`, and `phase_change` events.
  - **QR Code Generator (`/api/qr` & `/api/join-info`):** Supports PNG and SVG formats using `PUBLIC_BASE_URL` or proxy-aware auto-detection.
  - **Admin REST APIs (`/api/admin/*`):** Question CRUD, category toggles, JSON & CSV bulk import, display settings, session controls (skip, force attract, kick/clear players), and optional `ADMIN_PIN` enforcement.
- **Seed Question Bank (`data/questions.json`):**
  - 28 multiple-choice questions across 4 categories (*Science & Space*, *World History & Geography*, *Pop Culture & Entertainment*, *Tech & Innovation*) with fun facts.
- **Dark-Mode High-Contrast Frontend (`app/static/`):**
  - `/` (`display.html`): Ambient wall clock, shrinking progress bar, countdown timer, shape+letter answer tiles (`A ●`, `B ◆`, `C ▲`, `D ■`), reveal voter chips, fun fact banner, scoreboard, and QR dock.
  - `/play` (`play.html`): Mobile-first controller with Quick Join, Custom Game configurator, thumb-friendly buttons, and locked-in confirmation state.
  - `/admin` (`admin.html`): Host dashboard with PIN gate modal, live session controls, display settings, category toggles, and question manager/importer.
  - Three themes in `styles.css`: *Midnight*, *Amber Studio*, and *High Contrast*.
- **Containerization & Verification:**
  - Production `Dockerfile` (`python:3.12-slim`, non-root `appuser`, `$PORT` support, `--workers 1`, `/health` check) and `docker-compose.yml`.
  - Automated E2E verification script (`tests/verify_e2e.py`) verified against both local Uvicorn and live Docker containers (open mode on `PORT=8080`, `ADMIN_PIN=4321` on `PORT=9090`).
