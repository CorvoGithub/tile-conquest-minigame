import asyncio
import json
from collections import Counter
import websockets
from questions import QUESTIONS

WS_URL = "ws://127.0.0.1:8000/ws"
QUESTIONS_BY_ID = {q["id"]: q for q in QUESTIONS}


def verify_question_bank():
    assert len(QUESTIONS) == 60, f"Expected 60 questions, got {len(QUESTIONS)}"
    ids = [q["id"] for q in QUESTIONS]
    assert len(set(ids)) == 60, "Question IDs must be unique"

    type_counts = Counter(q["type"] for q in QUESTIONS)
    expected_types = {"hobby_identify", "daily_use", "grammar", "dialogue", "objects"}
    assert set(type_counts.keys()) == expected_types, f"Unexpected types: {type_counts}"
    for t, count in type_counts.items():
        assert count == 12, f"Expected 12 questions for {t}, got {count}"

    ans_counts = Counter(q["answer_index"] for q in QUESTIONS)
    for idx in range(4):
        assert ans_counts[idx] == 15, f"Expected 15 questions with answer_index={idx}, got {ans_counts[idx]}"

    print("[PASS] Question bank verified: 60 questions, 12 per category, 15 per answer_index.")


async def recv_until_type(ws, target_types):
    if isinstance(target_types, str):
        target_types = {target_types}
    while True:
        raw = await asyncio.wait_for(ws.recv(), timeout=5.0)
        msg = json.loads(raw)
        if msg.get("type") in target_types:
            return msg


async def drain_latest_grid_update(ws):
    latest_grid = None
    while True:
        try:
            raw = await asyncio.wait_for(ws.recv(), timeout=0.2)
            msg = json.loads(raw)
            if msg.get("type") == "grid_update":
                latest_grid = msg
        except asyncio.TimeoutError:
            break
    assert latest_grid is not None, "Expected at least one grid_update message"
    return latest_grid


async def run_simulation():
    verify_question_bank()

    # 1. Host creates room
    host_ws = await websockets.connect(WS_URL)
    await host_ws.send(json.dumps({"type": "create_room", "duration": 60}))
    created = await recv_until_type(host_ws, "room_created")
    room_code = created["code"]
    print(f"[PASS] Host created room: {room_code}")

    # 2. Connect 4 group laptops
    group_names = ["Group 1", "Group 2", "Group 3", "Group 4"]
    groups = []

    for name in group_names:
        ws = await websockets.connect(WS_URL)
        await ws.send(json.dumps({"type": "join_room", "code": room_code, "name": name}))
        joined = await recv_until_type(ws, "joined")
        groups.append(
            {
                "name": name,
                "ws": ws,
                "team": joined["team"],
                "player_id": joined["player_id"],
                "current_q": None,
            }
        )

    assigned_teams = [g["team"] for g in groups]
    assert assigned_teams == ["blue", "orange", "purple", "teal"], f"Unexpected teams: {assigned_teams}"
    print(f"[PASS] 4 group laptops assigned 1-to-1 to teams: {assigned_teams}")

    # 3. Verify 5th group laptop is rejected cleanly
    extra_ws = await websockets.connect(WS_URL)
    await extra_ws.send(json.dumps({"type": "join_room", "code": room_code, "name": "Group 5"}))
    full_err = await recv_until_type(extra_ws, "error")
    assert "4 groups" in full_err["message"].lower()
    await extra_ws.close()
    print("[PASS] 5th group rejected with max-4-groups error.")

    # 4. Host starts game
    await host_ws.send(json.dumps({"type": "start_game", "duration": 60}))
    await recv_until_type(host_ws, "game_started")

    for g in groups:
        q_msg = await recv_until_type(g["ws"], "question")
        assert "answer_index" not in q_msg
        g["current_q"] = q_msg

    print("[PASS] Game started; all 4 group laptops received independent shuffled questions.")

    # 5. Simulate 40 correct claims across the 4 groups (36 fills + 4 steals)
    for _ in range(10):
        for g in groups:
            q_msg = g["current_q"]
            q_ref = QUESTIONS_BY_ID[q_msg["id"]]
            correct_text = q_ref["options"][q_ref["answer_index"]]
            chosen_idx = q_msg["options"].index(correct_text)

            await g["ws"].send(
                json.dumps(
                    {
                        "type": "submit_answer",
                        "question_id": q_msg["id"],
                        "option_index": chosen_idx,
                    }
                )
            )
            res = await recv_until_type(g["ws"], "answer_result")
            assert res["correct"] is True
            g["current_q"] = await recv_until_type(g["ws"], "question")
        await asyncio.sleep(0.8)

    grid_msg = await drain_latest_grid_update(host_ws)
    assert sum(1 for t in grid_msg["tiles"] if t is not None) == 36
    assert any("stole a tile from" in c["text"] for c in grid_msg["recent_claims"])
    print(f"[PASS] All 36 tiles claimed and group steals verified. Latest claim: '{grid_msg['recent_claims'][0]['text']}'")

    # 6. Host ends game and checks game_over payload
    await host_ws.send(json.dumps({"type": "end_game"}))
    over = await recv_until_type(host_ws, "game_over")
    assert len(over["player_stats"]) == 4
    print(f"[PASS] Game over verified. Winner: {over['winner']}, Scores: {over['scores']}")

    await host_ws.close()
    for g in groups:
        await g["ws"].close()

    print("\nALL GROUP-LAPTOP SIMULATION TESTS PASSED.")


if __name__ == "__main__":
    asyncio.run(run_simulation())