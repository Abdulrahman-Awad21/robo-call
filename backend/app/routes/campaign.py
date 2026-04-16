from fastapi import APIRouter, HTTPException
from ..models.campaign import CampaignStart
from ..services import campaign_service
from ..core import event_bus
from ..core.ws_manager import manager

router = APIRouter(prefix="/api", tags=["campaign"])


@router.get("/campaign")
async def get_campaign():
    """Returns current campaign status and configuration."""
    return campaign_service.get_status()


@router.post("/campaign/start")
async def start_campaign(config: CampaignStart):
    """Starts the agent orchestrator with the given bot type and persona."""
    status = campaign_service.get_status()
    if status["status"] == "running":
        raise HTTPException(status_code=409, detail="A campaign is already running")

    result = campaign_service.start(config.bot_type, config.persona)

    entry = event_bus.append(
        "system",
        f"Campaign started — bot={config.bot_type}, persona={config.persona}",
    )
    await manager.broadcast({"type": "log", **entry})
    await manager.broadcast({"type": "campaign_updated"})

    return result


@router.post("/campaign/stop")
async def stop_campaign():
    """Stops the running agent orchestrator."""
    status = campaign_service.get_status()
    if status["status"] != "running":
        raise HTTPException(status_code=409, detail="No campaign is currently running")

    result = campaign_service.stop()

    entry = event_bus.append("system", "Campaign stopped by user")
    await manager.broadcast({"type": "log", **entry})
    await manager.broadcast({"type": "campaign_updated"})

    return result
