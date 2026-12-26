import asyncio
import logging
import random
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db import SessionLocal
from app.models import Ball, InningsSummary, Match, Prediction
from app.services.commentary import generate_ai_commentary, render_template_commentary, should_call_ai_for_ball
from app.services.hub import hub
from app.services.scoreboard import compute_scoreboard, serialize_ball
from app.services.scoring import get_leaderboard, score_completed_over
from app.services.summary import ensure_innings_summary

logger = logging.getLogger("krikbuzz.simulator")

TEAM_A_BATTERS = [
    "R. Sharma",
    "V. Kohli",
    "S. Gill",
    "S. Yadav",
    "H. Pandya",
    "R. Jadeja",
    "K. Rahul",
    "A. Patel",
    "J. Bumrah",
    "M. Siraj",
    "A. Singh",
]
TEAM_B_BATTERS = [
    "D. Warner",
    "T. Head",
    "M. Marsh",
    "G. Maxwell",
    "S. Smith",
    "M. Stoinis",
    "A. Carey",
    "P. Cummins",
    "M. Starc",
    "A. Zampa",
    "J. Hazlewood",
]
TEAM_A_BOWLERS = ["J. Bumrah", "M. Siraj", "A. Singh", "H. Pandya", "R. Jadeja"]
TEAM_B_BOWLERS = ["M. Starc", "P. Cummins", "J. Hazlewood", "A. Zampa", "G. Maxwell"]

WICKET_TYPES = ("caught", "bowled", "lbw", "run out")


def _sample_delivery() -> dict:
    """Weighted T20-style ball outcomes."""
    r = random.random()
    if r < 0.28:
        return {"runs_bat": 0, "extras": 0, "extra_type": None, "is_legal": True, "wicket": False, "wicket_type": None}
    if r < 0.60:
        return {"runs_bat": 1, "extras": 0, "extra_type": None, "is_legal": True, "wicket": False, "wicket_type": None}
    if r < 0.72:
        return {"runs_bat": 2, "extras": 0, "extra_type": None, "is_legal": True, "wicket": False, "wicket_type": None}
    if r < 0.74:
        return {"runs_bat": 3, "extras": 0, "extra_type": None, "is_legal": True, "wicket": False, "wicket_type": None}
    if r < 0.85:
        return {"runs_bat": 4, "extras": 0, "extra_type": None, "is_legal": True, "wicket": False, "wicket_type": None}
    if r < 0.91:
        return {"runs_bat": 6, "extras": 0, "extra_type": None, "is_legal": True, "wicket": False, "wicket_type": None}
    if r < 0.94:
        return {"runs_bat": 0, "extras": 1, "extra_type": "wide", "is_legal": False, "wicket": False, "wicket_type": None}
    if r < 0.955:
        return {"runs_bat": 0, "extras": 1, "extra_type": "noball", "is_legal": False, "wicket": False, "wicket_type": None}
    w_type = random.choices(WICKET_TYPES, weights=[0.50, 0.22, 0.16, 0.12], k=1)[0]
    return {"runs_bat": 0, "extras": 0, "extra_type": None, "is_legal": True, "wicket": True, "wicket_type": w_type}


MATCH_ROSTERS: dict[str, dict[str, list[str]]] = {
    "demo": {
        "team_a_batters": TEAM_A_BATTERS,
        "team_b_batters": TEAM_B_BATTERS,
        "team_a_bowlers": TEAM_A_BOWLERS,
        "team_b_bowlers": TEAM_B_BOWLERS,
    },
    "eng-sa": {
        "team_a_batters": ["J. Buttler", "P. Salt", "W. Jacks", "J. Root", "H. Brook", "L. Livingstone", "S. Curran", "C. Woakes", "A. Rashid", "J. Archer", "M. Wood"],
        "team_b_batters": ["Q. de Kock", "R. Hendricks", "A. Markram", "H. Klaasen", "D. Miller", "T. Stubbs", "M. Jansen", "K. Maharaj", "K. Rabada", "A. Nortje", "L. Ngidi"],
        "team_a_bowlers": ["J. Archer", "M. Wood", "C. Woakes", "A. Rashid", "S. Curran"],
        "team_b_bowlers": ["K. Rabada", "A. Nortje", "M. Jansen", "K. Maharaj", "L. Ngidi"],
    },
    "pak-nz": {
        "team_a_batters": ["M. Rizwan", "B. Azam", "F. Zaman", "S. Ayub", "I. Ahmed", "S. Khan", "S. Afridi", "N. Shah", "H. Rauf", "A. Afridi", "M. Amir"],
        "team_b_batters": ["D. Conway", "F. Allen", "K. Williamson", "R. Ravindra", "D. Mitchell", "G. Phillips", "M. Santner", "T. Southee", "T. Boult", "L. Ferguson", "M. Henry"],
        "team_a_bowlers": ["S. Afridi", "N. Shah", "H. Rauf", "S. Khan", "M. Amir"],
        "team_b_bowlers": ["T. Boult", "L. Ferguson", "T. Southee", "M. Santner", "M. Henry"],
    },
    "rcb-csk": {
        "team_a_batters": ["V. Kohli", "F. du Plessis", "R. Patidar", "G. Maxwell", "C. Green", "D. Karthik", "M. Lomror", "K. Sharma", "M. Siraj", "Y. Dayal", "L. Ferguson"],
        "team_b_batters": ["R. Gaikwad", "D. Conway", "A. Rahane", "S. Dube", "R. Jadeja", "MS Dhoni", "M. Ali", "D. Chahar", "S. Thakur", "M. Pathirana", "T. Deshpande"],
        "team_a_bowlers": ["M. Siraj", "Y. Dayal", "L. Ferguson", "G. Maxwell", "K. Sharma"],
        "team_b_bowlers": ["M. Pathirana", "D. Chahar", "R. Jadeja", "S. Thakur", "T. Deshpande"],
    },
}


def _derive_next_state(match: Match, balls: list[Ball]) -> dict:
    """Rebuild exact batting/bowling/strike state strictly from stored balls."""
    sb = compute_scoreboard(match, balls)
    innings = sb["current_innings"]
    inn_balls = [b for b in balls if b.innings == innings]

    roster = MATCH_ROSTERS.get(match.id, MATCH_ROSTERS["demo"])
    batting_order = roster["team_a_batters"] if innings == 1 else roster["team_b_batters"]
    bowling_attack = roster["team_b_bowlers"] if innings == 1 else roster["team_a_bowlers"]

    if not inn_balls:
        return {
            "innings": innings,
            "over_no": 1,
            "ball_in_over": 1,
            "striker": batting_order[0],
            "non_striker": batting_order[1],
            "bowler": bowling_attack[0],
        }

    striker = batting_order[0]
    non_striker = batting_order[1]
    next_bat_idx = 2
    legal_in_inn = 0

    for b in inn_balls:
        if b.wicket:
            out_name = b.player_out or b.batter
            replacement = batting_order[next_bat_idx] if next_bat_idx < len(batting_order) else f"Tailender {next_bat_idx}"
            next_bat_idx += 1
            if out_name == striker:
                striker = replacement
            elif out_name == non_striker:
                non_striker = replacement
        # Rotate strike on odd bat runs (or odd runs)
        if b.runs_bat % 2 == 1:
            striker, non_striker = non_striker, striker
        if b.is_legal:
            legal_in_inn += 1
            if legal_in_inn % 6 == 0:
                striker, non_striker = non_striker, striker

    over_no = (legal_in_inn // 6) + 1
    ball_in_over = (legal_in_inn % 6) + 1
    bowler = bowling_attack[(over_no - 1) % len(bowling_attack)]

    return {
        "innings": innings,
        "over_no": over_no,
        "ball_in_over": ball_in_over,
        "striker": striker,
        "non_striker": non_striker,
        "bowler": bowler,
    }


async def _lock_match(session: AsyncSession, match_id: str) -> Match | None:
    stmt = select(Match).where(Match.id == match_id)
    bind = session.get_bind()
    if bind is not None and bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()
    res = await session.execute(stmt)
    return res.scalar_one_or_none()


async def _prune_old_games(session: AsyncSession, match_id: str, current_game_no: int) -> None:
    """Keep only the last N games to stay inside free DB storage; NEVER resets match.next_seq."""
    settings = get_settings()
    min_keep = current_game_no - (settings.keep_games_count - 1)
    if min_keep <= 1:
        return
    await session.execute(delete(Ball).where(Ball.match_id == match_id, Ball.game_no < min_keep))
    await session.execute(delete(Prediction).where(Prediction.match_id == match_id, Prediction.game_no < min_keep))
    await session.execute(
        delete(InningsSummary).where(InningsSummary.match_id == match_id, InningsSummary.game_no < min_keep)
    )


async def _publish_ai_commentary(match_id: str, ball_id: int, seq: int, game_no: int) -> None:
    """Background task: generate AI commentary for wickets/sixes without blocking the feed."""
    if hub.connected_count(match_id) == 0:
        return
    async with SessionLocal() as session:
        res = await session.execute(select(Ball).where(Ball.id == ball_id))
        ball = res.scalar_one_or_none()
        if ball is None:
            return
        text, source = await generate_ai_commentary(ball)
        if source == "template":
            return
        ball.commentary = text
        await session.commit()
    await hub.broadcast(
        match_id,
        {
            "type": "commentary",
            "seq": seq,
            "game_no": game_no,
            "commentary": text,
            "source": source,
        },
        seq=None,
    )


async def advance_match_one_ball(match_id: str) -> dict | None:
    """Generate, store, commit, and broadcast exactly one ball (or roll to next game_no).

    Core invariant order:
    1. Lock match row & assign gapless seq.
    2. Insert ball + template commentary.
    3. Score any completed over & check innings/match completion.
    4. Commit DB transaction.
    5. Broadcast ball + scoreboard immediately.
    6. Schedule background AI commentary only for wickets/sixes when clients are connected.
    """
    commentary_task_args: tuple[str, int, int, int] | None = None
    ball_payload: dict | None = None
    leaderboard_payload: dict | None = None
    summary_payload: dict | None = None

    async with SessionLocal() as session:
        match = await _lock_match(session, match_id)
        if match is None:
            return None

        balls_res = await session.execute(
            select(Ball)
            .where(Ball.match_id == match_id, Ball.game_no == match.game_no)
            .order_by(Ball.seq.asc())
        )
        current_balls = list(balls_res.scalars().all())
        pre_sb = compute_scoreboard(match, current_balls)

        if pre_sb["status"] == "completed":
            # Start a fresh game loop while keeping seq strictly increasing forever.
            match.game_no += 1
            match.status = "live"
            await _prune_old_games(session, match.id, match.game_no)
            await session.commit()
            await hub.broadcast(
                match_id,
                {
                    "type": "new_game",
                    "game_no": match.game_no,
                    "match_id": match.id,
                    "scoreboard": compute_scoreboard(match, []),
                },
            )
            return {"event": "new_game", "game_no": match.game_no}

        state = _derive_next_state(match, current_balls)
        outcome = _sample_delivery()

        seq = match.next_seq
        match.next_seq = seq + 1

        player_out = state["striker"] if outcome["wicket"] else None
        ball = Ball(
            match_id=match.id,
            game_no=match.game_no,
            seq=seq,
            innings=state["innings"],
            over_no=state["over_no"],
            ball_in_over=state["ball_in_over"],
            is_legal=outcome["is_legal"],
            batter=state["striker"],
            non_striker=state["non_striker"],
            bowler=state["bowler"],
            runs_bat=outcome["runs_bat"],
            extras=outcome["extras"],
            extra_type=outcome["extra_type"],
            wicket=outcome["wicket"],
            wicket_type=outcome["wicket_type"],
            player_out=player_out,
        )
        ball.commentary = render_template_commentary(ball)
        session.add(ball)
        await session.flush()

        current_balls.append(ball)
        post_sb = compute_scoreboard(match, current_balls)
        match.status = post_sb["status"]

        # Score predictions when an over completes legally OR when an innings finishes mid-over.
        inn_key = "innings_1" if ball.innings == 1 else "innings_2"
        over_finished = (ball.is_legal and ball.ball_in_over == 6) or post_sb[inn_key]["is_complete"]
        scored_count = 0
        if over_finished:
            scored_count = await score_completed_over(session, match.id, match.game_no, ball.innings, ball.over_no)
            if scored_count > 0:
                lb = await get_leaderboard(session, match.id, match.game_no)
                leaderboard_payload = {"type": "leaderboard", "game_no": match.game_no, "leaderboard": lb}

        # Generate G2 innings summary once per innings when innings finishes.
        if post_sb[inn_key]["is_complete"] and not pre_sb[inn_key]["is_complete"]:
            summary = await ensure_innings_summary(session, match, current_balls, ball.innings)
            summary_payload = {
                "type": "summary",
                "game_no": match.game_no,
                "innings": ball.innings,
                "highlights": summary.highlights,
            }

        await session.commit()

        ball_payload = {
            "type": "ball",
            "seq": ball.seq,
            "game_no": ball.game_no,
            "ball": serialize_ball(ball),
            "scoreboard": post_sb,
        }
        if should_call_ai_for_ball(ball) and hub.connected_count(match_id) > 0:
            commentary_task_args = (match_id, ball.id, ball.seq, ball.game_no)

    # Broadcast AFTER commit so reconnecting clients can always read committed seq from DB.
    await hub.broadcast(match_id, ball_payload, seq=ball_payload["seq"])
    if leaderboard_payload:
        await hub.broadcast(match_id, leaderboard_payload)
    if summary_payload:
        await hub.broadcast(match_id, summary_payload)
    if commentary_task_args:
        asyncio.create_task(_publish_ai_commentary(*commentary_task_args))

    return ball_payload


class SimulatorManager:
    """Manages one background simulator task per match (Invariant: exactly one simulator)."""

    def __init__(self) -> None:
        self._tasks: dict[str, asyncio.Task] = {}
        self._intervals: dict[str, float] = {}
        self._running: dict[str, bool] = {}

    def get_status(self, match_id: str) -> dict:
        settings = get_settings()
        return {
            "running": self._running.get(match_id, False),
            "interval_seconds": self._intervals.get(match_id, settings.ball_interval_seconds),
        }

    def set_interval(self, match_id: str, interval_seconds: float) -> float:
        capped = max(0.2, min(3.0, float(interval_seconds)))
        self._intervals[match_id] = capped
        return capped

    async def _loop(self, match_id: str) -> None:
        logger.info("simulator_started match_id=%s", match_id)
        try:
            while self._running.get(match_id, False):
                interval = self._intervals.get(match_id, get_settings().ball_interval_seconds)
                try:
                    await advance_match_one_ball(match_id)
                except asyncio.CancelledError:
                    raise
                except Exception as exc:
                    logger.exception("simulator_tick_error match_id=%s err=%s", match_id, type(exc).__name__)
                await asyncio.sleep(interval)
        except asyncio.CancelledError:
            pass
        finally:
            self._running[match_id] = False
            logger.info("simulator_stopped match_id=%s", match_id)

    def start(self, match_id: str, interval_seconds: float | None = None) -> dict:
        if interval_seconds is not None:
            self.set_interval(match_id, interval_seconds)
        elif match_id not in self._intervals:
            self._intervals[match_id] = get_settings().ball_interval_seconds

        task = self._tasks.get(match_id)
        if task and not task.done():
            self._running[match_id] = True
            return self.get_status(match_id)

        self._running[match_id] = True
        self._tasks[match_id] = asyncio.create_task(self._loop(match_id))
        return self.get_status(match_id)

    async def stop(self, match_id: str) -> dict:
        self._running[match_id] = False
        task = self._tasks.pop(match_id, None)
        if task and not task.done():
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
        return self.get_status(match_id)

    async def stop_all(self) -> None:
        for match_id in list(self._tasks.keys()):
            await self.stop(match_id)

    async def reset_game(self, match_id: str) -> dict:
        """Advance match to a brand-new game_no without ever resetting next_seq."""
        async with SessionLocal() as session:
            match = await _lock_match(session, match_id)
            if match is None:
                return {}
            match.game_no += 1
            match.status = "live"
            await _prune_old_games(session, match.id, match.game_no)
            await session.commit()
            sb = compute_scoreboard(match, [])
        await hub.broadcast(
            match_id,
            {"type": "new_game", "game_no": match.game_no, "match_id": match.id, "scoreboard": sb},
        )
        return {"game_no": match.game_no, "scoreboard": sb}


simulator = SimulatorManager()
