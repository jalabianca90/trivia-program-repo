/* ==========================================================================
   Persistent Trivia Program — Shared Client Runtime (/, /play, /admin)
   v0.2: Unified right rail (/), on-device profiles, Spectate, Menu & QR modal
   ========================================================================== */

(() => {
  "use strict";

  const CHOICE_LABELS = ["A ●", "B ◆", "C ▲", "D ■"];
  const STORAGE_PLAYER_ID = "trivia_player_id";
  const STORAGE_PLAYER_NAME = "trivia_player_name";
  const STORAGE_PROFILES_V1 = "trivia_profiles_v1";
  const STORAGE_ACTIVE_PROFILE_V1 = "trivia_active_profile_id";
  const STORAGE_PROFILES = "trivia_profiles_v2";
  const STORAGE_ACTIVE_PROFILE = "trivia_active_profile_id_v2";
  const STORAGE_ADMIN_PIN = "trivia_admin_pin";

  let toastTimer = null;

  function $(id) {
    return document.getElementById(id);
  }

  function showToast(message, kind = "info") {
    const el = $("toast");
    if (!el) return;
    el.textContent = message;
    el.className = `toast ${kind}`;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 3200);
  }

  function applyTheme(theme) {
    if (theme) {
      document.documentElement.setAttribute("data-theme", theme);
    }
  }

  function buildWsUrl(role, playerId) {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const params = new URLSearchParams({ role });
    if (playerId) params.set("player_id", playerId);
    return `${proto}//${window.location.host}/ws?${params.toString()}`;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function emptyStats() {
    return {
      total_score: 0,
      correct_count: 0,
      answered_count: 0,
      unanswered_count: 0,
      unanswered_offline_count: 0,
      time_bonus: 0,
      streak: 0,
    };
  }

  function normalizeStats(raw) {
    const base = emptyStats();
    if (!raw || typeof raw !== "object") return base;
    for (const key of Object.keys(base)) {
      const val = Number(raw[key]);
      base[key] = Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
    }
    return base;
  }

  // ------------------------------------------------------------------
  // Live WebSocket client with clock-offset sync & backoff reconnect
  // ------------------------------------------------------------------

  class TriviaSocket {
    constructor({ role, playerId = null, onMessage, onStatus }) {
      this.role = role;
      this.playerId = playerId;
      this.onMessage = onMessage;
      this.onStatus = onStatus;
      this.ws = null;
      this.retryDelay = 1000;
      this.closedByUser = false;
      this.clockOffsetMs = 0;
    }

    connect() {
      this.closedByUser = false;
      const url = buildWsUrl(this.role, this.playerId);
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.addEventListener("open", () => {
        this.retryDelay = 1000;
        this.onStatus?.(true);
      });

      ws.addEventListener("message", (event) => {
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }
        if (msg.state && typeof msg.state.server_time === "number") {
          this.clockOffsetMs = msg.state.server_time * 1000 - Date.now();
        } else if (typeof msg.server_time === "number") {
          this.clockOffsetMs = msg.server_time * 1000 - Date.now();
        }
        this.onMessage?.(msg);
      });

      ws.addEventListener("close", () => {
        this.onStatus?.(false);
        if (!this.closedByUser) {
          const wait = this.retryDelay;
          this.retryDelay = Math.min(this.retryDelay * 1.6, 10000);
          setTimeout(() => this.connect(), wait);
        }
      });

      ws.addEventListener("error", () => {
        try {
          ws.close();
        } catch {
          // ignore
        }
      });
    }

    serverNowSeconds() {
      return (Date.now() + this.clockOffsetMs) / 1000;
    }

    send(payload) {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify(payload));
        return true;
      }
      return false;
    }
  }

  function setConnDot(online, labelText) {
    const dot = $("conn-dot");
    if (dot) dot.classList.toggle("online", Boolean(online));
    const label = $("conn-label");
    if (label && labelText !== undefined) label.textContent = labelText;
  }

  function formatClockParts(nowMs, clockFormat) {
    const d = new Date(nowMs);
    let hours = d.getHours();
    const mins = String(d.getMinutes()).padStart(2, "0");
    if (clockFormat === "24h") {
      return { main: `${String(hours).padStart(2, "0")}:${mins}`, ampm: "" };
    }
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12 || 12;
    return { main: `${hours}:${mins}`, ampm };
  }

  function renderScoreboardList(container, entries) {
    if (!container) return;
    if (!entries || entries.length === 0) {
      container.innerHTML = `<div style="color: var(--text-muted);">No players scored this round.</div>`;
      return;
    }
    container.innerHTML = entries
      .map((entry) => {
        const pts = entry.total_score ?? entry.score ?? 0;
        return `
        <div class="scoreboard-row rank-${entry.rank}">
          <span class="scoreboard-rank">#${entry.rank}</span>
          <span>${escapeHtml(entry.name)}</span>
          <span class="scoreboard-score tabular">${pts} pts</span>
        </div>`;
      })
      .join("");
  }

  function renderActivePlayerList(listEl, countEl, players) {
    if (!listEl) return;
    const items = [...(players || [])].sort((a, b) => {
      const diff = (b.total_score ?? b.score ?? 0) - (a.total_score ?? a.score ?? 0);
      return diff !== 0 ? diff : a.name.localeCompare(b.name);
    });
    if (countEl) countEl.textContent = String(items.length);
    if (items.length === 0) {
      listEl.innerHTML = `<div class="sidebar-empty">Scan above to join!</div>`;
      return;
    }
    listEl.innerHTML = items
      .map((p) => {
        const score = p.total_score ?? p.score ?? 0;
        const classes = ["sidebar-player-row"];
        if (p.locked_in) classes.push("locked");
        if (!p.connected) classes.push("offline");
        const lockHtml = p.locked_in ? `<span class="lock-pill" title="Locked in">✓</span>` : "";
        return `
        <div class="${classes.join(" ")}">
          <span class="sidebar-player-name">${escapeHtml(p.name)}</span>
          <span class="sidebar-player-meta tabular">
            ${lockHtml}
            <span>${score}</span>
          </span>
        </div>`;
      })
      .join("");
  }

  // ==================================================================
  // Main Display Controller (/)
  // ==================================================================

  function initDisplay() {
    let state = null;

    async function loadJoinInfo() {
      try {
        const res = await fetch("/api/join-info");
        if (!res.ok) return;
        const data = await res.json();
        const urlEl = $("qr-join-url");
        if (urlEl) urlEl.textContent = data.join_url;
        const img = $("qr-image");
        if (img) img.src = `${data.qr_url}?t=${Date.now()}`;
      } catch {
        // leave default /api/qr
      }
    }

    function renderState(s) {
      state = s;
      applyTheme(s.settings?.theme || "midnight");

      const phaseBadge = $("phase-badge");
      const catBadge = $("category-badge");
      const progressBadge = $("question-progress-badge");
      const lockedBadge = $("locked-in-badge");
      const playerStatVal = $("player-count-stat");
      const playerStatLabel = $("player-count-label");

      const showQr = s.settings?.show_qr_code !== false;
      const showSidebar = s.settings?.show_player_sidebar !== false;
      const qrDock = $("qr-dock");
      const sidebar = $("display-player-sidebar");
      const rail = $("display-rail");
      const layoutGrid = $("display-layout-grid");

      if (qrDock) qrDock.classList.toggle("hidden", !showQr);
      if (sidebar) sidebar.classList.toggle("hidden", !showSidebar);
      if (rail) rail.classList.toggle("hidden", !showQr && !showSidebar);
      if (layoutGrid) layoutGrid.classList.toggle("no-rail", !showQr && !showSidebar);

      if (showSidebar) {
        renderActivePlayerList($("display-player-list"), $("sidebar-player-count"), s.players);
      }

      const isCustom = s.mode === "custom";

      if (s.phase === "question") {
        phaseBadge.textContent = "Answer Now";
        phaseBadge.className = "badge";
      } else if (s.phase === "reveal") {
        phaseBadge.textContent = "Answer Reveal";
        phaseBadge.className = "badge reveal";
      } else {
        phaseBadge.textContent = "Scoreboard";
        phaseBadge.className = "badge custom";
      }

      catBadge.textContent = s.question?.category || "Trivia";
      progressBadge.textContent = isCustom
        ? `Question ${s.question_index} of ${s.total_questions}`
        : "Synced to Wall Clock";

      if (playerStatVal) playerStatVal.textContent = String(s.connected_player_count ?? 0);
      if (playerStatLabel) playerStatLabel.textContent = s.connected_player_count === 1 ? "Player In" : "Players In";
      lockedBadge.textContent = `${s.locked_in_count ?? 0} Locked In`;

      const qStage = $("question-stage");
      const sbStage = $("scoreboard-stage");

      if (s.phase === "scoreboard") {
        qStage.classList.add("hidden");
        sbStage.classList.remove("hidden");
        renderScoreboardList($("display-scoreboard-list"), s.scoreboard);
        return;
      }

      sbStage.classList.add("hidden");
      qStage.classList.remove("hidden");

      $("question-text").textContent = s.question?.prompt || "";

      const isReveal = s.phase === "reveal";
      const correctIdx = s.question?.correct_index;
      const breakdownMap = new Map();
      (s.answer_breakdown || []).forEach((b) => breakdownMap.set(b.choice_index, b.players || []));

      for (let i = 0; i < 4; i++) {
        const card = document.querySelector(`.display-choice[data-choice="${i}"]`);
        const textEl = $(`choice-text-${i}`);
        const votersEl = $(`choice-voters-${i}`);
        textEl.textContent = s.question?.choices?.[i] ?? "—";

        card.classList.remove("correct", "dimmed");
        if (isReveal && typeof correctIdx === "number") {
          card.classList.add(i === correctIdx ? "correct" : "dimmed");
        }

        if (isReveal && s.settings?.show_player_guesses !== false) {
          const voters = breakdownMap.get(i) || [];
          votersEl.innerHTML = voters.map((v) => `<span class="voter-chip">${escapeHtml(v)}</span>`).join("");
        } else {
          votersEl.innerHTML = "";
        }
      }

      const ffBanner = $("fun-fact-banner");
      const ffText = $("fun-fact-text");
      if (isReveal && s.settings?.show_fun_fact !== false && s.question?.fun_fact) {
        ffText.textContent = s.question.fun_fact;
        ffBanner.classList.remove("hidden");
      } else {
        ffBanner.classList.add("hidden");
      }
    }

    const socket = new TriviaSocket({
      role: "display",
      onStatus(online) {
        setConnDot(online, online ? "Live · Clock Synced" : "Reconnecting...");
      },
      onMessage(msg) {
        if (msg.state) renderState(msg.state);
      },
    });

    function tickVisuals() {
      const serverNow = socket.serverNowSeconds();
      const clockFmt = state?.settings?.clock_format || "12h";
      const { main, ampm } = formatClockParts(serverNow * 1000, clockFmt);
      $("wall-clock").firstChild.textContent = main;
      $("wall-clock-ampm").textContent = ampm;

      if (state) {
        const remaining = Math.max(0, state.phase_ends_at - serverNow);
        const duration = Math.max(1, state.phase_duration || 1);
        const ratio = Math.min(1, Math.max(0, remaining / duration));
        const displaySeconds = Math.ceil(remaining);

        $("countdown-number").textContent = String(displaySeconds);
        const box = $("countdown-box");
        const fill = $("progress-fill");
        const label = $("countdown-label");

        box.classList.toggle("reveal", state.phase === "reveal");
        box.classList.toggle("urgent", state.phase === "question" && remaining <= 10);
        fill.classList.toggle("reveal", state.phase === "reveal");
        fill.classList.toggle("urgent", state.phase === "question" && remaining <= 10);
        fill.style.transform = `scaleX(${ratio})`;

        if (state.phase === "reveal") {
          label.textContent = "Next Question";
        } else if (state.phase === "scoreboard") {
          label.textContent = "Attract Mode";
          const sub = $("scoreboard-subtitle");
          if (sub) sub.textContent = `Returning to clock-synced Attract Mode in ${displaySeconds}s`;
        } else {
          label.textContent = "Seconds Left";
        }
      }

      requestAnimationFrame(tickVisuals);
    }

    loadJoinInfo();
    socket.connect();
    requestAnimationFrame(tickVisuals);
  }

  // ==================================================================
  // Mobile Player Controller (/play) — v0.2 Profiles, Spectate & Menu
  // ==================================================================

  function loadProfiles() {
    // Clear legacy pre-v0.2.4 test profiles & thousand-point scores once
    try {
      localStorage.removeItem(STORAGE_PLAYER_ID);
      localStorage.removeItem(STORAGE_PLAYER_NAME);
      localStorage.removeItem(STORAGE_PROFILES_V1);
      localStorage.removeItem(STORAGE_ACTIVE_PROFILE_V1);
    } catch {
      // ignore storage errors
    }

    let profiles = [];
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_PROFILES) || "[]");
      if (Array.isArray(parsed)) {
        profiles = parsed
          .filter((p) => p && typeof p.id === "string" && typeof p.name === "string")
          .map((p) => ({
            id: p.id,
            name: p.name,
            lastUsed: Number(p.lastUsed) || 0,
            stats: normalizeStats(p.stats),
          }));
      }
    } catch {
      profiles = [];
    }

    let activeId = localStorage.getItem(STORAGE_ACTIVE_PROFILE) || null;
    if (activeId && !profiles.some((p) => p.id === activeId)) {
      activeId = null;
    }
    if (!activeId && profiles.length > 0) {
      profiles.sort((a, b) => b.lastUsed - a.lastUsed);
      activeId = profiles[0].id;
    }
    return { profiles, activeId };
  }

  function saveProfiles(profiles, activeId) {
    try {
      localStorage.setItem(STORAGE_PROFILES, JSON.stringify(profiles));
      if (activeId) {
        localStorage.setItem(STORAGE_ACTIVE_PROFILE, activeId);
      } else {
        localStorage.removeItem(STORAGE_ACTIVE_PROFILE);
      }
    } catch {
      // ignore storage quota errors
    }
  }

  function initPlay() {
    let state = null;
    let { profiles, activeId } = loadProfiles();
    let mode = "landing"; // "landing" | "playing" | "spectating"
    let playerId = null;
    let playerName = "";
    let pendingCustomConfig = null;
    let selectedCustomCategories = new Set();
    let lastRoundId = null;
    let localSelectedChoice = null;
    let resolvedJoinUrl = `${window.location.origin}/play`;

    function getActiveProfile() {
      if (!activeId) return null;
      return profiles.find((p) => p.id === activeId) || null;
    }

    function upsertProfile(id, name, statsObj = null) {
      let prof = profiles.find((p) => p.id === id);
      if (prof) {
        prof.name = name;
        prof.lastUsed = Date.now();
        if (statsObj) prof.stats = normalizeStats(statsObj);
      } else {
        prof = {
          id,
          name,
          lastUsed: Date.now(),
          stats: normalizeStats(statsObj),
        };
        profiles.push(prof);
      }
      activeId = id;
      saveProfiles(profiles, activeId);
      return prof;
    }

    function updateJoinProfilePreview() {
      const prof = getActiveProfile();
      const lbl = $("join-active-profile-label");
      if (lbl) lbl.textContent = prof ? prof.name : "New Guest";
      const brand = $("play-brand-name");
      if (brand) {
        if (mode === "spectating") {
          brand.textContent = "Spectator";
        } else if (mode === "playing" && playerName) {
          brand.textContent = playerName;
        } else {
          brand.textContent = prof ? prof.name : "Guest";
        }
      }
    }

    function renderProfileList() {
      const container = $("profile-list");
      if (!container) return;
      const sorted = [...profiles].sort((a, b) => b.lastUsed - a.lastUsed);
      if (sorted.length === 0) {
        container.innerHTML = `<div style="color: var(--text-muted); font-size: 0.88rem;">No saved profiles yet — Quick Start creates one automatically or add one below.</div>`;
        return;
      }
      container.innerHTML = sorted
        .map(
          (p) => `
          <div class="profile-item ${p.id === activeId ? "active" : ""}">
            <div style="min-width: 0;">
              <strong style="display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(p.name)}</strong>
              <span class="profile-item-meta tabular">${p.stats.total_score} pts · ${p.stats.correct_count}/${p.stats.answered_count} right</span>
            </div>
            <button type="button" class="btn btn-sm ${p.id === activeId ? "btn-primary" : ""}" data-switch-profile="${escapeHtml(p.id)}">
              ${p.id === activeId ? "Active" : "Switch"}
            </button>
          </div>`
        )
        .join("");

      container.querySelectorAll("[data-switch-profile]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const targetId = btn.dataset.switchProfile;
          const target = profiles.find((p) => p.id === targetId);
          if (!target) return;
          target.lastUsed = Date.now();
          activeId = target.id;
          saveProfiles(profiles, activeId);
          updateJoinProfilePreview();
          renderProfileList();
          if (mode === "playing") {
            performJoinProfile(target, null);
          } else {
            showToast(`Selected ${target.name}`, "success");
          }
          renderMenuStats();
        });
      });
    }

    function syncMyPlayerFromState(s) {
      if (!playerId || mode !== "playing") return null;
      return (s?.players || []).find((p) => p.id === playerId) || null;
    }

    function renderMenuStats() {
      const modeLbl = $("menu-stats-mode");
      const me = syncMyPlayerFromState(state);
      const prof = getActiveProfile();
      const source = me
        ? {
            total_score: me.total_score ?? me.score ?? 0,
            correct_count: me.correct_count ?? 0,
            answered_count: me.answered_count ?? 0,
            unanswered_count: me.unanswered_count ?? 0,
            unanswered_offline_count: me.unanswered_offline_count ?? 0,
            time_bonus: me.time_bonus ?? 0,
          }
        : prof?.stats || emptyStats();

      if (modeLbl) {
        modeLbl.textContent = mode === "spectating" ? "Spectating" : state?.mode === "custom" ? "Custom Match" : "Attract";
      }
      $("stat-total-score").textContent = String(source.total_score);
      $("stat-correct-answered").textContent = `${source.correct_count} / ${source.answered_count}`;
      $("stat-time-bonus").textContent = `+${source.time_bonus}`;
      $("stat-unanswered").textContent = `${source.unanswered_count} / ${source.unanswered_offline_count}`;
    }

    function renderCategoryChips(categories) {
      const container = $("custom-category-chips");
      if (!container) return;
      container.innerHTML = "";
      (categories || []).forEach((cat) => {
        if (cat.enabled_count === 0) return;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `chip-toggle ${selectedCustomCategories.has(cat.name) ? "active" : ""}`;
        btn.textContent = `${cat.name} (${cat.enabled_count})`;
        btn.addEventListener("click", () => {
          if (selectedCustomCategories.has(cat.name)) {
            selectedCustomCategories.delete(cat.name);
            btn.classList.remove("active");
          } else {
            selectedCustomCategories.add(cat.name);
            btn.classList.add("active");
          }
        });
        container.appendChild(btn);
      });
    }

    function renderPlayState(s) {
      state = s;
      applyTheme(s.settings?.theme || "midnight");
      renderCategoryChips(s.categories);

      if (s.round_id !== lastRoundId) {
        lastRoundId = s.round_id;
        localSelectedChoice = null;
      }

      const me = syncMyPlayerFromState(s);
      if (me && s.mode === "attract") {
        // Mirror Attract Mode stats locally so returning sessions keep progress
        upsertProfile(me.id, me.name, {
          total_score: me.total_score ?? me.score ?? 0,
          correct_count: me.correct_count ?? 0,
          answered_count: me.answered_count ?? 0,
          unanswered_count: me.unanswered_count ?? 0,
          unanswered_offline_count: me.unanswered_offline_count ?? 0,
          time_bonus: me.time_bonus ?? 0,
          streak: me.streak ?? 0,
        });
      }

      renderActivePlayerList($("play-modal-player-list"), $("play-modal-player-count"), s.players);

      if (mode === "spectating") {
        $("play-score-badge").textContent = "Spectate";
        $("menu-spectate-toggle-btn").textContent = "Join as Player";
      } else if (me) {
        $("play-score-badge").textContent = `${me.total_score ?? me.score ?? 0} pts`;
        $("menu-spectate-toggle-btn").textContent = "Switch to Spectate";
      } else {
        const prof = getActiveProfile();
        $("play-score-badge").textContent = prof ? `${prof.stats.total_score} pts` : "0 pts";
        $("menu-spectate-toggle-btn").textContent = "Spectate";
      }

      updateJoinProfilePreview();
      renderMenuStats();

      if (mode === "landing") {
        $("join-screen").classList.remove("hidden");
        $("controller-screen").classList.add("hidden");
        return;
      }

      $("join-screen").classList.add("hidden");
      $("controller-screen").classList.remove("hidden");

      $("play-category-badge").textContent = s.question?.category || "Trivia";

      const isScoreboard = s.phase === "scoreboard";
      const isReveal = s.phase === "reveal";
      const correctIdx = s.question?.correct_index;

      $("play-choices").classList.toggle("hidden", isScoreboard);
      $("play-scoreboard-card").classList.toggle("hidden", !isScoreboard);

      if (isScoreboard) {
        $("play-question-text").textContent = "Round Complete!";
        $("play-locked-banner").classList.add("hidden");
        $("play-fun-fact-card").classList.add("hidden");
        renderScoreboardList($("play-scoreboard-list"), s.scoreboard);
        return;
      }

      $("play-question-text").textContent = s.question?.prompt || "";

      const allowChanges = s.settings?.allow_answer_changes !== false;
      const hasAnswered =
        mode === "playing"
          ? Boolean(me?.locked_in) || localSelectedChoice !== null
          : localSelectedChoice !== null;
      const myAnswer = mode === "playing" ? (me?.current_answer ?? localSelectedChoice) : localSelectedChoice;
      const banner = $("play-locked-banner");

      banner.className = "locked-banner hidden";
      if (isReveal && typeof correctIdx === "number") {
        banner.classList.remove("hidden");
        if (myAnswer === null) {
          banner.textContent = `Time's up! Correct answer: ${CHOICE_LABELS[correctIdx]}`;
        } else if (myAnswer === correctIdx) {
          banner.classList.add("correct");
          if (mode === "playing" && me?.last_points_earned) {
            const bonusText = me.last_time_bonus ? ` (+${me.last_time_bonus} speed)` : "";
            banner.textContent = `Correct! +${me.last_points_earned} pts${bonusText}`;
          } else {
            banner.textContent = `Correct! You picked ${CHOICE_LABELS[myAnswer]}`;
          }
        } else {
          banner.classList.add("wrong");
          banner.textContent = `Not quite — answer was ${CHOICE_LABELS[correctIdx]}`;
        }
      } else if (hasAnswered && myAnswer !== null) {
        banner.classList.remove("hidden");
        if (mode === "spectating") {
          banner.textContent = allowChanges
            ? `Your guess: ${CHOICE_LABELS[myAnswer]} (unranked — tap to change)`
            : `Your guess: ${CHOICE_LABELS[myAnswer]} (unranked)`;
        } else if (allowChanges) {
          banner.textContent = `Selected: ${CHOICE_LABELS[myAnswer]} — tap another to change (updates time bonus)`;
        } else {
          banner.textContent = `Locked in: ${CHOICE_LABELS[myAnswer]} — waiting for reveal...`;
        }
      }

      for (let i = 0; i < 4; i++) {
        const btn = document.querySelector(`.play-choice-btn[data-choice="${i}"]`);
        const txt = $(`play-choice-text-${i}`);
        txt.textContent = s.question?.choices?.[i] ?? "—";
        btn.disabled = s.phase !== "question" || (hasAnswered && !allowChanges);
        btn.classList.remove("selected", "correct", "wrong", "dimmed");

        if (isReveal && typeof correctIdx === "number") {
          if (i === correctIdx) {
            btn.classList.add("correct");
          } else if (i === myAnswer) {
            btn.classList.add("wrong");
          } else {
            btn.classList.add("dimmed");
          }
        } else if (hasAnswered) {
          if (i === myAnswer) {
            btn.classList.add("selected");
          } else {
            btn.classList.add("dimmed");
          }
        }
      }

      const ffCard = $("play-fun-fact-card");
      if (isReveal && s.settings?.show_fun_fact !== false && s.question?.fun_fact) {
        $("play-fun-fact-text").textContent = s.question.fun_fact;
        ffCard.classList.remove("hidden");
      } else {
        ffCard.classList.add("hidden");
      }
    }

    const socket = new TriviaSocket({
      role: "player",
      playerId: activeId,
      onStatus(online) {
        setConnDot(online);
        if (online && mode === "playing" && playerId) {
          const prof = getActiveProfile();
          socket.send({
            type: "join",
            player_id: playerId,
            name: playerName,
            stats: prof?.stats || emptyStats(),
          });
        }
      },
      onMessage(msg) {
        if (msg.type === "joined") {
          playerId = msg.player.id;
          playerName = msg.player.name;
          socket.playerId = playerId;
          mode = "playing";
          upsertProfile(playerId, playerName, {
            total_score: msg.player.total_score ?? msg.player.score ?? 0,
            correct_count: msg.player.correct_count ?? 0,
            answered_count: msg.player.answered_count ?? 0,
            unanswered_count: msg.player.unanswered_count ?? 0,
            unanswered_offline_count: msg.player.unanswered_offline_count ?? 0,
            time_bonus: msg.player.time_bonus ?? 0,
            streak: msg.player.streak ?? 0,
          });
          localSelectedChoice = null;
          updateJoinProfilePreview();
          renderProfileList();
          showToast(`Joined as ${playerName}`, "success");
          if (pendingCustomConfig) {
            const cfg = pendingCustomConfig;
            pendingCustomConfig = null;
            socket.send({ type: "start_custom_game", config: cfg });
          }
        } else if (msg.type === "answer_ack") {
          localSelectedChoice = msg.choice_index;
          if (state) renderPlayState(state);
        } else if (msg.type === "kicked") {
          mode = "landing";
          playerId = null;
          localSelectedChoice = null;
          showToast(msg.reason || "Removed from session.", "error");
          if (state) renderPlayState(state);
        } else if (msg.type === "error") {
          showToast(msg.message || "Action failed.", "error");
        }

        if (msg.state) renderPlayState(msg.state);
      },
    });

    function performJoinProfile(profile, customCfg = null) {
      pendingCustomConfig = customCfg;
      const payload = profile
        ? { type: "join", player_id: profile.id, name: profile.name, stats: profile.stats }
        : { type: "join", player_id: null, name: "" };
      if (!socket.send(payload)) {
        showToast("Still connecting to server, please try again.", "error");
      }
    }

    function openMenu() {
      renderProfileList();
      renderMenuStats();
      $("play-menu-modal").classList.remove("hidden");
    }

    function closeMenu() {
      $("play-menu-modal").classList.add("hidden");
    }

    async function openQrModal() {
      $("play-qr-modal").classList.remove("hidden");
      if (state) {
        renderActivePlayerList($("play-modal-player-list"), $("play-modal-player-count"), state.players);
      }
      try {
        const res = await fetch("/api/join-info");
        if (res.ok) {
          const data = await res.json();
          resolvedJoinUrl = data.join_url;
          const urlEl = $("play-qr-url");
          if (urlEl) urlEl.textContent = data.join_url;
          $("play-qr-image").src = `${data.qr_url}?t=${Date.now()}`;
        }
      } catch {
        const urlEl = $("play-qr-url");
        if (urlEl) urlEl.textContent = resolvedJoinUrl;
      }
    }

    // Event bindings
    $("quick-start-btn").addEventListener("click", () => {
      performJoinProfile(getActiveProfile(), null);
    });

    $("spectate-btn").addEventListener("click", () => {
      mode = "spectating";
      localSelectedChoice = null;
      if (state) renderPlayState(state);
      showToast("Spectating — answers are just for fun!", "info");
    });

    const spectateJoinBtn = $("spectate-join-btn");
    if (spectateJoinBtn) {
      spectateJoinBtn.addEventListener("click", () => {
        performJoinProfile(getActiveProfile(), null);
      });
    }

    $("join-switch-profile-btn").addEventListener("click", openMenu);
    $("open-menu-btn").addEventListener("click", openMenu);
    $("close-menu-btn").addEventListener("click", closeMenu);
    $("play-menu-modal").addEventListener("click", (e) => {
      if (e.target === $("play-menu-modal")) closeMenu();
    });

    $("open-qr-modal-btn").addEventListener("click", openQrModal);
    $("close-qr-modal-btn").addEventListener("click", () => $("play-qr-modal").classList.add("hidden"));
    $("play-qr-modal").addEventListener("click", (e) => {
      if (e.target === $("play-qr-modal")) $("play-qr-modal").classList.add("hidden");
    });

    $("copy-join-url-btn").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(resolvedJoinUrl);
        showToast("Join link copied!", "success");
      } catch {
        showToast(resolvedJoinUrl, "info");
      }
    });

    $("add-profile-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const rawName = $("new-profile-input").value.trim();
      $("new-profile-input").value = "";
      if (mode === "playing" || rawName === "") {
        // Explicit player_id: null creates a fresh server-validated profile
        if (!socket.send({ type: "join", player_id: null, name: rawName })) {
          showToast("Still connecting to server, please try again.", "error");
        } else {
          closeMenu();
        }
      } else {
        const newId = `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        upsertProfile(newId, rawName, emptyStats());
        updateJoinProfilePreview();
        renderProfileList();
        renderMenuStats();
        showToast(`Created profile ${rawName}`, "success");
      }
    });

    $("menu-spectate-toggle-btn").addEventListener("click", () => {
      if (mode === "playing") {
        socket.send({ type: "leave" });
        playerId = null;
        socket.playerId = null;
        mode = "spectating";
        localSelectedChoice = null;
        closeMenu();
        if (state) renderPlayState(state);
        showToast("Switched to Spectate mode.", "info");
      } else {
        closeMenu();
        performJoinProfile(getActiveProfile(), null);
      }
    });

    $("leave-game-btn").addEventListener("click", () => {
      if (mode === "playing") {
        socket.send({ type: "leave" });
      }
      mode = "landing";
      playerId = null;
      socket.playerId = null;
      localSelectedChoice = null;
      closeMenu();
      updateJoinProfilePreview();
      if (state) renderPlayState(state);
    });

    document.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("custom-q-duration").value = btn.dataset.q;
        $("custom-r-duration").value = btn.dataset.r;
      });
    });

    $("start-custom-btn").addEventListener("click", () => {
      const qDur = Math.max(10, Math.min(60, parseInt($("custom-q-duration").value, 10) || 30));
      const rDur = Math.max(3, Math.min(20, parseInt($("custom-r-duration").value, 10) || 10));
      const qCount = parseInt($("custom-q-count").value, 10) || 10;
      const cfg = {
        question_duration: qDur,
        reveal_duration: rDur,
        question_count: qCount,
        categories: Array.from(selectedCustomCategories),
        early_reveal: $("custom-early-reveal").checked,
      };
      closeMenu();
      if (mode === "playing") {
        socket.send({ type: "start_custom_game", config: cfg });
      } else {
        performJoinProfile(getActiveProfile(), cfg);
      }
    });

    document.querySelectorAll(".play-choice-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (mode === "landing" || !state || state.phase !== "question") return;
        const allowChanges = state.settings?.allow_answer_changes !== false;
        const choiceIdx = parseInt(btn.dataset.choice, 10);
        if (localSelectedChoice !== null) {
          if (!allowChanges || localSelectedChoice === choiceIdx) return;
        }
        localSelectedChoice = choiceIdx;
        if (mode === "playing") {
          socket.send({ type: "submit_answer", choice_index: choiceIdx });
        }
        renderPlayState(state);
      });
    });

    function tickPlayTimer() {
      if (state) {
        const remaining = Math.max(0, state.phase_ends_at - socket.serverNowSeconds());
        const duration = Math.max(1, state.phase_duration || 1);
        const ratio = Math.min(1, Math.max(0, remaining / duration));
        const fill = $("play-progress-fill");
        const timerText = $("play-timer-text");
        if (timerText) timerText.textContent = `${Math.ceil(remaining)}s`;
        if (fill) {
          fill.style.transform = `scaleX(${ratio})`;
          fill.classList.toggle("reveal", state.phase === "reveal");
          fill.classList.toggle("urgent", state.phase === "question" && remaining <= 10);
        }
      }
      requestAnimationFrame(tickPlayTimer);
    }

    updateJoinProfilePreview();
    socket.connect();
    requestAnimationFrame(tickPlayTimer);
  }

  // ==================================================================
  // Admin Control Panel (/admin)
  // ==================================================================

  function initAdmin() {
    let adminPin = sessionStorage.getItem(STORAGE_ADMIN_PIN) || "";
    let questions = [];
    let liveState = null;

    async function apiFetch(url, options = {}) {
      const headers = { ...(options.headers || {}) };
      if (options.body && !headers["Content-Type"]) {
        headers["Content-Type"] = "application/json";
      }
      if (adminPin) headers["X-Admin-Pin"] = adminPin;

      const res = await fetch(url, { ...options, headers });
      if (res.status === 401) {
        $("pin-modal").classList.remove("hidden");
        throw new Error("Admin PIN required.");
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }));
        throw new Error(err.detail || `Request failed (${res.status})`);
      }
      return res.json();
    }

    function renderLiveState(s) {
      liveState = s;
      applyTheme(s.settings?.theme || "midnight");

      $("admin-mode-badge").textContent =
        s.mode === "custom" ? `Custom Q${s.question_index}/${s.total_questions}` : "Attract Mode";
      $("admin-live-summary").textContent =
        `${s.phase.toUpperCase()} · ${s.connected_player_count} connected · ${s.locked_in_count} locked in`;
      $("admin-current-prompt").textContent = s.question?.prompt || "—";

      const pList = $("admin-player-list");
      const players = s.players || [];
      if (players.length === 0) {
        pList.innerHTML = `<div style="color: var(--text-muted); font-size: 0.9rem;">No players connected.</div>`;
      } else {
        pList.innerHTML = players
          .map((p) => {
            const total = p.total_score ?? p.score ?? 0;
            const correct = p.correct_count ?? 0;
            const answered = p.answered_count ?? 0;
            const bonus = p.time_bonus ?? 0;
            const missOn = p.unanswered_count ?? 0;
            const missOff = p.unanswered_offline_count ?? 0;
            return `
          <div class="player-item">
            <div style="min-width: 0;">
              <strong>${escapeHtml(p.name)}</strong>
              <span style="color: var(--text-muted); font-size: 0.82rem; display: block;">
                ${total} pts · ${correct}/${answered} right · +${bonus} spd · miss ${missOn}/${missOff}
                ${p.locked_in ? " · locked" : ""}${p.connected ? "" : " · offline"}
              </span>
            </div>
            <button type="button" class="btn btn-sm btn-danger" data-kick="${escapeHtml(p.id)}">Kick</button>
          </div>`;
          })
          .join("");
        pList.querySelectorAll("[data-kick]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            try {
              await apiFetch(`/api/admin/session/players/${encodeURIComponent(btn.dataset.kick)}`, {
                method: "DELETE",
              });
              showToast("Player removed.", "success");
            } catch (err) {
              showToast(err.message, "error");
            }
          });
        });
      }

      renderCategoryChips(s.categories || []);
    }

    function renderCategoryChips(categories) {
      const container = $("admin-category-chips");
      const filterSelect = $("question-category-filter");
      const prevFilter = filterSelect.value;

      container.innerHTML = "";
      categories.forEach((cat) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `chip-toggle ${cat.active ? "active" : ""}`;
        btn.textContent = `${cat.name} (${cat.enabled_count}/${cat.total_count}) ${cat.active ? "ON" : "OFF"}`;
        btn.addEventListener("click", async () => {
          try {
            await apiFetch("/api/admin/categories/toggle", {
              method: "POST",
              body: JSON.stringify({ category: cat.name, enabled: !cat.active }),
            });
            showToast(`${cat.name} ${!cat.active ? "enabled" : "disabled"}.`, "success");
          } catch (err) {
            showToast(err.message, "error");
          }
        });
        container.appendChild(btn);
      });

      filterSelect.innerHTML = `<option value="">All Categories</option>`;
      categories.forEach((cat) => {
        const opt = document.createElement("option");
        opt.value = cat.name;
        opt.textContent = cat.name;
        filterSelect.appendChild(opt);
      });
      filterSelect.value = prevFilter;
    }

    function renderQuestionsTable() {
      const search = $("question-search-input").value.trim().toLowerCase();
      const catFilter = $("question-category-filter").value;
      const filtered = questions.filter((q) => {
        if (catFilter && q.category !== catFilter) return false;
        if (!search) return true;
        return (
          q.prompt.toLowerCase().includes(search) ||
          q.category.toLowerCase().includes(search) ||
          q.choices.some((c) => c.toLowerCase().includes(search))
        );
      });

      $("question-total-count").textContent = String(questions.length);
      const tbody = $("admin-questions-tbody");
      tbody.innerHTML = filtered
        .map(
          (q) => `
        <tr class="${q.enabled ? "" : "disabled-row"}">
          <td><span class="badge">${escapeHtml(q.category)}</span></td>
          <td>${escapeHtml(q.prompt)}</td>
          <td><strong>${CHOICE_LABELS[q.correct_index]}</strong> ${escapeHtml(q.choices[q.correct_index])}</td>
          <td>${q.enabled ? "Enabled" : "Disabled"}</td>
          <td>
            <div class="action-row">
              <button type="button" class="btn btn-sm" data-toggle-q="${escapeHtml(q.id)}">${q.enabled ? "Disable" : "Enable"}</button>
              <button type="button" class="btn btn-sm" data-edit-q="${escapeHtml(q.id)}">Edit</button>
              <button type="button" class="btn btn-sm btn-danger" data-delete-q="${escapeHtml(q.id)}">Delete</button>
            </div>
          </td>
        </tr>`
        )
        .join("");

      tbody.querySelectorAll("[data-toggle-q]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const q = questions.find((item) => item.id === btn.dataset.toggleQ);
          if (!q) return;
          try {
            await apiFetch(`/api/admin/questions/${encodeURIComponent(q.id)}`, {
              method: "PUT",
              body: JSON.stringify({ enabled: !q.enabled }),
            });
            await loadAdminData();
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      });

      tbody.querySelectorAll("[data-edit-q]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const q = questions.find((item) => item.id === btn.dataset.editQ);
          if (!q) return;
          openQuestionModal(q);
        });
      });

      tbody.querySelectorAll("[data-delete-q]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm("Delete this question?")) return;
          try {
            await apiFetch(`/api/admin/questions/${encodeURIComponent(btn.dataset.deleteQ)}`, {
              method: "DELETE",
            });
            showToast("Question deleted.", "success");
            await loadAdminData();
          } catch (err) {
            showToast(err.message, "error");
          }
        });
      });
    }

    function populateSettingsForm(settings) {
      $("setting-clock-format").value = settings.clock_format || "12h";
      $("setting-theme").value = settings.theme || "midnight";
      $("setting-show-fun-fact").checked = settings.show_fun_fact !== false;
      $("setting-show-guesses").checked = settings.show_player_guesses !== false;
      $("setting-show-qr").checked = settings.show_qr_code !== false;
      $("setting-show-player-sidebar").checked = settings.show_player_sidebar !== false;
      $("setting-allow-answer-changes").checked = settings.allow_answer_changes !== false;
    }

    async function loadAdminData() {
      const [qData, sData] = await Promise.all([
        apiFetch("/api/admin/questions"),
        apiFetch("/api/admin/settings"),
      ]);
      questions = qData.questions || [];
      renderCategoryChips(qData.categories || []);
      renderQuestionsTable();
      populateSettingsForm(sData);
    }

    function openQuestionModal(q = null) {
      $("question-modal-title").textContent = q ? "Edit Question" : "Add Question";
      $("q-edit-id").value = q ? q.id : "";
      $("q-category").value = q ? q.category : "";
      $("q-prompt").value = q ? q.prompt : "";
      $("q-correct").value = q ? String(q.correct_index) : "0";
      $("q-choice-0").value = q ? q.choices[0] : "";
      $("q-choice-1").value = q ? q.choices[1] : "";
      $("q-choice-2").value = q ? q.choices[2] : "";
      $("q-choice-3").value = q ? q.choices[3] : "";
      $("q-fun-fact").value = q ? q.fun_fact || "" : "";
      $("q-enabled").checked = q ? Boolean(q.enabled) : true;
      $("question-modal").classList.remove("hidden");
    }

    async function bootstrapAuth() {
      try {
        const status = await fetch("/api/admin/auth-status").then((r) => r.json());
        if (status.pin_required) {
          $("admin-logout-btn").classList.remove("hidden");
          if (!adminPin) {
            $("pin-modal").classList.remove("hidden");
            return;
          }
          await apiFetch("/api/admin/verify-pin", { method: "POST" });
        }
        $("pin-modal").classList.add("hidden");
        await loadAdminData();
      } catch {
        $("pin-modal").classList.remove("hidden");
      }
    }

    // Event bindings
    $("pin-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      adminPin = $("pin-input").value.trim();
      try {
        await apiFetch("/api/admin/verify-pin", { method: "POST" });
        sessionStorage.setItem(STORAGE_ADMIN_PIN, adminPin);
        $("pin-modal").classList.add("hidden");
        $("pin-input").value = "";
        showToast("Admin panel unlocked.", "success");
        await loadAdminData();
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    $("admin-logout-btn").addEventListener("click", () => {
      adminPin = "";
      sessionStorage.removeItem(STORAGE_ADMIN_PIN);
      $("pin-modal").classList.remove("hidden");
    });

    $("skip-question-btn").addEventListener("click", async () => {
      try {
        await apiFetch("/api/admin/session/skip", { method: "POST" });
        showToast("Skipped question.", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    $("force-attract-btn").addEventListener("click", async () => {
      try {
        await apiFetch("/api/admin/session/attract", { method: "POST" });
        showToast("Returned to Attract Mode.", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    $("clear-players-btn").addEventListener("click", async () => {
      if (!confirm("Kick all players from the current session?")) return;
      try {
        await apiFetch("/api/admin/session/players/clear", { method: "POST" });
        showToast("All players cleared.", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    $("save-settings-btn").addEventListener("click", async () => {
      const payload = {
        clock_format: $("setting-clock-format").value,
        theme: $("setting-theme").value,
        show_fun_fact: $("setting-show-fun-fact").checked,
        show_player_guesses: $("setting-show-guesses").checked,
        show_qr_code: $("setting-show-qr").checked,
        show_player_sidebar: $("setting-show-player-sidebar").checked,
        allow_answer_changes: $("setting-allow-answer-changes").checked,
        disabled_categories: liveState?.settings?.disabled_categories || [],
      };
      try {
        await apiFetch("/api/admin/settings", {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        showToast("Display settings saved.", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    $("question-search-input").addEventListener("input", renderQuestionsTable);
    $("question-category-filter").addEventListener("change", renderQuestionsTable);
    $("open-add-question-btn").addEventListener("click", () => openQuestionModal(null));
    $("close-question-modal-btn").addEventListener("click", () => $("question-modal").classList.add("hidden"));

    $("question-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const editId = $("q-edit-id").value.trim();
      const payload = {
        category: $("q-category").value.trim(),
        prompt: $("q-prompt").value.trim(),
        choices: [
          $("q-choice-0").value.trim(),
          $("q-choice-1").value.trim(),
          $("q-choice-2").value.trim(),
          $("q-choice-3").value.trim(),
        ],
        correct_index: parseInt($("q-correct").value, 10),
        fun_fact: $("q-fun-fact").value.trim(),
        enabled: $("q-enabled").checked,
      };
      try {
        if (editId) {
          await apiFetch(`/api/admin/questions/${encodeURIComponent(editId)}`, {
            method: "PUT",
            body: JSON.stringify(payload),
          });
          showToast("Question updated.", "success");
        } else {
          await apiFetch("/api/admin/questions", {
            method: "POST",
            body: JSON.stringify(payload),
          });
          showToast("Question added.", "success");
        }
        $("question-modal").classList.add("hidden");
        await loadAdminData();
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    $("open-import-modal-btn").addEventListener("click", () => $("import-modal").classList.remove("hidden"));
    $("close-import-modal-btn").addEventListener("click", () => $("import-modal").classList.add("hidden"));

    $("import-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await apiFetch("/api/admin/questions/import", {
          method: "POST",
          body: JSON.stringify({
            format: $("import-format").value,
            content: $("import-content").value,
          }),
        });
        const errInfo = res.errors?.length ? ` (${res.errors.length} skipped)` : "";
        showToast(`Imported ${res.added} questions${errInfo}.`, "success");
        $("import-modal").classList.add("hidden");
        $("import-content").value = "";
        await loadAdminData();
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    const socket = new TriviaSocket({
      role: "admin",
      onStatus(online) {
        setConnDot(online);
      },
      onMessage(msg) {
        if (msg.state) renderLiveState(msg.state);
      },
    });

    socket.connect();
    bootstrapAuth();
  }

  // Boot view controller
  const view = document.body.getAttribute("data-view");
  if (view === "display") initDisplay();
  else if (view === "play") initPlay();
  else if (view === "admin") initAdmin();
})();
