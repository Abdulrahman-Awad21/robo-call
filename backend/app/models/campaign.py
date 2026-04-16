from pydantic import BaseModel
from typing import Literal


class CampaignStart(BaseModel):
    bot_type: Literal["simple", "interactive", "conversational", "ramadan"]
    persona: Literal["order_update", "ramadan", "ramadan_v2"]
