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


async def run_all():
    # 1. Health check
    status, _, raw = http_req("/health")
    assert status == 200 and json.loads(raw) == {"status": "ok"}, f"Bad health: {status} {raw}"
    print("[PASS] /health returned ok")

    # 2. All three HTML views
    for path, marker in [
        ("/", "data-view=\"display\""),
        ("/play", "data-view=\"play\""),
        ("/admin", "data-view=\"admin\""),
    ]:
        status, _, raw = http_req(path)
        text = raw.decode("utf-8")
        assert status == 200 and marker in text, f"Bad view {path}"
    print("[PASS] /, /play, /admin views served")

    # 3. QR code PNG & SVG + join-info
    status, hdrs, png = http_req("/api/qr")
    assert status == 200 and png.startswith(b"\x89PNG"), "Invalid PNG QR response"
    status, hdrs, svg = http_req("/api/qr?format=svg")
    assert status == 200 and b"<svg" in svg, "Invalid SVG QR response"
    status, _, raw = http_req("/api/join-info")
    join_info = json.loads(raw)
    assert join_info["join_url"].endswith("/play"), f"Unexpected join_url: {join_info}"
    print(f"[PASS] /api/qr (PNG & SVG) and /api/join-info ({join_info['join_url']})")

    # 4. Attract Mode clock sync check
    status, _, raw = http_req("/api/state")
    st = json.loads(raw)
    sec_in_min = int(st["server_time"]) % 60
    expected_phase = "question" if sec_in_min < 50 else "reveal"
    assert st["mode"] == "attract", f"Expected attract mode, got {st['mode']}"
    assert st["phase"] == expected_phase, f"Clock phase mismatch: sec={sec_in_min}, phase={st['phase']}"
    if st["phase"] == "question":
        assert st["question"]["correct_index"] is None, "correct_index leaked during question phase!"
    else:
        assert st["question"]["correct_index"] in (0, 1, 2, 3), "correct_index missing during reveal!"
    print(f"[PASS] Attract Mode clock sync verified (sec=:{sec_in_min:02d}, phase={st['phase']}, remaining={st['remaining_seconds']:.1f}s)")

    # 5. Live WebSocket sync + Custom Game + Early Reveal + Scoring
    async with (
        websockets.connect(f"{BASE_WS}?role=display") as ws_disp,
        websockets.connect(f"{BASE_WS}?role=player") as ws_p1,
        websockets.connect(f"{BASE_WS}?role=player") as ws_p2,
    ):
        init_disp = json.loads(await ws_disp.recv())
        assert init_disp["type"] == "state_update"
        await ws_p1.recv()
        await ws_p2.recv()

        # Player 1 joins with custom nickname; Player 2 joins as guest
        await ws_p1.send(json.dumps({"type": "join", "name": "Alice"}))
        j1 = await wait_for_event(ws_p1, lambda m: m.get("type") == "joined")
        await wait_for_event(ws_disp, lambda m: m.get("type") == "player_joined" and m["player"]["name"] == "Alice")

        await ws_p2.send(json.dumps({"type": "join", "name": ""}))
        j2 = await wait_for_event(ws_p2, lambda m: m.get("type") == "joined")
        assert j2["player"]["name"], "Guest name should be auto-generated"
        print(f"[PASS] WebSocket joins verified (Alice & {j2['player']['name']})")

        # Start a 2-question Custom Game with Early Reveal
        await ws_p1.send(
            json.dumps(
                {
                    "type": "start_custom_game",
                    "config": {
                        "question_duration": 10,
                        "reveal_duration": 3,
                        "question_count": 2,
                        "categories": [],
                        "early_reveal": True,
                    },
                }
            )
        )
        cg = await wait_for_event(
            ws_disp, lambda m: m.get("type") == "phase_change" and m["state"]["mode"] == "custom" and m["state"]["question_index"] == 1
        )
        assert cg["state"]["phase"] == "question"
        assert cg["state"]["question"]["correct_index"] is None
        print("[PASS] Custom Game Q1 started")

        # Both players answer -> must trigger immediate Early Reveal
        await ws_p1.send(json.dumps({"type": "submit_answer", "choice_index": 0}))
        await wait_for_event(ws_disp, lambda m: m.get("type") == "answer_submitted" and m.get("player_id") == j1["player"]["id"])

        await ws_p2.send(json.dumps({"type": "submit_answer", "choice_index": 1}))
        rev1 = await wait_for_event(
            ws_disp, lambda m: m.get("type") == "phase_change" and m["state"]["phase"] == "reveal"
        )
        assert rev1.get("reason") == "early_reveal", f"Expected early_reveal, got {rev1.get('reason')}"
        assert rev1["state"]["question"]["correct_index"] in (0, 1, 2, 3)
        assert len(rev1["state"]["answer_breakdown"]) == 4
        print("[PASS] Early Reveal triggered immediately with answer breakdown")

        # Wait for Q2
        q2 = await wait_for_event(
            ws_disp,
            lambda m: m.get("type") == "phase_change"
            and m["state"]["phase"] == "question"
            and m["state"]["question_index"] == 2,
            timeout=6.0,
        )
        assert q2["state"]["mode"] == "custom"
        await ws_p1.send(json.dumps({"type": "submit_answer", "choice_index": 2}))
        await ws_p2.send(json.dumps({"type": "submit_answer", "choice_index": 3}))
        await wait_for_event(
            ws_disp,
            lambda m: m.get("type") == "phase_change"
            and m["state"]["phase"] == "reveal"
            and m["state"]["question_index"] == 2,
            timeout=5.0,
        )

        # Wait for scoreboard
        sb = await wait_for_event(
            ws_disp,
            lambda m: m.get("type") == "phase_change" and m["state"]["phase"] == "scoreboard",
            timeout=6.0,
        )
        assert len(sb["state"]["scoreboard"]) == 2
        print("[PASS] Q2 reveal -> Scoreboard transition verified")

    # 6. Admin API CRUD, import, category toggle, settings, skip, attract, clear players
    status, _, raw = http_req("/api/admin/questions")
    qdata = json.loads(raw)
    initial_count = len(qdata["questions"])
    assert initial_count >= 25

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
    created = json.loads(raw)
    qid = created["id"]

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
            "disabled_categories": [],
        },
    )
    assert status == 200 and json.loads(raw)["clock_format"] == "24h"
    # Restore default settings
    http_req(
        "/api/admin/settings",
        method="PUT",
        body={
            "clock_format": "12h",
            "theme": "midnight",
            "show_fun_fact": True,
            "show_player_guesses": True,
            "show_qr_code": True,
            "disabled_categories": [],
        },
    )

    status, _, raw = http_req("/api/admin/session/attract", method="POST")
    assert status == 200 and json.loads(raw)["mode"] == "attract"
    status, _, raw = http_req("/api/admin/session/skip", method="POST")
    assert status == 200 and json.loads(raw)["mode"] == "attract"
    status, _, raw = http_req("/api/admin/session/players/clear", method="POST")
    assert status == 200 and len(json.loads(raw)["players"]) == 0
    print("[PASS] Admin API CRUD, JSON/CSV import, settings, skip, attract, clear players verified")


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
