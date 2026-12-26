from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Ball, InningsSummary, Match
from app.services.scoreboard import compute_scoreboard


def build_innings_highlights(match: Match, balls: list[Ball], innings: int) -> list[dict]:
    """Build exactly 3 validated highlight objects from aggregated innings stats (G2 bonus)."""
    sb = compute_scoreboard(match, balls)
    stats = sb["innings_1"] if innings == 1 else sb["innings_2"]
    team = match.team_a if innings == 1 else match.team_b

    top_bat = stats["batting"][0] if stats["batting"] else None
    top_bowl = stats["bowling"][0] if stats["bowling"] else None

    h1 = {
        "title": "Innings Total",
        "detail": f"{team} finished on {stats['runs']}/{stats['wickets']} in {stats['overs']} overs (RR {stats['run_rate']:.2f}).",
    }
    if top_bat:
        h2 = {
            "title": "Top Scorer",
            "detail": f"{top_bat['player']} led the batting with {top_bat['runs']} runs off {top_bat['balls']} balls.",
        }
    else:
        h2 = {
            "title": "Boundaries",
            "detail": f"Hit {stats['fours']} fours and {stats['sixes']} sixes in the innings.",
        }

    if top_bowl and top_bowl["wickets"] > 0:
        h3 = {
            "title": "Best Bowling",
            "detail": f"{top_bowl['player']} took {top_bowl['wickets']} wicket(s) conceding {top_bowl['runs']} runs in {top_bowl['overs']} overs.",
        }
    else:
        h3 = {
            "title": "Boundary Count",
            "detail": f"{stats['fours']} fours, {stats['sixes']} sixes, and {stats['extras']} extras recorded.",
        }

    return [h1, h2, h3]


async def ensure_innings_summary(
    session: AsyncSession,
    match: Match,
    balls: list[Ball],
    innings: int,
) -> InningsSummary:
    res = await session.execute(
        select(InningsSummary).where(
            InningsSummary.match_id == match.id,
            InningsSummary.game_no == match.game_no,
            InningsSummary.innings == innings,
        )
    )
    existing = res.scalar_one_or_none()
    if existing:
        return existing

    highlights = build_innings_highlights(match, balls, innings)
    summary = InningsSummary(
        match_id=match.id,
        game_no=match.game_no,
        innings=innings,
        highlights=highlights,
    )
    session.add(summary)
    await session.flush()
    return summary
