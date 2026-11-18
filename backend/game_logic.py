import asyncio
import random
import uuid
from typing import Dict, List, Optional
from fastapi import WebSocket
from questions import QUESTIONS

sys_rand = random.SystemRandom()

TEAMS = ["blue", "orange", "purple", "teal"]

TEAM_DISPLAY = {
    "blue": "Blue",
    "orange": "Orange",
    "purple": "Purple",
    "teal": "Teal",
}

QUESTIONS_BY_ID = {q["id"]: q for q in QUESTIONS}
ALL_QUESTION_IDS = [q["id"] for q in QUESTIONS]


def fisher_yates_shuffle(items: list) -> list:
    arr = list(items)
    for i in range(len(arr) - 1, 0, -1):
        j = sys_rand.randint(0, i)
        arr[i], arr[j] = arr[j], arr[i]
    return arr


class GroupState:
    def __init__(self, group_id: str, name: str, team: str):
        self.id = group_id
        self.name = name
        self.team = team
        self.correct_count = 0
        self.connected = True

        self.question_queue: List[int] = []
        self.current_question_id: Optional[int] = None
        self.current_options: List[str] = []
        self.current_correct_index: int = 0
        self.next_submit_allowed_at: float = 0.0

    def reset_for_game(self):
        self.correct_count = 0
        self.question_queue = fisher_yates_shuffle(ALL_QUESTION_IDS)
        self.next_submit_allowed_at = 0.0
        self.advance_question()

    def advance_question(self):
        if not self.question_queue:
            self.question_queue = fisher_yates_shuffle(ALL_QUESTION_IDS)

        qid = self.question_queue.pop()
        q_data = QUESTIONS_BY_ID[qid]
        correct_text = q_data["options"][q_data["answer_index"]]
        shuffled_options = fisher_yates_shuffle(q_data["options"])

        self.current_question_id = qid
        self.current_options = shuffled_options
        self.current_correct_index = shuffled_options.index(correct_text)

    def get_client_question_payload(self) -> Optional[dict]:
        if self.current_question_id is None:
            return None
        q_data = QUESTIONS_BY_ID[self.current_question_id]
        return {
            "type": "question",
            "id": q_data["id"],
            "prompt": q_data["prompt"],
            "options": self.current_options,
        }


class GameRoom:
    def __init__(self, code: str, duration: int = 300):
        self.code = code
        self.duration = self._clamp_duration(duration)
        self.seconds_left = self.duration
        self.phase = "LOBBY"  # LOBBY | PLAYING | GAME_OVER

        self.tiles: List[Optional[str]] = [None] * 36
        self.recent_claims: List[dict] = []

        self.groups: Dict[str, GroupState] = {}
        self.host_ws: Optional[WebSocket] = None
        self.group_sockets: Dict[str, WebSocket] = {}
        self.timer_task: Optional[asyncio.Task] = None

    @staticmethod
    def _clamp_duration(duration: int) -> int:
        try:
            val = int(duration)
        except (TypeError, ValueError):
            val = 300
        return max(30, min(1800, val))

    def cancel_timer(self):
        if self.timer_task and not self.timer_task.done():
            self.timer_task.cancel()
            self.timer_task = None

    def pick_available_team(self) -> Optional[str]:
        used_teams = {g.team for g in self.groups.values()}
        for t in TEAMS:
            if t not in used_teams:
                return t
        return None

    def find_group_by_name(self, name: str) -> Optional[GroupState]:
        target = name.strip().lower()
        for g in self.groups.values():
            if g.name.strip().lower() == target:
                return g
        return None

    def find_group_by_team(self, team: str) -> Optional[GroupState]:
        for g in self.groups.values():
            if g.team == team:
                return g
        return None

    def get_groups_list(self) -> List[dict]:
        ordered = []
        for t in TEAMS:
            g = self.find_group_by_team(t)
            if g is not None:
                ordered.append(
                    {
                        "id": g.id,
                        "name": g.name,
                        "team": g.team,
                        "connected": g.connected,
                    }
                )
        return ordered

    def get_players_by_team(self) -> dict:
        grouped = {t: [] for t in TEAMS}
        for g in self.groups.values():
            grouped[g.team].append(
                {
                    "id": g.id,
                    "name": g.name,
                    "connected": g.connected,
                }
            )
        return grouped

    def get_scores(self) -> dict:
        scores = {t: 0 for t in TEAMS}
        for owner in self.tiles:
            if owner in scores:
                scores[owner] += 1
        return scores

    def claim_tile(self, team: str, group_name: str):
        empty_indices = [i for i, owner in enumerate(self.tiles) if owner is None]
        stolen_from_name = None

        if empty_indices:
            target_idx = sys_rand.choice(empty_indices)
            self.tiles[target_idx] = team
        else:
            opponent_indices = [i for i, owner in enumerate(self.tiles) if owner != team]
            if opponent_indices:
                target_idx = sys_rand.choice(opponent_indices)
                prev_team = self.tiles[target_idx]
                self.tiles[target_idx] = team
                if prev_team:
                    victim = self.find_group_by_team(prev_team)
                    stolen_from_name = victim.name if victim else TEAM_DISPLAY.get(prev_team, prev_team)

        if stolen_from_name:
            claim_text = f"{group_name} stole a tile from {stolen_from_name}"
        else:
            claim_text = f"{group_name} claimed a tile"

        claim_entry = {
            "id": uuid.uuid4().hex[:8],
            "team": team,
            "text": claim_text,
        }
        self.recent_claims = [claim_entry] + self.recent_claims[:4]

    def start_game(self, duration: Optional[int] = None):
        self.cancel_timer()
        if duration is not None:
            self.duration = self._clamp_duration(duration)
        self.seconds_left = self.duration
        self.phase = "PLAYING"
        self.tiles = [None] * 36
        self.recent_claims = []

        for g in self.groups.values():
            g.reset_for_game()

    def reset_to_lobby(self):
        self.cancel_timer()
        self.phase = "LOBBY"
        self.seconds_left = self.duration
        self.tiles = [None] * 36
        self.recent_claims = []
        for g in self.groups.values():
            g.correct_count = 0
            g.current_question_id = None

    def build_lobby_payload(self) -> dict:
        return {
            "type": "lobby_update",
            "code": self.code,
            "duration": self.duration,
            "groups": self.get_groups_list(),
            "players_by_team": self.get_players_by_team(),
        }

    def build_grid_payload(self) -> dict:
        return {
            "type": "grid_update",
            "tiles": self.tiles,
            "scores": self.get_scores(),
            "recent_claims": self.recent_claims,
        }

    def build_game_over_payload(self) -> dict:
        scores = self.get_scores()
        active_groups = self.get_groups_list()

        if active_groups:
            max_tiles = max(scores[g["team"]] for g in active_groups)
            top_teams = [g["team"] for g in active_groups if scores[g["team"]] == max_tiles]
        else:
            max_tiles = max(scores.values())
            top_teams = [t for t, count in scores.items() if count == max_tiles]

        winner = "tie" if len(top_teams) > 1 else top_teams[0]

        player_stats = [
            {
                "id": g.id,
                "name": g.name,
                "team": g.team,
                "tilesCount": scores.get(g.team, 0),
                "correctCount": g.correct_count,
            }
            for g in self.groups.values()
        ]
        player_stats.sort(key=lambda item: (item["tilesCount"], item["correctCount"]), reverse=True)

        return {
            "type": "game_over",
            "scores": scores,
            "winner": winner,
            "player_stats": player_stats,
        }

    async def send_to_host(self, payload: dict):
        if self.host_ws is not None:
            try:
                await self.host_ws.send_json(payload)
            except Exception:
                self.host_ws = None

    async def send_to_group(self, group_id: str, payload: dict):
        ws = self.group_sockets.get(group_id)
        if ws is not None:
            try:
                await ws.send_json(payload)
            except Exception:
                self.group_sockets.pop(group_id, None)
                if group_id in self.groups:
                    self.groups[group_id].connected = False

    async def broadcast_all(self, payload: dict):
        await self.send_to_host(payload)
        for gid in list(self.group_sockets.keys()):
            await self.send_to_group(gid, payload)

    async def finish_game(self):
        if self.phase == "GAME_OVER":
            return
        self.cancel_timer()
        self.phase = "GAME_OVER"
        await self.broadcast_all(self.build_game_over_payload())


class RoomManager:
    def __init__(self):
        self.rooms: Dict[str, GameRoom] = {}

    def generate_room_code(self) -> str:
        letters = "ABCDEFGHJKLMNPQRSTUVWXYZ"
        while True:
            code = "".join(sys_rand.choice(letters) for _ in range(4))
            if code not in self.rooms:
                return code

    def create_room(self, duration: int = 300) -> GameRoom:
        code = self.generate_room_code()
        room = GameRoom(code=code, duration=duration)
        self.rooms[code] = room
        return room

    def get_room(self, code: str) -> Optional[GameRoom]:
        if not code:
            return None
        return self.rooms.get(code.strip().upper())