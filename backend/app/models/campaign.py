from pydantic import BaseModel, field_validator
from typing import Literal
import re

_SAFE_NAME = re.compile(r'^[a-zA-Z0-9_]+$')


class CampaignStart(BaseModel):
    bot_type: Literal["simple", "interactive", "conversational"]
    persona: str

    @field_validator("persona")
    @classmethod
    def persona_name_valid(cls, v: str) -> str:
        if not _SAFE_NAME.match(v):
            raise ValueError("Persona name must be alphanumeric/underscore only")
        return v
