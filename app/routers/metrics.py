from fastapi import APIRouter

from app.services.hub import hub
from app.services.llm import llm_router
from app.services.metrics import metrics

router = APIRouter(prefix="/api", tags=["metrics"])


@router.get("/metrics")
async def get_metrics() -> dict:
    snap = metrics.snapshot(
        connected_sockets=hub.connected_count(),
        per_match_sockets=hub.sockets_by_match(),
    )
    snap["configured_ai_providers"] = [p.name for p in llm_router.configured_providers()]
    return snap
