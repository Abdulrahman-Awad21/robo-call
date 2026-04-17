import uvicorn
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .routes.contacts import router as contacts_router
from .routes.campaign import router as campaign_router
from .routes.logs import router as logs_router
from .routes.personas import router as personas_router
from .core.ws_manager import manager

app = FastAPI(
    title="Robocall Orchestration API",
    description="Queue management and campaign orchestration for the AI voice agent",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(contacts_router)
app.include_router(campaign_router)
app.include_router(logs_router)
app.include_router(personas_router)


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    """
    Real-time event stream for the dashboard.
    The frontend connects here to receive live log events and
    contact/campaign state change notifications.
    """
    await manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)


if __name__ == "__main__":
    uvicorn.run("backend.app.main:app", host="0.0.0.0", port=5000, reload=True)
