from datetime import datetime
from typing import List, Optional

_events: List[dict] = []
MAX_EVENTS = 300


def append(level: str, message: str, contact: Optional[str] = None) -> dict:
    entry = {
        "level": level,
        "message": message,
        "contact": contact,
        "timestamp": datetime.now().isoformat(),
    }
    _events.append(entry)
    if len(_events) > MAX_EVENTS:
        _events.pop(0)
    return entry


def all_events() -> List[dict]:
    return list(_events)


def clear():
    _events.clear()
