import asyncio
import random
import string
from collections import defaultdict
from typing import Dict, List, Optional
from fastapi import WebSocket
from questions import QUESTIONS

TEAMS = ["blue", "orange", "purple", "teal"]
BOARD_SIZE = 36


def fisher_yates_shuffle(items: list) -> list:
    arr = list(items)
    for i in range(len(arr) - 1, 0, -1):
        j = random.randint(0, i)
        arr[i], arr[j] = arr[j], arr[i]
    return arr


def build_diverse_question_deck(questions: list) -> list:
    """
    Groups questions by category, shuffles within each category, and interleaves
    them round-robin so consecutive questions never share the same style/category.
    """
    by_category: Dict[str, list] = defaultdict(list)
    for q in questions:
        cat = q.get("category", "general")
        by_category[cat].append(q)

    for cat in by_category:
        by_category[cat] = fisher_yates_shuffle(by_category[cat])

    deck = []
    last_category: Optional[str] = None

    while True:
        available_cats = [cat for cat, pool in by_category.items() if pool]
        if not available_cats:
            break

        cycle_cats = fisher_yates_shuffle(available_cats)
        # Prevent boundary collision between the end of one cycle and start of the next
        if len(cycle_cats) > 1 and cycle_cats[0] == last_category:
            swap_idx = random.randint(1, len(cycle_cats) - 1)
            cycle_cats[0], cycle_cats[swap_idx] = cycle_cats[swap_idx], cycle_cats[0]

        for cat in cycle_cats:
            deck.append(by_category[cat].pop())
            last_category = cat

    return deck


class GroupState:
    def __init__(self, group_id: str, name: str, team: str):
        self.id = group_id
        self.name = name
        self.team = team
        self.connected = True
        self.correct_count = 0
        self.next_submit_allowed_at = 0.0

        self.deck: List[dict] = []
        self.deck_index = 0
        self.current_question: Optional[dict] = None
        self.current_question_id: Optional[str] = None
        self.current_options: List[str] = []
        self.current_correct_index: int = 0

    def reset_for_game(self):
        self.correct_count = 0
        self.next_submit_allowed_at = 0.0
        self.deck = build_diverse_question_deck(QUESTIONS)
        self.deck_index = 0
        self.advance_question()

    def advance_question(self):
        if not self.deck or self.deck_index >= len(self.deck):
            self.deck = build_diverse_question_deck(QUESTIONS)
            self.deck_index = 0

        q = self.deck[self.deck_index]
        self.deck_index += 1

        # Shuffle the 4 options per deal so A/B/C/D positions vary randomly
        indexed_options = list(enumerate(q["options"]))
        indexed_options = fisher_yates_shuffle(indexed_options)

        self.current_question = q
        self.current_question_id = q["id"]
        self.current_options = [opt for _, opt in indexed_options]
        self.current_correct_index = next(
            new_idx
            for new_idx, (orig_idx, _) in enumerate(indexed_options)
            if orig_idx == q["answer_index"]
        )

    def get_client_question_payload(self) -> Optional[dict]:
        if not self.current_question:
            return None
        return {
            "type": "question",
            "id": self.current_question_id,
            "prompt": self.current_question["prompt"],
            "options": self.current_options,
        }


class GameRoom:
    def __init__(self, code: str, duration: int = 300):
        self.code = code
        self.duration = int(duration)
        self.seconds_left = int(duration)
        self.phase = "LOBBY"  # "LOBBY" | "PLAYING" | "GAME_OVER"

        self.host_ws: Optional[WebSocket] = None
        self.groups: Dict[str, GroupState] = {}
        self.group_sockets: Dict[str, WebSocket] = {}

        self.tiles: List[Optional[str]] = [None] * BOARD_SIZE
        self.recent_claims: List[dict] = []
        self.claim_counter = 0
        self.timer_task: Optional[asyncio.Task] = None

    def cancel_timer(self):
        if self.timer_task and not self.timer_task.done():
            self.timer_task.cancel()
        self.timer_task = None

    def pick_available_team(self) -> Optional[str]:
        used_teams = {g.team for g in self.groups.values()}
        for team in TEAMS:
            if team not in used_teams:
                return team
        return None

    def find_group_by_name(self, name: str) -> Optional[GroupState]:
        target = name.strip().lower()
        for g in self.groups.values():
            if g.name.strip().lower() == target:
                return g
        return None

    def get_scores(self) -> Dict[str, int]:
        scores = {team: 0 for team in TEAMS}
        for owner in self.tiles:
            if owner in scores:
                scores[owner] += 1
        return scores

    def get_players_by_team(self) -> Dict[str, list]:
        grouped = {team: [] for team in TEAMS}
        for g in self.groups.values():
            if g.team in grouped:
                grouped[g.team].append(
                    {
                        "id": g.id,
                        "name": g.name,
                        "connected": g.connected,
                    }
                )
        return grouped

    def get_groups_list(self) -> list:
        ordered = []
        for team in TEAMS:
            for g in self.groups.values():
                if g.team == team:
                    ordered.append({"id": g.id, "name": g.name, "team": g.team})
        return ordered

    def start_game(self, duration: Optional[int] = None):
        self.cancel_timer()
        if duration is not None:
            self.duration = int(duration)
        self.seconds_left = self.duration
        self.phase = "PLAYING"
        self.tiles = [None] * BOARD_SIZE
        self.recent_claims = []
        self.claim_counter = 0

        for g in self.groups.values():
            g.reset_for_game()

    def reset_to_lobby(self):
        self.cancel_timer()
        self.phase = "LOBBY"
        self.seconds_left = self.duration
        self.tiles = [None] * BOARD_SIZE
        self.recent_claims = []
        self.claim_counter = 0

        # Remove disconnected groups when returning to lobby
        disconnected_ids = [gid for gid, g in self.groups.items() if not g.connected]
        for gid in disconnected_ids:
            self.groups.pop(gid, None)
            self.group_sockets.pop(gid, None)

        for g in self.groups.values():
            g.correct_count = 0
            g.current_question = None
            g.current_question_id = None
            g.current_options = []

    def claim_tile(self, team: str, group_name: str):
        empty_indices = [i for i, owner in enumerate(self.tiles) if owner is None]
        self.claim_counter += 1

        if empty_indices:
            chosen_idx = random.choice(empty_indices)
            self.tiles[chosen_idx] = team
            claim_text = f"{group_name} claimed Tile #{chosen_idx + 1}"
        else:
            stealable_indices = [
                i for i, owner in enumerate(self.tiles) if owner is not None and owner != team
            ]
            if not stealable_indices:
                return
            chosen_idx = random.choice(stealable_indices)
            prev_owner = self.tiles[chosen_idx]
            prev_group = next(
                (g.name for g in self.groups.values() if g.team == prev_owner),
                f"{prev_owner.capitalize()} Team",
            )
            self.tiles[chosen_idx] = team
            claim_text = f"{group_name} stole Tile #{chosen_idx + 1} from {prev_group}"

        self.recent_claims.insert(
            0,
            {
                "id": f"claim-{self.claim_counter}",
                "team": team,
                "text": claim_text,
            },
        )
        self.recent_claims = self.recent_claims[:10]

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
        stats = []
        for g in self.get_groups_list():
            group_obj = self.groups.get(g["id"])
            stats.append(
                {
                    "id": g["id"],
                    "name": g["name"],
                    "team": g["team"],
                    "tilesCount": scores.get(g["team"], 0),
                    "correctCount": group_obj.correct_count if group_obj else 0,
                }
            )

        stats.sort(key=lambda item: (item["tilesCount"], item["correctCount"]), reverse=True)
        winner = stats[0]["team"] if stats else None

        return {
            "type": "game_over",
            "scores": scores,
            "winner": winner,
            "player_stats": stats,
        }

    async def finish_game(self):
        if self.phase == "GAME_OVER":
            return
        self.cancel_timer()
        self.phase = "GAME_OVER"
        await self.broadcast_all(self.build_game_over_payload())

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


class RoomManager:
    def __init__(self):
        self.rooms: Dict[str, GameRoom] = {}

    def generate_code(self) -> str:
        # Exclude confusing characters O, I, L, Q
        alphabet = "".join(c for c in string.ascii_uppercase if c not in "OILQ")
        while True:
            code = "".join(random.choices(alphabet, k=4))
            if code not in self.rooms:
                return code

    def create_room(self, duration: int = 300) -> GameRoom:
        code = self.generate_code()
        room = GameRoom(code=code, duration=duration)
        self.rooms[code] = room
        return room

    def get_room(self, code: str) -> Optional[GameRoom]:
        return self.rooms.get(code.strip().upper())