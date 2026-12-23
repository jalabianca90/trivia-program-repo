# Persistent Trivia Program

A Jackbox-style, containerized continuous trivia web application with a server-clock-synced **Attract Mode** that doubles as an ambient wall clock, instant QR-code room joining on phones, customizable game rounds, and a live host control panel.

Built with **Python (FastAPI)**, **WebSockets**, and **vanilla HTML/CSS/JS** (no frontend build step), designed for local Docker execution and straightforward deployment to **Google Cloud Run**.

---

## Features

- **Calm Home / Lobby Hub (`/home`):** Timer-free **Trivia Night** hub with a soothing ambient backdrop (respecting Reduced Motion), active on-device profile & stats snapshot, quick links into Full Stats & Manage Profiles, live non-pressured lobby status, and an overview of how the app works.
- **Clock-Synced Spectator Display (`/`):** Strictly locked to server epoch time (`60s` cycle) with a 45s question phase, 15s reveal phase, first-class ambient wall clock (`HH:MM`), segmented 60fps progress bar, live speed-bonus & pool counter (`Q#/200`), persistent Spectator CTA banner, and zero-drift late joining.
- **Mobile-First Player Controller (`/play`):** Low-friction **Quick Start** (last-used profile or auto-generated guest name), **Spectate** mode, thumb-friendly `A / B / C / D` answer buttons with inline points badges, **Hidden Answers** private reveals + previously-answered repeat lock & `Prev ✓/+pts` sidebar badges, **Players** modal (live player list + QR code), and a **Unified Slide-Over Menu Drawer** shared across `/`, `/home`, `/play`, and `/admin`.
- **Host Control Panel (`/admin`):** Live session controls (skip question, force Attract Mode, kick/clear players), display settings (12h/24h clock, themes: *Midnight*, *Amber Studio*, *High Contrast*, **Hidden answers**, **Reveal on answer**, answer changes, reveal toggles), category toggles, question CRUD, and bulk JSON/CSV pack import. Protected by optional `ADMIN_PIN`.
- **Dynamic QR Code (`/api/qr`):** Generates PNG or SVG (`?format=svg`) QR codes pointing to `/play`, auto-detecting local LAN IPv4 addresses or respecting `PUBLIC_BASE_URL` / proxy headers (`X-Forwarded-Proto` / `X-Forwarded-Host`).

---

## Routes & API Endpoints

| Route | Description |
| :--- | :--- |
| `/` | Spectator Display (ambient wall clock + live trivia + Players & QR rail) |
| `/home` | Calm **Trivia Night** Home Hub (timer-free profile, stats & how-it-works guide) |
| `/play` | Mobile-First Player Controller (Quick Join + Custom Game) |
| `/admin` | Host Control Panel (optional `ADMIN_PIN` protection) |
| `/ws` | Single WebSocket endpoint broadcasting `state_update`, `player_joined`, `answer_submitted`, `phase_change` |
| `/api/qr` | Dynamic QR code (`image/png` default, or `?format=svg`) |
| `/api/join-info` | Returns resolved `join_url` and `qr_url` |
| `/api/state` | Current public `StateSnapshot` JSON |
| `/health` | Health check returning `{"status": "ok"}` |

---

## Quick Start (Docker Compose)

1. *(Optional)* Create a local `.env` from the template:
   ```bash
   cp .env.example .env
   ```
2. Build and start the container:
   ```bash
   docker compose up -d --build
   ```
3. Open the views in your browser:
   - **Main Display:** `http://localhost:8080/`
   - **Home Hub:** `http://localhost:8080/home`
   - **Player Controller:** `http://localhost:8080/play`
   - **Admin Panel:** `http://localhost:8080/admin`
4. Stop the container:
   ```bash
   docker compose down
   ```

---

## Configuration (Environment Variables)

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `PORT` | `8080` | Listening port (automatically injected by Google Cloud Run) |
| `PUBLIC_BASE_URL` | *(empty)* | Base URL encoded into QR codes (e.g. `http://192.168.1.42:8080` for LAN phone testing; leave empty on Cloud Run to auto-detect) |
| `ADMIN_PIN` | *(empty)* | Optional PIN required via `X-Admin-Pin` header (and `/admin` unlock modal) for host actions |

### LAN Phone Testing
To scan the QR code from a phone on the same Wi-Fi network:
1. Find your computer's local LAN IP (e.g., `192.168.1.42`).
2. Set `PUBLIC_BASE_URL=http://192.168.1.42:8080` in `.env`.
3. Restart with `docker compose up -d`.
4. Ensure your firewall allows inbound TCP traffic on port `8080`.

---

## Project Structure

```text
Trivia-Program/
├── app/
│   ├── __init__.py
│   ├── main.py              # FastAPI app, HTTP routes, WebSocket endpoint, admin APIs
│   ├── state.py             # GameEngine, Attract Mode clock sync, QuestionRepository
│   ├── models.py            # Pydantic v2 schemas
│   └── static/
│       ├── display.html     # Main TV display (/)
│       ├── home.html        # Calm Trivia Night home & profile hub (/home)
│       ├── play.html        # Mobile controller (/play)
│       ├── admin.html       # Host control panel (/admin)
│       ├── styles.css       # Dark-mode high-contrast themes & responsive layouts
│       └── app.js           # Dynamic ws/wss client, clock sync, view controllers
├── data/
│   └── questions.json       # Seed question bank (200 questions across 10 categories)
├── tests/
│   └── verify_e2e.py        # Automated HTTP & WebSocket E2E test suite
├── Dockerfile               # Production python:3.12-slim container (--workers 1)
├── docker-compose.yml       # Local development stack
├── requirements.txt
├── .env.example
├── README.md
├── PLAN.md                  # Roadmap, milestones, and architecture decisions
├── CHANGELOG.md             # Chronological change log
└── BUGLOG.md                # Bug tracker and report template
```

---

## End-to-End Verification

With the container running (`docker compose up -d`), run the E2E suite inside the container:

```bash
docker exec -i trivia-program python - < tests/verify_e2e.py
```

---

## Google Cloud Run Deployment Readiness

- Respects `$PORT` and binds `0.0.0.0`.
- Runs single worker (`--workers 1`) to keep in-memory WebSocket state consistent across all clients.
- Enables `--proxy-headers --forwarded-allow-ips='*'` so Cloud Run's TLS termination correctly resolves `https://` join URLs and `wss://` WebSocket connections.
- Ready for Git-based continuous deployment via Cloud Build triggers connected to the `main` branch. See [PLAN.md](PLAN.md) for the Milestone 3 checklist.
