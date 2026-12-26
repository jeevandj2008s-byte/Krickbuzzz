from collections import defaultdict
from typing import Any

from app.models import Ball, Match


def format_overs(legal_balls: int) -> str:
    return f"{legal_balls // 6}.{legal_balls % 6}"


def serialize_ball(ball: Ball) -> dict[str, Any]:
    """Serialize a Ball ORM row. API exposes 'over' while DB column is 'over_no'."""
    return {
        "seq": ball.seq,
        "match_id": ball.match_id,
        "game_no": ball.game_no,
        "innings": ball.innings,
        "over": ball.over_no,
        "ball_in_over": ball.ball_in_over,
        "is_legal": ball.is_legal,
        "batter": ball.batter,
        "non_striker": ball.non_striker,
        "bowler": ball.bowler,
        "runs_bat": ball.runs_bat,
        "extras": ball.extras,
        "extra_type": ball.extra_type,
        "total_runs": ball.runs_bat + ball.extras,
        "wicket": ball.wicket,
        "wicket_type": ball.wicket_type,
        "player_out": ball.player_out,
        "commentary": ball.commentary,
        "created_at": ball.created_at.isoformat() if ball.created_at else None,
    }


def _innings_stats(
    balls: list[Ball],
    overs_per_innings: int,
    target: int | None = None,
) -> dict[str, Any]:
    runs = 0
    wickets = 0
    legal_balls = 0
    fours = 0
    sixes = 0
    extras_total = 0
    over_totals: dict[int, int] = defaultdict(int)
    over_wickets: dict[int, int] = defaultdict(int)

    batter_runs: dict[str, int] = defaultdict(int)
    batter_balls: dict[str, int] = defaultdict(int)
    bowler_wickets: dict[str, int] = defaultdict(int)
    bowler_runs: dict[str, int] = defaultdict(int)
    bowler_legal_balls: dict[str, int] = defaultdict(int)

    for b in balls:
        ball_runs = b.runs_bat + b.extras
        runs += ball_runs
        extras_total += b.extras
        over_totals[b.over_no] += ball_runs

        batter_runs[b.batter] += b.runs_bat
        if b.is_legal:
            legal_balls += 1
            batter_balls[b.batter] += 1
            bowler_legal_balls[b.bowler] += 1
        elif b.extra_type == "noball":
            batter_balls[b.batter] += 1

        if b.runs_bat == 4:
            fours += 1
        elif b.runs_bat == 6:
            sixes += 1

        # Byes and leg-byes do not count against the bowler's runs conceded
        if b.extra_type not in ("bye", "legbye"):
            bowler_runs[b.bowler] += ball_runs

        if b.wicket:
            wickets += 1
            over_wickets[b.over_no] += 1
            # Run-outs do not count for the bowler
            if (b.wicket_type or "").lower() not in ("run out", "run_out", "runout"):
                bowler_wickets[b.bowler] += 1

    run_rate = round(runs / (legal_balls / 6.0), 2) if legal_balls > 0 else 0.0
    max_legal_balls = overs_per_innings * 6
    balls_remaining = max(0, max_legal_balls - legal_balls)

    target_reached = target is not None and runs >= target
    is_complete = wickets >= 10 or legal_balls >= max_legal_balls or target_reached

    required_runs = None
    required_rate = None
    if target is not None:
        required_runs = max(0, target - runs)
        if not is_complete and balls_remaining > 0:
            required_rate = round(required_runs / (balls_remaining / 6.0), 2)
        else:
            required_rate = 0.0

    projected_score = None
    if legal_balls > 0 and not is_complete:
        projected_score = round((runs / legal_balls) * max_legal_balls)

    overs_breakdown = [
        {
            "over": over_no,
            "runs": over_totals[over_no],
            "wickets": over_wickets.get(over_no, 0),
        }
        for over_no in sorted(over_totals.keys())
    ]

    last_ball = balls[-1] if balls else None
    current_over = last_ball.over_no if last_ball else 1
    current_ball_in_over = last_ball.ball_in_over if last_ball else 0

    return {
        "runs": runs,
        "wickets": wickets,
        "legal_balls": legal_balls,
        "overs": format_overs(legal_balls),
        "run_rate": run_rate,
        "fours": fours,
        "sixes": sixes,
        "extras": extras_total,
        "target": target,
        "required_runs": required_runs,
        "balls_remaining": balls_remaining,
        "required_rate": required_rate,
        "projected_score": projected_score,
        "is_complete": is_complete,
        "current_over": current_over,
        "current_ball_in_over": current_ball_in_over,
        "overs_breakdown": overs_breakdown,
        "batting": [
            {"player": name, "runs": batter_runs[name], "balls": batter_balls[name]}
            for name in sorted(batter_runs.keys(), key=lambda p: (-batter_runs[p], batter_balls[p], p))
        ],
        "bowling": [
            {
                "player": name,
                "wickets": bowler_wickets[name],
                "runs": bowler_runs[name],
                "overs": format_overs(bowler_legal_balls[name]),
            }
            for name in sorted(
                bowler_legal_balls.keys() | bowler_wickets.keys() | bowler_runs.keys(),
                key=lambda p: (-bowler_wickets[p], bowler_runs[p], p),
            )
        ],
    }


def compute_scoreboard(match: Match, balls: list[Ball]) -> dict[str, Any]:
    """Single source of truth for scoreboard calculations (Invariant 5)."""
    ordered = sorted(balls, key=lambda b: b.seq)
    inn1_balls = [b for b in ordered if b.innings == 1]
    inn2_balls = [b for b in ordered if b.innings == 2]

    inn1 = _innings_stats(inn1_balls, match.overs_per_innings, target=None)
    target = inn1["runs"] + 1 if inn1["is_complete"] else None
    inn2 = _innings_stats(inn2_balls, match.overs_per_innings, target=target)

    if not inn1["is_complete"]:
        current_innings = 1
        active = inn1
        batting_team = match.team_a
        bowling_team = match.team_b
        result_text = None
        status = "live"
    elif not inn2["is_complete"]:
        current_innings = 2
        active = inn2
        batting_team = match.team_b
        bowling_team = match.team_a
        result_text = None
        status = "live"
    else:
        current_innings = 2
        active = inn2
        batting_team = match.team_b
        bowling_team = match.team_a
        status = "completed"
        if inn2["runs"] >= (target or 0):
            wkts_left = max(0, 10 - inn2["wickets"])
            result_text = f"{match.team_b} won by {wkts_left} wicket{'s' if wkts_left != 1 else ''}"
        elif inn2["runs"] == inn1["runs"]:
            result_text = "Match tied"
        else:
            margin = inn1["runs"] - inn2["runs"]
            result_text = f"{match.team_a} won by {margin} run{'s' if margin != 1 else ''}"

    last_ball = ordered[-1] if ordered else None

    return {
        "match_id": match.id,
        "team_a": match.team_a,
        "team_b": match.team_b,
        "game_no": match.game_no,
        "overs_per_innings": match.overs_per_innings,
        "status": status,
        "current_innings": current_innings,
        "batting_team": batting_team,
        "bowling_team": bowling_team,
        "runs": active["runs"],
        "wickets": active["wickets"],
        "legal_balls": active["legal_balls"],
        "overs": active["overs"],
        "run_rate": active["run_rate"],
        "target": target,
        "required_runs": active["required_runs"],
        "required_rate": active["required_rate"],
        "balls_remaining": active["balls_remaining"],
        "projected_score": active["projected_score"],
        "result": result_text,
        "last_seq": last_ball.seq if last_ball else 0,
        "striker": last_ball.batter if last_ball else None,
        "non_striker": last_ball.non_striker if last_ball else None,
        "bowler": last_ball.bowler if last_ball else None,
        "innings_1": inn1,
        "innings_2": inn2,
        "overs_breakdown": active["overs_breakdown"],
    }
