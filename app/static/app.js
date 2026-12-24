/* ==========================================================================
   Persistent Trivia Program — Shared Client Runtime (/, /play, /admin)
   v0.3.0: Unified Slide-Over Menu Drawer, Custom Game Summary & Daily Score
   ========================================================================== */

(() => {
  "use strict";

  const CHOICE_LABELS = ["A", "B", "C", "D"];
  const STORAGE_PLAYER_ID = "trivia_player_id";
  const STORAGE_PLAYER_NAME = "trivia_player_name";
  const STORAGE_PROFILES_V1 = "trivia_profiles_v1";
  const STORAGE_ACTIVE_PROFILE_V1 = "trivia_active_profile_id";
  const STORAGE_PROFILES = "trivia_profiles_v2";
  const STORAGE_ACTIVE_PROFILE = "trivia_active_profile_id_v2";
  const STORAGE_DEVICE_SETTINGS = "trivia_device_settings_v1";
  const STORAGE_LAST_CUSTOM_SUMMARY = "trivia_last_custom_summary_v1";
  const STORAGE_ADMIN_PIN = "trivia_admin_pin";

  let toastTimer = null;
  let lastHostTheme = "midnight";
  let lastHostThemeConfig = null;
  const APPLIED_THEME_TOKENS = [];

  const THEME_FONT_STACKS = {
    system: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif',
    geometric: '"Avenir Next", "Century Gothic", "Trebuchet MS", "Segoe UI", sans-serif',
    editorial: 'Georgia, "Times New Roman", serif',
    arcade: '"Cascadia Mono", Consolas, "Courier New", monospace',
  };

  const THEME_EDITABLE_TOKENS = [
    ["--bg", "Page BG"],
    ["--bg-elev", "Elevated BG"],
    ["--bg-card", "Card BG"],
    ["--border-strong", "Border"],
    ["--text", "Primary Text"],
    ["--text-muted", "Muted Text"],
    ["--accent", "Accent"],
    ["--accent-2", "Accent 2"],
    ["--choice-a", "Choice A"],
    ["--choice-b", "Choice B"],
    ["--choice-c", "Choice C"],
    ["--choice-d", "Choice D"],
  ];

  const BANNER_EDITABLE_TOKENS = [
    ["--banner-bg", "Banner BG"],
    ["--banner-border", "Banner Border"],
    ["--banner-heading", "Heading"],
    ["--banner-fact-bg", "Fact Pill BG"],
    ["--banner-fact-border", "Fact Pill Border"],
    ["--banner-btn", "Join Button"],
    ["--banner-btn-text", "Button Text"],
  ];

  const THEME_PRESETS = {
    midnight: {
      label: "Midnight",
      swatch: "#38bdf8",
      tokens: {
        "--bg": "#070b16", "--bg-elev": "#0f1629", "--bg-card": "#131c33", "--border-strong": "#374b7d",
        "--text": "#f3f6ff", "--text-muted": "#9aa9c9", "--accent": "#38bdf8", "--accent-2": "#38bdf8",
        "--choice-a": "#3b82f6", "--choice-b": "#f59e0b", "--choice-c": "#10b981", "--choice-d": "#ec4899",
      },
      effects: { background_effect: "none", progress_style: "default", question_frame: "default", question_topper: "none", answer_frame: "default", answer_topper: "none", banner_frame: "default", banner_topper: "none", choice_badges: "rounded" },
    },
    "amber-studio": {
      label: "Amber Studio",
      swatch: "#fbbf24",
      tokens: {
        "--bg": "#110d09", "--bg-elev": "#1b140d", "--bg-card": "#241a11", "--border-strong": "#60452b",
        "--text": "#fff7ed", "--text-muted": "#d6bda2", "--accent": "#fbbf24", "--accent-2": "#fbbf24",
        "--choice-a": "#60a5fa", "--choice-b": "#fbbf24", "--choice-c": "#34d399", "--choice-d": "#fb7185",
      },
      effects: { background_effect: "none", progress_style: "default", question_frame: "default", question_topper: "none", answer_frame: "default", answer_topper: "none", banner_frame: "default", banner_topper: "none", choice_badges: "rounded" },
    },
    "high-contrast": {
      label: "High Contrast",
      swatch: "#facc15",
      tokens: {
        "--bg": "#000000", "--bg-elev": "#0a0a0a", "--bg-card": "#121212", "--border-strong": "#a3a3a3",
        "--text": "#ffffff", "--text-muted": "#e5e5e5", "--accent": "#facc15", "--accent-2": "#facc15",
        "--choice-a": "#60a5fa", "--choice-b": "#facc15", "--choice-c": "#4ade80", "--choice-d": "#f472b6",
      },
      effects: { background_effect: "none", progress_style: "default", question_frame: "default", question_topper: "none", answer_frame: "default", answer_topper: "none", banner_frame: "default", banner_topper: "none", choice_badges: "rounded" },
    },
    "arcade-crt": {
      label: "Arcade Synth",
      swatch: "#e879f9",
      tokens: {
        "--bg": "#090414", "--bg-elev": "#130a26", "--bg-card": "#1b1033", "--border-strong": "#7c3aed",
        "--text": "#faf5ff", "--text-muted": "#c4b5fd", "--accent": "#e879f9", "--accent-2": "#22d3ee",
        "--choice-a": "#22d3ee", "--choice-b": "#facc15", "--choice-c": "#4ade80", "--choice-d": "#f472b6",
      },
      effects: { background_effect: "none", progress_style: "default", question_frame: "default", question_topper: "none", answer_frame: "default", answer_topper: "none", banner_frame: "default", banner_topper: "none", choice_badges: "rounded" },
    },
    "emerald-pub": {
      label: "Emerald Pub",
      swatch: "#10b981",
      tokens: {
        "--bg": "#06120e", "--bg-elev": "#0b1f18", "--bg-card": "#102b21", "--border-strong": "#347a5e",
        "--text": "#f0fdf4", "--text-muted": "#a7d7c5", "--accent": "#eab308", "--accent-2": "#34d399",
        "--choice-a": "#38bdf8", "--choice-b": "#eab308", "--choice-c": "#34d399", "--choice-d": "#fb7185",
      },
      effects: { background_effect: "none", progress_style: "default", question_frame: "default", question_topper: "none", answer_frame: "default", answer_topper: "none", banner_frame: "default", banner_topper: "none", choice_badges: "rounded" },
    },
    "cobalt-console": {
      label: "Cobalt Console",
      swatch: "#2563eb",
      tokens: {
        "--bg": "#040b24", "--bg-elev": "#081542", "--bg-card": "#0c1f5c", "--border-strong": "#3b82f6",
        "--text": "#ffffff", "--text-muted": "#bfdbfe", "--accent": "#60a5fa", "--accent-2": "#93c5fd",
        "--choice-a": "#38bdf8", "--choice-b": "#fbbf24", "--choice-c": "#34d399", "--choice-d": "#f472b6",
      },
      effects: { background_effect: "none", progress_style: "default", question_frame: "default", question_topper: "none", answer_frame: "default", answer_topper: "none", banner_frame: "default", banner_topper: "none", choice_badges: "rounded" },
    },
    "daylight-paper": {
      label: "Daylight Paper",
      swatch: "#f8fafc",
      tokens: {
        "--bg": "#f1f5f9", "--bg-elev": "#ffffff", "--bg-card": "#ffffff", "--border-strong": "#94a3b8",
        "--text": "#0f172a", "--text-muted": "#475569", "--accent": "#0284c7", "--accent-2": "#0369a1",
        "--choice-a": "#2563eb", "--choice-b": "#d97706", "--choice-c": "#059669", "--choice-d": "#db2777",
      },
      effects: { background_effect: "none", progress_style: "default", question_frame: "default", question_topper: "none", answer_frame: "default", answer_topper: "none", banner_frame: "default", banner_topper: "none", choice_badges: "rounded" },
    },
    "christmas-classic": {
      label: "North Pole Frost",
      swatch: "#dc2626",
      tokens: {
        "--bg": "#061812", "--bg-elev": "#0b241b", "--bg-card": "#0f2d23", "--border-strong": "#4c8f77",
        "--text": "#f8fafc", "--text-muted": "#bae6fd", "--accent": "#ef4444", "--accent-2": "#fbbf24",
        "--choice-a": "#dc2626", "--choice-b": "#16a34a", "--choice-c": "#fbbf24", "--choice-d": "#7dd3fc",
      },
      effects: { background_effect: "snow", progress_style: "peppermint", question_frame: "frost-vignette", question_topper: "none", answer_frame: "default", answer_topper: "snowdrifts", banner_frame: "default", banner_topper: "none", choice_badges: "ornaments-gold" },
    },
    "christmas-hearth": {
      label: "Fireside Hearth",
      swatch: "#fbbf24",
      tokens: {
        "--bg": "#1a090d", "--bg-elev": "#250d13", "--bg-card": "#2e1118", "--border-strong": "#b45309",
        "--text": "#fff8eb", "--text-muted": "#fcd34d", "--accent": "#fbbf24", "--accent-2": "#f59e0b",
        "--choice-a": "#ef4444", "--choice-b": "#fbbf24", "--choice-c": "#10b981", "--choice-d": "#f9a8d4",
      },
      effects: { background_effect: "embers", progress_style: "gold-ribbon", question_frame: "string-lights", question_topper: "none", answer_frame: "default", answer_topper: "none", banner_frame: "default", banner_topper: "none", choice_badges: "ornaments-gold" },
    },
    "christmas-aurora": {
      label: "Silent Night Aurora",
      swatch: "#34d399",
      tokens: {
        "--bg": "#040b1a", "--bg-elev": "#08142b", "--bg-card": "#0b1c38", "--border-strong": "#38bdf8",
        "--text": "#f1f5f9", "--text-muted": "#93c5fd", "--accent": "#34d399", "--accent-2": "#38bdf8",
        "--choice-a": "#38bdf8", "--choice-b": "#34d399", "--choice-c": "#a78bfa", "--choice-d": "#e2e8f0",
      },
      effects: { background_effect: "aurora", progress_style: "aurora", question_frame: "frost-vignette", question_topper: "none", answer_frame: "default", answer_topper: "frost", banner_frame: "default", banner_topper: "none", choice_badges: "ornaments-silver" },
    },
    "christmas-gingerbread": {
      label: "Gingerbread & Peppermint",
      swatch: "#10b981",
      tokens: {
        "--bg": "#1b1009", "--bg-elev": "#23140c", "--bg-card": "#2b190f", "--border-strong": "#9c5e3a",
        "--text": "#fffdf7", "--text-muted": "#f5d0a9", "--accent": "#ef4444", "--accent-2": "#10b981",
        "--choice-a": "#ef4444", "--choice-b": "#10b981", "--choice-c": "#facc15", "--choice-d": "#f472b6",
      },
      effects: { background_effect: "snow", progress_style: "gingerbread", question_frame: "icing", question_topper: "none", answer_frame: "default", answer_topper: "icing", banner_frame: "default", banner_topper: "none", choice_badges: "ornaments-gold" },
    },
    "christmas-unified": {
      label: "Unified Christmas",
      swatch: "#dc2626",
      tokens: {
        "--bg": "#061812", "--bg-elev": "#0b241b", "--bg-card": "#0f2d23", "--border-strong": "#4c8f77",
        "--text": "#f8fafc", "--text-muted": "#bae6fd", "--accent": "#ef4444", "--accent-2": "#fbbf24",
        "--choice-a": "#dc2626", "--choice-b": "#16a34a", "--choice-c": "#fbbf24", "--choice-d": "#7dd3fc",
      },
      effects: {
        background_effect: "aurora",
        progress_style: "peppermint",
        question_frame: "string-lights",
        question_topper: "frost",
        answer_frame: "frost-vignette",
        answer_topper: "snowdrifts",
        banner_frame: "default",
        banner_topper: "none",
        choice_badges: "ornaments-gold",
      },
    },
  };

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

  function todayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  // ------------------------------------------------------------------
  // Device Settings (local theme override + reduced motion)
  // ------------------------------------------------------------------

  function loadDeviceSettings() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_DEVICE_SETTINGS) || "{}");
      const validThemes = new Set(["host", ...Object.keys(THEME_PRESETS)]);
      return {
        themeOverride: validThemes.has(parsed?.themeOverride) ? parsed.themeOverride : "host",
        reducedMotion: Boolean(parsed?.reducedMotion),
      };
    } catch {
      return { themeOverride: "host", reducedMotion: false };
    }
  }

  function saveDeviceSettings(settings) {
    try {
      localStorage.setItem(STORAGE_DEVICE_SETTINGS, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }

  function clearInlineThemeTokens() {
    const root = document.documentElement;
    while (APPLIED_THEME_TOKENS.length) {
      root.style.removeProperty(APPLIED_THEME_TOKENS.pop());
    }
    root.style.removeProperty("--radius-md");
    root.style.removeProperty("font-family");
  }

  function applyEffectiveTheme(hostTheme, hostThemeConfig) {
    if (hostTheme) lastHostTheme = hostTheme;
    if (hostThemeConfig && typeof hostThemeConfig === "object") {
      lastHostThemeConfig = hostThemeConfig;
    }
    const ds = loadDeviceSettings();
    const root = document.documentElement;
    root.setAttribute("data-reduced-motion", ds.reducedMotion ? "true" : "false");

    clearInlineThemeTokens();
    if (ds.themeOverride !== "host") {
      root.setAttribute("data-theme", ds.themeOverride);
      root.setAttribute("data-bg-effect", "none");
      root.setAttribute("data-progress-style", "default");
      root.setAttribute("data-question-frame", "default");
      root.setAttribute("data-question-topper", "none");
      root.setAttribute("data-answer-frame", "default");
      root.setAttribute("data-answer-topper", "none");
      root.setAttribute("data-banner-frame", "default");
      root.setAttribute("data-banner-topper", "none");
      root.setAttribute("data-choice-badges", "rounded");
      return;
    }

    const cfg = lastHostThemeConfig;
    const preset = cfg?.preset || lastHostTheme || "midnight";
    root.setAttribute("data-theme", preset);
    if (cfg) {
      root.setAttribute("data-bg-effect", cfg.background_effect || "none");
      root.setAttribute("data-progress-style", cfg.progress_style || "default");
      root.setAttribute("data-question-frame", cfg.question_frame || "default");
      root.setAttribute("data-question-topper", cfg.question_topper || "none");
      root.setAttribute("data-answer-frame", cfg.answer_frame || "default");
      root.setAttribute("data-answer-topper", cfg.answer_topper || cfg.card_trim || "none");
      root.setAttribute("data-banner-frame", cfg.banner_frame || "default");
      root.setAttribute("data-banner-topper", cfg.banner_topper || "none");
      root.setAttribute("data-choice-badges", cfg.choice_badges || "rounded");
      if (cfg.radius_md) root.style.setProperty("--radius-md", cfg.radius_md);
      if (cfg.font && THEME_FONT_STACKS[cfg.font]) {
        root.style.setProperty("font-family", THEME_FONT_STACKS[cfg.font]);
      }
      if (cfg.tokens && typeof cfg.tokens === "object") {
        Object.entries(cfg.tokens).forEach(([k, v]) => {
          if (v) {
            root.style.setProperty(k, v);
            APPLIED_THEME_TOKENS.push(k);
          }
        });
      }
    } else {
      root.setAttribute("data-bg-effect", "none");
      root.setAttribute("data-progress-style", "default");
      root.setAttribute("data-question-frame", "default");
      root.setAttribute("data-question-topper", "none");
      root.setAttribute("data-answer-frame", "default");
      root.setAttribute("data-answer-topper", "none");
      root.setAttribute("data-banner-frame", "default");
      root.setAttribute("data-banner-topper", "none");
      root.setAttribute("data-choice-badges", "rounded");
    }
  }

  // ------------------------------------------------------------------
  // Utilities & Profile Store
  // ------------------------------------------------------------------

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

  function normalizeNameKey(name) {
    return String(name ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "");
  }

  function findNameConflict(candidate, existingList) {
    const clean = String(candidate ?? "").trim();
    if (!clean) return null;
    const key = normalizeNameKey(clean);
    let similar = null;
    for (const item of existingList || []) {
      if (!item || typeof item.name !== "string") continue;
      const other = item.name.trim();
      if (other === clean) {
        return { kind: "exact", match: item };
      }
      if (!similar && key && normalizeNameKey(other) === key) {
        similar = item;
      }
    }
    return similar ? { kind: "similar", match: similar } : null;
  }

  function showNameConflictModal({ kind, attemptedName, existingPlayer, onUseExisting, onCreateAnyway }) {
    let modal = $("name-conflict-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "name-conflict-modal";
      modal.className = "modal-backdrop hidden";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-label", "Player name warning");
      modal.innerHTML = `
        <div class="modal-card" style="max-width: 420px;">
          <div class="menu-modal-header">
            <h2 id="nc-title" style="margin: 0;">Name Already Taken</h2>
          </div>
          <p id="nc-message" style="margin: 0 0 18px; color: var(--text-muted); line-height: 1.45;"></p>
          <div class="form-grid" id="nc-actions"></div>
        </div>
      `;
      document.body.appendChild(modal);
    }

    const titleEl = $("nc-title");
    const msgEl = $("nc-message");
    const actionsEl = $("nc-actions");
    actionsEl.innerHTML = "";

    const close = () => modal.classList.add("hidden");

    if (kind === "exact") {
      titleEl.textContent = "Name Already Taken";
      msgEl.textContent = `The name "${attemptedName}" is already in use. Please choose a different name.`;
      const okBtn = document.createElement("button");
      okBtn.type = "button";
      okBtn.className = "btn btn-primary btn-block";
      okBtn.textContent = "Choose Another Name";
      okBtn.addEventListener("click", close);
      actionsEl.appendChild(okBtn);
    } else {
      titleEl.textContent = "Similar Name Found";
      msgEl.textContent = `"${attemptedName}" is very similar to existing player "${existingPlayer.name}". Would you like to use "${existingPlayer.name}" instead, or proceed with creating "${attemptedName}"?`;

      const useBtn = document.createElement("button");
      useBtn.type = "button";
      useBtn.className = "btn btn-primary btn-block";
      useBtn.textContent = `Use "${existingPlayer.name}"`;
      useBtn.addEventListener("click", () => {
        close();
        if (onUseExisting) onUseExisting(existingPlayer);
      });

      const createBtn = document.createElement("button");
      createBtn.type = "button";
      createBtn.className = "btn btn-block";
      createBtn.textContent = `Create "${attemptedName}" Anyway`;
      createBtn.addEventListener("click", () => {
        close();
        if (onCreateAnyway) onCreateAnyway(attemptedName);
      });

      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "btn btn-sm btn-block";
      cancelBtn.textContent = "Cancel";
      cancelBtn.addEventListener("click", close);

      actionsEl.appendChild(useBtn);
      actionsEl.appendChild(createBtn);
      actionsEl.appendChild(cancelBtn);
    }

    modal.classList.remove("hidden");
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

  function normalizeAnswerHistory(raw) {
    const out = {};
    if (!raw || typeof raw !== "object") return out;
    for (const [qid, rec] of Object.entries(raw)) {
      if (!qid || !rec || typeof rec !== "object") continue;
      const choiceIdx = Number(rec.choice_index);
      const correctIdx = Number(rec.correct_index);
      if (!Number.isInteger(choiceIdx) || choiceIdx < 0 || choiceIdx > 3) continue;
      if (!Number.isInteger(correctIdx) || correctIdx < 0 || correctIdx > 3) continue;
      out[qid] = {
        choice_index: choiceIdx,
        correct: Boolean(rec.correct),
        points: Math.max(0, Math.floor(Number(rec.points) || 0)),
        time_bonus: Math.max(0, Math.floor(Number(rec.time_bonus) || 0)),
        correct_index: correctIdx,
        answered_at: Number(rec.answered_at) || 0,
      };
    }
    return out;
  }

  function ensureDailyFresh(profile) {
    const today = todayKey();
    if (profile.dailyDate !== today) {
      profile.dailyDate = today;
      profile.dailyScore = 0;
      profile.lastDailyScoredRoundId = null;
      return true;
    }
    if (!Number.isFinite(profile.dailyScore) || profile.dailyScore < 0) {
      profile.dailyScore = 0;
    }
    return false;
  }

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
    let dirty = false;
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_PROFILES) || "[]");
      if (Array.isArray(parsed)) {
        profiles = parsed
          .filter((p) => p && typeof p.id === "string" && typeof p.name === "string")
          .map((p) => {
            const prof = {
              id: p.id,
              name: p.name,
              lastUsed: Number(p.lastUsed) || 0,
              stats: normalizeStats(p.stats),
              answerHistory: normalizeAnswerHistory(p.answerHistory),
              dailyScore: Number.isFinite(Number(p.dailyScore)) ? Math.max(0, Math.floor(Number(p.dailyScore))) : 0,
              dailyDate: typeof p.dailyDate === "string" ? p.dailyDate : todayKey(),
              lastDailyScoredRoundId: typeof p.lastDailyScoredRoundId === "string" ? p.lastDailyScoredRoundId : null,
            };
            if (ensureDailyFresh(prof)) dirty = true;
            return prof;
          });
      }
    } catch {
      profiles = [];
    }

    let activeId = localStorage.getItem(STORAGE_ACTIVE_PROFILE) || null;
    if (activeId && !profiles.some((p) => p.id === activeId)) {
      activeId = null;
      dirty = true;
    }
    if (!activeId && profiles.length > 0) {
      profiles.sort((a, b) => b.lastUsed - a.lastUsed);
      activeId = profiles[0].id;
      dirty = true;
    }
    if (dirty) saveProfiles(profiles, activeId);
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

  function loadCachedSummary() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_LAST_CUSTOM_SUMMARY) || "null");
      return raw && typeof raw === "object" ? raw : null;
    } catch {
      return null;
    }
  }

  function cacheSummary(summary) {
    if (!summary || typeof summary !== "object") return;
    try {
      localStorage.setItem(STORAGE_LAST_CUSTOM_SUMMARY, JSON.stringify(summary));
    } catch {
      // ignore
    }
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
        const meta =
          typeof entry.answered_count === "number"
            ? `<span class="summary-score-meta">${entry.correct_count ?? 0}/${entry.answered_count} right · +${entry.time_bonus ?? 0} speed</span>`
            : "";
        return `
        <div class="scoreboard-row rank-${entry.rank}">
          <span class="scoreboard-rank">#${entry.rank}</span>
          <span>${escapeHtml(entry.name)}${meta}</span>
          <span class="scoreboard-score tabular">${pts} pts</span>
        </div>`;
      })
      .join("");
  }

  function renderActivePlayerList(listEl, countEl, players, poolSize = 0) {
    if (!listEl) return;
    const items = [...(players || [])].sort((a, b) => {
      const diff = (b.total_score ?? b.score ?? 0) - (a.total_score ?? a.score ?? 0);
      return diff !== 0 ? diff : a.name.localeCompare(b.name);
    });
    if (countEl) countEl.textContent = String(items.length);
    if (items.length === 0) {
      listEl.innerHTML = `<div class="sidebar-empty">No players yet</div>`;
      return;
    }
    listEl.innerHTML = items
      .map((p) => {
        const score = p.total_score ?? p.score ?? 0;
        const classes = ["sidebar-player-row"];
        let statusHtml = "";
        if (p.current_result) {
          if (p.current_result.correct) {
            classes.push("prev-correct");
            statusHtml = `<span class="prev-pill prev-pill-correct" title="Correct (+${p.current_result.points} pts)">✓ +${p.current_result.points}</span>`;
          } else {
            classes.push("prev-wrong");
            statusHtml = `<span class="prev-pill prev-pill-wrong" title="Incorrect (0 pts)">✗ 0</span>`;
          }
        } else if (p.locked_in) {
          classes.push("locked");
          statusHtml = `<span class="lock-pill" title="Answered this round">Answered</span>`;
        } else if (p.previous_answer) {
          if (p.previous_answer.correct) {
            classes.push("prev-correct");
            statusHtml = `<span class="prev-pill prev-pill-correct" title="Previously answered correctly (+${p.previous_answer.points} pts)">Prev ✓ +${p.previous_answer.points}</span>`;
          } else {
            classes.push("prev-wrong");
            statusHtml = `<span class="prev-pill prev-pill-wrong" title="Previously answered incorrectly (0 pts)">Prev ✗ 0</span>`;
          }
        }
        if (!p.connected) classes.push("offline");
        const poolRatioHtml =
          poolSize > 0
            ? `<span class="sidebar-player-answered" title="Questions answered in current pool">A: ${p.pool_answered_count ?? 0}/${poolSize}</span>`
            : "";
        return `
        <div class="${classes.join(" ")}">
          <span class="sidebar-player-left">
            <span class="sidebar-player-name">${escapeHtml(p.name)}</span>
            <span class="sidebar-player-score tabular">${score}</span>
          </span>
          <span class="sidebar-player-meta tabular">
            ${statusHtml}
            ${poolRatioHtml}
          </span>
        </div>`;
      })
      .join("");
  }

  // ==================================================================
  // Unified Slide-Over Menu Drawer & Shared Modals (/, /play, /admin)
  // ==================================================================

  function createUnifiedMenu({ view, callbacks = {} }) {
    let liveState = null;
    let cachedSummary = loadCachedSummary();
    let deleteConfirmId = null;
    let deleteConfirmTimer = null;
    let selectedCustomCategories = new Set();
    let currentSubmenu = "root"; // "root" | "stats" | "profiles"

    // Inject left push-out Drawer (full-page modal on mobile) + Custom Setup & Summary Modals
    const wrapper = document.createElement("div");
    wrapper.innerHTML = `
      <aside class="menu-drawer hidden" id="unified-menu-drawer" role="dialog" aria-label="Navigation menu">
        <div class="menu-drawer-header">
          <div class="menu-drawer-header-left">
            <button type="button" class="btn btn-sm hidden" id="um-back-btn">← Back</button>
            <h2 class="menu-drawer-title" id="um-drawer-title">Menu</h2>
          </div>
          <button type="button" class="btn btn-sm" id="um-close-btn">Close</button>
        </div>

        <div class="menu-drawer-body">
          <!-- ROOT MENU VIEW -->
          <div id="um-view-root" class="drawer-view">
            <a class="menu-nav-row menu-home-row ${view === "home" ? "is-active" : ""}" href="/home">
              <span class="menu-nav-main">
                <span>Trivia Night Home</span>
                <span class="menu-nav-sub">Timer-free hub, profile &amp; how it works</span>
              </span>
              ${view === "home" ? '<span class="menu-badge-active">Active</span>' : '<span class="menu-chevron">›</span>'}
            </a>

            <!-- 1. Player Section (Single-open accordion; open by default) -->
            <details class="drawer-section" name="um-accordion" open>
              <summary class="drawer-section-summary">
                <span>Player</span>
                <span class="drawer-section-meta" id="um-player-mode-label"></span>
              </summary>
              <div class="drawer-section-content">
                <div class="drawer-kv-list">
                  <div class="drawer-kv-row">
                    <span class="drawer-kv-label">Active Player</span>
                    <strong class="drawer-kv-value" id="um-player-name">Guest</strong>
                  </div>
                  <div class="drawer-kv-row">
                    <span class="drawer-kv-label">Rolling Score</span>
                    <strong class="drawer-kv-value tabular accent" id="um-rolling-score">0</strong>
                  </div>
                  <div class="drawer-kv-row">
                    <span class="drawer-kv-label">Daily Score</span>
                    <strong class="drawer-kv-value tabular" id="um-daily-score">0</strong>
                  </div>
                </div>
                <div class="drawer-nav-list">
                  <button type="button" class="menu-nav-row" id="um-open-stats-btn">
                    <span class="menu-nav-main">
                      <span>Full Player Stats</span>
                      <span class="menu-nav-sub" id="um-stats-summary-sub">Accuracy, bonus &amp; missed counts</span>
                    </span>
                    <span class="menu-chevron">›</span>
                  </button>
                  <button type="button" class="menu-nav-row" id="um-open-profiles-btn">
                    <span class="menu-nav-main">
                      <span>Manage Profiles</span>
                      <span class="menu-nav-sub" id="um-profiles-count-sub">Switch, add, or delete players</span>
                    </span>
                    <span class="menu-chevron">›</span>
                  </button>
                </div>
              </div>
            </details>

            <!-- 2. Main Game Section -->
            <details class="drawer-section" name="um-accordion">
              <summary class="drawer-section-summary"><span>Main Game</span></summary>
              <div class="drawer-section-content">
                <div class="drawer-nav-list">
                  <button type="button" class="menu-nav-row" id="um-main-join-btn">
                    <span class="menu-nav-main">
                      <span>Join</span>
                      <span class="menu-nav-sub" id="um-main-join-sub">Play the ongoing clock-synced trivia</span>
                    </span>
                    <span class="menu-badge-active hidden" id="um-main-join-badge">Active</span>
                  </button>
                  <button type="button" class="menu-nav-row" id="um-main-spectate-btn">
                    <span class="menu-nav-main">
                      <span>Spectate</span>
                      <span class="menu-nav-sub" id="um-main-spectate-sub">Tap along unranked without scoring</span>
                    </span>
                    <span class="menu-badge-active hidden" id="um-main-spectate-badge">Active</span>
                  </button>
                </div>
              </div>
            </details>

            <!-- 3. Custom Lobby Section -->
            <details class="drawer-section" name="um-accordion">
              <summary class="drawer-section-summary"><span>Custom Lobby</span></summary>
              <div class="drawer-section-content">
                <div class="drawer-nav-list">
                  <button type="button" class="menu-nav-row" id="um-custom-create-btn">
                    <span class="menu-nav-main">
                      <span>Create</span>
                      <span class="menu-nav-sub">Start a custom round (overrides Main Game)</span>
                    </span>
                  </button>
                  <button type="button" class="menu-nav-row" id="um-custom-join-btn">
                    <span class="menu-nav-main">
                      <span>Join</span>
                      <span class="menu-nav-sub" id="um-custom-join-sub">No active custom room</span>
                    </span>
                    <span class="menu-badge-active hidden" id="um-custom-join-badge">Active</span>
                  </button>
                  <button type="button" class="menu-nav-row" id="um-custom-spectate-btn">
                    <span class="menu-nav-main">
                      <span>Spectate</span>
                      <span class="menu-nav-sub">Watch &amp; tap along unranked</span>
                    </span>
                    <span class="menu-badge-active hidden" id="um-custom-spectate-badge">Active</span>
                  </button>
                  <button type="button" class="menu-nav-row hidden" id="um-prev-summary-btn">
                    <span class="menu-nav-main">
                      <span>Previous Game Summary</span>
                      <span class="menu-nav-sub" id="um-prev-summary-sub">No previous custom game yet</span>
                    </span>
                  </button>
                </div>
              </div>
            </details>

            <!-- 4. Settings Section -->
            <details class="drawer-section" name="um-accordion">
              <summary class="drawer-section-summary"><span>Settings</span></summary>
              <div class="drawer-section-content">
                <div class="drawer-setting-row">
                  <label for="um-device-theme">Device Theme</label>
                  <select id="um-device-theme" class="select">
                    <option value="host">Match Host</option>
                    <option value="midnight">Midnight</option>
                    <option value="amber-studio">Amber Studio</option>
                    <option value="high-contrast">High Contrast</option>
                  </select>
                </div>
                <div class="drawer-setting-row">
                  <label for="um-reduced-motion">Reduced Motion</label>
                  <input type="checkbox" id="um-reduced-motion" style="width: 20px; height: 20px; accent-color: var(--accent);" />
                </div>
                <div class="drawer-setting-row" style="opacity: 0.6;">
                  <span>Sound &amp; Haptics</span>
                  <span class="menu-badge-soon">Coming soon</span>
                </div>
              </div>
            </details>

            <!-- 5. Views & Admin Section -->
            <details class="drawer-section" name="um-accordion">
              <summary class="drawer-section-summary"><span>Views &amp; Admin</span></summary>
              <div class="drawer-section-content">
                <div class="drawer-nav-list">
                  <a class="menu-nav-row ${view === "display" ? "is-active" : ""}" href="/">
                    <span class="menu-nav-main">
                      <span>Spectator Display</span>
                      <span class="menu-nav-sub">Shared live view — unranked (/)</span>
                    </span>
                    ${view === "display" ? '<span class="menu-badge-active">Active</span>' : ""}
                  </a>
                  <a class="menu-nav-row ${view === "admin" ? "is-active" : ""}" href="/admin">
                    <span class="menu-nav-main">
                      <span>Admin Panel</span>
                      <span class="menu-nav-sub">Host controls &amp; question bank (/admin)</span>
                    </span>
                    ${view === "admin" ? '<span class="menu-badge-active">Active</span>' : ""}
                  </a>
                  <button type="button" class="menu-nav-row hidden" id="um-leave-room-btn" style="border-color: var(--danger); background: var(--danger-soft);">
                    <span class="menu-nav-main">
                      <span>Leave Room</span>
                      <span class="menu-nav-sub">Return to quick-join landing screen</span>
                    </span>
                  </button>
                </div>
              </div>
            </details>
          </div>

          <!-- SUBMENU: FULL PLAYER STATS -->
          <div id="um-view-stats" class="drawer-view hidden">
            <div class="submenu-hero">
              <strong id="um-stats-player-name" style="font-size: 1.25rem;">Guest</strong>
              <span class="badge tabular" id="um-accuracy-badge">— acc</span>
            </div>
            <div class="stats-detail-list">
              <div class="stats-detail-row">
                <span>Rolling Score (All-Time)</span>
                <strong class="tabular accent" id="um-stat-rolling">0 pts</strong>
              </div>
              <div class="stats-detail-row">
                <span>Daily Score (Today)</span>
                <strong class="tabular" id="um-stat-daily">0 pts</strong>
              </div>
              <div class="stats-detail-row">
                <span>Accuracy</span>
                <strong class="tabular" id="um-stat-accuracy">—</strong>
              </div>
              <div class="stats-detail-row">
                <span>Correct Answers</span>
                <strong class="tabular" id="um-stat-correct">0</strong>
              </div>
              <div class="stats-detail-row">
                <span>Total Answered</span>
                <strong class="tabular" id="um-stat-answered">0</strong>
              </div>
              <div class="stats-detail-row">
                <span>Time Bonus Earned</span>
                <strong class="tabular" id="um-stat-time-bonus">+0 pts</strong>
              </div>
              <div class="stats-detail-row">
                <span>Missed (Online)</span>
                <strong class="tabular" id="um-stat-miss-on">0</strong>
              </div>
              <div class="stats-detail-row">
                <span>Missed (Offline)</span>
                <strong class="tabular" id="um-stat-miss-off">0</strong>
              </div>
            </div>
          </div>

          <!-- SUBMENU: MANAGE PROFILES -->
          <div id="um-view-profiles" class="drawer-view hidden">
            <p class="menu-nav-sub" style="margin: 0 0 12px;">
              Profiles are stored on this device. Deleting the active player switches to the next most recent profile or a guest.
            </p>
            <div class="profile-list submenu-profile-list" id="um-profile-list"></div>
            <form id="um-add-profile-form" class="add-profile-row" style="margin-top: 12px;">
              <input
                id="um-new-profile-input"
                class="input"
                type="text"
                maxlength="24"
                placeholder="Add player (blank = guest)"
              />
              <button type="submit" class="btn btn-primary btn-sm">Add</button>
            </form>
          </div>
        </div>
      </aside>

      <!-- Custom Game Setup Modal -->
      <div class="modal-backdrop hidden" id="custom-setup-modal" role="dialog" aria-modal="true" aria-label="Create custom game">
        <div class="modal-card">
          <div class="menu-modal-header">
            <h2 style="margin: 0;">Create Custom Game</h2>
            <button type="button" class="btn btn-sm" id="cs-close-btn">Cancel</button>
          </div>
          <div class="form-grid">
            <div>
              <label class="field-label">Timer Preset (Question / Reveal)</label>
              <div class="preset-row">
                <button type="button" class="btn btn-sm um-preset-btn" data-q="20" data-r="5">20s / 5s</button>
                <button type="button" class="btn btn-sm um-preset-btn" data-q="30" data-r="10">30s / 10s</button>
                <button type="button" class="btn btn-sm um-preset-btn" data-q="50" data-r="10">50s / 10s</button>
              </div>
            </div>

            <div class="form-row-2">
              <div>
                <label class="field-label" for="cs-q-duration">Question (s)</label>
                <input id="cs-q-duration" class="input" type="number" min="10" max="60" value="30" />
              </div>
              <div>
                <label class="field-label" for="cs-r-duration">Reveal (s)</label>
                <input id="cs-r-duration" class="input" type="number" min="3" max="20" value="10" />
              </div>
            </div>

            <div>
              <label class="field-label" for="cs-q-count">Question Count</label>
              <select id="cs-q-count" class="select">
                <option value="5">5 Questions</option>
                <option value="10" selected>10 Questions</option>
                <option value="20">20 Questions</option>
              </select>
            </div>

            <div>
              <label class="field-label">Categories (none selected = all active)</label>
              <div class="chip-grid" id="cs-category-chips"></div>
            </div>

            <div class="switch-row">
              <label for="cs-early-reveal" style="font-weight: 600;">
                Early Reveal when everyone answers
              </label>
              <input type="checkbox" id="cs-early-reveal" checked />
            </div>

            <button type="button" class="btn btn-primary btn-block" id="cs-start-btn">
              Start Custom Game
            </button>
          </div>
        </div>
      </div>

      <!-- Previous Custom Game Summary Modal -->
      <div class="modal-backdrop hidden" id="custom-summary-modal" role="dialog" aria-modal="true" aria-label="Previous custom game summary">
        <div class="modal-card">
          <div class="menu-modal-header">
            <h2 style="margin: 0;">Previous Custom Game</h2>
            <button type="button" class="btn btn-sm" id="sum-close-btn">Close</button>
          </div>
          <div class="summary-options-grid" id="sum-options-grid"></div>
          <div class="scoreboard-list" id="sum-scoreboard-list"></div>
        </div>
      </div>
    `;
    document.body.appendChild(wrapper);

    const drawer = $("unified-menu-drawer");
    const setupModal = $("custom-setup-modal");
    const summaryModal = $("custom-summary-modal");

    // Enforce single-open accordion behavior across all browsers
    const accordionSections = Array.from(drawer.querySelectorAll("details.drawer-section"));
    accordionSections.forEach((sec) => {
      sec.addEventListener("toggle", () => {
        if (!sec.open) return;
        accordionSections.forEach((other) => {
          if (other !== sec && other.open) other.open = false;
        });
      });
    });

    // Initialize Device Settings controls
    const ds = loadDeviceSettings();
    $("um-device-theme").value = ds.themeOverride;
    $("um-reduced-motion").checked = ds.reducedMotion;
    applyEffectiveTheme(lastHostTheme);

    $("um-device-theme").addEventListener("change", () => {
      const cur = loadDeviceSettings();
      cur.themeOverride = $("um-device-theme").value;
      saveDeviceSettings(cur);
      applyEffectiveTheme();
    });
    $("um-reduced-motion").addEventListener("change", () => {
      const cur = loadDeviceSettings();
      cur.reducedMotion = $("um-reduced-motion").checked;
      saveDeviceSettings(cur);
      applyEffectiveTheme();
    });

    function getSummary() {
      return liveState?.last_custom_summary || cachedSummary;
    }

    function getProfileContext() {
      if (callbacks.getProfileContext) return callbacks.getProfileContext();
      const loaded = loadProfiles();
      const active = loaded.profiles.find((p) => p.id === loaded.activeId) || null;
      return {
        profiles: loaded.profiles,
        activeId: loaded.activeId,
        activeProfile: active,
        livePlayer: null,
        playMode: "none",
      };
    }

    function renderProfileSection() {
      const ctx = getProfileContext();
      const active = ctx.activeProfile;
      const live = ctx.livePlayer;
      const stats = live
        ? {
            total_score: live.total_score ?? live.score ?? 0,
            correct_count: live.correct_count ?? 0,
            answered_count: live.answered_count ?? 0,
            unanswered_count: live.unanswered_count ?? 0,
            unanswered_offline_count: live.unanswered_offline_count ?? 0,
            time_bonus: live.time_bonus ?? 0,
          }
        : active?.stats || emptyStats();

      const rollingScore = active?.stats?.total_score ?? stats.total_score ?? 0;
      const dailyScore = active ? (ensureDailyFresh(active), active.dailyScore || 0) : 0;
      const accuracyVal =
        stats.answered_count > 0 ? `${Math.round((stats.correct_count / stats.answered_count) * 100)}%` : "—";
      const displayName = live?.name || active?.name || "Guest";

      $("um-player-name").textContent = displayName;
      $("um-stats-player-name").textContent = displayName;
      $("um-player-mode-label").textContent =
        ctx.playMode === "spectating"
          ? "Spectating"
          : ctx.playMode === "playing"
            ? liveState?.mode === "custom"
              ? "Custom Match"
              : "Main Game"
            : "";
      $("um-rolling-score").textContent = `${rollingScore} pts`;
      $("um-daily-score").textContent = `${dailyScore} pts`;
      $("um-stats-summary-sub").textContent = `${stats.correct_count}/${stats.answered_count} right · ${accuracyVal}`;
      $("um-profiles-count-sub").textContent =
        ctx.profiles.length === 1 ? "1 saved profile on this device" : `${ctx.profiles.length} saved profiles on this device`;

      // Full Player Stats submenu fields
      $("um-accuracy-badge").textContent = accuracyVal === "—" ? "— acc" : `${accuracyVal} acc`;
      $("um-stat-rolling").textContent = `${rollingScore} pts`;
      $("um-stat-daily").textContent = `${dailyScore} pts`;
      $("um-stat-accuracy").textContent = accuracyVal;
      $("um-stat-correct").textContent = String(stats.correct_count);
      $("um-stat-answered").textContent = String(stats.answered_count);
      $("um-stat-time-bonus").textContent = `+${stats.time_bonus} pts`;
      $("um-stat-miss-on").textContent = String(stats.unanswered_count);
      $("um-stat-miss-off").textContent = String(stats.unanswered_offline_count);

      const listEl = $("um-profile-list");
      const sorted = [...ctx.profiles].sort((a, b) => b.lastUsed - a.lastUsed);
      if (sorted.length === 0) {
        listEl.innerHTML = `<div style="color: var(--text-muted); font-size: 0.86rem;">No saved profiles yet — Quick Start creates one or add one below.</div>`;
        return;
      }

      listEl.innerHTML = sorted
        .map((p) => {
          const isActive = p.id === ctx.activeId;
          const isConfirm = deleteConfirmId === p.id;
          return `
          <div class="profile-item ${isActive ? "active" : ""}">
            <div style="min-width: 0;">
              <strong style="display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(p.name)}</strong>
              <span class="profile-item-meta tabular">${p.stats.total_score} pts · ${p.stats.correct_count}/${p.stats.answered_count} right</span>
            </div>
            <div class="profile-item-actions">
              <button type="button" class="btn btn-sm ${isActive ? "btn-primary" : ""}" data-um-switch="${escapeHtml(p.id)}">
                ${isActive ? "Active" : "Switch"}
              </button>
              <button type="button" class="btn btn-sm btn-danger" data-um-delete="${escapeHtml(p.id)}">
                ${isConfirm ? "Confirm?" : "Del"}
              </button>
            </div>
          </div>`;
        })
        .join("");

      listEl.querySelectorAll("[data-um-switch]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.umSwitch;
          if (callbacks.onSwitchProfile) {
            callbacks.onSwitchProfile(id);
          } else {
            const loaded = loadProfiles();
            const target = loaded.profiles.find((p) => p.id === id);
            if (!target) return;
            target.lastUsed = Date.now();
            saveProfiles(loaded.profiles, target.id);
            showToast(`Active profile set to ${target.name}`, "success");
            if (callbacks.onProfileChange) callbacks.onProfileChange();
          }
          render();
        });
      });

      listEl.querySelectorAll("[data-um-delete]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.umDelete;
          if (deleteConfirmId !== id) {
            deleteConfirmId = id;
            clearTimeout(deleteConfirmTimer);
            deleteConfirmTimer = setTimeout(() => {
              deleteConfirmId = null;
              renderProfileSection();
            }, 4000);
            renderProfileSection();
            return;
          }
          deleteConfirmId = null;
          clearTimeout(deleteConfirmTimer);
          if (callbacks.onDeleteProfile) {
            callbacks.onDeleteProfile(id);
          } else {
            const loaded = loadProfiles();
            const remaining = loaded.profiles.filter((p) => p.id !== id);
            remaining.sort((a, b) => b.lastUsed - a.lastUsed);
            const nextId = loaded.activeId === id ? (remaining[0]?.id || null) : loaded.activeId;
            saveProfiles(remaining, nextId);
            showToast("Profile deleted.", "info");
            if (callbacks.onProfileChange) callbacks.onProfileChange();
          }
          render();
        });
      });
    }

    function renderNavigationSections() {
      const ctx = getProfileContext();
      const isCustomActive = liveState?.mode === "custom";
      const isPlayingOnPlay = view === "play" && ctx.playMode === "playing";
      const isSpectatingOnPlay = view === "play" && ctx.playMode === "spectating";

      // Main Game section
      const mgJoinBtn = $("um-main-join-btn");
      const mgJoinBadge = $("um-main-join-badge");
      const mgJoinSub = $("um-main-join-sub");
      const mgSpecBtn = $("um-main-spectate-btn");
      const mgSpecBadge = $("um-main-spectate-badge");
      const mgSpecSub = $("um-main-spectate-sub");

      mgJoinBtn.disabled = isCustomActive || (isPlayingOnPlay && !isCustomActive);
      mgJoinBtn.classList.toggle("is-active", isPlayingOnPlay && !isCustomActive);
      mgJoinBadge.classList.toggle("hidden", !(isPlayingOnPlay && !isCustomActive));
      mgJoinSub.textContent = isCustomActive
        ? "Paused while Custom Lobby is active"
        : "Play the ongoing clock-synced trivia";

      mgSpecBtn.disabled = isCustomActive || (isSpectatingOnPlay && !isCustomActive);
      mgSpecBtn.classList.toggle("is-active", isSpectatingOnPlay && !isCustomActive);
      mgSpecBadge.classList.toggle("hidden", !(isSpectatingOnPlay && !isCustomActive));
      mgSpecSub.textContent = isCustomActive
        ? "Paused while Custom Lobby is active"
        : "Tap along unranked without scoring";

      // Custom Lobby section
      const cgJoinBtn = $("um-custom-join-btn");
      const cgJoinBadge = $("um-custom-join-badge");
      const cgJoinSub = $("um-custom-join-sub");
      const cgSpecBtn = $("um-custom-spectate-btn");
      const cgSpecBadge = $("um-custom-spectate-badge");
      const prevBtn = $("um-prev-summary-btn");
      const prevSub = $("um-prev-summary-sub");

      cgJoinBtn.disabled = !isCustomActive || (isPlayingOnPlay && isCustomActive);
      cgJoinBtn.classList.toggle("is-active", isPlayingOnPlay && isCustomActive);
      cgJoinBadge.classList.toggle("hidden", !(isPlayingOnPlay && isCustomActive));
      cgJoinSub.textContent = isCustomActive
        ? `Live: Q${liveState.question_index}/${liveState.total_questions}`
        : "No active custom room";

      if (isCustomActive) {
        cgSpecBtn.classList.remove("hidden");
        prevBtn.classList.add("hidden");
        cgSpecBtn.disabled = isSpectatingOnPlay;
        cgSpecBtn.classList.toggle("is-active", isSpectatingOnPlay);
        cgSpecBadge.classList.toggle("hidden", !isSpectatingOnPlay);
      } else {
        cgSpecBtn.classList.add("hidden");
        prevBtn.classList.remove("hidden");
        const summary = getSummary();
        prevBtn.disabled = !summary;
        if (summary) {
          const cats = summary.categories?.length ? summary.categories.join(", ") : "All categories";
          prevSub.textContent = `${summary.question_count} Qs · ${summary.question_duration}s/${summary.reveal_duration}s · ${cats}`;
        } else {
          prevSub.textContent = "No previous custom game yet";
        }
      }

      // Leave Room button (only when actively playing or spectating on /play)
      const leaveBtn = $("um-leave-room-btn");
      leaveBtn.classList.toggle("hidden", !(view === "play" && ctx.playMode !== "landing"));
    }

    function renderCustomCategoryChips() {
      const container = $("cs-category-chips");
      if (!container) return;
      container.innerHTML = "";
      (liveState?.categories || []).forEach((cat) => {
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

    function renderSummaryModal() {
      const summary = getSummary();
      const optsEl = $("sum-options-grid");
      const listEl = $("sum-scoreboard-list");
      if (!summary) {
        optsEl.innerHTML = "";
        listEl.innerHTML = `<div style="color: var(--text-muted);">No previous custom game recorded yet.</div>`;
        return;
      }
      const when = summary.completed_at
        ? new Date(summary.completed_at * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
        : "";
      const cats = summary.categories?.length ? summary.categories.join(", ") : "All Categories";
      optsEl.innerHTML = [
        `${summary.question_count} Questions`,
        `${summary.question_duration}s / ${summary.reveal_duration}s`,
        `Early Reveal: ${summary.early_reveal ? "ON" : "OFF"}`,
        cats,
        when ? `Ended ${when}` : "",
      ]
        .filter(Boolean)
        .map((label) => `<span class="summary-option-chip">${escapeHtml(label)}</span>`)
        .join("");

      renderScoreboardList(listEl, summary.scoreboard || []);
    }

    function setSubmenu(nextView) {
      currentSubmenu = nextView;
      $("um-view-root").classList.toggle("hidden", nextView !== "root");
      $("um-view-stats").classList.toggle("hidden", nextView !== "stats");
      $("um-view-profiles").classList.toggle("hidden", nextView !== "profiles");
      $("um-back-btn").classList.toggle("hidden", nextView === "root");
      const titleMap = {
        root: "Menu",
        stats: "Full Player Stats",
        profiles: "Manage Profiles",
      };
      $("um-drawer-title").textContent = titleMap[nextView] || "Menu";
      const body = drawer.querySelector(".menu-drawer-body");
      if (body) body.scrollTop = 0;
    }

    function render() {
      renderProfileSection();
      renderNavigationSections();
      renderCustomCategoryChips();
    }

    function open() {
      setSubmenu("root");
      render();
      drawer.classList.remove("hidden");
      document.body.classList.add("menu-open");
    }

    function openSubmenu(submenuName) {
      render();
      setSubmenu(submenuName || "root");
      drawer.classList.remove("hidden");
      document.body.classList.add("menu-open");
    }

    function close() {
      drawer.classList.add("hidden");
      document.body.classList.remove("menu-open");
    }

    function openCustomSetup() {
      close();
      renderCustomCategoryChips();
      setupModal.classList.remove("hidden");
    }

    function closeCustomSetup() {
      setupModal.classList.add("hidden");
    }

    function openSummaryModal() {
      close();
      renderSummaryModal();
      summaryModal.classList.remove("hidden");
    }

    // Wire triggers & submenu / Escape dismissal
    const openBtn = $("open-menu-btn");
    if (openBtn) {
      openBtn.addEventListener("click", () => {
        if (drawer.classList.contains("hidden")) open();
        else close();
      });
    }
    $("um-back-btn").addEventListener("click", () => setSubmenu("root"));
    $("um-open-stats-btn").addEventListener("click", () => {
      renderProfileSection();
      setSubmenu("stats");
    });
    $("um-open-profiles-btn").addEventListener("click", () => {
      renderProfileSection();
      setSubmenu("profiles");
    });
    $("um-close-btn").addEventListener("click", close);
    $("cs-close-btn").addEventListener("click", closeCustomSetup);
    setupModal.addEventListener("click", (e) => {
      if (e.target === setupModal) closeCustomSetup();
    });
    $("sum-close-btn").addEventListener("click", () => summaryModal.classList.add("hidden"));
    summaryModal.addEventListener("click", (e) => {
      if (e.target === summaryModal) summaryModal.classList.add("hidden");
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!setupModal.classList.contains("hidden")) {
          closeCustomSetup();
        } else if (!summaryModal.classList.contains("hidden")) {
          summaryModal.classList.add("hidden");
        } else if (!drawer.classList.contains("hidden")) {
          if (currentSubmenu !== "root") setSubmenu("root");
          else close();
        }
      }
    });

    // Add Profile form with exact & similar name safeguard
    function commitNewProfile(rawName, allowSimilar = false) {
      if (callbacks.onAddProfile) {
        callbacks.onAddProfile(rawName, { allowSimilar });
      } else {
        const loaded = loadProfiles();
        const newName = rawName || `Guest ${Math.floor(100 + Math.random() * 900)}`;
        const newId = `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        loaded.profiles.push({
          id: newId,
          name: newName,
          lastUsed: Date.now(),
          stats: emptyStats(),
          dailyScore: 0,
          dailyDate: todayKey(),
          lastDailyScoredRoundId: null,
        });
        saveProfiles(loaded.profiles, newId);
        showToast(`Created profile ${newName}`, "success");
        if (callbacks.onProfileChange) callbacks.onProfileChange();
      }
      render();
    }

    function useExistingSimilar(existingPlayer) {
      if (callbacks.onUseExistingPlayer) {
        callbacks.onUseExistingPlayer(existingPlayer);
      } else {
        const loaded = loadProfiles();
        const local = loaded.profiles.find((p) => p.id === existingPlayer.id);
        if (local) {
          local.lastUsed = Date.now();
          saveProfiles(loaded.profiles, local.id);
        } else {
          loaded.profiles.push({
            id: existingPlayer.id,
            name: existingPlayer.name,
            lastUsed: Date.now(),
            stats: emptyStats(),
            dailyScore: 0,
            dailyDate: todayKey(),
            lastDailyScoredRoundId: null,
          });
          saveProfiles(loaded.profiles, existingPlayer.id);
        }
        showToast(`Selected ${existingPlayer.name}`, "success");
        if (callbacks.onProfileChange) callbacks.onProfileChange();
      }
      render();
    }

    $("um-add-profile-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const rawName = $("um-new-profile-input").value.trim();
      if (rawName) {
        const ctx = getProfileContext();
        const combined = [...(ctx.profiles || []), ...(liveState?.players || [])];
        const conflict = findNameConflict(rawName, combined);
        if (conflict) {
          showNameConflictModal({
            kind: conflict.kind,
            attemptedName: rawName,
            existingPlayer: conflict.match,
            onUseExisting: (existing) => {
              $("um-new-profile-input").value = "";
              useExistingSimilar(existing);
            },
            onCreateAnyway: (name) => {
              $("um-new-profile-input").value = "";
              commitNewProfile(name, true);
            },
          });
          return;
        }
      }
      $("um-new-profile-input").value = "";
      commitNewProfile(rawName, false);
    });

    // Navigation actions
    function goPlay(action) {
      window.location.href = `/play?action=${encodeURIComponent(action)}`;
    }

    $("um-main-join-btn").addEventListener("click", () => {
      close();
      if (callbacks.onJoin) callbacks.onJoin();
      else goPlay("join");
    });
    $("um-main-spectate-btn").addEventListener("click", () => {
      close();
      if (callbacks.onSpectate) callbacks.onSpectate();
      else goPlay("spectate");
    });
    $("um-custom-create-btn").addEventListener("click", () => {
      if (view === "play") openCustomSetup();
      else goPlay("create-custom");
    });
    $("um-custom-join-btn").addEventListener("click", () => {
      close();
      if (callbacks.onJoin) callbacks.onJoin();
      else goPlay("join");
    });
    $("um-custom-spectate-btn").addEventListener("click", () => {
      close();
      if (callbacks.onSpectate) callbacks.onSpectate();
      else goPlay("spectate");
    });
    $("um-prev-summary-btn").addEventListener("click", openSummaryModal);
    $("um-leave-room-btn").addEventListener("click", () => {
      close();
      if (callbacks.onLeave) callbacks.onLeave();
    });

    // Custom Game modal bindings
    document.querySelectorAll(".um-preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("cs-q-duration").value = btn.dataset.q;
        $("cs-r-duration").value = btn.dataset.r;
      });
    });
    $("cs-start-btn").addEventListener("click", () => {
      const qDur = Math.max(10, Math.min(60, parseInt($("cs-q-duration").value, 10) || 30));
      const rDur = Math.max(3, Math.min(20, parseInt($("cs-r-duration").value, 10) || 10));
      const qCount = parseInt($("cs-q-count").value, 10) || 10;
      const cfg = {
        question_duration: qDur,
        reveal_duration: rDur,
        question_count: qCount,
        categories: Array.from(selectedCustomCategories),
        early_reveal: $("cs-early-reveal").checked,
      };
      closeCustomSetup();
      if (callbacks.onStartCustomGame) {
        callbacks.onStartCustomGame(cfg);
      }
    });

    return {
      open,
      openSubmenu,
      close,
      openCustomSetup,
      setState(s) {
        liveState = s;
        if (s?.last_custom_summary) {
          cachedSummary = s.last_custom_summary;
          cacheSummary(s.last_custom_summary);
        }
        if (!drawer.classList.contains("hidden")) {
          render();
        }
      },
      refresh: render,
    };
  }

  // ==================================================================
  // Shared Unified Stage, Collapsible Rail & Players Modal (/, /play)
  // ==================================================================

  function setupRailAndQrModal(getState) {
    let resolvedJoinUrl = `${window.location.origin}/play`;
    let railCollapsed = false;

    async function refreshQr() {
      try {
        const res = await fetch("/api/join-info");
        if (!res.ok) return;
        const data = await res.json();
        resolvedJoinUrl = data.join_url;
        const stamp = `${data.qr_url}?t=${Date.now()}`;
        const railImg = $("qr-image");
        const modalImg = $("play-qr-image");
        if (railImg) railImg.src = stamp;
        if (modalImg) modalImg.src = stamp;
      } catch {
        // leave default /api/qr
      }
    }

    function updateRailToggleLabel() {
      const btn = $("toggle-rail-btn");
      const label = railCollapsed ? "Show players sidebar" : "Hide players sidebar";
      if (btn) {
        btn.setAttribute("aria-label", label);
        btn.setAttribute("title", railCollapsed ? "Show sidebar" : "Hide sidebar");
      }
    }

    function openQrModal() {
      const s = getState();
      if (s) {
        renderActivePlayerList($("play-modal-player-list"), $("play-modal-player-count"), s.players, s.pool_size || 0);
      }
      refreshQr();
      $("play-qr-modal")?.classList.remove("hidden");
      document.body.classList.add("players-modal-open");
    }

    function closeQrModal() {
      $("play-qr-modal")?.classList.add("hidden");
      document.body.classList.remove("players-modal-open");
    }

    const toggleBtn = $("toggle-rail-btn");
    if (toggleBtn) {
      toggleBtn.addEventListener("click", () => {
        if (window.innerWidth <= 1024) {
          openQrModal();
        } else {
          railCollapsed = !railCollapsed;
          document.body.classList.toggle("rail-collapsed", railCollapsed);
          updateRailToggleLabel();
        }
      });
    }

    const mobilePlayersBtn = $("open-players-mobile-btn");
    if (mobilePlayersBtn) {
      mobilePlayersBtn.addEventListener("click", openQrModal);
    }

    const closeQrBtn = $("close-qr-modal-btn");
    const qrModal = $("play-qr-modal");
    if (closeQrBtn && qrModal) {
      closeQrBtn.addEventListener("click", closeQrModal);
      qrModal.addEventListener("click", (e) => {
        if (e.target === qrModal) closeQrModal();
      });
    }

    const copyBtn = $("copy-join-url-btn");
    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(resolvedJoinUrl);
          showToast("Join link copied!", "success");
        } catch {
          showToast(resolvedJoinUrl, "info");
        }
      });
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && qrModal && !qrModal.classList.contains("hidden")) {
        closeQrModal();
      }
    });

    updateRailToggleLabel();
    refreshQr();
    return { refreshQr, openQrModal };
  }

  function renderUnifiedGameStage(
    s,
    {
      surface,
      localSelectedChoice,
      livePlayer,
      privateReveal = null,
      overlayDismissed = false,
      onJoinClick = null,
      onDismissOverlay = null,
    }
  ) {
    const showQr = s.settings?.show_qr_code !== false;
    const showSidebar = s.settings?.show_player_sidebar !== false;
    const qrDock = $("qr-dock");
    const sidebar = $("display-player-sidebar");
    const rail = $("display-rail");
    const layoutGrid = $("display-layout-grid");

    if (qrDock) qrDock.classList.toggle("hidden", !showQr);
    if (sidebar) sidebar.classList.toggle("hidden", !showSidebar);
    if (rail) {
      rail.classList.toggle("hidden", !showQr && !showSidebar);
      rail.classList.toggle("single-card", showQr !== showSidebar);
    }
    if (layoutGrid) layoutGrid.classList.toggle("no-rail", !showQr && !showSidebar);

    const toggleBtn = $("toggle-rail-btn");
    if (toggleBtn) toggleBtn.classList.toggle("hidden", !showQr && !showSidebar);
    const mobilePlayersBtn = $("open-players-mobile-btn");
    if (mobilePlayersBtn) mobilePlayersBtn.classList.toggle("hidden", !showQr && !showSidebar);

    if (showSidebar) {
      renderActivePlayerList($("display-player-list"), $("sidebar-player-count"), s.players, s.pool_size || 0);
    }
    renderActivePlayerList($("play-modal-player-list"), $("play-modal-player-count"), s.players, s.pool_size || 0);

    const phaseBadge = $("phase-badge");
    const catBadge = $("category-badge");
    const progressBadge = $("question-progress-badge");
    const lockedBadge = $("locked-in-badge");
    const isCustom = s.mode === "custom";

    if (phaseBadge) {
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
    }

    if (catBadge) catBadge.textContent = s.question?.category || "Trivia";
    if (progressBadge) {
      progressBadge.textContent = isCustom
        ? `Question ${s.question_index} of ${s.total_questions}`
        : "Synced to Wall Clock";
    }
    if (lockedBadge) {
      lockedBadge.textContent = `${s.locked_in_count ?? 0} Locked In`;
    }

    const qStage = $("question-stage");
    const sbStage = $("scoreboard-stage");

    if (surface === "landing") {
      qStage.classList.add("hidden");
      sbStage.classList.add("hidden");
      return;
    }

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
    const hiddenMode = Boolean(s.settings?.hidden_answers);
    const activeReveal =
      privateReveal && privateReveal.round_id === s.round_id && typeof privateReveal.correct_index === "number"
        ? privateReveal
        : null;
    const isPublicReveal = isReveal && !hiddenMode && typeof s.question?.correct_index === "number";
    const shouldRevealChoices = isPublicReveal || Boolean(activeReveal);
    const correctIdx = activeReveal
      ? activeReveal.correct_index
      : isPublicReveal
        ? s.question.correct_index
        : null;
    const allowChanges = s.settings?.allow_answer_changes !== false;
    const isPlaying = surface === "play";
    const hasAnswered = isPlaying
      ? Boolean(livePlayer?.locked_in) || localSelectedChoice !== null || Boolean(activeReveal?.already_answered)
      : localSelectedChoice !== null || Boolean(activeReveal);
    const myAnswer = activeReveal
      ? activeReveal.my_choice
      : isPlaying
        ? (livePlayer?.current_answer ?? localSelectedChoice)
        : localSelectedChoice;
    const lockedByReveal = Boolean(activeReveal);

    const banner = $("selection-banner");
    const effectiveFunFact = activeReveal ? activeReveal.fun_fact : isPublicReveal ? s.question?.fun_fact : "";
    const showSpectatorHiddenModal = !isPlaying && isReveal && hiddenMode;

    const progressTrack = $("progress-track");
    const progressTicks = $("progress-ticks");
    if (progressTrack) progressTrack.classList.toggle("has-bonus-ticks", s.phase === "question");
    if (progressTicks) progressTicks.classList.toggle("hidden", s.phase !== "question");

    if (banner) {
      banner.className = "hidden-reveal-overlay hidden";
      banner.innerHTML = "";
      if (showSpectatorHiddenModal) {
        const secs = Math.max(0, Math.ceil(s.remaining_seconds || 0));
        banner.className = "hidden-reveal-overlay";
        banner.innerHTML = `
          <h2 class="next-q-heading">
            <span>Next question in</span>
            <span class="next-q-timer tabular" id="overlay-next-timer">${secs}</span>
          </h2>`;
      }
    }

    const choicesWrap = banner?.closest(".choices-stage-wrap");
    if (choicesWrap) {
      choicesWrap.classList.toggle("is-hidden-reveal", showSpectatorHiddenModal);
    }

    const earnedPts = activeReveal
      ? Number(activeReveal.points) || 0
      : isPlaying && livePlayer
        ? Number(livePlayer.last_points_earned) || 0
        : 0;
    const earnedBonus = activeReveal
      ? Number(activeReveal.time_bonus) || 0
      : isPlaying && livePlayer
        ? Number(livePlayer.last_time_bonus) || 0
        : 0;
    const isPlayerMissedHidden = isReveal && hiddenMode && isPlaying && !shouldRevealChoices;

    const breakdownMap = new Map();
    (s.answer_breakdown || []).forEach((b) => breakdownMap.set(b.choice_index, b.players || []));

    for (let i = 0; i < 4; i++) {
      const btn = document.querySelector(`.display-choice[data-choice="${i}"]`);
      const textEl = $(`choice-text-${i}`);
      const votersEl = $(`choice-voters-${i}`);
      const ptsEl = $(`choice-points-${i}`);
      if (!btn || !textEl) continue;

      textEl.textContent = s.question?.choices?.[i] ?? "—";
      btn.disabled = s.phase !== "question" || lockedByReveal || (hasAnswered && !allowChanges);
      btn.classList.remove("selected", "correct", "wrong", "dimmed");

      if (ptsEl) {
        ptsEl.className = "choice-points-pill tabular hidden";
        ptsEl.textContent = "";
      }

      if (shouldRevealChoices && typeof correctIdx === "number") {
        if (i === correctIdx) {
          btn.classList.add("correct");
        } else if (i === myAnswer) {
          btn.classList.add("wrong");
        } else {
          btn.classList.add("dimmed");
        }
        if (ptsEl && isPlaying && i === myAnswer) {
          if (myAnswer === correctIdx) {
            const basePts = Math.max(0, earnedPts - earnedBonus);
            ptsEl.className = "choice-points-pill tabular is-correct";
            ptsEl.textContent = earnedBonus > 0 ? `+${basePts} pts +${earnedBonus} speed bonus` : `+${basePts} pts`;
          } else {
            ptsEl.className = "choice-points-pill tabular is-wrong";
            ptsEl.textContent = "0 pts";
          }
        }
      } else if (isPlayerMissedHidden) {
        btn.classList.add("dimmed");
      } else if (hasAnswered && myAnswer !== null) {
        if (i === myAnswer) {
          btn.classList.add("selected");
        } else {
          btn.classList.add("dimmed");
        }
      }

      if (votersEl) {
        if (isPublicReveal && s.settings?.show_player_guesses !== false) {
          const voters = breakdownMap.get(i) || [];
          votersEl.innerHTML = voters.map((v) => `<span class="voter-chip">${escapeHtml(v)}</span>`).join("");
        } else {
          votersEl.innerHTML = "";
        }
      }
    }

    // Fun fact & persistent Spectator banner beneath the answer grid (both desktop & mobile)
    const ffBanner = $("fun-fact-banner");
    if (ffBanner) {
      ffBanner.className = "fun-fact-banner hidden";
      if (!isPlaying) {
        // Persistent vertically-stacked Spectating banner (stretches flush with sidebar on desktop)
        const showClassicFact = isPublicReveal && s.settings?.show_fun_fact !== false && Boolean(effectiveFunFact);
        const subText = hiddenMode
          ? "Join the game to answer questions and reveal answers!"
          : "Join the game to score points and track your stats!";
        const inlineFactHtml = showClassicFact
          ? `<div class="spec-banner-fact"><strong>Fun Fact:</strong> <span>${escapeHtml(effectiveFunFact)}</span></div>`
          : "";
        const joinBtnHtml = onJoinClick
          ? `<button type="button" class="spec-join-btn" data-spec-join><span>Join Game</span><span class="spec-join-arrow" aria-hidden="true">→</span></button>`
          : `<a class="spec-join-btn" href="/play?action=join"><span>Join Game</span><span class="spec-join-arrow" aria-hidden="true">→</span></a>`;
        ffBanner.className = "fun-fact-banner spec-persistent-banner";
        ffBanner.innerHTML = `
          <span class="spec-banner-heading">Spectating</span>
          ${inlineFactHtml}
          <p class="spec-banner-sub">${escapeHtml(subText)}</p>
          ${joinBtnHtml}`;
        const specJoinEl = ffBanner.querySelector("[data-spec-join]");
        if (specJoinEl && onJoinClick) specJoinEl.addEventListener("click", onJoinClick);
      } else if (shouldRevealChoices && typeof correctIdx === "number") {
        const showFf = s.settings?.show_fun_fact !== false && Boolean(effectiveFunFact);
        let headline = "";
        if (myAnswer !== null) {
          const isPrev = Boolean(activeReveal?.already_answered);
          const basePts = Math.max(0, earnedPts - earnedBonus);
          const bonusSuffix = earnedBonus > 0 ? ` +${earnedBonus} speed bonus` : "";
          if (myAnswer === correctIdx) {
            ffBanner.classList.add("is-correct");
            headline = isPrev
              ? `Previously Answered · Correct! +${basePts} pts${bonusSuffix}`
              : `Correct! +${basePts} pts${bonusSuffix}`;
          } else {
            ffBanner.classList.add("is-wrong");
            headline = isPrev
              ? "Previously Answered · Not Quite (0 pts)"
              : "Not Quite · 0 pts";
          }
        } else if (isReveal && !hiddenMode) {
          headline = `Time's up — Correct answer: ${CHOICE_LABELS[correctIdx]}`;
        }

        const lines = [];
        if (headline) {
          lines.push(`<div class="reveal-card-headline">${escapeHtml(headline)}</div>`);
        }
        if (showFf) {
          lines.push(`<div class="reveal-card-fact"><strong>Fun Fact:</strong> <span>${escapeHtml(effectiveFunFact)}</span></div>`);
        }
        if (lines.length > 0) {
          ffBanner.innerHTML = lines.join("");
          ffBanner.classList.remove("hidden");
        }
      } else if (isPlayerMissedHidden) {
        ffBanner.classList.add("is-hidden-note");
        ffBanner.innerHTML =
          `<div class="reveal-card-headline">Answer Stayed Hidden</div>` +
          `<div class="reveal-card-fact">You didn't pick an option this round — answer next time to unlock the reveal!</div>`;
        ffBanner.classList.remove("hidden");
      }
    }
  }

  function tickUnifiedVisuals(socket, getState) {
    const serverNow = socket.serverNowSeconds();
    const state = getState();
    const clockEl = $("wall-clock");
    const ampmEl = $("wall-clock-ampm");
    if (clockEl && clockEl.firstChild && ampmEl) {
      const clockFmt = state?.settings?.clock_format || "12h";
      const { main, ampm } = formatClockParts(serverNow * 1000, clockFmt);
      clockEl.firstChild.textContent = main;
      ampmEl.textContent = ampm;
    }

    if (state) {
      const remaining = Math.max(0, state.phase_ends_at - serverNow);
      const duration = Math.max(1, state.phase_duration || 1);
      const ratio = Math.min(1, Math.max(0, remaining / duration));
      const displaySeconds = Math.ceil(remaining);

      const numEl = $("countdown-number");
      const overlayTimerEl = $("overlay-next-timer");
      const box = $("countdown-box");
      const fill = $("progress-fill");
      const label = $("countdown-label");

      if (numEl) numEl.textContent = String(displaySeconds);
      if (overlayTimerEl) overlayTimerEl.textContent = String(displaySeconds);
      if (box) {
        box.classList.toggle("reveal", state.phase === "reveal");
        box.classList.toggle("urgent", state.phase === "question" && remaining <= 10);
      }
      if (fill) {
        fill.classList.toggle("reveal", state.phase === "reveal");
        fill.classList.toggle("urgent", state.phase === "question" && remaining <= 10);
        fill.style.clipPath = `inset(0 0 0 ${((1 - ratio) * 100).toFixed(3)}% round 999px)`;
      }
      if (label) {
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

      const poolBoxEl = $("header-pool-count");
      const poolNumEl = $("header-pool-num");
      const poolDividerEl = poolBoxEl ? poolBoxEl.querySelector(".pool-count-divider") : null;
      const poolTotalEl = $("header-pool-total");
      if (poolBoxEl && poolNumEl && poolTotalEl) {
        const widget = state.settings?.header_widget || "pool_count";
        poolBoxEl.classList.remove("hidden", "is-widget-category", "is-widget-clock");
        if (poolDividerEl) poolDividerEl.classList.add("hidden");
        poolTotalEl.classList.add("hidden");

        if (widget === "none") {
          poolBoxEl.classList.add("hidden");
        } else if (widget === "category") {
          poolBoxEl.classList.add("is-widget-category");
          poolBoxEl.setAttribute("aria-label", "Question category");
          const catText = state.question?.category || "Trivia";
          poolNumEl.textContent = catText;
        } else if (widget === "clock") {
          poolBoxEl.classList.add("is-widget-clock");
          poolBoxEl.setAttribute("aria-label", "Current time");
          const fmt = state.settings?.clock_format || "12h";
          const { main, ampm } = formatClockParts(serverNow * 1000, fmt);
          poolNumEl.textContent = ampm ? `${main} ${ampm}` : main;
        } else {
          poolBoxEl.setAttribute("aria-label", "Question pool progress");
          if (poolDividerEl) poolDividerEl.classList.remove("hidden");
          poolTotalEl.classList.remove("hidden");
          if (state.pool_size > 0 && state.pool_question_number > 0) {
            poolNumEl.textContent = String(state.pool_question_number);
            poolTotalEl.textContent = String(state.pool_size);
          } else {
            poolNumEl.textContent = "—";
            poolTotalEl.textContent = "—";
          }
        }
      }
      // Live "Worth 10 pts +X speed bonus" at top of Player sidebar / modal
      const elapsedRatio = 1 - ratio;
      const liveBonus = elapsedRatio <= 0.25 ? 5 : elapsedRatio <= 0.5 ? 3 : elapsedRatio <= 0.75 ? 1 : 0;
      let ptsBarText = "";
      let ptsBarMode = "is-live";
      if (state.phase === "question") {
        ptsBarText = liveBonus > 0 ? `WORTH 10 PTS +${liveBonus} SPEED BONUS` : "WORTH 10 PTS";
        ptsBarMode = "is-live";
      } else if (state.phase === "reveal") {
        ptsBarText = `ROUND COMPLETE · NEXT Q IN ${displaySeconds}S`;
        ptsBarMode = "is-reveal";
      } else {
        ptsBarText = `NEXT ROUND IN ${displaySeconds}S`;
        ptsBarMode = "is-reveal";
      }
      for (const [barId, txtId] of [
        ["sidebar-points-bar", "sidebar-points-text"],
        ["modal-points-bar", "modal-points-text"],
      ]) {
        const barEl = $(barId);
        const txtEl = $(txtId);
        if (barEl) {
          barEl.classList.toggle("is-live", ptsBarMode === "is-live");
          barEl.classList.toggle("is-reveal", ptsBarMode === "is-reveal");
        }
        if (txtEl) txtEl.textContent = ptsBarText;
      }
    }
  }

  // ==================================================================
  // Spectator Display Controller (/)
  // ==================================================================

  function initDisplay() {
    let state = null;
    let lastRoundId = null;
    let lastPhase = null;
    let localSelectedChoice = null;
    let overlayDismissed = false;
    const menu = createUnifiedMenu({ view: "display" });
    setupRailAndQrModal(() => state);

    function renderState(s) {
      state = s;
      applyEffectiveTheme(s.settings?.theme || "midnight", s.settings?.theme_config);
      if (s.round_id !== lastRoundId) {
        lastRoundId = s.round_id;
        localSelectedChoice = null;
        overlayDismissed = false;
      }
      if (s.phase !== lastPhase) {
        lastPhase = s.phase;
        overlayDismissed = false;
      }
      menu.setState(s);
      renderUnifiedGameStage(s, {
        surface: "spectate",
        localSelectedChoice,
        livePlayer: null,
        privateReveal: null,
        overlayDismissed,
        onDismissOverlay() {
          overlayDismissed = true;
          if (state) renderState(state);
        },
      });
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

    document.querySelectorAll(".display-choice").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!state || state.phase !== "question") return;
        const allowChanges = state.settings?.allow_answer_changes !== false;
        const idx = parseInt(btn.dataset.choice, 10);
        if (localSelectedChoice !== null) {
          if (!allowChanges) return;
          localSelectedChoice = localSelectedChoice === idx ? null : idx;
        } else {
          localSelectedChoice = idx;
        }
        renderState(state);
      });
    });

    function loop() {
      tickUnifiedVisuals(socket, () => state);
      requestAnimationFrame(loop);
    }

    socket.connect();
    requestAnimationFrame(loop);
  }

  // ==================================================================
  // Unified Player / Spectator Controller (/play)
  // ==================================================================

  function initPlay() {
    let state = null;
    let { profiles, activeId } = loadProfiles();
    let mode = "landing"; // "landing" | "playing" | "spectating"
    let playerId = null;
    let playerName = "";
    let pendingCustomConfig = null;
    let pendingAction = new URLSearchParams(window.location.search).get("action");
    let lastRoundId = null;
    let lastPhase = null;
    let localSelectedChoice = null;
    let privateReveal = null;
    let overlayDismissed = false;
    let socketReady = false;
    let socket = null;

    if (pendingAction) {
      history.replaceState({}, "", "/play");
    }

    setupRailAndQrModal(() => state);

    function getActiveProfile() {
      if (!activeId) return null;
      return profiles.find((p) => p.id === activeId) || null;
    }

    function upsertProfile(id, name, statsObj = null, answerHistoryObj = null) {
      let prof = profiles.find((p) => p.id === id);
      if (prof) {
        prof.name = name;
        prof.lastUsed = Date.now();
        ensureDailyFresh(prof);
        if (statsObj) prof.stats = normalizeStats(statsObj);
        if (answerHistoryObj) {
          prof.answerHistory = {
            ...(prof.answerHistory || {}),
            ...normalizeAnswerHistory(answerHistoryObj),
          };
        }
      } else {
        prof = {
          id,
          name,
          lastUsed: Date.now(),
          stats: normalizeStats(statsObj),
          answerHistory: normalizeAnswerHistory(answerHistoryObj),
          dailyScore: 0,
          dailyDate: todayKey(),
          lastDailyScoredRoundId: null,
        };
        profiles.push(prof);
      }
      activeId = id;
      saveProfiles(profiles, activeId);
      return prof;
    }

    function syncMyPlayerFromState(s) {
      if (!playerId || mode !== "playing") return null;
      return (s?.players || []).find((p) => p.id === playerId) || null;
    }

    function showJoinScreen() {
      mode = "landing";
      localSelectedChoice = null;
      privateReveal = null;
      updateSurfaceChrome();
      if (state) renderPlayState(state);
    }

    function updateSurfaceChrome() {
      const prof = getActiveProfile();
      const me = syncMyPlayerFromState(state);
      const surface = mode === "playing" ? "play" : "spectate";
      document.body.setAttribute("data-surface", surface);

      const identityStrip = $("play-identity-strip");
      const centerTitle = $("header-center-title");
      const clockEl = $("wall-clock");
      const surfaceBadge = $("surface-badge");
      const quickJoinBtn = $("spectate-quick-join-btn");

      // Wall clock stays visible in the header on both Spectator & Player views
      if (clockEl) clockEl.classList.remove("hidden");

      if (mode === "playing") {
        if (identityStrip) identityStrip.classList.remove("hidden");
        if (centerTitle) centerTitle.classList.add("hidden");
        if (surfaceBadge) surfaceBadge.textContent = "Playing";
        if (quickJoinBtn) quickJoinBtn.classList.add("hidden");
        const brandEl = $("play-brand-name");
        if (brandEl) brandEl.textContent = me?.name || playerName || prof?.name || "Player";
        const scoreBadgeEl = $("play-score-badge");
        const statsEl = $("play-header-stats");
        if (scoreBadgeEl || statsEl) {
          const score = me ? (me.total_score ?? me.score ?? 0) : (prof?.stats?.total_score ?? 0);
          const correct = me ? (me.correct_count ?? 0) : (prof?.stats?.correct_count ?? 0);
          const answered = me ? (me.answered_count ?? 0) : (prof?.stats?.answered_count ?? 0);
          const bonus = me ? (me.time_bonus ?? 0) : (prof?.stats?.time_bonus ?? 0);
          if (scoreBadgeEl) scoreBadgeEl.textContent = `${score} pts`;
          if (statsEl) statsEl.textContent = `${correct}/${answered} right · +${bonus} spd`;
        }
      } else if (mode === "spectating") {
        if (identityStrip) identityStrip.classList.add("hidden");
        if (centerTitle) {
          centerTitle.textContent = "Spectating";
          centerTitle.classList.remove("hidden");
        }
        if (surfaceBadge) surfaceBadge.textContent = "Spectating · Unranked";
        if (quickJoinBtn) quickJoinBtn.classList.remove("hidden");
      } else {
        if (identityStrip) identityStrip.classList.add("hidden");
        if (centerTitle) {
          centerTitle.textContent = "Join Trivia";
          centerTitle.classList.remove("hidden");
        }
        if (surfaceBadge) surfaceBadge.textContent = "Join Trivia";
        if (quickJoinBtn) quickJoinBtn.classList.add("hidden");
      }

      // Join screen controls: show existing profile pill OR new-name input prominently
      const existingWrap = $("join-existing-profile");
      const newNameWrap = $("join-new-name-wrap");
      if (prof) {
        existingWrap.classList.remove("hidden");
        $("join-active-profile-label").textContent = prof.name;
        newNameWrap.classList.add("hidden");
      } else {
        existingWrap.classList.add("hidden");
        newNameWrap.classList.remove("hidden");
      }
    }

    function performJoinProfile(profile, customCfg = null) {
      pendingCustomConfig = customCfg;
      const payload = profile
        ? {
            type: "join",
            player_id: profile.id,
            name: profile.name,
            stats: {
              ...profile.stats,
              answer_history: profile.answerHistory || {},
            },
          }
        : { type: "join", player_id: null, name: "" };
      if (!socket || !socket.send(payload)) {
        showToast("Still connecting to server, please try again.", "error");
      }
    }

    function handleJoinRequest(customCfg = null) {
      const prof = getActiveProfile();
      if (!prof) {
        // Never silently auto-generate a guest on Join — let them choose a name or hit Join Game
        pendingCustomConfig = customCfg;
        showJoinScreen();
        return;
      }
      performJoinProfile(prof, customCfg);
    }

    const menu = createUnifiedMenu({
      view: "play",
      callbacks: {
        getProfileContext() {
          return {
            profiles,
            activeId,
            activeProfile: getActiveProfile(),
            livePlayer: syncMyPlayerFromState(state),
            playMode: mode,
          };
        },
        onSwitchProfile(targetId) {
          const target = profiles.find((p) => p.id === targetId);
          if (!target) return;
          target.lastUsed = Date.now();
          ensureDailyFresh(target);
          activeId = target.id;
          saveProfiles(profiles, activeId);
          updateSurfaceChrome();
          if (mode === "playing") {
            performJoinProfile(target, null);
          } else {
            showToast(`Selected ${target.name}`, "success");
          }
        },
        onAddProfile(rawName, opts = {}) {
          const allowSimilar = Boolean(opts?.allowSimilar);
          if (mode === "playing" || rawName === "") {
            if (!socket.send({ type: "join", player_id: null, name: rawName, allow_similar: allowSimilar })) {
              showToast("Still connecting to server, please try again.", "error");
            } else {
              menu.close();
            }
          } else {
            const newId = `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
            upsertProfile(newId, rawName, emptyStats());
            updateSurfaceChrome();
            showToast(`Created profile ${rawName}`, "success");
          }
        },
        onUseExistingPlayer(existing) {
          const local = profiles.find((p) => p.id === existing.id);
          if (local) {
            local.lastUsed = Date.now();
            ensureDailyFresh(local);
            activeId = local.id;
            saveProfiles(profiles, activeId);
            if (mode === "playing") {
              performJoinProfile(local, null);
              menu.close();
            } else {
              updateSurfaceChrome();
              showToast(`Selected ${local.name}`, "success");
            }
          } else {
            const created = upsertProfile(existing.id, existing.name, existing.stats || emptyStats());
            if (mode === "playing") {
              performJoinProfile(created, null);
              menu.close();
            } else {
              updateSurfaceChrome();
              showToast(`Selected ${created.name}`, "success");
            }
          }
        },
        onDeleteProfile(delId) {
          const wasActive = activeId === delId;
          profiles = profiles.filter((p) => p.id !== delId);
          profiles.sort((a, b) => b.lastUsed - a.lastUsed);
          if (wasActive) {
            const fallback = profiles[0] || null;
            activeId = fallback ? fallback.id : null;
            saveProfiles(profiles, activeId);
            if (mode === "playing") {
              if (fallback) {
                performJoinProfile(fallback, null);
              } else {
                socket.send({ type: "leave" });
                playerId = null;
                socket.playerId = null;
                showJoinScreen();
              }
            }
          } else {
            saveProfiles(profiles, activeId);
          }
          updateSurfaceChrome();
          showToast("Profile deleted.", "info");
        },
        onJoin() {
          handleJoinRequest(null);
        },
        onSpectate() {
          if (mode === "playing") {
            socket.send({ type: "leave" });
            playerId = null;
            socket.playerId = null;
          }
          mode = "spectating";
          localSelectedChoice = null;
          privateReveal = null;
          if (state) renderPlayState(state);
          showToast("Spectating — answers are just for fun!", "info");
        },
        onLeave() {
          if (mode === "playing") {
            socket.send({ type: "leave" });
          }
          playerId = null;
          socket.playerId = null;
          showJoinScreen();
        },
        onStartCustomGame(cfg) {
          if (mode === "playing") {
            socket.send({ type: "start_custom_game", config: cfg });
          } else {
            handleJoinRequest(cfg);
          }
        },
      },
    });

    function runPendingAction() {
      if (!pendingAction) return;
      const action = pendingAction;
      pendingAction = null;
      if (action === "join") {
        handleJoinRequest(null);
      } else if (action === "spectate") {
        mode = "spectating";
        localSelectedChoice = null;
        if (state) renderPlayState(state);
      } else if (action === "create-custom") {
        menu.openCustomSetup();
      }
    }

    function renderPlayState(s) {
      state = s;
      applyEffectiveTheme(s.settings?.theme || "midnight", s.settings?.theme_config);

      if (s.round_id !== lastRoundId) {
        lastRoundId = s.round_id;
        localSelectedChoice = null;
        overlayDismissed = false;
        if (privateReveal && privateReveal.round_id !== s.round_id) {
          privateReveal = null;
        }
      }
      if (s.phase !== lastPhase) {
        lastPhase = s.phase;
        overlayDismissed = false;
      }

      const me = syncMyPlayerFromState(s);
      if (me && s.mode === "attract") {
        const prof = upsertProfile(me.id, me.name, {
          total_score: me.total_score ?? me.score ?? 0,
          correct_count: me.correct_count ?? 0,
          answered_count: me.answered_count ?? 0,
          unanswered_count: me.unanswered_count ?? 0,
          unanswered_offline_count: me.unanswered_offline_count ?? 0,
          time_bonus: me.time_bonus ?? 0,
          streak: me.streak ?? 0,
        });
        if (
          s.phase === "reveal" &&
          me.last_points_earned > 0 &&
          prof.lastDailyScoredRoundId !== s.round_id
        ) {
          ensureDailyFresh(prof);
          prof.dailyScore += me.last_points_earned;
          prof.lastDailyScoredRoundId = s.round_id;
          saveProfiles(profiles, activeId);
        }
      }

      updateSurfaceChrome();
      menu.setState(s);

      $("join-screen").classList.toggle("hidden", mode !== "landing");
      renderUnifiedGameStage(s, {
        surface: mode === "playing" ? "play" : mode === "spectating" ? "spectate" : "landing",
        localSelectedChoice,
        livePlayer: me,
        privateReveal,
        overlayDismissed,
        onJoinClick: () => handleJoinRequest(null),
        onDismissOverlay: () => {
          overlayDismissed = true;
          if (state) renderPlayState(state);
        },
      });
    }

    socket = new TriviaSocket({
      role: "player",
      playerId: activeId,
      onStatus(online) {
        socketReady = online;
        setConnDot(online, online ? "Live · Connected" : "Reconnecting...");
        if (online) {
          if (mode === "playing" && playerId) {
            const prof = getActiveProfile();
            socket.send({
              type: "join",
              player_id: playerId,
              name: playerName,
              stats: {
                ...(prof?.stats || emptyStats()),
                answer_history: prof?.answerHistory || {},
              },
            });
          } else if (pendingAction) {
            runPendingAction();
          }
        }
      },
      onMessage(msg) {
        if (msg.type === "joined") {
          playerId = msg.player.id;
          playerName = msg.player.name;
          socket.playerId = playerId;
          mode = "playing";
          upsertProfile(
            playerId,
            playerName,
            {
              total_score: msg.player.total_score ?? msg.player.score ?? 0,
              correct_count: msg.player.correct_count ?? 0,
              answered_count: msg.player.answered_count ?? 0,
              unanswered_count: msg.player.unanswered_count ?? 0,
              unanswered_offline_count: msg.player.unanswered_offline_count ?? 0,
              time_bonus: msg.player.time_bonus ?? 0,
              streak: msg.player.streak ?? 0,
            },
            msg.player.answer_history || null
          );
          localSelectedChoice = null;
          privateReveal = null;
          showToast(`Joined as ${playerName}`, "success");
          if (pendingCustomConfig) {
            const cfg = pendingCustomConfig;
            pendingCustomConfig = null;
            socket.send({ type: "start_custom_game", config: cfg });
          }
        } else if (msg.type === "question_reveal") {
          if (!state || msg.round_id === state.round_id) {
            privateReveal = msg;
            if (typeof msg.my_choice === "number") {
              localSelectedChoice = msg.my_choice;
            }
          }
          if (
            mode === "playing" &&
            !msg.unranked &&
            state?.mode === "attract" &&
            msg.question_id &&
            typeof msg.my_choice === "number"
          ) {
            const prof = getActiveProfile();
            if (prof) {
              prof.answerHistory = prof.answerHistory || {};
              prof.answerHistory[msg.question_id] = {
                choice_index: msg.my_choice,
                correct: Boolean(msg.correct),
                points: Math.max(0, Math.floor(Number(msg.points) || 0)),
                time_bonus: Math.max(0, Math.floor(Number(msg.time_bonus) || 0)),
                correct_index: msg.correct_index,
                answered_at: Date.now() / 1000,
              };
              if (
                !msg.already_answered &&
                msg.points > 0 &&
                prof.lastDailyScoredRoundId !== msg.round_id
              ) {
                ensureDailyFresh(prof);
                prof.dailyScore += msg.points;
                prof.lastDailyScoredRoundId = msg.round_id;
              }
              saveProfiles(profiles, activeId);
            }
          }
          if (state) renderPlayState(state);
        } else if (msg.type === "answer_ack") {
          localSelectedChoice = msg.choice_index;
          if (state) renderPlayState(state);
        } else if (msg.type === "stats_reset") {
          const prof = getActiveProfile();
          if (prof && prof.id === playerId) {
            prof.stats = emptyStats();
            prof.answerHistory = {};
            prof.dailyScore = 0;
            prof.lastDailyScoredRoundId = null;
            saveProfiles(profiles, activeId);
          }
          localSelectedChoice = null;
          privateReveal = null;
          showToast(msg.reason || "Your stats were wiped by the host.", "info");
        } else if (msg.type === "kicked") {
          playerId = null;
          showToast(msg.reason || "Removed from session.", "error");
          showJoinScreen();
        } else if (msg.type === "error") {
          if (
            (msg.code === "name_exact_match" || msg.code === "name_similar_match") &&
            msg.existing_player
          ) {
            showNameConflictModal({
              kind: msg.code === "name_exact_match" ? "exact" : "similar",
              attemptedName: msg.attempted_name || "",
              existingPlayer: msg.existing_player,
              onUseExisting: (existing) => {
                const target = upsertProfile(existing.id, existing.name, existing.stats || emptyStats());
                performJoinProfile(target, pendingCustomConfig);
              },
              onCreateAnyway: (name) => {
                socket.send({ type: "join", player_id: null, name, allow_similar: true });
              },
            });
          } else {
            showToast(msg.message || "Action failed.", "error");
          }
        }

        if (msg.state) renderPlayState(msg.state);
      },
    });

    // Event bindings
    function submitJoinName(chosenName, allowSimilar = false) {
      if (!socket.send({ type: "join", player_id: null, name: chosenName, allow_similar: allowSimilar })) {
        showToast("Still connecting to server, please try again.", "error");
        return false;
      }
      if ($("join-name-input")) $("join-name-input").value = "";
      return true;
    }

    $("quick-start-btn").addEventListener("click", () => {
      const prof = getActiveProfile();
      if (prof) {
        performJoinProfile(prof, pendingCustomConfig);
        return;
      }
      const chosenName = ($("join-name-input")?.value || "").trim();
      if (chosenName) {
        const combined = [...profiles, ...(state?.players || [])];
        const conflict = findNameConflict(chosenName, combined);
        if (conflict) {
          showNameConflictModal({
            kind: conflict.kind,
            attemptedName: chosenName,
            existingPlayer: conflict.match,
            onUseExisting: (existing) => {
              if ($("join-name-input")) $("join-name-input").value = "";
              const target = upsertProfile(existing.id, existing.name, existing.stats || emptyStats());
              performJoinProfile(target, pendingCustomConfig);
            },
            onCreateAnyway: (name) => {
              submitJoinName(name, true);
            },
          });
          return;
        }
      }
      submitJoinName(chosenName, false);
    });

    $("spectate-btn").addEventListener("click", () => {
      mode = "spectating";
      localSelectedChoice = null;
      privateReveal = null;
      overlayDismissed = false;
      if (state) renderPlayState(state);
      showToast("Spectating — answers are just for fun!", "info");
    });

    $("join-switch-profile-btn").addEventListener("click", () => menu.open());

    document.querySelectorAll(".display-choice").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (mode === "landing" || !state || state.phase !== "question") return;
        const revealOnAnswer = Boolean(state.settings?.reveal_on_answer);
        const allowChanges = state.settings?.allow_answer_changes !== false;
        const choiceIdx = parseInt(btn.dataset.choice, 10);
        const lockedByPrev = Boolean(
          privateReveal && privateReveal.round_id === state.round_id && privateReveal.already_answered
        );
        if (lockedByPrev) return;
        if (revealOnAnswer && privateReveal && privateReveal.round_id === state.round_id) return;

        if (mode === "playing" && revealOnAnswer) {
          localSelectedChoice = choiceIdx;
          socket.send({ type: "submit_answer", choice_index: choiceIdx });
          renderPlayState(state);
          return;
        }
        if (localSelectedChoice !== null && !allowChanges) return;
        if (localSelectedChoice === choiceIdx) {
          localSelectedChoice = null;
        } else {
          localSelectedChoice = choiceIdx;
        }
        overlayDismissed = false;
        if (mode === "playing") {
          socket.send({ type: "submit_answer", choice_index: choiceIdx });
        }
        renderPlayState(state);
      });
    });

    function loop() {
      tickUnifiedVisuals(socket, () => state);
      requestAnimationFrame(loop);
    }

    updateSurfaceChrome();
    socket.connect();
    if (socketReady && pendingAction) runPendingAction();
    requestAnimationFrame(loop);
  }

  // ==================================================================
  // Admin Control Panel (/admin)
  // ==================================================================

  function initAdmin() {
    let adminPin = sessionStorage.getItem(STORAGE_ADMIN_PIN) || "";
    let questions = [];
    let liveState = null;
    const menu = createUnifiedMenu({ view: "admin" });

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
      applyEffectiveTheme(s.settings?.theme || "midnight", s.settings?.theme_config);
      menu.setState(s);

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
            const prevLabel = p.previous_answer
              ? p.previous_answer.correct
                ? ` · prev ✓ +${p.previous_answer.points}`
                : ` · prev ✗ 0`
              : "";
            const statusTag = p.connected ? "online" : "offline";
            const statusStyle = p.connected ? "color: var(--success);" : "color: var(--text-dim);";
            return `
          <div class="player-item">
            <div style="min-width: 0;">
              <strong>${escapeHtml(p.name)}</strong>
              <span style="font-size: 0.72rem; font-weight: 800; text-transform: uppercase; margin-left: 6px; ${statusStyle}">${statusTag}</span>
              <span style="color: var(--text-muted); font-size: 0.82rem; display: block;">
                ${total} pts · ${correct}/${answered} right · +${bonus} spd · miss ${missOn}/${missOff}
                ${p.locked_in ? " · locked" : prevLabel}
              </span>
            </div>
            <div class="action-row" style="flex-shrink: 0; gap: 6px;">
              <button type="button" class="btn btn-sm" data-wipe="${escapeHtml(p.id)}">Wipe Stats</button>
              <button type="button" class="btn btn-sm btn-danger" data-kick="${escapeHtml(p.id)}">Delete</button>
            </div>
          </div>`;
          })
          .join("");
        pList.querySelectorAll("[data-wipe]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            if (!confirm("Wipe all scores and answer history for this player?")) return;
            try {
              await apiFetch(`/api/admin/session/players/${encodeURIComponent(btn.dataset.wipe)}/reset-stats`, {
                method: "POST",
              });
              showToast("Player stats wiped.", "success");
            } catch (err) {
              showToast(err.message, "error");
            }
          });
        });
        pList.querySelectorAll("[data-kick]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            if (!confirm("Delete this player profile from the session?")) return;
            try {
              await apiFetch(`/api/admin/session/players/${encodeURIComponent(btn.dataset.kick)}`, {
                method: "DELETE",
              });
              showToast("Player deleted.", "success");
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

    let studioThemeConfig = {
      preset: "midnight",
      tokens: {},
      font: "system",
      radius_md: "16px",
      background_effect: "none",
      progress_style: "default",
      question_frame: "default",
      question_topper: "none",
      answer_frame: "default",
      answer_topper: "none",
      banner_frame: "default",
      banner_topper: "none",
      choice_badges: "rounded",
    };

    function renderStudioPreview() {
      const shell = $("ts-live-preview");
      if (!shell) return;
      const preset = THEME_PRESETS[studioThemeConfig.preset] || THEME_PRESETS.midnight;
      const merged = { ...preset.tokens, ...(studioThemeConfig.tokens || {}) };
      shell.style.setProperty("--ts-bg", merged["--bg"]);
      shell.style.setProperty("--ts-bg-elev", merged["--bg-elev"]);
      shell.style.setProperty("--ts-bg-card", merged["--bg-card"]);
      shell.style.setProperty("--ts-border-strong", merged["--border-strong"]);
      shell.style.setProperty("--ts-text", merged["--text"]);
      shell.style.setProperty("--ts-accent", merged["--accent"]);
      shell.style.setProperty("--ts-radius", studioThemeConfig.radius_md || "16px");
      shell.style.fontFamily = THEME_FONT_STACKS[studioThemeConfig.font] || THEME_FONT_STACKS.system;
      shell.setAttribute("data-bg-effect", studioThemeConfig.background_effect || "none");
      shell.setAttribute("data-question-frame", studioThemeConfig.question_frame || "default");
      shell.setAttribute("data-question-topper", studioThemeConfig.question_topper || "none");
      shell.setAttribute("data-answer-frame", studioThemeConfig.answer_frame || "default");
      shell.setAttribute("data-answer-topper", studioThemeConfig.answer_topper || "none");
      shell.setAttribute("data-banner-frame", studioThemeConfig.banner_frame || "default");
      shell.setAttribute("data-banner-topper", studioThemeConfig.banner_topper || "none");

      BANNER_EDITABLE_TOKENS.forEach(([varName]) => {
        const previewVar = `--ts-${varName.slice(2)}`;
        const val = studioThemeConfig.tokens?.[varName];
        if (val) shell.style.setProperty(previewVar, val);
        else shell.style.removeProperty(previewVar);
      });

      const fill = $("ts-preview-progress-fill");
      if (fill) {
        const ps = studioThemeConfig.progress_style;
        if (ps === "peppermint") fill.style.background = "repeating-linear-gradient(-45deg, #dc2626 0 10px, #fff 10px 20px)";
        else if (ps === "gold-ribbon") fill.style.background = "repeating-linear-gradient(-45deg, #991b1b 0 12px, #fbbf24 12px 20px)";
        else if (ps === "aurora") fill.style.background = "linear-gradient(90deg, #38bdf8, #34d399, #a78bfa)";
        else if (ps === "gingerbread") fill.style.background = "repeating-linear-gradient(-45deg, #ef4444 0 8px, #fffdf7 8px 14px, #10b981 14px 20px, #fffdf7 20px 26px)";
        else fill.style.background = merged["--accent"];
      }

      ["--choice-a", "--choice-b", "--choice-c", "--choice-d"].forEach((key, idx) => {
        const tag = $(`ts-tag-${idx}`);
        if (!tag) return;
        tag.style.backgroundColor = merged[key];
        const isOrn = studioThemeConfig.choice_badges.startsWith("ornaments-");
        tag.style.borderRadius = isOrn ? "50%" : "7px";
        tag.style.color = isOrn ? "#ffffff" : "#070b16";
        tag.style.backgroundImage = isOrn
          ? "radial-gradient(circle at 32% 26%, rgba(255,255,255,0.6), rgba(0,0,0,0) 58%, rgba(0,0,0,0.35))"
          : "none";
      });

      const badge = $("ts-active-preset-badge");
      if (badge) badge.textContent = studioThemeConfig.preset;
    }

    function renderStudioChips() {
      const wrap = $("ts-preset-chips");
      if (!wrap) return;
      wrap.innerHTML = "";
      Object.entries(THEME_PRESETS).forEach(([id, preset]) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ts-chip" + (studioThemeConfig.preset === id ? " active" : "");
        btn.innerHTML = `<span class="ts-swatch" style="background:${preset.swatch}"></span><span>${escapeHtml(preset.label)}</span>`;
        btn.addEventListener("click", () => {
          studioThemeConfig = {
            preset: id,
            tokens: {},
            font: studioThemeConfig.font || "system",
            radius_md: studioThemeConfig.radius_md || "16px",
            ...preset.effects,
          };
          if ($("setting-theme")) $("setting-theme").value = id;
          syncStudioControls();
          renderStudioChips();
          renderStudioTokens();
          renderStudioPreview();
        });
        wrap.appendChild(btn);
      });
    }

    function renderStudioTokens() {
      const grid = $("ts-token-grid");
      if (!grid) return;
      grid.innerHTML = "";
      const preset = THEME_PRESETS[studioThemeConfig.preset] || THEME_PRESETS.midnight;
      const merged = { ...preset.tokens, ...(studioThemeConfig.tokens || {}) };
      THEME_EDITABLE_TOKENS.forEach(([varName, label]) => {
        const val = merged[varName] || "#000000";
        const field = document.createElement("label");
        field.className = "ts-token-field";
        field.innerHTML = `
          <span>${escapeHtml(label)}</span>
          <div class="ts-token-row">
            <input type="color" value="${escapeHtml(/^#[0-9a-fA-F]{6}$/.test(val) ? val : "#000000")}" />
            <input type="text" value="${escapeHtml(val)}" />
          </div>`;
        const colorIn = field.querySelector('input[type="color"]');
        const textIn = field.querySelector('input[type="text"]');
        colorIn.addEventListener("input", () => {
          textIn.value = colorIn.value;
          studioThemeConfig.tokens = { ...(studioThemeConfig.tokens || {}), [varName]: colorIn.value };
          renderStudioPreview();
        });
        textIn.addEventListener("change", () => {
          const clean = textIn.value.trim();
          if (/^#[0-9a-fA-F]{6}$/.test(clean)) colorIn.value = clean;
          studioThemeConfig.tokens = { ...(studioThemeConfig.tokens || {}), [varName]: clean };
          renderStudioPreview();
        });
        grid.appendChild(field);
      });

      const bannerGrid = $("ts-banner-token-grid");
      if (bannerGrid) {
        bannerGrid.innerHTML = "";
        const bannerDefaults = {
          "--banner-bg": merged["--bg-card"] || "#131c33",
          "--banner-border": "#f59e0b",
          "--banner-heading": "#fbbf24",
          "--banner-fact-bg": "#0c2538",
          "--banner-fact-border": "#38bdf8",
          "--banner-btn": "#f59e0b",
          "--banner-btn-text": "#1c1002",
        };
        BANNER_EDITABLE_TOKENS.forEach(([varName, label]) => {
          const val = studioThemeConfig.tokens?.[varName] || bannerDefaults[varName] || "#000000";
          const field = document.createElement("label");
          field.className = "ts-token-field";
          field.innerHTML = `
            <span>${escapeHtml(label)}</span>
            <div class="ts-token-row">
              <input type="color" value="${escapeHtml(/^#[0-9a-fA-F]{6}$/.test(val) ? val : "#000000")}" />
              <input type="text" value="${escapeHtml(val)}" />
            </div>`;
          const colorIn = field.querySelector('input[type="color"]');
          const textIn = field.querySelector('input[type="text"]');
          colorIn.addEventListener("input", () => {
            textIn.value = colorIn.value;
            studioThemeConfig.tokens = { ...(studioThemeConfig.tokens || {}), [varName]: colorIn.value };
            renderStudioPreview();
          });
          textIn.addEventListener("change", () => {
            const clean = textIn.value.trim();
            const nextTokens = { ...(studioThemeConfig.tokens || {}) };
            if (!clean) {
              delete nextTokens[varName];
            } else {
              if (/^#[0-9a-fA-F]{6}$/.test(clean)) colorIn.value = clean;
              nextTokens[varName] = clean;
            }
            studioThemeConfig.tokens = nextTokens;
            renderStudioPreview();
          });
          bannerGrid.appendChild(field);
        });
      }
    }

    function syncStudioControls() {
      const map = {
        "ts-bg-effect": "background_effect",
        "ts-progress-style": "progress_style",
        "ts-question-frame": "question_frame",
        "ts-question-topper": "question_topper",
        "ts-answer-frame": "answer_frame",
        "ts-answer-topper": "answer_topper",
        "ts-banner-frame": "banner_frame",
        "ts-banner-topper": "banner_topper",
        "ts-choice-badges": "choice_badges",
        "ts-font": "font",
        "ts-radius": "radius_md",
      };
      Object.entries(map).forEach(([elId, key]) => {
        const el = $(elId);
        if (el && studioThemeConfig[key]) el.value = studioThemeConfig[key];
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
      $("setting-hidden-answers").checked = Boolean(settings.hidden_answers);
      $("setting-reveal-on-answer").checked = Boolean(settings.reveal_on_answer);
      $("setting-early-reveal").checked = Boolean(settings.early_reveal);
      const headerWidgetEl = $("setting-header-widget");
      if (headerWidgetEl) headerWidgetEl.value = settings.header_widget || "pool_count";

      if (settings.theme_config && typeof settings.theme_config === "object") {
        studioThemeConfig = {
          preset: settings.theme_config.preset || settings.theme || "midnight",
          tokens: { ...(settings.theme_config.tokens || {}) },
          font: settings.theme_config.font || "system",
          radius_md: settings.theme_config.radius_md || "16px",
          background_effect: settings.theme_config.background_effect || "none",
          progress_style: settings.theme_config.progress_style || "default",
          question_frame: settings.theme_config.question_frame || "default",
          question_topper: settings.theme_config.question_topper || "none",
          answer_frame: settings.theme_config.answer_frame || "default",
          answer_topper: settings.theme_config.answer_topper || settings.theme_config.card_trim || "none",
          banner_frame: settings.theme_config.banner_frame || "default",
          banner_topper: settings.theme_config.banner_topper || "none",
          choice_badges: settings.theme_config.choice_badges || "rounded",
        };
      } else {
        const presetId = settings.theme || "midnight";
        const preset = THEME_PRESETS[presetId] || THEME_PRESETS.midnight;
        studioThemeConfig = { preset: presetId, tokens: {}, font: "system", radius_md: "16px", ...preset.effects };
      }
      renderStudioChips();
      syncStudioControls();
      renderStudioTokens();
      renderStudioPreview();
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

    $("reset-pool-btn").addEventListener("click", async () => {
      try {
        await apiFetch("/api/admin/session/pool/reset", { method: "POST" });
        showToast("Question pool restarted at Q1.", "success");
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
      const selectedTheme = $("setting-theme").value;
      const syncedThemeConfig =
        selectedTheme !== studioThemeConfig.preset
          ? {
              preset: selectedTheme,
              tokens: {},
              font: studioThemeConfig.font || "system",
              radius_md: studioThemeConfig.radius_md || "16px",
              ...(THEME_PRESETS[selectedTheme]?.effects || THEME_PRESETS.midnight.effects),
            }
          : studioThemeConfig;
      const payload = {
        clock_format: $("setting-clock-format").value,
        theme: selectedTheme,
        theme_config: syncedThemeConfig,
        show_fun_fact: $("setting-show-fun-fact").checked,
        show_player_guesses: $("setting-show-guesses").checked,
        show_qr_code: $("setting-show-qr").checked,
        show_player_sidebar: $("setting-show-player-sidebar").checked,
        allow_answer_changes: $("setting-allow-answer-changes").checked,
        hidden_answers: $("setting-hidden-answers").checked,
        reveal_on_answer: $("setting-reveal-on-answer").checked,
        early_reveal: $("setting-early-reveal").checked,
        header_widget: $("setting-header-widget") ? $("setting-header-widget").value : "pool_count",
        disabled_categories: liveState?.settings?.disabled_categories || [],
      };
      try {
        const saved = await apiFetch("/api/admin/settings", {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        populateSettingsForm(saved);
        showToast("Display settings saved.", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    // Theme Studio bindings
    [
      ["ts-bg-effect", "background_effect"],
      ["ts-progress-style", "progress_style"],
      ["ts-question-frame", "question_frame"],
      ["ts-question-topper", "question_topper"],
      ["ts-answer-frame", "answer_frame"],
      ["ts-answer-topper", "answer_topper"],
      ["ts-banner-frame", "banner_frame"],
      ["ts-banner-topper", "banner_topper"],
      ["ts-choice-badges", "choice_badges"],
      ["ts-font", "font"],
      ["ts-radius", "radius_md"],
    ].forEach(([elId, key]) => {
      const el = $(elId);
      if (el) {
        el.addEventListener("change", () => {
          studioThemeConfig[key] = el.value;
          renderStudioPreview();
        });
      }
    });

    const tsApplyBtn = $("ts-apply-btn");
    if (tsApplyBtn) {
      tsApplyBtn.addEventListener("click", async () => {
        try {
          const updated = await apiFetch("/api/admin/theme", {
            method: "PUT",
            body: JSON.stringify(studioThemeConfig),
          });
          studioThemeConfig = updated;
          if ($("setting-theme")) $("setting-theme").value = updated.preset;
          renderStudioChips();
          renderStudioPreview();
          showToast("Theme applied to live screens & saved to theme.json!", "success");
        } catch (err) {
          showToast(err.message, "error");
        }
      });
    }

    const tsResetBtn = $("ts-reset-btn");
    if (tsResetBtn) {
      tsResetBtn.addEventListener("click", () => {
        const presetId = studioThemeConfig.preset || "midnight";
        const preset = THEME_PRESETS[presetId] || THEME_PRESETS.midnight;
        studioThemeConfig = {
          preset: presetId,
          tokens: {},
          font: "system",
          radius_md: "16px",
          ...preset.effects,
        };
        syncStudioControls();
        renderStudioTokens();
        renderStudioPreview();
        showToast(`Reset studio to ${preset.label} defaults.`, "info");
      });
    }

    const tsExportBtn = $("ts-export-btn");
    if (tsExportBtn) {
      tsExportBtn.addEventListener("click", async () => {
        const jsonText = JSON.stringify(studioThemeConfig, null, 2) + "\n";
        try {
          const blob = new Blob([jsonText], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = "theme.json";
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
        } catch {
          // ignore download errors
        }
        try {
          await navigator.clipboard.writeText(jsonText);
          showToast("Exported theme.json & copied to clipboard.", "success");
        } catch {
          showToast("Downloaded theme.json.", "success");
        }
      });
    }

    const tsImportBtn = $("ts-import-btn");
    const themeImportModal = $("theme-import-modal");
    if (tsImportBtn && themeImportModal) {
      tsImportBtn.addEventListener("click", () => {
        $("theme-import-content").value = JSON.stringify(studioThemeConfig, null, 2);
        $("theme-import-file").value = "";
        themeImportModal.classList.remove("hidden");
      });
      $("close-theme-import-modal-btn").addEventListener("click", () => {
        themeImportModal.classList.add("hidden");
      });
      $("theme-import-file").addEventListener("change", async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        $("theme-import-content").value = await file.text();
      });
      $("theme-import-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          const parsed = JSON.parse($("theme-import-content").value);
          const updated = await apiFetch("/api/admin/theme", {
            method: "PUT",
            body: JSON.stringify(parsed),
          });
          studioThemeConfig = updated;
          if ($("setting-theme")) $("setting-theme").value = updated.preset;
          renderStudioChips();
          syncStudioControls();
          renderStudioTokens();
          renderStudioPreview();
          themeImportModal.classList.add("hidden");
          showToast("Theme JSON imported & applied live!", "success");
        } catch (err) {
          showToast(err.message || "Invalid theme JSON", "error");
        }
      });
    }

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

  // ==================================================================
  // HOME / LOBBY HUB VIEW (/home) — Calm, Timer-Free Profile & Guide
  // ==================================================================

  function initHome() {
    let state = null;

    function renderHomeProfile() {
      const loaded = loadProfiles();
      const active = loaded.profiles.find((p) => p.id === loaded.activeId) || null;
      const stats = active?.stats || emptyStats();
      const rolling = stats.total_score || 0;
      const daily = active ? (ensureDailyFresh(active), active.dailyScore || 0) : 0;
      const accuracy =
        stats.answered_count > 0 ? `${Math.round((stats.correct_count / stats.answered_count) * 100)}%` : "—";

      $("home-player-name").textContent = active?.name || "Guest";
      const countBadge = $("home-profiles-badge");
      if (loaded.profiles.length === 0) {
        countBadge.textContent = "No saved profile yet";
      } else if (loaded.profiles.length === 1) {
        countBadge.textContent = "1 saved profile";
      } else {
        countBadge.textContent = `${loaded.profiles.length} saved profiles`;
      }

      $("home-stat-rolling").textContent = `${rolling} pts`;
      $("home-stat-daily").textContent = `${daily} pts`;
      $("home-stat-accuracy").textContent = accuracy;
      $("home-stat-record").textContent = `${stats.correct_count} / ${stats.answered_count}`;
      $("home-stat-bonus").textContent = `+${stats.time_bonus} pts`;
    }

    function renderHomeState(nextState) {
      state = nextState;
      if (state.settings?.theme) {
        applyEffectiveTheme(state.settings.theme, state.settings.theme_config);
      }
      unifiedMenu.setState(state);

      const onlinePlayers = (state.players || []).filter((p) => p.connected).length;
      const playerLabel =
        onlinePlayers === 0
          ? "Lobby open"
          : onlinePlayers === 1
            ? "1 player online"
            : `${onlinePlayers} players online`;

      const modeLabel = state.mode === "custom" ? "Custom Match Live" : "Main Game Active";
      $("home-live-status-text").textContent = `${modeLabel} · ${playerLabel}`;

      const joinCta = $("home-join-cta");
      if (joinCta) {
        joinCta.textContent = state.mode === "custom" ? "Join Custom Game" : "Join Live Game";
      }

      const cats = (state.categories || []).filter((c) => c.enabled_count > 0);
      const totalQuestions = cats.reduce((sum, c) => sum + (c.enabled_count || 0), 0);
      if (totalQuestions > 0 && cats.length > 0) {
        $("home-bank-summary").textContent =
          `${totalQuestions} active questions across ${cats.length} ${cats.length === 1 ? "category" : "categories"}`;
      }
    }

    const unifiedMenu = createUnifiedMenu({
      view: "home",
      callbacks: {
        onProfileChange: renderHomeProfile,
      },
    });

    $("home-open-stats-btn").addEventListener("click", () => {
      unifiedMenu.openSubmenu("stats");
    });
    $("home-open-profiles-btn").addEventListener("click", () => {
      unifiedMenu.openSubmenu("profiles");
    });

    renderHomeProfile();

    const socket = new TriviaSocket({
      role: "home",
      onStatus(online) {
        setConnDot(online);
        if (!online && !state) {
          $("home-live-status-text").textContent = "Reconnecting to lobby...";
        }
      },
      onMessage(msg) {
        if (msg.state) renderHomeState(msg.state);
      },
    });

    socket.connect();
  }

  // Boot view controller
  applyEffectiveTheme("midnight");
  const view = document.body.getAttribute("data-view");
  if (view === "display") initDisplay();
  else if (view === "home") initHome();
  else if (view === "play") initPlay();
  else if (view === "admin") initAdmin();
})();
