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

### Milestone 3: GitHub & Google Cloud Run Continuous Deployment — **Completed (2026-12-20)**
- [x] Initialize Git repository on `main` and push initial prototype to `https://github.com/jalabianca90/trivia-program-repo`.
- [x] Add `README.md`, `CHANGELOG.md`, `BUGLOG.md`, and `PLAN.md`.
- [x] Connect GitHub repository to **Google Cloud Run** (Cloud Build trigger on push to `main`).
- [x] Configure Cloud Run service settings (`--max-instances=1`, extended request timeout, `ADMIN_PIN`, auto-detected `https://...run.app` join URL).
- [x] Smoke-test live deployment (`https://trivia-program-782176357235.us-central1.run.app/`): `/health`, `/`, `/play`, `/admin` PIN protection, `/api/qr`, Attract Mode clock sync, and `wss://` WebSockets all verified.

---

## Milestone 4: v0.2 Feature & UX Upgrade Roadmap — **Completed (2026-12-20)**

> Source: Section 9 of *Persistent Trivia Program - Spec & Architecture*.

### Step 1 — Guest Player Visibility Check *(Completed — Non-Repro + Regression Test)*
- [x] Could not reproduce missing auto-generated guest players in `/admin`; added an explicit regression test in `tests/verify_e2e.py` verifying guest visibility and live stats in `/api/state`.

### Step 2 — On-Device Player Profiles (`localStorage`)
- [x] Replaced single `trivia_player_id` / `trivia_player_name` keys in `app/static/app.js` with versioned profile store (`trivia_profiles_v1` + `trivia_active_profile_id`), including automatic one-time migration from legacy keys.
- [x] Default `/play` to the **most recently used** profile.
- [x] Added **Switch Player** and **Add New Player** controls inside the Game Menu (usable both pre-join and live in-game, disconnecting the previous profile cleanly on socket switch).

### Step 3 — Streamlined Join Flow & In-Game Navigation (`/play`)
- [x] Kept `/api/qr` pointing directly to the active on-screen game.
- [x] Simplified the Join screen to **Quick Start** (joins with last-used profile or auto-generates & saves a guest) and **Spectate** (local-only unranked play; never registers as an active player or blocks Early Reveal).
- [x] Moved **My Stats**, **Switch / Add Profile**, **New Room / Custom Game**, **Spectate toggle**, and **Leave Room** into a clean In-Game Menu modal.
- [x] Added a **`+Player` button** in `/play` opening a QR code modal with join URL and **Copy Join Link**.

### Step 4 — Unified Right-Hand Rail on Main Display (`/`)
- [x] Added unified right-hand column (`#display-rail`) on `/` with the **prominent QR code card on top** and the **active Players sidebar below** (score + locked-in checkmark badge + offline dim state).
- [x] Added `show_player_sidebar` toggle in `/admin` (collapses rail cleanly when both QR and sidebar are off).

### Step 5 — Expanded Scoring & Short-Term Persistent Stats
- [x] Extended `Player`, `PublicPlayer`, and `ScoreboardEntry` with `correct_count`, `answered_count`, `unanswered_count` (missed while connected), `unanswered_offline_count` (missed while disconnected), `time_bonus`, `total_score`, plus `last_points_earned` / `last_time_bonus`.
- [x] Mirrored Attract Mode stats to on-device `localStorage` profiles and hydrated them on rejoin (`PlayerStatsSeed`); snapshotted and restored Attract Mode stats across Custom Game rounds.
- [x] Exposed expanded stats in `/play` Game Menu and `/admin` player list.
- [x] *Note:* Will revisit server-side persistence (Firestore vs. GCS) after live playtesting the short-term `localStorage` mirror.

### Deferred to v0.3
- Waiting rooms with mandatory "Ready Up" gates and multi-player collaborative pre-game customization screens.
- Evaluate whether `unanswered_offline_count` should stay tracked separately or be hidden/removed after playtesting.

---

## Milestone 5: Unified Menu, Previous Game Summary & Multi-Device Responsiveness (`v0.3.0`) — **Completed (2026-12-20)**

> Source: Section 10 of *Persistent Trivia Program - Spec & Architecture*.

- [x] **Unified Slide-Over Menu Drawer (`app/static/app.js`, `styles.css`):** Shared drawer mounted across `/`, `/play`, and `/admin` with backdrop/Escape dismissal and `>= 44px` mobile touch targets.
- [x] **Player Section:** Active name, **Rolling Score** (all-time persistent), **Daily Score** (local midnight reset, guarded per `round_id`), full stats + **Accuracy %**, and profile **Switch / Add / 2-tap Delete** (with safe fallback to next most recent profile or guest).
- [x] **Main Game & Custom Lobby Sections:** Custom Lobby overrides Main Game and automatically resumes Attract Mode afterward; `Active` badges reflect live state. When no custom game is active, Custom Lobby's 3rd slot swaps **Spectate** for **Previous Game Summary** (`#custom-summary-modal`).
- [x] **Previous Custom Game Summary (`app/models.py`, `app/state.py`):** Added `CustomGameSummary` / `last_custom_summary` capturing options (question count, timers, Early Reveal, categories, completion time) and final ranked scoreboard; cached locally as fallback in `localStorage`.
- [x] **Settings & Views/Admin:** Per-device Theme override (`Match Host` / `Midnight` / `Amber Studio` / `High Contrast`), Reduced Motion toggle, `"Sound & Haptics — Coming soon"` placeholder, and direct links to `/` and `/admin`.
- [x] **Multi-Device Responsiveness:** Tuned CSS scaling across mobile (`<= 480px`, `safe-area-inset-bottom`), tablet (`768px–1024px`), shorter laptop viewports (`max-height: 820px`), and TV/4K/ultrawide (`>= 1920px`).
- [x] Verified end-to-end in Docker via `tests/verify_e2e.py`.

---

## Milestone 6: Unified Display/Spectate/Play Layout & Accordion Menu (`v0.4.0`–`v0.4.5`) — **Completed (2026-12-20)**
- [x] Move `☰ Menu` to the top-left corner of `/`, `/play`, and `/admin`.
- [x] Single-open menu accordion with button-style open/closed section summaries.
- [x] Show Join/Entry screen (with name input) instead of silently auto-generating a guest when clicking **Join** without an active profile.
- [x] Unify Main Display (`/`), Spectator, and Play (`/play`) into one shared interactive layout with distinct visual cues per surface (prominent player name, score, and stats on Play; selectable answers across all views).
- [x] Equal-height 50/50 right sidebar (QR + Players) collapsible on desktop (`#toggle-rail-btn`) and opening as a full-screen `<aside>` modal on mobile (triggered from header `Players` button).
- [x] Allow unselecting an answer when `allow_answer_changes` is enabled, remove question eyebrow clutter, and enforce exact/similar player name conflict safeguards.

---

## Milestone 7: Calm Home / Profile & Stats Hub (`v0.5.0`) — **Completed (2026-12-21)**
- [x] Add `/home` (`app/static/home.html`) with **Trivia Night** hero title, soothing ambient CSS orb animation (pausing cleanly under Reduced Motion), and zero countdown pressure.
- [x] Show live on-device profile & stats snapshot (Rolling Score, Daily Score, Accuracy, Correct/Answered, Time Bonus) with direct buttons into the **Full Stats** and **Manage Profiles** drawer submenus.
- [x] Include 4 "How Trivia Night Works" tidbit cards explaining clock sync, speed scoring, custom lobbies/summaries, and QR joining/spectating.
- [x] Wire one-tap **Trivia Night Home** entry into the top of the left slide-out Menu drawer on every page, with desktop push-out support and `Cache-Control: no-cache` headers.

---

## Milestone 8: Hidden Answers, Repeat History & Unified Spectator/Player Redesign (`v0.7.0`) — **Completed (2026-12-23)**
- [x] Add **Hidden Answers** mode (`hidden_answers`, default ON) keeping the shared Spectator state spoiler-free during reveal while sending private `question_reveal` payloads only to joined players who answered.
- [x] Add separate **Reveal on Answer** toggle (`reveal_on_answer`, default OFF) in `/admin` so players can still change/unselect answers until the timer expires unless instant reveal is turned on.
- [x] Persist per-question `answer_history` in on-device `localStorage` profiles and sync on join; lock previously answered Attract Mode repeats on the player's screen and display spoiler-free `Prev ✓ +pts` / `Prev ✗ 0` badges + pool progress (`#/N`) in the shared Players sidebar.
- [x] Establish `design/` mockup sandbox + `design/archive/` workflow and apply the approved unified Spectator & Player redesign (icon-only hamburger & unified top-right people button, mathematically centered desktop header & 2-row mobile header, segmented progress bar, Players-above-QR rail with live `WORTH 10 PTS +X SPEED BONUS` & `Q#/N` header, persistent centered Spectator banner, and `A`–`D` choice tags).
- [x] Update default Attract Mode timing to **45s question / 15s reveal** (60s cycle) across the full 200-question pool, and auto-detect LAN IPv4 for `/api/qr` when accessed via `localhost`.

---

## Backlog & Future Enhancements (v0.7+)

### 1. Admin Controls for Main Game (Attract Mode) Timing *(Next Up)*
- **High Priority Reminder:** Add live controls on `/admin` to adjust the Main Game (Attract Mode) question duration and reveal duration directly from the UI (currently defaulting to **45s question / 15s reveal** via `ATTRACT_QUESTION_SECONDS` / `ATTRACT_REVEAL_SECONDS`), while keeping all connected clients smoothly clock-synced.

### 2. Persistent Question & Settings Storage
Currently `QuestionRepository` persists edits to `data/questions.json`. On Cloud Run, container filesystem writes are ephemeral and reset on new revisions or cold starts.
- **Decision needed:** Choose between:
  - **Option A — Cloud Firestore:** Best for multi-admin real-time edits, rich querying, and future multi-room support.
  - **Option B — Google Cloud Storage (GCS) JSON bucket:** Simplest drop-in replacement for `data/questions.json` with minimal cost and zero schema migration.

### 3. Display UX & Ambient Polish
- **Audio & Ambient Polish:** Optional toggleable sound effects on `/` (subtle clock tick on final 5–10 seconds, lock-in chime, reveal fanfare) controlled from `/admin` or a mute button on the display, plus an optional fullscreen kiosk button.

### 4. Gameplay & Engagement Enhancements
- All-time / daily session leaderboard or streak badges in Attract Mode.
- Difficulty tiers (`Easy`, `Medium`, `Hard`) and AI/pack generator helper for `/admin`.
- Multi-room support (room codes like `ABCD`) if scaling beyond a single shared display instance.

---

## Maintenance Checklist (Per Release)
1. Run `tests/verify_e2e.py` against the local Docker container before pushing to `main`.
2. Update `CHANGELOG.md` with any added, changed, or fixed behavior (and move resolved items in `BUGLOG.md` to *Fixed Bugs*).
3. Update milestone checkboxes and open decisions in `PLAN.md`.
4. Keep `README.md` environment variables and routes in sync with `app/main.py`.
