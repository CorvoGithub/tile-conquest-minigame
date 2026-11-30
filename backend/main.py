import asyncio
import ipaddress
import socket
import time
import uuid
from pathlib import Path
from typing import List, Optional
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from game_logic import GameRoom, GroupState, RoomManager

app = FastAPI(title="Tile Conquest Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

manager = RoomManager()


def get_local_network_ips() -> List[str]:
    candidates = set()

    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("10.255.255.255", 1))
            ip = s.getsockname()[0]
            if ip:
                candidates.add(ip)
    except Exception:
        pass

    try:
        _, _, ip_list = socket.gethostbyname_ex(socket.gethostname())
        for ip in ip_list:
            candidates.add(ip)
    except Exception:
        pass

    valid_private = []
    for ip in candidates:
        try:
            addr = ipaddress.ip_address(ip)
            if addr.version == 4 and not addr.is_loopback and not addr.is_link_local:
                valid_private.append(ip)
        except ValueError:
            continue

    def ip_priority(ip: str) -> tuple:
        if ip == "192.168.137.1":
            return (0, ip)
        if ip.startswith("192.168."):
            return (1, ip)
        if ip.startswith("10."):
            return (2, ip)
        if ip.startswith("172."):
            return (3, ip)
        return (4, ip)

    valid_private.sort(key=ip_priority)
    return valid_private


async def run_room_timer(room: GameRoom):
    try:
        while room.phase == "PLAYING" and room.seconds_left > 0:
            await asyncio.sleep(1.0)
            if room.phase != "PLAYING":
                return
            room.seconds_left -= 1
            await room.broadcast_all({"type": "timer", "seconds_left": room.seconds_left})
            if room.seconds_left <= 0:
                await room.finish_game()
                return
    except asyncio.CancelledError:
        pass


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "rooms": len(manager.rooms),
        "host_ips": get_local_network_ips(),
    }


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    room: Optional[GameRoom] = None
    role: Optional[str] = None
    group_id: Optional[str] = None

    try:
        while True:
            data = await websocket.receive_json()
            msg_type = data.get("type")

            # 1. HOST CREATES A ROOM
            if msg_type == "create_room":
                duration = data.get("duration", 300)
                room = manager.create_room(duration=duration)
                room.host_ws = websocket
                role = "host"

                await websocket.send_json(
                    {
                        "type": "room_created",
                        "code": room.code,
                        "duration": room.duration,
                        "host_ips": get_local_network_ips(),
                    }
                )
                await websocket.send_json(room.build_lobby_payload())

            # 2. GROUP JOINS (OR RECONNECTS TO) A ROOM
            elif msg_type == "join_room":
                code = str(data.get("code", "")).strip().upper()
                raw_name = str(data.get("name", "")).strip()

                if len(code) != 4:
                    await websocket.send_json(
                        {"type": "error", "message": "Enter the 4-letter room code shown on the screen."}
                    )
                    continue

                if not raw_name:
                    await websocket.send_json(
                        {"type": "error", "message": "Enter your group name before joining."}
                    )
                    continue

                clean_name = raw_name[:20]
                target_room = manager.get_room(code)

                if target_room is None:
                    await websocket.send_json(
                        {"type": "error", "message": "Room code not found. Check the 4 letters on the screen."}
                    )
                    continue

                existing = target_room.find_group_by_name(clean_name)

                if existing is not None:
                    if existing.connected:
                        await websocket.send_json(
                            {
                                "type": "error",
                                "message": "That group name is already taken in this room. Choose another group name.",
                            }
                        )
                        continue

                    room = target_room
                    role = "player"
                    group_id = existing.id
                    existing.connected = True
                    room.group_sockets[group_id] = websocket

                    reconnect_targets = (
                        room.get_valid_targets(existing) if existing.pending_pick else []
                    )

                    await websocket.send_json(
                        {
                            "type": "joined",
                            "code": room.code,
                            "team": existing.team,
                            "player_id": existing.id,
                            "name": existing.name,
                            "phase": room.phase,
                            "correct_count": existing.correct_count,
                            "streak": existing.streak,
                            "pending_pick": existing.pending_pick,
                            "pick_mode": existing.pending_pick_mode,
                            "powerup_type": existing.pending_powerup,
                            "picks_left": existing.pending_powerup_picks_left,
                            "valid_targets": reconnect_targets,
                        }
                    )

                    if room.phase == "LOBBY":
                        await room.broadcast_all(room.build_lobby_payload())
                    elif room.phase == "PLAYING":
                        await websocket.send_json(room.build_grid_payload())
                        await websocket.send_json({"type": "timer", "seconds_left": room.seconds_left})
                        if not existing.pending_pick:
                            q_payload = existing.get_client_question_payload()
                            if q_payload:
                                await websocket.send_json(q_payload)
                    elif room.phase == "GAME_OVER":
                        await websocket.send_json(room.build_game_over_payload())
                    continue

                if target_room.phase != "LOBBY":
                    await websocket.send_json(
                        {
                            "type": "error",
                            "message": "This game has already started. Wait for the next round to join.",
                        }
                    )
                    continue

                assigned_team = target_room.pick_available_team()
                if assigned_team is None:
                    await websocket.send_json(
                        {
                            "type": "error",
                            "message": "This room already has 4 groups (maximum reached).",
                        }
                    )
                    continue

                room = target_room
                role = "player"
                group_id = uuid.uuid4().hex[:8]
                new_group = GroupState(group_id=group_id, name=clean_name, team=assigned_team)
                room.groups[group_id] = new_group
                room.group_sockets[group_id] = websocket

                await websocket.send_json(
                    {
                        "type": "joined",
                        "code": room.code,
                        "team": new_group.team,
                        "player_id": new_group.id,
                        "name": new_group.name,
                        "phase": room.phase,
                        "correct_count": 0,
                        "streak": 0,
                        "pending_pick": False,
                        "pick_mode": "claim",
                        "powerup_type": None,
                        "picks_left": 0,
                        "valid_targets": [],
                    }
                )
                await room.broadcast_all(room.build_lobby_payload())

            # 3. GROUP EXITS ROOM VOLUNTARILY
            elif msg_type == "leave_room" and room is not None and role == "player" and group_id:
                room.groups.pop(group_id, None)
                room.group_sockets.pop(group_id, None)
                await websocket.send_json({"type": "left_room"})
                if room.phase == "LOBBY":
                    await room.broadcast_all(room.build_lobby_payload())
                room = None
                role = None
                group_id = None

            # 4. HOST DISBANDS ROOM
            elif msg_type == "disband_room" and room is not None and role == "host":
                room.cancel_timer()
                await room.broadcast_all(
                    {
                        "type": "room_disbanded",
                        "message": "The host disbanded the room.",
                    }
                )
                manager.rooms.pop(room.code, None)
                room = None
                role = None

            # 5. HOST STARTS GAME
            elif msg_type == "start_game" and room is not None and role == "host":
                if len(room.groups) == 0:
                    await websocket.send_json(
                        {"type": "error", "message": "At least 1 group must join before starting."}
                    )
                    continue

                duration = data.get("duration", room.duration)
                room.start_game(duration=duration)

                grid_data = room.build_grid_payload()
                await room.broadcast_all(
                    {
                        "type": "game_started",
                        "duration": room.duration,
                        "tiles": grid_data["tiles"],
                        "shielded_tiles": grid_data["shielded_tiles"],
                        "scores": grid_data["scores"],
                        "groups": room.get_groups_list(),
                        "recent_claims": room.recent_claims,
                    }
                )

                for gid, group in room.groups.items():
                    q_payload = group.get_client_question_payload()
                    if q_payload:
                        await room.send_to_group(gid, q_payload)

                room.timer_task = asyncio.create_task(run_room_timer(room))

            # 6. GROUP SUBMITS ANSWER
            elif msg_type == "submit_answer" and room is not None and role == "player" and group_id:
                if room.phase != "PLAYING":
                    continue

                group = room.groups.get(group_id)
                if group is None or group.pending_pick:
                    continue

                now = time.monotonic()
                if now < group.next_submit_allowed_at:
                    continue

                submitted_qid = data.get("question_id")
                try:
                    submitted_opt = int(data.get("option_index"))
                except (TypeError, ValueError):
                    continue

                if submitted_qid != group.current_question_id:
                    continue
                if submitted_opt not in (0, 1, 2, 3):
                    continue

                is_correct = submitted_opt == group.current_correct_index

                if is_correct:
                    group.correct_count += 1
                    group.streak += 1
                    group.next_submit_allowed_at = now + 0.7

                    pick_mode = room.resolve_pick_mode(group.team, group.streak)
                    if pick_mode is not None:
                        group.pending_pick = True
                        group.pending_pick_mode = pick_mode
                        group.pending_powerup = None
                        group.pending_powerup_picks_left = 0
                        valid_targets = room.get_valid_targets(group)

                        await websocket.send_json(
                            {
                                "type": "answer_result",
                                "correct": True,
                                "correct_count": group.correct_count,
                                "streak": group.streak,
                                "pending_pick": True,
                                "pick_mode": pick_mode,
                                "valid_targets": valid_targets,
                                "tiles": room.tiles,
                                "shielded_tiles": list(room.shielded),
                            }
                        )
                    else:
                        await websocket.send_json(
                            {
                                "type": "answer_result",
                                "correct": True,
                                "correct_count": group.correct_count,
                                "streak": group.streak,
                                "pending_pick": False,
                            }
                        )
                        group.advance_question()
                        next_q = group.get_client_question_payload()
                        if next_q:
                            await websocket.send_json(next_q)
                else:
                    group.streak = 0
                    group.next_submit_allowed_at = now + 1.8
                    await websocket.send_json(
                        {
                            "type": "answer_result",
                            "correct": False,
                            "correct_count": group.correct_count,
                            "streak": 0,
                            "pending_pick": False,
                        }
                    )
                    group.advance_question()
                    next_q = group.get_client_question_payload()
                    if next_q:
                        await websocket.send_json(next_q)

            # 7. GROUP PICKS A TILE ON THE 6x6 BOARD (NO TIME LIMIT)
            elif msg_type == "pick_tile" and room is not None and role == "player" and group_id:
                if room.phase != "PLAYING":
                    continue

                group = room.groups.get(group_id)
                if group is None or not group.pending_pick:
                    continue

                raw_idx = data.get("tile_index")
                chosen_idx: Optional[int] = None
                if raw_idx is not None:
                    try:
                        chosen_idx = int(raw_idx)
                    except (TypeError, ValueError):
                        chosen_idx = None

                await room.complete_group_pick(group_id, chosen_idx)

            # 8. HOST ENDS GAME EARLY
            elif msg_type == "end_game" and room is not None and role == "host":
                if room.phase == "PLAYING":
                    await room.finish_game()

            # 9. HOST RESETS ROOM BACK TO LOBBY
            elif msg_type == "reset_room" and room is not None and role == "host":
                room.reset_to_lobby()
                await room.broadcast_all(room.build_lobby_payload())

    except WebSocketDisconnect:
        if room is not None:
            if role == "host" and room.host_ws == websocket:
                room.host_ws = None
            elif role == "player" and group_id is not None:
                room.group_sockets.pop(group_id, None)
                if group_id in room.groups:
                    room.groups[group_id].connected = False
                if room.phase == "LOBBY":
                    await room.broadcast_all(room.build_lobby_payload())


FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if FRONTEND_DIST.is_dir():
    assets_dir = FRONTEND_DIST / "assets"
    audio_dir = FRONTEND_DIST / "audio"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")
    if audio_dir.is_dir():
        app.mount("/audio", StaticFiles(directory=audio_dir), name="audio")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path == "ws":
            raise HTTPException(status_code=404, detail="Not found")
        candidate = (FRONTEND_DIST / full_path).resolve()
        if full_path and candidate.is_file() and FRONTEND_DIST in candidate.parents:
            return FileResponse(candidate)
        return FileResponse(
            FRONTEND_DIST / "index.html",
            headers={"Cache-Control": "no-store, no-cache, must-revalidate"},
        )