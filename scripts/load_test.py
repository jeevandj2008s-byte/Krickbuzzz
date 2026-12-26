"""50-client asyncio WebSocket load test for Krikbuzz Live.

Usage:
    python scripts/load_test.py --url http://localhost:8000 --clients 50 --duration 12
"""
import argparse
import asyncio
import json
import time
from dataclasses import dataclass, field

import websockets


@dataclass
class ClientResult:
    client_id: int
    seqs: list[int] = field(default_factory=list)
    duplicates: int = 0
    latencies_ms: list[float] = field(default_factory=list)
    error: str | None = None


def to_ws_url(base_url: str, match_id: str, since: int = 0) -> str:
    cleaned = base_url.rstrip("/")
    if cleaned.startswith("https://"):
        ws_base = "wss://" + cleaned[len("https://") :]
    elif cleaned.startswith("http://"):
        ws_base = "ws://" + cleaned[len("http://") :]
    else:
        ws_base = cleaned
    return f"{ws_base}/ws?matchId={match_id}&since={since}"


async def run_client(client_id: int, ws_url: str, duration: float) -> ClientResult:
    res = ClientResult(client_id=client_id)
    seen: set[int] = set()
    deadline = time.monotonic() + duration
    try:
        async with websockets.connect(ws_url, open_timeout=15) as ws:
            while time.monotonic() < deadline:
                timeout = max(0.5, deadline - time.monotonic())
                try:
                    raw = await asyncio.wait_for(ws.recv(), timeout=timeout)
                except asyncio.TimeoutError:
                    break
                recv_ms = time.time() * 1000.0
                msg = json.loads(raw)
                if msg.get("type") != "ball":
                    continue
                seq = int(msg["seq"])
                if seq in seen:
                    res.duplicates += 1
                    continue
                seen.add(seq)
                res.seqs.append(seq)

                # Estimate end-to-end delivery latency for live (non-replayed) balls
                if not msg.get("replayed") and msg.get("ball", {}).get("created_at"):
                    try:
                        from datetime import datetime

                        created = datetime.fromisoformat(msg["ball"]["created_at"].replace("Z", "+00:00"))
                        latency = max(0.0, recv_ms - created.timestamp() * 1000.0)
                        res.latencies_ms.append(latency)
                    except Exception:
                        pass
    except Exception as exc:
        res.error = f"{type(exc).__name__}: {exc}"
    return res


def percentile(values: list[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = max(0, min(len(ordered) - 1, int(round((pct / 100.0) * (len(ordered) - 1)))))
    return round(ordered[idx], 2)


async def main() -> None:
    parser = argparse.ArgumentParser(description="Krikbuzz Live WebSocket load test")
    parser.add_argument("--url", default="http://localhost:8000", help="Base HTTP(S) or WS(S) URL")
    parser.add_argument("--match-id", default="demo", help="Match ID to subscribe to")
    parser.add_argument("--clients", type=int, default=50, help="Number of concurrent clients")
    parser.add_argument("--duration", type=float, default=12.0, help="Seconds to listen")
    args = parser.parse_args()

    ws_url = to_ws_url(args.url, args.match_id, since=0)
    print(f"Connecting {args.clients} clients to {ws_url} for {args.duration}s...")
    results = await asyncio.gather(
        *[run_client(i, ws_url, args.duration) for i in range(args.clients)]
    )

    errors = [r for r in results if r.error]
    total_dups = sum(r.duplicates for r in results)
    gaps = 0
    for r in results:
        ordered = sorted(r.seqs)
        for a, b in zip(ordered, ordered[1:]):
            if b - a > 1:
                gaps += b - a - 1

    all_latencies = [lat for r in results for lat in r.latencies_ms]
    p50 = percentile(all_latencies, 50)
    p95 = percentile(all_latencies, 95)
    max_lat = round(max(all_latencies), 2) if all_latencies else 0.0

    print("\n=== Load Test Summary ===")
    print(f"Clients connected cleanly : {args.clients - len(errors)}/{args.clients}")
    print(f"Errors                    : {len(errors)}")
    print(f"Total sequence gaps       : {gaps}")
    print(f"Total duplicates          : {total_dups}")
    print(f"Balls received (avg)      : {sum(len(r.seqs) for r in results) / max(1, len(results)):.1f}")
    print(f"Live latency p50 / p95    : {p50} ms / {p95} ms (max {max_lat} ms)")

    if errors:
        for e in errors[:5]:
            print(f"  client {e.client_id} error: {e.error}")
        raise SystemExit(1)
    if gaps > 0 or total_dups > 0:
        raise SystemExit(1)
    if p95 > 1000.0:
        print("WARNING: p95 latency exceeded 1000 ms target")
        raise SystemExit(1)


if __name__ == "__main__":
    asyncio.run(main())
