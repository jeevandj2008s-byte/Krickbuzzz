import asyncio
import json
import logging
import time
from collections import defaultdict
from dataclasses import dataclass, field
from fastapi import WebSocket

from app.config import get_settings
from app.services.metrics import metrics

logger = logging.getLogger("krikbuzz.hub")


@dataclass(eq=False)
class ClientConnection:
    websocket: WebSocket
    match_id: str
    queue: asyncio.Queue[str | None]
    sender_task: asyncio.Task | None = None
    replaying: bool = False
    buffer: list[tuple[int | None, str]] = field(default_factory=list)
    closed: bool = False


class MatchHub:
    """In-memory WebSocket fan-out hub with bounded per-socket queues and replay buffering.

    Pattern reference: github.com/umairjutt/realtime-chat-fastapi (MIT).
    Unlike that demo, a full send queue disconnects the slow client so replay recovers it
    instead of silently dropping messages.
    """

    def __init__(self) -> None:
        self._rooms: dict[str, set[ClientConnection]] = defaultdict(set)
        self._lock = asyncio.Lock()

    async def _sender_loop(self, conn: ClientConnection) -> None:
        try:
            while True:
                payload = await conn.queue.get()
                if payload is None:
                    break
                await conn.websocket.send_text(payload)
        except Exception:
            pass
        finally:
            conn.closed = True
            await self.disconnect(conn)
            try:
                await conn.websocket.close()
            except Exception:
                pass

    async def subscribe(self, match_id: str, websocket: WebSocket, replaying: bool = False) -> ClientConnection:
        settings = get_settings()
        conn = ClientConnection(
            websocket=websocket,
            match_id=match_id,
            queue=asyncio.Queue(maxsize=settings.ws_queue_maxsize),
            replaying=replaying,
        )
        conn.sender_task = asyncio.create_task(self._sender_loop(conn))
        async with self._lock:
            self._rooms[match_id].add(conn)
        return conn

    async def disconnect(self, conn: ClientConnection) -> None:
        async with self._lock:
            room = self._rooms.get(conn.match_id)
            if room and conn in room:
                room.discard(conn)
                if not room:
                    self._rooms.pop(conn.match_id, None)
        if not conn.closed:
            conn.closed = True
            try:
                conn.queue.put_nowait(None)
            except asyncio.QueueFull:
                pass
        if conn.sender_task and conn.sender_task is not asyncio.current_task():
            conn.sender_task.cancel()

    def _enqueue(self, conn: ClientConnection, payload: str) -> None:
        if conn.closed:
            return
        try:
            conn.queue.put_nowait(payload)
        except asyncio.QueueFull:
            # Never silently drop: disconnect slow client so reconnect replay catches it up.
            logger.warning("ws_slow_client_disconnected match_id=%s", conn.match_id)
            conn.closed = True
            asyncio.create_task(self._force_close(conn))

    async def _force_close(self, conn: ClientConnection) -> None:
        await self.disconnect(conn)
        try:
            await conn.websocket.close(code=1013, reason="Slow consumer; reconnect to replay")
        except Exception:
            pass

    async def send_direct(self, conn: ClientConnection, message: dict) -> None:
        payload = json.dumps(message)
        self._enqueue(conn, payload)

    async def finish_replay(self, conn: ClientConnection, sent_seqs: set[int]) -> None:
        """Flush live events buffered during replay, skipping any ball seq already sent."""
        async with self._lock:
            buffered = conn.buffer
            conn.buffer = []
            conn.replaying = False
        for seq, payload in buffered:
            if seq is not None and seq in sent_seqs:
                continue
            self._enqueue(conn, payload)

    async def broadcast(self, match_id: str, message: dict, seq: int | None = None) -> int:
        """Serialize once and enqueue for every socket subscribed to match_id."""
        started = time.perf_counter()
        payload = json.dumps(message)
        async with self._lock:
            clients = list(self._rooms.get(match_id, ()))
        delivered = 0
        for conn in clients:
            if conn.closed:
                continue
            if conn.replaying:
                conn.buffer.append((seq, payload))
            else:
                self._enqueue(conn, payload)
                delivered += 1
        elapsed_ms = (time.perf_counter() - started) * 1000.0
        metrics.record_broadcast_latency(elapsed_ms)
        return delivered

    def connected_count(self, match_id: str | None = None) -> int:
        if match_id is not None:
            return len(self._rooms.get(match_id, ()))
        return sum(len(room) for room in self._rooms.values())

    def sockets_by_match(self) -> dict[str, int]:
        return {mid: len(room) for mid, room in self._rooms.items() if room}


hub = MatchHub()
