from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Ball, Match, Prediction, User
from app.services.scoreboard import compute_scoreboard

BUCKET_ORDER = ("0-5", "6-10", "11+")


def runs_to_bucket(runs: int) -> str:
    if runs <= 5:
        return "0-5"
    if runs <= 10:
        return "6-10"
    return "11+"


def score_prediction(predicted_bucket: str, actual_runs: int) -> int:
    """10 for exact bucket, 3 for adjacent bucket, 0 otherwise."""
    actual_bucket = runs_to_bucket(actual_runs)
    try:
        pred_idx = BUCKET_ORDER.index(predicted_bucket)
        act_idx = BUCKET_ORDER.index(actual_bucket)
    except ValueError:
        return 0
    diff = abs(pred_idx - act_idx)
    if diff == 0:
        return 10
    if diff == 1:
        return 3
    return 0


def is_over_open_for_prediction(
    match: Match,
    balls: list[Ball],
    target_innings: int,
    target_over: int,
) -> tuple[bool, str | None]:
    """Check whether (target_innings, target_over) can still be predicted.

    Rules (Blueprint M4):
    - A fan may predict any future over that has not yet had its first ball bowled.
    - During innings 1, the first over (or any over) of innings 2 can already be predicted.
    - Once the first ball of (target_innings, target_over) is bowled, it is locked.
    - Cannot predict beyond match.overs_per_innings or after the match is completed.
    """
    if target_innings not in (1, 2):
        return False, "Innings must be 1 or 2"
    if target_over < 1 or target_over > match.overs_per_innings:
        return False, f"Over must be between 1 and {match.overs_per_innings}"

    sb = compute_scoreboard(match, balls)
    if sb["status"] == "completed":
        return False, "Match is already completed"

    # If the requested innings is already finished (e.g., we are in innings 2 and user picks innings 1)
    if target_innings == 1 and sb["innings_1"]["is_complete"]:
        return False, "Innings 1 is already complete"

    # Lock immediately if any ball in (target_innings, target_over) has already been bowled
    started = any(b.innings == target_innings and b.over_no == target_over for b in balls)
    if started:
        return False, f"Predictions for innings {target_innings}, over {target_over} are locked"

    # Also block overs strictly earlier than the current over in the same innings
    if target_innings == sb["current_innings"] and balls:
        current_innings_balls = [b for b in balls if b.innings == target_innings]
        if current_innings_balls:
            latest_over = max(b.over_no for b in current_innings_balls)
            if target_over <= latest_over:
                return False, f"Over {target_over} has already started"

    return True, None


def get_next_open_over(match: Match, balls: list[Ball]) -> tuple[int | None, int | None]:
    """Return (innings, over) for the upcoming predictable over, or (None, None)."""
    sb = compute_scoreboard(match, balls)
    if sb["status"] == "completed":
        return None, None
    if not sb["innings_1"]["is_complete"]:
        inn1_balls = [b for b in balls if b.innings == 1]
        if not inn1_balls:
            return 1, 1
        latest_over = max(b.over_no for b in inn1_balls)
        if latest_over < match.overs_per_innings:
            return 1, latest_over + 1
        return 2, 1
    inn2_balls = [b for b in balls if b.innings == 2]
    if not inn2_balls:
        return 2, 1
    latest_over = max(b.over_no for b in inn2_balls)
    if latest_over < match.overs_per_innings:
        return 2, latest_over + 1
    return None, None


async def score_completed_over(
    session: AsyncSession,
    match_id: str,
    game_no: int,
    innings: int,
    over_no: int,
) -> int:
    """Idempotently score all unscored predictions for (match_id, game_no, innings, over_no).

    Running this twice is a no-op because only rows with points IS NULL are updated.
    If an innings ends mid-over, the partial over is scored using its actual runs.
    """
    unscored_res = await session.execute(
        select(Prediction).where(
            Prediction.match_id == match_id,
            Prediction.game_no == game_no,
            Prediction.innings == innings,
            Prediction.over_no == over_no,
            Prediction.points.is_(None),
        )
    )
    preds = list(unscored_res.scalars().all())
    if not preds:
        return 0

    runs_res = await session.execute(
        select(func.coalesce(func.sum(Ball.runs_bat + Ball.extras), 0)).where(
            Ball.match_id == match_id,
            Ball.game_no == game_no,
            Ball.innings == innings,
            Ball.over_no == over_no,
        )
    )
    actual_runs = int(runs_res.scalar_one() or 0)

    for pred in preds:
        pred.points = score_prediction(pred.bucket, actual_runs)

    await session.flush()
    return len(preds)


async def get_leaderboard(session: AsyncSession, match_id: str, game_no: int) -> list[dict]:
    """Return ranked users with total points for the current game_no."""
    stmt = (
        select(
            User.id,
            User.name,
            func.coalesce(func.sum(Prediction.points), 0).label("total_points"),
            func.count(Prediction.id).label("predictions_count"),
            func.count(Prediction.points).label("scored_count"),
        )
        .join(Prediction, Prediction.user_id == User.id)
        .where(Prediction.match_id == match_id, Prediction.game_no == game_no)
        .group_by(User.id, User.name)
        .order_by(
            func.coalesce(func.sum(Prediction.points), 0).desc(),
            func.count(Prediction.points).desc(),
            User.name.asc(),
        )
    )
    res = await session.execute(stmt)
    rows = res.all()
    leaderboard = []
    for idx, row in enumerate(rows, start=1):
        leaderboard.append(
            {
                "rank": idx,
                "user_id": row.id,
                "name": row.name,
                "points": int(row.total_points or 0),
                "predictions": int(row.predictions_count or 0),
                "scored": int(row.scored_count or 0),
            }
        )
    return leaderboard
