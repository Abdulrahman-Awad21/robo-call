from pydantic import BaseModel
from typing import Optional


class LogEntry(BaseModel):
    level: str
    message: str
    contact: Optional[str] = None
