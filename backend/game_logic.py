import asyncio
import random
import string
from collections import defaultdict
from typing import Dict, List, Optional, Set, Tuple
from fastapi import WebSocket
from questions import QUESTIONS

TEAMS = ["blue", "orange", "purple", "teal"]
BOARD_SIZE = 36
GRID_DIM = 6


def fisher_yates_shuffle(items: list) -> list:
    arr = list(items)
    for i in range(len(arr) - 1, 0, -1):
        j = random.randint(0, i)
        arr[i], arr[j] = arr[j], arr[i]
    return arr


def build_diverse_question_deck(questions: list) -> list:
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
        if len(cycle_cats) > 1 and cycle_cats[0] == last_category:
            swap_idx = random.randint(1, len(cycle_cats) - 1)
            cycle_cats[0], cycle_cats[swap_idx] = cycle_cats[swap_idx], cycle_cats[0]

        for cat in cycle_cats:
            deck.append(by_category[cat].pop())
            last_category = cat

    return deck


def find_all_three_in_a_row_lines(tiles: List[Optional[str]]) -> Set[Tuple[int, int, int]]:
    """
    Returns every active (idx0, idx1, idx2) 3-in-a-row line owned by a single team.
    """
    lines: Set[Tuple[int, int, int]] = set()
    directions = [(0, 1), (1, 0), (1, 1), (1, -1)]

    for r in range(GRID_DIM):
        for c in range(GRID_DIM):
            idx = r * GRID_DIM + c
            owner = tiles[idx]
            if not owner:
                continue
            for dr, dc in directions:
                r1, c1 = r + dr, c + dc
                r2, c2 = r + 2 * dr, c + 2 * dc
                if 0 <= r2 < GRID_DIM and 0 <= c2 < GRID_DIM:
                    idx1 = r1 * GRID_DIM + c1
                    idx2 = r2 * GRID_DIM + c2
                    if tiles[idx1] == owner and tiles[idx2] == owner:
                        lines.add((idx, idx1, idx2))

    return lines


class GroupState:
    def __init__(self, group_id: str, name: str, team: str):
        self.id = group_id
        self.name = name
        self.team = team
        self.connected = True
        self.correct_count = 0
        self.streak = 0
        self.next_submit_allowed_at = 0.0

        self.pending_pick = False
        self.pending_pick_mode = "claim"  # "claim" | "steal" | "powerup"
        self.pending_powerup: Optional[str] = None  # "double" | "blast" | "swap"
        self.pending_powerup_picks_left = 0

        self.deck: List[dict] = []
        self.deck_index = 0
        self.current_question: Optional[dict] = None
        self.current_question_id: Optional[str] = None
        self.current_options: List[str] = []
        self.current_correct_index: int = 0

    def reset_for_game(self):
        self.correct_count = 0
        self.streak = 0
        self.next_submit_allowed_at = 0.0
        self.pending_pick = False
        self.pending_pick_mode = "claim"
        self.pending_powerup = None
        self.pending_powerup_picks_left = 0
        self.deck = build_diverse_question_deck(QUESTIONS)
        self.deck_index = 0
        self.advance_question()

    def advance_question(self):
        if not self.deck or self.deck_index >= len(self.deck):
            self.deck = build_diverse_question_deck(QUESTIONS)
            self.deck_index = 0

        q = self.deck[self.deck_index]
        self.deck_index += 1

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
        self.shielded: List[bool] = [False] * BOARD_SIZE
        self.awarded_shield_lines: Set[Tuple[int, int, int]] = set()
        self.mystery_tiles: Dict[int, str] = {}
        self.recent_claims: List[dict] = []
        self.last_event: Optional[dict] = None
        self.claim_counter = 0
        self.timer_task: Optional[asyncio.Task] = None

    def cancel_timer(self):
        if self.timer_task and not self.timer_task.done():
            self.timer_task.cancel()
        self.timer_task = None

    def sync_shields(self):
        """
        Grants individual tile shields whenever a NEW 3-in-a-row line is completed.
        If 1 tile's shield in a line is broken, only that tile loses its shield while
        the other 2 tiles keep theirs.
        """
        for i, owner in enumerate(self.tiles):
            if owner is None:
                self.shielded[i] = False

        active_lines = find_all_three_in_a_row_lines(self.tiles)
        # Drop any previously awarded lines that were broken by a steal or blast
        self.awarded_shield_lines.intersection_update(active_lines)

        for line in active_lines:
            if line not in self.awarded_shield_lines:
                self.awarded_shield_lines.add(line)
                for idx in line:
                    self.shielded[idx] = True

    def check_shield_overload(self) -> bool:
        """
        If all 36 tiles are claimed AND all 36 tiles are shielded at the same time,
        shatter every shield on the board so the match never deadlocks.
        """
        if all(owner is not None for owner in self.tiles) and all(self.shielded):
            self.shielded = [False] * BOARD_SIZE
            self.awarded_shield_lines.clear()
            return True
        return False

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
        self.shielded = [False] * BOARD_SIZE
        self.awarded_shield_lines.clear()
        self.recent_claims = []
        self.last_event = None
        self.claim_counter = 0

        # Hide 6 mystery power-up tiles (2 Double, 2 Blast, 2 Leader Swap)
        mystery_indices = random.sample(range(BOARD_SIZE), 6)
        powerups = fisher_yates_shuffle(["double", "double", "blast", "blast", "swap", "swap"])
        self.mystery_tiles = dict(zip(mystery_indices, powerups))

        for g in self.groups.values():
            g.reset_for_game()

    def reset_to_lobby(self):
        self.cancel_timer()
        self.phase = "LOBBY"
        self.seconds_left = self.duration
        self.tiles = [None] * BOARD_SIZE
        self.shielded = [False] * BOARD_SIZE
        self.awarded_shield_lines.clear()
        self.mystery_tiles = {}
        self.recent_claims = []
        self.last_event = None
        self.claim_counter = 0

        disconnected_ids = [gid for gid, g in self.groups.items() if not g.connected]
        for gid in disconnected_ids:
            self.groups.pop(gid, None)
            self.group_sockets.pop(gid, None)

        for g in self.groups.values():
            g.correct_count = 0
            g.streak = 0
            g.pending_pick = False
            g.pending_pick_mode = "claim"
            g.pending_powerup = None
            g.pending_powerup_picks_left = 0
            g.current_question = None
            g.current_question_id = None
            g.current_options = []

    def get_valid_targets(self, group: GroupState) -> List[int]:
        empty_indices = [i for i, owner in enumerate(self.tiles) if owner is None]
        rival_indices = [
            i for i, owner in enumerate(self.tiles) if owner is not None and owner != group.team
        ]

        if group.pending_pick_mode == "powerup" and group.pending_powerup:
            ptype = group.pending_powerup

            if ptype == "double":
                return empty_indices if empty_indices else rival_indices

            if ptype == "blast":
                return rival_indices if rival_indices else empty_indices

            if ptype == "swap":
                scores = self.get_scores()
                rival_scores = {t: s for t, s in scores.items() if t != group.team and s > 0}
                if rival_scores:
                    max_rival_score = max(rival_scores.values())
                    leader_tiles = [
                        i
                        for i, owner in enumerate(self.tiles)
                        if owner in rival_scores and rival_scores[owner] == max_rival_score
                    ]
                    if leader_tiles:
                        return leader_tiles
                return rival_indices if rival_indices else empty_indices

        if group.pending_pick_mode == "steal":
            return rival_indices if rival_indices else empty_indices

        return empty_indices if empty_indices else rival_indices

    def resolve_pick_mode(self, team: str, streak: int) -> Optional[str]:
        empty_indices = [i for i, owner in enumerate(self.tiles) if owner is None]
        rival_indices = [
            i for i, owner in enumerate(self.tiles) if owner is not None and owner != team
        ]

        if streak >= 2 and rival_indices:
            return "steal"
        if empty_indices:
            return "claim"
        if rival_indices:
            return "steal"
        return None

    def _add_claim_log(self, team: str, text: str, powerup: Optional[str] = None):
        self.claim_counter += 1
        entry = {
            "id": f"claim-{self.claim_counter}",
            "team": team,
            "text": text,
            "powerup": powerup,
        }
        self.recent_claims.insert(0, entry)
        self.recent_claims = self.recent_claims[:10]
        self.last_event = entry

    def _finish_pick_turn(self, group: GroupState):
        group.pending_pick = False
        group.pending_pick_mode = "claim"
        group.pending_powerup = None
        group.pending_powerup_picks_left = 0
        group.advance_question()

    async def complete_group_pick(self, group_id: str, chosen_idx: Optional[int]):
        if self.phase != "PLAYING":
            return
        group = self.groups.get(group_id)
        if group is None or not group.pending_pick:
            return

        valid = self.get_valid_targets(group)
        if not valid:
            self._finish_pick_turn(group)
            next_q = group.get_client_question_payload()
            await self.send_to_group(
                group_id,
                {
                    "type": "tile_picked",
                    "needs_more_picks": False,
                    "event_text": "No valid tiles available.",
                    "tiles": self.tiles,
                    "shielded_tiles": list(self.shielded),
                },
            )
            if next_q:
                await self.send_to_group(group_id, next_q)
            return

        target_idx = (
            chosen_idx
            if (chosen_idx is not None and chosen_idx in valid)
            else random.choice(valid)
        )

        # CASE A: Player is choosing their primary Claim / 2-Streak Steal tile
        if group.pending_pick_mode != "powerup":
            prev_owner = self.tiles[target_idx]
            was_shielded = Boolean_shield = bool(
                prev_owner is not None
                and prev_owner != group.team
                and self.shielded[target_idx]
            )

            # HIT #1 ON A SHIELDED RIVAL TILE: Break only this tile's shield!
            if was_shielded:
                self.shielded[target_idx] = False
                self.sync_shields()
                overload = self.check_shield_overload()

                prev_group = next(
                    (g.name for g in self.groups.values() if g.team == prev_owner),
                    f"{prev_owner.capitalize()} Team",
                )
                event_text = f"{group.name} broke {prev_group}'s Shield on Tile #{target_idx + 1}!"
                self._add_claim_log(group.team, event_text, powerup=None)

                if overload:
                    overload_text = "SHIELD OVERLOAD! All 36 tiles locked — every shield shattered!"
                    self._add_claim_log(group.team, overload_text, powerup="overload")
                    event_text = f"{event_text} {overload_text}"

                self._finish_pick_turn(group)
                next_q = group.get_client_question_payload()

                await self.send_to_group(
                    group_id,
                    {
                        "type": "tile_picked",
                        "needs_more_picks": False,
                        "event_text": event_text,
                        "target_idx": target_idx,
                        "is_steal": False,
                        "shield_broken": True,
                        "shield_overload": overload,
                        "powerup": "overload" if overload else None,
                        "affected_indices": [],
                        "tiles": self.tiles,
                        "shielded_tiles": list(self.shielded),
                    },
                )
                if next_q:
                    await self.send_to_group(group_id, next_q)
                await self.broadcast_all(self.build_grid_payload())
                return

            # UNSHIELDED TILE: Claim or Steal immediately
            is_steal = prev_owner is not None
            self.tiles[target_idx] = group.team
            self.shielded[target_idx] = False
            self.sync_shields()
            overload = self.check_shield_overload()

            powerup = self.mystery_tiles.pop(target_idx, None)
            if powerup in ("double", "blast", "swap"):
                group.pending_pick = True
                group.pending_pick_mode = "powerup"
                group.pending_powerup = powerup

                if powerup == "blast":
                    rival_count = sum(
                        1
                        for o in self.tiles
                        if o is not None and o != group.team
                    )
                    group.pending_powerup_picks_left = 2 if rival_count >= 1 else 1
                else:
                    group.pending_powerup_picks_left = 1

                next_valid = self.get_valid_targets(group)
                powerup_titles = {
                    "double": "Double Tile",
                    "blast": "Tile Blast",
                    "swap": "Leader Swap",
                }
                p_title = powerup_titles[powerup]

                if next_valid:
                    event_text = f"{group.name} found {p_title} on Tile #{target_idx + 1}!"
                    self._add_claim_log(group.team, event_text, powerup=powerup)
                    if overload:
                        overload_text = "SHIELD OVERLOAD! All 36 tiles locked — every shield shattered!"
                        self._add_claim_log(group.team, overload_text, powerup="overload")

                    await self.send_to_group(
                        group_id,
                        {
                            "type": "tile_picked",
                            "needs_more_picks": True,
                            "pick_mode": "powerup",
                            "powerup_type": powerup,
                            "picks_left": group.pending_powerup_picks_left,
                            "valid_targets": next_valid,
                            "event_text": event_text,
                            "target_idx": target_idx,
                            "is_steal": is_steal,
                            "shield_broken": False,
                            "shield_overload": overload,
                            "powerup": powerup,
                            "affected_indices": [],
                            "tiles": self.tiles,
                            "shielded_tiles": list(self.shielded),
                        },
                    )
                    await self.broadcast_all(self.build_grid_payload())
                    return

                # Fallback if 1 team owns all 36 tiles
                event_text = f"{group.name} found {p_title} on Tile #{target_idx + 1}!"
                self._add_claim_log(group.team, event_text, powerup=powerup)
                self._finish_pick_turn(group)
                next_q = group.get_client_question_payload()

                await self.send_to_group(
                    group_id,
                    {
                        "type": "tile_picked",
                        "needs_more_picks": False,
                        "event_text": event_text,
                        "target_idx": target_idx,
                        "is_steal": is_steal,
                        "shield_broken": False,
                        "shield_overload": overload,
                        "powerup": "overload" if overload else powerup,
                        "affected_indices": [],
                        "tiles": self.tiles,
                        "shielded_tiles": list(self.shielded),
                    },
                )
                if next_q:
                    await self.send_to_group(group_id, next_q)
                await self.broadcast_all(self.build_grid_payload())
                return

            # Normal Claim or Steal (no mystery power-up on this tile)
            if not is_steal:
                event_text = f"{group.name} claimed Tile #{target_idx + 1}!"
            else:
                prev_group = next(
                    (g.name for g in self.groups.values() if g.team == prev_owner),
                    f"{prev_owner.capitalize()} Team",
                )
                event_text = f"{group.name} stole Tile #{target_idx + 1} from {prev_group}!"

            self._add_claim_log(group.team, event_text, powerup=None)

            if overload:
                overload_text = "SHIELD OVERLOAD! All 36 tiles locked — every shield shattered!"
                self._add_claim_log(group.team, overload_text, powerup="overload")
                event_text = f"{event_text} {overload_text}"

            self._finish_pick_turn(group)
            next_q = group.get_client_question_payload()

            await self.send_to_group(
                group_id,
                {
                    "type": "tile_picked",
                    "needs_more_picks": False,
                    "event_text": event_text,
                    "target_idx": target_idx,
                    "is_steal": is_steal,
                    "shield_broken": False,
                    "shield_overload": overload,
                    "powerup": "overload" if overload else None,
                    "affected_indices": [],
                    "tiles": self.tiles,
                    "shielded_tiles": list(self.shielded),
                },
            )
            if next_q:
                await self.send_to_group(group_id, next_q)
            await self.broadcast_all(self.build_grid_payload())
            return

        # CASE B: Player is choosing the target tile for an active Mystery Power-Up
        active_powerup = group.pending_powerup
        prev_owner = self.tiles[target_idx]
        was_shielded = bool(
            prev_owner is not None
            and prev_owner != group.team
            and self.shielded[target_idx]
        )
        shield_broken = False

        if was_shielded:
            # Power-up hit against a shielded tile shatters only that tile's shield!
            self.shielded[target_idx] = False
            shield_broken = True
            prev_group = next(
                (g.name for g in self.groups.values() if g.team == prev_owner),
                f"{prev_owner.capitalize()} Team",
            )
            powerup_labels = {
                "double": "Double Tile",
                "blast": "Tile Blast",
                "swap": "Leader Swap",
            }
            p_label = powerup_labels.get(active_powerup or "", "Power-Up")
            event_text = (
                f"{group.name} used {p_label} to break {prev_group}'s Shield on Tile #{target_idx + 1}!"
            )
        elif active_powerup == "double":
            self.tiles[target_idx] = group.team
            self.shielded[target_idx] = False
            if prev_owner is None:
                event_text = f"{group.name} used Double Tile to claim Tile #{target_idx + 1}!"
            else:
                event_text = f"{group.name} used Double Tile to take Tile #{target_idx + 1}!"

        elif active_powerup == "blast":
            if prev_owner is not None and prev_owner != group.team:
                prev_group = next(
                    (g.name for g in self.groups.values() if g.team == prev_owner),
                    f"{prev_owner.capitalize()} Team",
                )
                self.tiles[target_idx] = None
                self.shielded[target_idx] = False
                event_text = f"{group.name} blasted {prev_group}'s Tile #{target_idx + 1}!"
            else:
                self.tiles[target_idx] = group.team
                self.shielded[target_idx] = False
                event_text = f"{group.name} used Tile Blast bonus to claim Tile #{target_idx + 1}!"

        elif active_powerup == "swap":
            if prev_owner is not None and prev_owner != group.team:
                prev_group = next(
                    (g.name for g in self.groups.values() if g.team == prev_owner),
                    f"{prev_owner.capitalize()} Team",
                )
                self.tiles[target_idx] = group.team
                self.shielded[target_idx] = False
                event_text = (
                    f"{group.name} used Leader Swap to take Tile #{target_idx + 1} from {prev_group}!"
                )
            else:
                self.tiles[target_idx] = group.team
                self.shielded[target_idx] = False
                event_text = f"{group.name} used Leader Swap bonus to claim Tile #{target_idx + 1}!"
        else:
            self.tiles[target_idx] = group.team
            self.shielded[target_idx] = False
            event_text = f"{group.name} claimed Tile #{target_idx + 1}!"

        self.sync_shields()
        overload = self.check_shield_overload()

        self._add_claim_log(group.team, event_text, powerup=active_powerup)
        if overload:
            overload_text = "SHIELD OVERLOAD! All 36 tiles locked — every shield shattered!"
            self._add_claim_log(group.team, overload_text, powerup="overload")
            event_text = f"{event_text} {overload_text}"

        group.pending_powerup_picks_left = max(0, group.pending_powerup_picks_left - 1)

        if group.pending_powerup_picks_left > 0:
            remaining_valid = self.get_valid_targets(group)
            if remaining_valid:
                await self.send_to_group(
                    group_id,
                    {
                        "type": "tile_picked",
                        "needs_more_picks": True,
                        "pick_mode": "powerup",
                        "powerup_type": active_powerup,
                        "picks_left": group.pending_powerup_picks_left,
                        "valid_targets": remaining_valid,
                        "event_text": event_text,
                        "target_idx": target_idx,
                        "is_steal": False,
                        "shield_broken": shield_broken,
                        "shield_overload": overload,
                        "powerup": active_powerup,
                        "affected_indices": [target_idx],
                        "tiles": self.tiles,
                        "shielded_tiles": list(self.shielded),
                    },
                )
                await self.broadcast_all(self.build_grid_payload())
                return

        # All power-up picks complete -> finish turn and deal next question
        self._finish_pick_turn(group)
        next_q = group.get_client_question_payload()

        await self.send_to_group(
            group_id,
            {
                "type": "tile_picked",
                "needs_more_picks": False,
                "event_text": event_text,
                "target_idx": target_idx,
                "is_steal": False,
                "shield_broken": shield_broken,
                "shield_overload": overload,
                "powerup": "overload" if overload else active_powerup,
                "affected_indices": [target_idx],
                "tiles": self.tiles,
                "shielded_tiles": list(self.shielded),
            },
        )
        if next_q:
            await self.send_to_group(group_id, next_q)
        await self.broadcast_all(self.build_grid_payload())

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
            "shielded_tiles": list(self.shielded),
            "scores": self.get_scores(),
            "recent_claims": self.recent_claims,
            "last_event": self.last_event,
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
        for g in self.groups.values():
            g.pending_pick = False
            g.pending_powerup = None
            g.pending_powerup_picks_left = 0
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