# Changelog

All notable changes to the **Persistent Trivia Program** are recorded here in reverse chronological order.

---

## [v0.7.0] — 2026-12-23
### Added
- **Auto-Detected LAN IP for QR Joining (`app/main.py`):** When `PUBLIC_BASE_URL` is unset and the app is opened via `localhost` / `127.0.0.1`, `resolve_join_url()` now automatically detects the host's active LAN IPv4 address so phone QR scans survive router DHCP changes without manual `.env` edits.

### Changed
- **Default Attract Mode Timing (`45s` / `15s`):** Updated default Main Game (Attract Mode) cycle from `90s / 30s` (`120s`) to **`45s` question / `15s` reveal** (`60s` clock-synced cycle) across the full **200-question** pool (still overridable via `ATTRACT_QUESTION_SECONDS`, `ATTRACT_REVEAL_SECONDS`, `ATTRACT_POOL_LIMIT`). Added `/admin` Main Game timing controls as the top item in `PLAN.md`.
- Merged `feature/hidden-answers` into `main` for production Cloud Run deployment and bumped asset query strings to `?v=0.7.0` across all four HTML views.

---

## [v0.6.6 — `feature/hidden-answers`] — 2026-12-23
### Added
- **Question Pool & Per-Player Progress Tracking (`app/models.py`, `app/state.py`):**
  - Added `pool_size` and `pool_question_number` to `StateSnapshot`, plus `pool_answered_count` to `PublicPlayer` (counts how many questions in the active Attract Mode pool each player has answered, or match answers in Custom Mode).
- **Design Sandbox & Archive (`design/`, `app/main.py`, `.dockerignore`):**
  - Added `design/` sandbox folder (`design/README.md`, `design/archive/`) excluded from production Docker images and mounted at `/design` when present locally; archived the approved Spectator/Player mockup to `design/archive/v0.6.6-spectator-player-states.html`.

### Changed
- **Approved Unified Header & Icon Controls (`display.html`, `play.html`, `styles.css`, `app.js`):**
  - Replaced `☰ Menu` with a square icon-only hamburger button and unified `#toggle-rail-btn` into a single square **people icon** button pinned in the top-right corner on both desktop (`> 1024px`, toggles sidebar) and mobile (`<= 1024px`, opens full-screen Players modal); removed separate `#open-players-mobile-btn`.
  - Removed `#play-score-badge` and `#play-header-stats` from the Player header so only the player name sits centered.
  - Centered `.header-center` mathematically on desktop (`position: absolute; left: 50%; transform: translateX(-50%)`) with full-height clock & title; switched mobile (`<= 640px`) to a 2-row 4-track grid (`[Menu] [Title] [Players]` on Row 1, evenly spaced enlarged `[Clock]` & `[Countdown]` on Row 2).
- **Segmented Progress Bar & Swapped Player Sidebar:**
  - Added 3 crisp quartile divider ticks inside `.progress-track` during the question phase.
  - Swapped **Players** above the **QR code** on both desktop rail and mobile modal, and added a live uppercase top bar showing **`WORTH 10 PTS +X SPEED BONUS`** (or **`ROUND COMPLETE · NEXT Q IN Xs`**) alongside **`Q#/N`**.
  - Updated `.sidebar-player-row` to a mirror-image 2-column grid: left half `[Name] [Total Score]`, right half `[Prev/Lock Pill] [Pool Ratio]`.
- **Persistent Centered Spectator Banner & `"Next question in"` Overlay:**
  - Spectator mode now shows a persistent vertically-stacked & centered **Spectating** banner (stretching flush with the sidebar bottom on desktop) with an upgraded warm amber-gold **`Join Game →`** button and inline **Fun Fact** between heading and subheading in Classic mode.
  - In `hidden_answers` Spectator reveal, blurred choices display a clean inline **`Next question in <timer>`** heading.
  - Removed shape glyphs (`● ◆ ▲ ■`) from choice tags (`A`, `B`, `C`, `D`).
- Bumped asset query strings to `?v=0.6.6` across all four HTML views and updated `tests/verify_e2e.py`.

---

## [v0.6.5 — `feature/hidden-answers`] — 2026-12-22
### Changed
- **Simplified Answering & Reveal UX (`/` & `/play`):**
  - **Blur/modal overlay reserved strictly for Spectator + `hidden_answers` reveal:** While waiting for the timer after selecting an answer, active players simply see their pick in `.selected` state and the other 3 choices `.dimmed` (no modal, no blur).
  - **Inline points badge on selected choice card:** Added `.choice-points-pill` (`#choice-points-0..3`) inside `.display-choice-main` showing **`+15 pts (+5 spd)`** (green) or **`0 pts`** (red) right on the player's selected answer card during both first reveals and previously answered repeats (matching the sidebar's `prev-pill`).
  - **Unified result & Fun Fact card beneath the grid (desktop & mobile):** `#fun-fact-banner` now displays the result headline (including `Previously Answered · ...` on repeats) and Fun Fact directly beneath the unblurred color-coded answer grid on both desktop and mobile.
  - **Missed question in hidden mode:** Active players who do not answer simply see dimmed unblurred choices with an *"Answer Stayed Hidden"* note beneath.
  - **Classic mode (`hidden_answers=False`):** Spectators see the normal unblurred color-coded choices, voter chips, and fun fact beneath.
- Bumped asset query strings to `?v=0.6.5` across all four HTML views and updated `tests/verify_e2e.py`.

---

## [v0.6.4 — `feature/hidden-answers`] — 2026-12-22
### Added
- **Separate `reveal_on_answer` Admin Control (`app/models.py`, `app/state.py`, `app/static/admin.html`, `app/static/app.js`):**
  - Added `#setting-reveal-on-answer` (*"Reveal result to player upon answering"*, default **OFF**).
  - Regardless of whether **Hidden answers** is ON or OFF, players now wait until the question timer runs out to see their result (so they can keep changing or unselecting their answer while time remains). Turning **Reveal result to player upon answering** ON re-enables instant private reveal & lock-on-submit.
- Bumped asset query strings to `?v=0.6.4` across all four HTML views and updated `tests/verify_e2e.py` to test both deferred reveal (default) and instant `reveal_on_answer`.

---

## [v0.6.3 — `feature/hidden-answers`] — 2026-12-21
### Changed
- **Responsive Selection/Reveal Modal (`/` & `/play`):** On desktop (`>= 769px`), `#selection-banner` now sits cleanly beneath `.choices-grid` (in the fun-fact slot) while blurring and dimming the choices grid via `.choices-stage-wrap.has-modal .choices-grid` (`filter: blur(8px); opacity: 0.45; pointer-events: none;`). On mobile (`<= 768px`), it continues to appear as an overlay directly on top of the choices grid.
- Bumped asset query strings to `?v=0.6.3` across all four HTML views and updated `tests/verify_e2e.py`.

---

## [v0.6.2 — `feature/hidden-answers`] — 2026-12-21
### Changed
- **Full Choices-Grid Selection & Reveal Modal (`/` & `/play`):** Wrapped `#display-choices` and `#selection-banner` in `.choices-stage-wrap` and styled `#selection-banner` as a centered `.choice-modal-overlay` covering the entire choices grid, showing the result headline, answer letter + choice text, fun fact (or your pick if wrong), and contextual action buttons (`Join Game` on Spectator reveal, `Change Answer` when changeable in classic mode, `View Choices & Votes` on classic reveal). During active `question` phase on Spectator view, choices remain uncovered so spectators can read and tap along.
- **Minimal Header Without Meta Badges:** Removed `.meta-badges` from both `/` and `/play`.
- **Centered Header Title & Persistent Wall Clock:** Added **`Spectating`** centered between the wall clock and countdown box on the Spectator display (`#header-center-title`). On `/play`, the wall clock now stays visible in the header in the exact same position as the Spectator view, with the player identity strip (`name`, `score`, `stats`) centered in Playing mode (`Spectating` when spectating, `Join Trivia` on landing).
- Bumped asset query strings to `?v=0.6.2` across all four HTML views and updated `tests/verify_e2e.py`.

---

## [v0.6.1 — `feature/hidden-answers`] — 2026-12-21
### Changed
- **Removed Spectator Local Answer Reveals:** Removed the `local_reveal` WebSocket endpoint/handler (`app/main.py`, `app/state.py`, `app/static/app.js`) so spectators can no longer unlock answers by tapping an option in `hidden_answers` mode. Only joined players receive private `question_reveal` payloads after submitting an answer.
- **Unified Spectator Display (Removed "TV Display"):** Converted `/` ([display.html](app/static/display.html)) to use the **Spectator Display** surface (`data-surface="spectate"`, `Spectating · Unranked` badge + **Join Game** button in the header), renamed `Main Display` → `Spectator Display` in the unified Menu drawer, and updated `/home` CTAs and copy to reference **Spectator Display** / **Spectate Live**.
- **Clear Spectator Join & Reveal Messaging:** In `hidden_answers` mode, spectators always see an amber callout banner explaining that answers are revealed only to active players and inviting them to join — both during questions and during reveal, whether or not they tapped an unranked guess.
- Bumped asset query strings to `?v=0.6.1` across `/`, `/home`, `/play`, and `/admin` and updated `tests/verify_e2e.py` to assert `local_reveal` is blocked and `/` uses the Spectator surface.

---

## [v0.6.0 — `feature/hidden-answers`] — 2026-12-21
### Added
- **Hidden Answers Mode (`hidden_answers`, default ON on `feature/hidden-answers`):**
  - Added host toggle `#setting-hidden-answers` in `/admin` (*"Hidden answers (reveal only after answering)"*) so hosts can switch between hidden-answer mode and classic reveal.
  - When enabled, the shared `StateSnapshot` omits `question.correct_index`, `question.fun_fact`, `answer_breakdown`, and `public_player.current_answer` even during the `reveal` phase — keeping the shared screen spoiler-free.
  - Joined players receive a private WebSocket `question_reveal` message immediately upon answering (locking their choice for that round and awarding points via per-player `scored_round_id` so reveal-time scoring never double-counts). Players who do not answer keep the answer hidden.
  - Added `local_reveal` WebSocket message so tapping an option in **Spectate** or on the shared **Display (`/`)** reveals the answer privately on that single device (`unranked: true`) without affecting the shared state or other viewers.
- **Per-Question Answer History & Repeat Lock (`app/models.py`, `app/state.py`, `app/static/app.js`):**
  - Added `AnsweredQuestionRecord` / `answer_history` mirrored in on-device `localStorage` profiles and hydrated on join via `PlayerStatsSeed` (snapshotted and restored across Custom Games so Custom matches stay fresh).
  - When a previously answered Attract Mode question comes back up, the player's screen immediately locks and displays their previous choice, right/wrong result, points/speed bonus, and fun fact (`already_answered: true`), and the server rejects re-submissions (`code: "already_answered"`) without incrementing missed counts or resetting streaks.
  - Added spoiler-free `PreviousAnswerSummary` (`correct`, `points`, `time_bonus` — no `correct_index` or `choice_index`) on `PublicPlayer` so the shared **Players** sidebar and `/admin` player list display distinct **`Prev ✓ +15`** / **`Prev ✗ 0`** badges for players who already answered the current question.
- Bumped asset query strings to `?v=0.6.0` across `/`, `/home`, `/play`, and `/admin` and expanded `tests/verify_e2e.py` to test hidden reveals, repeat lock, `previous_answer` badges, and unranked `local_reveal`.

---

## [v0.5.0] — 2026-12-21
### Added
- **Calm Home / Profile & Stats Hub (`/home`, `app/static/home.html`):**
  - Added a timer-free **Trivia Night** landing & breathing-room screen (`/home`) so players can step away from the countdown clock while exploring the side menu, reviewing their profile stats, or learning how the app works.
  - **Soothing Ambient Animation:** Added pure-CSS slow-drifting aurora/orb backdrop (`.home-ambient-bg`) that automatically pauses when **Reduced Motion** (`[data-reduced-motion="true"]` or `prefers-reduced-motion: reduce`) is enabled.
  - **Active Profile & Stats Snapshot:** Displays the current on-device player name, saved profile count, Rolling Score, Daily Score, Accuracy %, Correct / Answered, and Time Bonus, with quick buttons to jump straight into the **Full Stats** and **Manage Profiles** drawer submenus (synced live on profile changes).
  - **How Trivia Night Works Tidbits:** Added a 4-card overview explaining the continuous 90s/30s Main Game clock sync, simple speed scoring (`10 pts + 5/3/1/0` bonus + changeable/unselectable answers), Custom Lobbies & Previous Game Summaries, and QR joining / Spectating.
  - **Calm Live Lobby Status:** Shows active game mode and online player count via WebSocket without displaying any countdown timer, plus direct CTAs for **Join Live Game** (or **Join Custom Game**), **Spectate**, **Create Custom Game**, and **TV Display**.
- **Top-Level Home Navigation in Unified Menu (`app/static/app.js`):** Added a one-tap **Trivia Night Home** entry at the top of the left slide-out Menu drawer on all pages, desktop push-out support for `.home-shell`, and `Cache-Control: no-cache` revalidation for `/home` in `app/main.py`.
- Bumped asset query strings to `?v=0.5.0` across `/`, `/home`, `/play`, and `/admin` and expanded `tests/verify_e2e.py` to verify `/home` (markers, `no-cache` header, and absence of countdown timer).

---

## [v0.4.5] — 2026-12-20
### Added
- **Player Name Conflict Safeguard (`app/state.py`, `app/main.py`, `app/static/app.js`):**
  - **Exact match:** Warns the user and **disallows** creating/joining with the exact same name as an existing player or on-device profile (`name_exact_match`).
  - **Similar match** *(differences in capitalization, punctuation, or spaces — e.g., `"Alice"` vs `"a.l i-c e!"`):* Warns the user in `#name-conflict-modal` and asks whether to **Use existing profile** or **Create anyway** (`allow_similar: true`).
  - Enforced on both the frontend (`/play` Join screen and Menu → Manage Profiles) and backend WebSocket `join` handler.
- Bumped asset query strings to `?v=0.4.5` and added exact/similar name safeguard assertions to `tests/verify_e2e.py`.

---

## [v0.4.4] — 2026-12-20
### Changed
- **Full-Screen Mobile Players `<aside>` (`/` & `/play`):** Converted `.players-modal-card` to a semantic `<aside role="dialog" aria-modal="true">` that fills the full mobile viewport (`100vw × 100dvh`, matching the mobile Menu modal) with equal-height (`flex: 1 1 0`) QR code and Active Players sections plus background scroll lock (`body.players-modal-open`).
- Bumped asset query strings to `?v=0.4.4`.

---

## [v0.4.3] — 2026-12-20
### Changed
- **Mobile `Players` Button Placement (`/` & `/play`):** Placed `#open-players-mobile-btn` (`Players`) right next to `☰ Menu` in the top-left `.header-top-controls` group on mobile/tablet (`<= 1024px`), while hiding the desktop chevron `#toggle-rail-btn` on mobile. Desktop layout remains unchanged (`☰ Menu` on the left, chevron rail toggle right of countdown).
- Bumped asset query strings to `?v=0.4.3`.

---

## [v0.4.2] — 2026-12-20
### Changed
- **Removed Question Eyebrow (`/` & `/play`):** Removed `.question-eyebrow` (`#question-progress-badge` / `#locked-in-badge`) from the question card for a cleaner, more distraction-free display. Guarded nullable references in `app/static/app.js` and bumped asset query strings to `?v=0.4.2`.

---

## [v0.4.1] — 2026-12-20
### Added
- **Unselect Answer Toggle (`app/state.py`, `app/static/app.js`):** When `allow_answer_changes` is enabled, tapping your already-selected answer clears/unselects it (across `/`, Spectate, and Play). Backend broadcasts `answer_submitted` with `unselected: true` and returns `choice_index: null` in `answer_ack`.

### Changed
- **Header Box Symmetry & Chevron Toggle (`/` & `/play`):** Moved `#toggle-rail-btn` to the right of `#countdown-box` as a crisp chevron button (`›` / `‹` on desktop, `Players` on mobile), and stretched `#open-menu-btn`, `#countdown-box`, and `#toggle-rail-btn` to share the exact same header height.
- **Full-Height QR Code Fill (`app/static/styles.css`):** Set `.qr-card img` to `width: 100%; height: 100%; object-fit: contain; background: transparent;` so the QR code fills the full available height allowed by `.qr-card`'s padding without letterboxing bars.
- Bumped asset query strings to `?v=0.4.1` and added unselect coverage to `tests/verify_e2e.py`.

---

## [v0.4.0] — 2026-12-20
### Added
- **Unified Display, Spectator & Play Layout (`/` & `/play`):** All three surfaces now share the exact same 3-equal-column layout (`display-shell`, `display-layout-grid`, `display-main`, `display-rail`) with distinct visual cues (`data-surface="display" | "play" | "spectate"`):
  - **Display (`/`):** Large wall clock + `TV DISPLAY` badge.
  - **Play (`/play`):** Prominent player name, score pill, live stats strip (`correct/answered right · +speed`), emerald surface highlight, and `PLAYING` badge.
  - **Spectate (`/play`):** Amber `SPECTATING · Unranked` badge, wall clock, and quick `Join Game` header button.
- **Selectable Answers on All Views:** Converted answer tiles to interactive `<button class="display-choice">` elements across `/`, Spectate, and Play (local-only unranked feedback on Display/Spectate; live scored submission on Play).
- **Collapsible Equal-Height Right Sidebar:** Split `.display-rail` into two equal-height (`1fr / 1fr`) cards on desktop with a **`Hide Sidebar` / `Show Sidebar`** toggle (`#toggle-rail-btn`). On mobile (`<= 1024px`), `#toggle-rail-btn` opens the **Players & QR modal** (`Players`).

### Changed
- **Top-Left `☰ Menu` Button Everywhere:** Placed `#open-menu-btn` in the top-left corner of `/`, `/play`, and `/admin`.
- **Single-Open Button Accordion Menu:** Only one menu section expands at a time (defaulting to *Player*), with tactile button-style `.drawer-section-summary` headers featuring distinct closed and open states.
- **Explicit Join Flow (No Silent Auto-Guest):** Clicking **Join** with no active profile now opens the QR Entry / Join Screen (with an inline nickname input and **Join Game** / **Spectate** buttons) instead of silently generating a guest name.
- Bumped asset query strings to `?v=0.4.0`.

---

## [v0.3.1] — 2026-12-20
### Changed
- **Left Push-Out Menu Drawer (Desktop):** Anchored the unified menu drawer to the **left** edge (`width: clamp(360px, 28vw, 460px)`), removed the desktop blur/dim backdrop overlay, and pushed/resized `.display-shell`, `.play-shell`, and `.admin-shell` smoothly when `body.menu-open` is active. Moved `☰ Menu` to the left side of the `/` footer.
- **Full-Page Menu Modal (Mobile):** On viewports `<= 768px`, the menu expands cleanly to a full-page (`100vw × 100dvh`) modal with background scroll lock.
- **Collapsible Sections & In-Drawer Submenus (`app/static/app.js`):** Converted menu sections into collapsible `<details>` accordions (*Player*, *Main Game*, *Custom Lobby* open; *Settings* and *Views & Admin* collapsed by default). Displayed Active Player, **Rolling Score**, and **Daily Score** as clean rows inside *Player*, and moved **Full Player Stats** and **Manage Profiles** into spacious in-drawer submenus with `← Back` navigation (and `Escape` stepping back before closing).
- Bumped asset query strings to `?v=0.3.1`.

---

## [v0.3.0] — 2026-12-20
### Added
- **Unified Slide-Over Menu Drawer (`/`, `/play`, `/admin`):** Replaced fragmented nav links/modals with one shared drawer matching Section 10 of the spec:
  - **Player:** Rolling Score, Daily Score (resets at local midnight), full stats + Accuracy %, and **Switch / Add / 2-tap Delete** profile management (auto-fallback when deleting active profile).
  - **Main Game & Custom Lobby:** State-aware `Join` / `Spectate` / `Create` actions with `Active` badges; Custom Lobby overrides Main Game and automatically resumes Attract Mode afterward.
  - **Previous Custom Game Summary (`CustomGameSummary`):** Backend (`app/models.py`, `app/state.py`) now captures `last_custom_summary` (question count, timers, Early Reveal, categories, completion time, ranked scoreboard) when a custom game finishes and retains it after returning to Attract Mode. In the menu, Custom Lobby's 3rd slot swaps **Spectate** for **Previous Game Summary** when no custom game is active (also cached in `localStorage`).
  - **Settings & Views/Admin:** Per-device theme override (`Match Host` / `Midnight` / `Amber Studio` / `High Contrast`), Reduced Motion toggle, `"Sound & Haptics — Coming soon"` placeholder, and direct links to `/` and `/admin`.
- **Multi-Device Responsiveness (`app/static/styles.css`):** Added safe-area insets and fluid scaling tuned for `390px` mobile, tablet, shorter laptop viewports (`max-height: 820px`), and TV/4K/ultrawide (`>= 1920px`).
- Bumped asset query strings to `?v=0.3.0` and expanded `tests/verify_e2e.py` to test full custom game completion → `last_custom_summary` retention across returning to Attract Mode.

---

## [v0.2.8] — 2026-12-20
### Added
- **QR Join Tooltip (`/` & `/play` Players modal):** Added a persistent `.sidebar-tooltip` footer beneath `.sidebar-player-list` (`"Scan the QR code above to join on your phone!"`) so players always see how to join even when the player list is populated.
- Updated empty-state copy to `"No players yet"` and bumped asset query strings to `?v=0.2.8`.

---

## [v0.2.7] — 2026-12-20
### Changed
- **QR Card & Player Sidebar Symmetry (`/`):** Removed `max-width: 220px` (and the mobile `max-width: 260px` override) from `.qr-card img` so it fills the padded card cleanly, and matched `.player-sidebar` padding to `.qr-card` (`clamp(20px, 3vw, 38px) clamp(24px, 3.6vw, 48px)`).
- Bumped asset query strings to `?v=0.2.7` across `/`, `/play`, and `/admin`.

---

## [v0.2.6] — 2026-12-20
### Added
- **Toggleable Answer Changes (`allow_answer_changes`):** Players can now change their selected answer during the question phase (updating their submission timestamp / time bonus). Added an `/admin` display settings toggle (`#setting-allow-answer-changes`) to enable or lock first answers. Default is enabled (`true`).
- Added E2E verification in `tests/verify_e2e.py` covering answer switching when enabled and rejection when disabled.

### Changed
- **Removed Mode Badges (`/` & `/play`):** Removed the redundant `#mode-badge` from `display.html` and `#play-mode-badge` from `play.html` for a cleaner header/status bar.
- Bumped asset query strings to `?v=0.2.6` across `/`, `/play`, and `/admin`.

---

## [v0.2.5] — 2026-12-20
### Changed
- **QR Card Refinement (`/`):** Removed the solid white `.qr-card` background, matched `.question-card`'s dark surface, border, and padding (`clamp(20px, 3vw, 38px) clamp(24px, 3.6vw, 48px)`), and sized the QR image down to a cleaner `max-width: 220px` (compact `padding: 16px` / `max-width: 240px` in `/play`'s Players modal).
- **Attract Mode Default Timing (`app/state.py`):** Changed default Attract Mode cycle from `50s` question / `10s` reveal (`60s`) to **`90s` question / `30s` reveal (`120s` clock-synced cycle)**. Updated initial countdown placeholders (`90` / `90s`) and bumped asset query strings to `?v=0.2.5`.
- **Expanded Question Bank (`data/questions.json`):** Expanded from 28 questions (4 categories) to **200 unique questions (10 categories × 20 questions each)** — added 13 questions to each of the 4 existing categories plus 6 new general knowledge categories (*Food & Drink*, *Sports & Games*, *Nature & Animals*, *Arts & Literature*, *Music & Audio*, *Mythology & Folklore*), with shuffled/balanced A–D answer positions.
- Updated `tests/verify_e2e.py` to assert the `120s`/`90s` clock-sync cycle, `90s` quartile speed-bonus math, and full 200-question/10-category integrity.

---

## [v0.2.4] — 2026-12-20
### Changed
- **Simplified Scoring (`app/state.py`):** Replaced `1000 + linear 0–500 + streak` scoring with **`10` pts** per correct answer plus a tiered time bonus (`compute_time_bonus()`):
  - First 25% of countdown (`0%–25%` elapsed): **`+5`** pts
  - Second 25% (`25%–50%` elapsed): **`+3`** pts
  - Third 25% (`50%–75%` elapsed): **`+1`** pt
  - Final 25% (`75%–100%` elapsed): **`+0`** pts
  - Removed streak bonus points completely (`total_score = 10 * correct_count + time_bonus`).
- **Clean Profile Reset (`app/static/app.js`):** Bumped `localStorage` keys to `trivia_profiles_v2` / `trivia_active_profile_id_v2` and cleared legacy v1/single-player keys so old thousand-point test profiles and scores are wiped cleanly.
- Bumped asset query strings to `?v=0.2.4` across `/`, `/play`, and `/admin`, and added tier-boundary assertions to `tests/verify_e2e.py`.

---

## [v0.2.3] — 2026-12-20
### Changed
- **Prominent Full-Bleed QR Card (`/`):** Removed `.qr-card-title` and `.qr-info-url` so the QR image fills `.qr-card` cleanly across the entire right-rail width.
- **Display Header (`/`):** Removed redundant `.player-stat` ("Players In") counter, aligned the wall clock left (with badges), and aligned the countdown timer box right.
- **Player Topbar & Modal (`/play`):** Replaced `"Persistent Trivia"` brand with the active player name (`#play-brand-name`), removed `.play-subbar`, renamed `+Player` to **`Players`**, and updated the modal to mirror the `/` right rail (prominent QR code on top + live active player list underneath + compact **Copy Join Link**).
- Extracted shared `renderActivePlayerList()` helper in `app/static/app.js` and bumped asset query strings to `?v=0.2.3`.

---

## [v0.2.2] — 2026-12-20
### Changed
- **Main Display Header & Rail Alignment (`/`):** Moved `.display-header` and `.progress-track` inside `.display-main` so the QR/Players rail extends flush to the top of the screen alongside the header.
- **Clock Positioning (`/`):** Moved the wall clock (`HH:MM`) to the right of the countdown timer inside `.timer-group` (with mode/phase/category badges aligned left).
- **Reversed Progress Bar (`/`):** Reversed `.progress-fill` (`transform-origin: right center` and `270deg` gradient) so the timer bar shrinks toward the countdown timer and clock.
- Bumped display asset query string to `?v=0.2.2`.

---

## [v0.2.1] — 2026-12-20
### Changed
- **Main Display 3-Equal-Column Layout (`/`):** Updated `.display-layout-grid` to `repeat(3, minmax(0, 1fr))` with `.display-main` spanning 2 columns (`grid-column: span 2`) and matching `18px` gaps, so both trivia answer columns and the QR/Players rail are equal width.
- **Top Alignment on `/`:** Changed `.display-main`, `.display-stage`, and `.display-layout-grid` alignment to top (`flex-start` / `align-items: start`) so the question card aligns cleanly with the top of the QR card while the rail fills remaining height.
- **Responsive QR Sizing:** Scaled `.qr-card img` cleanly inside the 1/3 rail column (`width: 100%; max-width: 240px; aspect-ratio: 1 / 1`).

### Fixed
- **Stale Cached CSS/JS on Cloud Run (`BUG-001`):** Added `Cache-Control: no-cache` middleware in `app/main.py` for `/`, `/play`, `/admin`, and `/static/*`, plus `?v=0.2.1` query strings on `styles.css` and `app.js` references.

---

## [v0.2.0] — 2026-12-20
### Added
- **Unified Right-Hand Rail on `/`:** Prominent QR join card positioned on top with a live active Players sidebar below (showing `total_score`, locked-in checkmark badge, and offline dim state). Added `show_player_sidebar` toggle in `/admin`.
- **On-Device Player Profiles (`/play`):** Versioned `localStorage` profile store (`trivia_profiles_v1` + automatic legacy migration) supporting **Switch Player** and **Add New Player** both pre-join and live in-game (disconnecting the previous profile cleanly).
- **Streamlined Join & In-Game Navigation (`/play`):** Minimal join screen with **Quick Start** and local-only **Spectate** mode (unranked, never blocks Early Reveal), an In-Game Menu modal housing **My Stats**, **Profiles**, **New Room / Custom Game**, and **Leave**, plus a **`+Player` QR modal** with **Copy Join Link**.
- **Expanded Scoring & Stats (`app/models.py`, `app/state.py`):** Added `total_score`, `correct_count`, `answered_count`, `unanswered_count` (missed while connected), `unanswered_offline_count` (missed while disconnected), `time_bonus`, `last_points_earned`, and `last_time_bonus`. Added Attract Mode stats mirroring/hydration (`PlayerStatsSeed`) and snapshot/restore across Custom Game rounds.
- **Expanded E2E Verification (`tests/verify_e2e.py`):** Added regression checks for guest visibility, profile hydration, in-socket profile switching, online vs. offline unanswered tracking, Attract stats restoration, and v0.2 HTML layout markers.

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
