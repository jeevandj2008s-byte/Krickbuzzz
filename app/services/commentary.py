import json
from pathlib import Path
from app.models import Ball
from app.services.llm import llm_router

_BANK_PATH = Path(__file__).with_name("templates_bank.json")
_TEMPLATE_BANK: dict[str, list[str]] = json.loads(_BANK_PATH.read_text(encoding="utf-8"))


def render_template_commentary(ball: Ball) -> str:
    """Deterministic zero-quota commentary built strictly from the ball's own row."""
    if ball.wicket:
        key = "run_out" if (ball.wicket_type or "").lower() in ("run out", "run_out", "runout") else "wicket"
    elif ball.extra_type in ("wide", "noball", "legbye"):
        key = ball.extra_type
    else:
        key = str(ball.runs_bat) if str(ball.runs_bat) in _TEMPLATE_BANK else "dot"

    options = _TEMPLATE_BANK.get(key, _TEMPLATE_BANK["dot"])
    template = options[ball.seq % len(options)]
    return template.format(
        batter=ball.batter,
        non_striker=ball.non_striker,
        bowler=ball.bowler,
        runs_bat=ball.runs_bat,
        extras=ball.extras,
        wicket_type=ball.wicket_type or "out",
        player_out=ball.player_out or ball.batter,
    )


def should_call_ai_for_ball(ball: Ball) -> bool:
    """Guide rule: save free AI quota for wickets and sixes only."""
    return bool(ball.wicket or ball.runs_bat == 6)


async def generate_ai_commentary(ball: Ball) -> tuple[str, str]:
    """Generate a single-line commentary strictly from the ball row, falling back to template."""
    fallback = render_template_commentary(ball)
    if not should_call_ai_for_ball(ball):
        return fallback, "template"

    system_prompt = (
        "You are a concise cricket commentator. Write exactly ONE exciting sentence "
        "using ONLY the ball facts provided. Never invent scores, records, or extra events. "
        "No quotes or markdown."
    )
    user_prompt = (
        f"Innings {ball.innings}, Over {ball.over_no}.{ball.ball_in_over}. "
        f"Bowler: {ball.bowler}. Batter: {ball.batter}. "
        f"Bat runs: {ball.runs_bat}. Extras: {ball.extras} ({ball.extra_type or 'none'}). "
        f"Wicket: {ball.wicket} ({ball.wicket_type or 'none'}, out: {ball.player_out or 'none'})."
    )
    text, provider = await llm_router.chat_completion(
        job="commentary",
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        max_tokens=60,
        temperature=0.5,
    )
    if not text:
        return fallback, "template"
    one_line = " ".join(text.splitlines()).strip()
    if not one_line or len(one_line) > 220:
        return fallback, "template"
    return one_line, f"ai:{provider or 'unknown'}"
