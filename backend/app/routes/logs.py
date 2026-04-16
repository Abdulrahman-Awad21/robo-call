from fastapi import APIRouter
from ..models.log import LogEntry
from ..core import event_bus
from ..core.ws_manager import manager

router = APIRouter(prefix="/api", tags=["logs"])


@router.get("/logs")
async def get_logs():
    """Returns all recent log entries (up to 300)."""
    return event_bus.all_events()


@router.post("/logs")
async def add_log(entry: LogEntry):
    """
    Receives a log event from the agent orchestrator and broadcasts
    it in real-time to all connected dashboard clients via WebSocket.
    """
    stored = event_bus.append(entry.level, entry.message, entry.contact)
    await manager.broadcast({"type": "log", **stored})
    return {"status": "ok"}


@router.delete("/logs")
async def clear_logs():
    """Clears the in-memory log history."""
    event_bus.clear()
    return {"status": "cleared"}
