"""End-to-end verification script run against the live trivia container."""

from __future__ import annotations

import asyncio
import json
import sys
import time
import urllib.error
import urllib.request

import websockets

BASE_HTTP = "http://127.0.0.1:8080"
BASE_WS = "ws://127.0.0.1:8080/ws"


def http_req(path: str, method: str = "GET", body: dict | None = None, headers: dict | None = None):
    hdrs = dict(headers or {})
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        hdrs["Content-Type"] = "application/json"
    req = urllib.request.Request(f"{BASE_HTTP}{path}", data=data, headers=hdrs, method=method)
    with urllib.request.urlopen(req, timeout=10) as resp:
        return resp.status, dict(resp.headers), resp.read()


async def wait_for_event(ws, predicate, timeout: float = 10.0):
    deadline = time.monotonic() + timeout
    while True:
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise TimeoutError("Timed out waiting for matching WebSocket event")
        raw = await asyncio.wait_for(ws.recv(), timeout=remaining)
        msg = json.loads(raw)
        if predicate(msg):
            return msg


def _player_by_id(state: dict, pid: str) -> dict:
    for p in state.get("players", []):
        if p["id"] == pid:
            return p
    raise AssertionError(f"Player {pid} not found in state.players: {state.get('players')}")


async def run_all():
    # 1. Health check & tiered scoring unit check
    from app.state import compute_time_bonus
    assert compute_time_bonus(0.0, 50.0) == 5
    assert compute_time_bonus(12.5, 50.0) == 5
    assert compute_time_bonus(12.6, 50.0) == 3
    assert compute_time_bonus(25.0, 50.0) == 3
    assert compute_time_bonus(25.1, 50.0) == 1
    assert compute_time_bonus(37.5, 50.0) == 1
    assert compute_time_bonus(37.6, 50.0) == 0
    assert compute_time_bonus(50.0, 50.0) == 0
    assert compute_time_bonus(22.5, 90.0) == 5
    assert compute_time_bonus(45.0, 90.0) == 3
    assert compute_time_bonus(67.5, 90.0) == 1
    assert compute_time_bonus(67.6, 90.0) == 0
    print("[PASS] Tiered time bonus math verified (5/3/1/0 across 25% quartiles for 50s & 90s)")

    status, _, raw = http_req("/health")
    assert status == 200 and json.loads(raw) == {"status": "ok"}, f"Bad health: {status} {raw}"
    print("[PASS] /health returned ok")

    # 2. All four HTML views + v0.7.0 approved design markers
    for path, markers in [
        ("/", ['data-view="display"', 'data-surface="spectate"', 'id="header-center-title">Spectating<', 'choices-stage-wrap', 'hdr-icon-btn', 'id="progress-ticks"', 'id="sidebar-points-bar"', 'id="choice-points-0"', 'id="wall-clock"', 'id="display-rail"', 'id="qr-dock"', 'id="display-player-sidebar"', 'id="open-menu-btn"', 'id="toggle-rail-btn"', 'id="selection-banner"', '?v=0.7.0']),
        ("/home", ['data-view="home"', 'data-surface="home"', 'Trivia Night', 'Spectator Display', 'home-ambient-bg', 'id="open-menu-btn"', 'id="home-player-name"', 'id="home-open-stats-btn"', 'id="home-open-profiles-btn"', 'id="home-live-pill"', 'home-tidbits-grid', '?v=0.7.0']),
        ("/play", ['data-view="play"', 'id="play-brand-name"', 'id="header-center-title"', 'id="wall-clock"', 'choices-stage-wrap', 'hdr-icon-btn', 'id="progress-ticks"', 'id="sidebar-points-bar"', 'id="choice-points-0"', 'id="join-name-input"', 'id="quick-start-btn"', 'id="spectate-btn"', 'id="open-menu-btn"', 'id="toggle-rail-btn"', 'id="display-rail"', 'id="play-modal-player-list"', '?v=0.7.0']),
        ("/admin", ['data-view="admin"', 'id="setting-show-player-sidebar"', 'id="setting-allow-answer-changes"', 'id="setting-hidden-answers"', 'id="setting-reveal-on-answer"', 'id="setting-early-reveal"', 'id="open-menu-btn"', '?v=0.7.0']),
    ]:
        status, headers, raw = http_req(path)
        text = raw.decode("utf-8")
        assert status == 200, f"Bad status for {path}: {status}"
        cache_ctrl = headers.get("cache-control") or headers.get("Cache-Control") or ""
        assert "no-cache" in cache_ctrl.lower(), f"Missing no-cache header on {path}: {headers}"
        for marker in markers:
            assert marker in text, f"Missing marker {marker} on {path}"
        if path in ("/", "/play"):
            assert "meta-badges" not in text, f"{path} should not contain meta-badges!"
            assert "open-players-mobile-btn" not in text, f"{path} should use unified #toggle-rail-btn!"
        if path == "/play":
            assert "play-score-badge" not in text, "/play header should omit #play-score-badge!"
        if path == "/home":
            assert 'id="countdown-number"' not in text, "/home must not include a countdown timer!"
            assert "TV Display" not in text, "/home should reference Spectator Display, not TV Display!"
        if path == "/":
            assert "TV Display" not in text, "/ should be Spectator Display, not TV Display!"
    print("[PASS] /, /home, /play, /admin views, cache headers, and v0.7.0 markers verified")

    # 3. QR code PNG & SVG + join-info
    status, _, png = http_req("/api/qr")
    assert status == 200 and png.startswith(b"\x89PNG"), "Invalid PNG QR response"
    status, _, svg = http_req("/api/qr?format=svg")
    assert status == 200 and b"<svg" in svg, "Invalid SVG QR response"
    status, _, raw = http_req("/api/join-info")
    join_info = json.loads(raw)
    assert join_info["join_url"].endswith("/play"), f"Unexpected join_url: {join_info}"
    print(f"[PASS] /api/qr (PNG & SVG) and /api/join-info ({join_info['join_url']})")

    # 4. Attract Mode clock sync check (45s question / 15s reveal = 60s cycle)
    status, _, raw = http_req("/api/state")
    st = json.loads(raw)
    sec_in_cycle = int(st["server_time"]) % 60
    expected_phase = "question" if sec_in_cycle < 45 else "reveal"
    assert st["mode"] == "attract", f"Expected attract mode, got {st['mode']}"
    assert st["phase"] == expected_phase, f"Clock phase mismatch: sec={sec_in_cycle}, phase={st['phase']}"
    if st["phase"] == "question":
        assert st["phase_duration"] == 45.0, f"Expected 45s question duration, got {st['phase_duration']}"
        assert st["question"]["correct_index"] is None, "correct_index leaked during question phase!"
    else:
        assert st["phase_duration"] == 15.0, f"Expected 15s reveal duration, got {st['phase_duration']}"
        if st["settings"].get("hidden_answers"):
            assert st["question"]["correct_index"] is None, "correct_index leaked on shared state with hidden_answers ON!"
            assert st["answer_breakdown"] == [], "answer_breakdown leaked with hidden_answers ON!"
        else:
            assert st["question"]["correct_index"] in (0, 1, 2, 3), "correct_index missing during reveal!"
    print(f"[PASS] Attract Mode 45s/15s clock sync verified (sec={sec_in_cycle}/60, phase={st['phase']}, remaining={st['remaining_seconds']:.1f}s, hidden_answers={st['settings'].get('hidden_answers')})")

    # 5. Live WebSocket sync, profile hydration, guest visibility, profile switch & expanded stats
    http_req("/api/admin/session/players/clear", method="POST")

    async with (
        websockets.connect(f"{BASE_WS}?role=display") as ws_disp,
        websockets.connect(f"{BASE_WS}?role=player") as ws_p1,
        websockets.connect(f"{BASE_WS}?role=player") as ws_p2,
        websockets.connect(f"{BASE_WS}?role=player") as ws_p3,
    ):
        init_disp = json.loads(await ws_disp.recv())
        assert init_disp["type"] == "state_update"
        await ws_p1.recv()
        await ws_p2.recv()
        await ws_p3.recv()

        # 5a. Hidden Answers mode (default ON): private reveal for joined players only, repeat lock, previous_answer summary
        cur_q_id = init_disp["state"]["question"]["id"]
        cur_round_id = init_disp["state"]["round_id"]

        # Verify spectators CANNOT reveal answers via local_reveal
        await ws_disp.send(json.dumps({"type": "local_reveal", "round_id": cur_round_id, "choice_index": 1}))
        await ws_disp.send(json.dumps({"type": "ping"}))
        got_pong_no_rev = False
        while not got_pong_no_rev:
            m = json.loads(await asyncio.wait_for(ws_disp.recv(), timeout=5.0))
            assert m.get("type") != "question_reveal", f"Spectator must not receive question_reveal! Got {m}"
            if m.get("type") == "pong":
                got_pong_no_rev = True

        # Player with pre-existing answer_history for the CURRENT question gets locked & flagged with previous_answer
        await ws_p2.send(
            json.dumps(
                {
                    "type": "join",
                    "player_id": "seed-repeat",
                    "name": "RepeatBob",
                    "stats": {
                        "total_score": 15,
                        "correct_count": 1,
                        "answered_count": 1,
                        "unanswered_count": 0,
                        "unanswered_offline_count": 0,
                        "time_bonus": 5,
                        "streak": 1,
                        "answer_history": {
                            cur_q_id: {
                                "choice_index": 0,
                                "correct": True,
                                "points": 15,
                                "time_bonus": 5,
                                "correct_index": 0,
                                "answered_at": time.time() - 3600,
                            }
                        },
                    },
                }
            )
        )
        await wait_for_event(ws_p2, lambda m: m.get("type") == "joined" and m["player"]["id"] == "seed-repeat")
        rep_rev = await wait_for_event(ws_p2, lambda m: m.get("type") == "question_reveal")
        assert rep_rev["already_answered"] is True and rep_rev["points"] == 15 and rep_rev["correct"] is True
        st_rep = json.loads(http_req("/api/state")[2])
        assert st_rep["pool_size"] == 30 and 1 <= st_rep["pool_question_number"] <= 30
        rep_pub = _player_by_id(st_rep, "seed-repeat")
        assert rep_pub["previous_answer"] == {"correct": True, "points": 15, "time_bonus": 5}
        assert rep_pub["pool_answered_count"] == 1
        assert st_rep["question"]["correct_index"] is None, "Shared state must not leak correct_index!"
        # Re-answering a previously answered question is rejected
        if st_rep["phase"] == "question":
            await ws_p2.send(json.dumps({"type": "submit_answer", "choice_index": 2}))
            err_rep = await wait_for_event(ws_p2, lambda m: m.get("type") == "error" and m.get("code") == "already_answered")
            assert "already answered" in err_rep["message"].lower()

        # Verify immediate private reveal on submit_answer in hidden_answers mode (in a Custom Game so phase is always question!)
        await ws_p1.send(
            json.dumps(
                {
                    "type": "join",
                    "player_id": "seed-alice",
                    "name": "Alice",
                    "stats": {
                        "total_score": 28,
                        "correct_count": 2,
                        "answered_count": 3,
                        "unanswered_count": 1,
                        "unanswered_offline_count": 4,
                        "time_bonus": 8,
                        "streak": 2,
                    },
                }
            )
        )
        j1 = await wait_for_event(ws_p1, lambda m: m.get("type") == "joined")
        assert j1["player"]["total_score"] == 28
        await ws_p1.send(
            json.dumps(
                {
                    "type": "start_custom_game",
                    "config": {
                        "question_duration": 15,
                        "reveal_duration": 3,
                        "question_count": 1,
                        "categories": [],
                        "early_reveal": False,
                    },
                }
            )
        )
        cg_hid = await wait_for_event(ws_disp, lambda m: m.get("type") == "phase_change" and m["state"]["mode"] == "custom")
        assert cg_hid["state"]["question"]["correct_index"] is None
        # With default reveal_on_answer=False, submitting an answer does NOT reveal immediately and allows changing/unselecting
        await ws_p1.send(json.dumps({"type": "submit_answer", "choice_index": 2}))
        await wait_for_event(ws_p1, lambda m: m.get("type") == "answer_ack" and m.get("choice_index") == 2 and m.get("revealed") is False)
        await ws_p1.send(json.dumps({"type": "submit_answer", "choice_index": 1}))
        await wait_for_event(ws_p1, lambda m: m.get("type") == "answer_ack" and m.get("choice_index") == 1 and m.get("changed") is True and m.get("revealed") is False)
        await ws_p1.send(json.dumps({"type": "submit_answer", "choice_index": 1}))
        await wait_for_event(ws_p1, lambda m: m.get("type") == "answer_ack" and m.get("choice_index") is None and m.get("unselected") is True)
        await ws_p1.send(json.dumps({"type": "submit_answer", "choice_index": 2}))
        await wait_for_event(ws_p1, lambda m: m.get("type") == "answer_ack" and m.get("choice_index") == 2 and m.get("revealed") is False)
        # Skip to reveal -> NOW player gets private question_reveal, while shared state stays hidden
        rev_hid = json.loads(http_req("/api/admin/session/skip", method="POST")[2])
        p1_rev = await wait_for_event(ws_p1, lambda m: m.get("type") == "question_reveal" and not m.get("already_answered"))
        assert p1_rev["correct_index"] in (0, 1, 2, 3) and p1_rev["my_choice"] == 2 and p1_rev["unranked"] is False
        assert rev_hid["phase"] == "reveal"
        assert rev_hid["question"]["correct_index"] is None, "Shared state leaked correct_index during reveal!"
        assert rev_hid["question"]["fun_fact"] is None, "Shared state leaked fun_fact during reveal!"
        assert rev_hid["answer_breakdown"] == []

        # Enable reveal_on_answer=True and verify instant private reveal & lock on submit
        http_req(
            "/api/admin/settings",
            method="PUT",
            body={
                "clock_format": "12h",
                "theme": "midnight",
                "show_fun_fact": True,
                "show_player_guesses": True,
                "show_qr_code": True,
                "show_player_sidebar": True,
                "allow_answer_changes": True,
                "hidden_answers": True,
                "reveal_on_answer": True,
                "disabled_categories": [],
            },
        )
        await ws_p1.send(
            json.dumps(
                {
                    "type": "start_custom_game",
                    "config": {
                        "question_duration": 15,
                        "reveal_duration": 3,
                        "question_count": 1,
                        "categories": [],
                        "early_reveal": False,
                    },
                }
            )
        )
        await wait_for_event(ws_disp, lambda m: m.get("type") == "phase_change" and m["state"]["mode"] == "custom" and m["state"]["phase"] == "question")
        await ws_p1.send(json.dumps({"type": "submit_answer", "choice_index": 0}))
        p1_inst = await wait_for_event(ws_p1, lambda m: m.get("type") == "question_reveal" and not m.get("already_answered"))
        assert p1_inst["correct_index"] in (0, 1, 2, 3) and p1_inst["my_choice"] == 0
        await ws_p1.send(json.dumps({"type": "submit_answer", "choice_index": 1}))
        await wait_for_event(ws_p1, lambda m: m.get("type") == "error" and "locked in" in m.get("message", "").lower())
        # Return to Attract Mode & confirm Alice's saved stats restored
        http_req("/api/admin/session/attract", method="POST")
        print("[PASS] Hidden answers & reveal_on_answer verified (deferred by default with change/unselect, instant lock when ON, repeat lock, previous_answer badge)")

        # Switch hidden_answers=False to verify classic reveal & allow_answer_changes behavior too
        http_req(
            "/api/admin/settings",
            method="PUT",
            body={
                "clock_format": "12h",
                "theme": "midnight",
                "show_fun_fact": True,
                "show_player_guesses": True,
                "show_qr_code": True,
                "show_player_sidebar": True,
                "allow_answer_changes": True,
                "hidden_answers": False,
                "disabled_categories": [],
            },
        )
        http_req("/api/admin/session/players/clear", method="POST")

        # Player 1 joins with seeded Attract Mode stats (10-pt scale + 5/3/1/0 speed bonus)
        await ws_p1.send(
            json.dumps(
                {
                    "type": "join",
                    "player_id": "seed-alice",
                    "name": "Alice",
                    "stats": {
                        "total_score": 28,
                        "correct_count": 2,
                        "answered_count": 3,
                        "unanswered_count": 1,
                        "unanswered_offline_count": 4,
                        "time_bonus": 8,
                        "streak": 2,
                    },
                }
            )
        )
        j1 = await wait_for_event(ws_p1, lambda m: m.get("type") == "joined")
        assert j1["player"]["total_score"] == 28
        assert j1["player"]["correct_count"] == 2
        assert j1["player"]["unanswered_offline_count"] == 4
        print("[PASS] Attract Mode profile stats hydration verified (Alice seeded with 28 pts)")

        # Exact & similar player name safeguard check against "Alice"
        await ws_p2.send(json.dumps({"type": "join", "player_id": None, "name": "Alice"}))
        err_exact = await wait_for_event(ws_p2, lambda m: m.get("type") == "error" and m.get("code") == "name_exact_match")
        assert err_exact["existing_player"]["name"] == "Alice"

        await ws_p2.send(json.dumps({"type": "join", "player_id": None, "name": "a.l i-c e!"}))
        err_sim = await wait_for_event(ws_p2, lambda m: m.get("type") == "error" and m.get("code") == "name_similar_match")
        assert err_sim["existing_player"]["name"] == "Alice"

        # Proceeding with allow_similar=True succeeds
        await ws_p2.send(json.dumps({"type": "join", "player_id": None, "name": "a.l i-c e!", "allow_similar": True}))
        j_sim_ok = await wait_for_event(ws_p2, lambda m: m.get("type") == "joined" and m["player"]["name"] == "a.l i-c e!")
        assert j_sim_ok["player"]["id"] != "seed-alice"
        print("[PASS] Name conflict safeguard verified (exact rejected, similar warned & overridable)")

        # Player 2 joins as auto-generated guest (player_id: null)
        await ws_p2.send(json.dumps({"type": "join", "player_id": None, "name": ""}))
        j2 = await wait_for_event(ws_p2, lambda m: m.get("type") == "joined")
        guest_id = j2["player"]["id"]
        guest_name = j2["player"]["name"]
        assert guest_name, "Guest name should be auto-generated"
        st_check = json.loads(http_req("/api/state")[2])
        guest_in_state = _player_by_id(st_check, guest_id)
        assert guest_in_state["name"] == guest_name
        print(f"[PASS] Guest player visible in state/admin ({guest_name})")

        # Player 3 joins, then switches profile on the same socket -> old profile becomes disconnected
        await ws_p3.send(json.dumps({"type": "join", "player_id": "p3-old", "name": "TempOld"}))
        await wait_for_event(ws_p3, lambda m: m.get("type") == "joined" and m["player"]["id"] == "p3-old")
        await ws_p3.send(json.dumps({"type": "join", "player_id": None, "name": "Charlie"}))
        j3 = await wait_for_event(ws_p3, lambda m: m.get("type") == "joined" and m["player"]["name"] == "Charlie")
        p3_id = j3["player"]["id"]
        st_sw = json.loads(http_req("/api/state")[2])
        assert _player_by_id(st_sw, "p3-old")["connected"] is False, "Previous profile should disconnect on switch"
        assert _player_by_id(st_sw, p3_id)["connected"] is True
        print("[PASS] In-socket profile switch disconnects previous profile cleanly")

        # Start a 2-question Custom Game with Early Reveal = False so we can verify unanswered_count (online vs offline)
        await ws_p1.send(
            json.dumps(
                {
                    "type": "start_custom_game",
                    "config": {
                        "question_duration": 10,
                        "reveal_duration": 3,
                        "question_count": 2,
                        "categories": [],
                        "early_reveal": False,
                    },
                }
            )
        )
        cg = await wait_for_event(
            ws_disp,
            lambda m: (
                m.get("type") == "phase_change"
                and m["state"]["mode"] == "custom"
                and m["state"]["phase"] == "question"
                and m["state"]["total_questions"] == 2
                and m["state"]["question_index"] == 1
            ),
        )
        assert cg["state"]["phase"] == "question"
        # Inside Custom Game, stats reset for the match
        assert _player_by_id(cg["state"], "seed-alice")["total_score"] == 0

        # Only Alice answers Q1 (change to 0, unselect 0, then re-select 0 while allow_answer_changes=True); Guest stays connected without answering; TempOld is offline without answering
        await ws_p1.send(json.dumps({"type": "submit_answer", "choice_index": 1}))
        await wait_for_event(ws_p1, lambda m: m.get("type") == "answer_ack" and m.get("choice_index") == 1 and m.get("changed") is False)
        await ws_p1.send(json.dumps({"type": "submit_answer", "choice_index": 0}))
        await wait_for_event(ws_p1, lambda m: m.get("type") == "answer_ack" and m.get("choice_index") == 0 and m.get("changed") is True)
        await ws_p1.send(json.dumps({"type": "submit_answer", "choice_index": 0}))
        await wait_for_event(ws_p1, lambda m: m.get("type") == "answer_ack" and m.get("choice_index") is None and m.get("unselected") is True)
        await ws_p1.send(json.dumps({"type": "submit_answer", "choice_index": 0}))
        await wait_for_event(ws_p1, lambda m: m.get("type") == "answer_ack" and m.get("choice_index") == 0)
        await wait_for_event(ws_disp, lambda m: m.get("type") == "answer_submitted" and m.get("player_id") == "seed-alice")

        # Disable allow_answer_changes and verify further changes are rejected
        http_req(
            "/api/admin/settings",
            method="PUT",
            body={
                "clock_format": "12h",
                "theme": "midnight",
                "show_fun_fact": True,
                "show_player_guesses": True,
                "show_qr_code": True,
                "show_player_sidebar": True,
                "allow_answer_changes": False,
                "hidden_answers": False,
                "disabled_categories": [],
            },
        )
        await ws_p1.send(json.dumps({"type": "submit_answer", "choice_index": 2}))
        await wait_for_event(ws_p1, lambda m: m.get("type") == "error" and "locked in" in m.get("message", "").lower())
        # Restore allow_answer_changes=True
        http_req(
            "/api/admin/settings",
            method="PUT",
            body={
                "clock_format": "12h",
                "theme": "midnight",
                "show_fun_fact": True,
                "show_player_guesses": True,
                "show_qr_code": True,
                "show_player_sidebar": True,
                "allow_answer_changes": True,
                "hidden_answers": False,
                "disabled_categories": [],
            },
        )
        print("[PASS] allow_answer_changes toggle verified (change & unselect allowed when ON, rejected when OFF)")

        # Admin skip advances Q1 straight to reveal and scores Q1
        skip_snap = json.loads(http_req("/api/admin/session/skip", method="POST")[2])
        assert skip_snap["phase"] == "reveal"
        alice_q1 = _player_by_id(skip_snap, "seed-alice")
        guest_q1 = _player_by_id(skip_snap, guest_id)
        old_q1 = _player_by_id(skip_snap, "p3-old")
        assert alice_q1["answered_count"] == 1
        assert alice_q1["unanswered_count"] == 0
        if alice_q1["correct_count"] == 1:
            assert alice_q1["last_points_earned"] == 10 + alice_q1["last_time_bonus"]
            assert alice_q1["last_time_bonus"] in (5, 3, 1, 0)
            assert alice_q1["total_score"] == alice_q1["last_points_earned"]
        else:
            assert alice_q1["total_score"] == 0
        assert guest_q1["answered_count"] == 0 and guest_q1["unanswered_count"] == 1 and guest_q1["unanswered_offline_count"] == 0
        assert old_q1["answered_count"] == 0 and old_q1["unanswered_offline_count"] == 1 and old_q1["unanswered_count"] == 0
        print("[PASS] Expanded stats verified (answered_count, unanswered_count online vs offline)")

        # Advance to Q2, Q2 reveal, then Scoreboard -> verify last_custom_summary populated
        http_req("/api/admin/session/skip", method="POST")  # -> Q2 question
        q2 = await wait_for_event(
            ws_disp, lambda m: m.get("type") == "phase_change" and m["state"]["question_index"] == 2
        )
        assert q2["state"]["mode"] == "custom"
        http_req("/api/admin/session/skip", method="POST")  # -> Q2 reveal
        await wait_for_event(
            ws_disp, lambda m: m.get("type") == "phase_change" and m["state"]["phase"] == "reveal" and m["state"]["question_index"] == 2
        )
        sb_snap = json.loads(http_req("/api/admin/session/skip", method="POST")[2])  # -> scoreboard
        assert sb_snap["phase"] == "scoreboard", f"Expected scoreboard, got {sb_snap['phase']}"
        summary = sb_snap.get("last_custom_summary")
        assert summary is not None, "Expected last_custom_summary after custom game scoreboard!"
        assert summary["question_count"] == 2
        assert summary["question_duration"] == 10
        assert summary["reveal_duration"] == 3
        assert summary["early_reveal"] is False
        assert len(summary["scoreboard"]) >= 2
        print("[PASS] Custom Game scoreboard captured last_custom_summary with options and rankings")

        # Force return to Attract Mode -> Alice's Attract stats restored AND last_custom_summary persists
        attract_snap = json.loads(http_req("/api/admin/session/attract", method="POST")[2])
        assert attract_snap["mode"] == "attract"
        assert attract_snap.get("last_custom_summary") is not None, "last_custom_summary should persist in Attract Mode!"
        assert attract_snap["last_custom_summary"]["question_count"] == 2
        alice_restored = _player_by_id(attract_snap, "seed-alice")
        assert alice_restored["total_score"] == 28, f"Expected Alice Attract stats restored, got {alice_restored}"
        assert alice_restored["correct_count"] == 2
        print("[PASS] Returning to Attract Mode restores saved stats and retains last_custom_summary")

    # 6. Admin API CRUD, 30-question bank integrity, import, category toggle, settings, skip, clear players
    status, _, raw = http_req("/api/admin/questions")
    qdata = json.loads(raw)
    qs = qdata["questions"]
    cats = qdata["categories"]
    assert len(qs) == 30, f"Expected 30 seeded questions, got {len(qs)}"
    assert len(cats) == 6, f"Expected 6 categories, got {len(cats)}"
    assert len({q["id"] for q in qs}) == 30, "Duplicate question IDs found!"
    assert len({q["prompt"].strip().casefold() for q in qs}) == 30, "Duplicate question prompts found!"
    for q in qs:
        assert len(q["choices"]) == 4 and q["correct_index"] in (0, 1, 2, 3)
    print("[PASS] Question bank verified (30 unique questions across 6 categories)")

    status, _, raw = http_req(
        "/api/admin/questions",
        method="POST",
        body={
            "category": "Test Pack",
            "prompt": "What is 2 + 2?",
            "choices": ["3", "4", "5", "6"],
            "correct_index": 1,
            "fun_fact": "Basic arithmetic!",
            "enabled": True,
        },
    )
    assert status == 201
    qid = json.loads(raw)["id"]

    status, _, raw = http_req(
        f"/api/admin/questions/{qid}",
        method="PUT",
        body={"enabled": False, "prompt": "Updated 2 + 2?"},
    )
    assert status == 200 and json.loads(raw)["prompt"] == "Updated 2 + 2?"
    status, _, raw = http_req(f"/api/admin/questions/{qid}", method="DELETE")
    assert status == 200

    # Bulk JSON & CSV import then clean up
    status, _, raw = http_req(
        "/api/admin/questions/import",
        method="POST",
        body={
            "format": "json",
            "content": json.dumps(
                [
                    {
                        "id": "tmp-json-1",
                        "category": "Temp",
                        "prompt": "JSON temp question?",
                        "choices": ["A", "B", "C", "D"],
                        "correct_index": 0,
                    }
                ]
            ),
        },
    )
    assert status == 200 and json.loads(raw)["added"] == 1
    http_req("/api/admin/questions/tmp-json-1", method="DELETE")

    status, _, raw = http_req(
        "/api/admin/questions/import",
        method="POST",
        body={
            "format": "csv",
            "content": "id,category,prompt,choice_a,choice_b,choice_c,choice_d,correct_index,fun_fact\n"
            "tmp-csv-1,Temp,CSV temp question?,One,Two,Three,Four,B,Imported via CSV",
        },
    )
    assert status == 200 and json.loads(raw)["added"] == 1
    http_req("/api/admin/questions/tmp-csv-1", method="DELETE")

    status, _, raw = http_req(
        "/api/admin/settings",
        method="PUT",
        body={
            "clock_format": "24h",
            "theme": "amber-studio",
            "show_fun_fact": True,
            "show_player_guesses": True,
            "show_qr_code": True,
            "show_player_sidebar": False,
            "disabled_categories": [],
        },
    )
    assert status == 200 and json.loads(raw)["show_player_sidebar"] is False
    # Test Attract Mode early_reveal toggle
    http_req("/api/admin/session/players/clear", method="POST")
    status, _, raw = http_req(
        "/api/admin/settings",
        method="PUT",
        body={
            "clock_format": "12h",
            "theme": "midnight",
            "show_fun_fact": True,
            "show_player_guesses": True,
            "show_qr_code": True,
            "show_player_sidebar": True,
            "allow_answer_changes": True,
            "hidden_answers": True,
            "reveal_on_answer": False,
            "early_reveal": True,
            "disabled_categories": [],
        },
    )
    assert status == 200 and json.loads(raw)["early_reveal"] is True
    # Ensure we are in question phase
    cur = json.loads(http_req("/api/state")[2])
    if cur["phase"] != "question":
        http_req("/api/admin/session/skip", method="POST")
        cur = json.loads(http_req("/api/state")[2])
    if cur["phase"] == "question":
        async with websockets.connect(BASE_WS) as ws_e1, websockets.connect(BASE_WS) as ws_e2:
            await ws_e1.send(json.dumps({"type": "join", "name": "Early1", "player_id": "early-1"}))
            await wait_for_event(ws_e1, lambda m: m.get("type") == "joined")
            await ws_e2.send(json.dumps({"type": "join", "name": "Early2", "player_id": "early-2"}))
            await wait_for_event(ws_e2, lambda m: m.get("type") == "joined")
            await ws_e1.send(json.dumps({"type": "submit_answer", "choice_index": 0}))
            await wait_for_event(ws_e1, lambda m: m.get("type") == "answer_submitted" and m.get("player_id") == "early-1")
            st_mid = json.loads(http_req("/api/state")[2])
            assert st_mid["phase"] == "question", "Should not reveal while Early2 has not answered"
            await ws_e2.send(json.dumps({"type": "submit_answer", "choice_index": 1}))
            rev_evt = await wait_for_event(
                ws_e2, lambda m: m.get("type") == "phase_change" and m.get("reason") == "early_reveal"
            )
            assert rev_evt["state"]["phase"] == "reveal"
        print("[PASS] Attract mode early_reveal skips to reveal when all active players answer")
    else:
        print("[SKIP] Attract mode early_reveal test (wall clock currently in reveal phase)")

    # Restore defaults (including hidden_answers=True, reveal_on_answer=False, early_reveal=False)
    http_req(
        "/api/admin/settings",
        method="PUT",
        body={
            "clock_format": "12h",
            "theme": "midnight",
            "show_fun_fact": True,
            "show_player_guesses": True,
            "show_qr_code": True,
            "show_player_sidebar": True,
            "allow_answer_changes": True,
            "hidden_answers": True,
            "reveal_on_answer": False,
            "early_reveal": False,
            "disabled_categories": [],
        },
    )

    status, _, raw = http_req("/api/admin/session/players/clear", method="POST")
    assert status == 200 and len(json.loads(raw)["players"]) == 0
    print("[PASS] Admin API CRUD, JSON/CSV import, settings (incl sidebar & early_reveal toggles), clear players verified")


def run_pin_check(pin: str):
    status, _, raw = http_req("/api/admin/auth-status")
    assert json.loads(raw)["pin_required"] is True
    try:
        http_req("/api/admin/questions")
        raise AssertionError("Expected 401 without X-Admin-Pin")
    except urllib.error.HTTPError as exc:
        assert exc.code == 401
    status, _, raw = http_req("/api/admin/questions", headers={"X-Admin-Pin": pin})
    assert status == 200
    print("[PASS] ADMIN_PIN protection verified (401 without PIN, 200 with valid PIN)")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--pin-check":
        run_pin_check(sys.argv[2])
    else:
        asyncio.run(run_all())
