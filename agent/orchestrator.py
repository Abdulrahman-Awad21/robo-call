"""
Orchestrator — the central coordinator of the AI call campaign.

Architecture
============

  Campaign Config (bot_type, persona)
           │
     Orchestrator          ← this file
           │
     polls /api/queue
           │
    for each contact:
           │
      Call Agent  ──────────────────────────────────────────┐
           │                                                │
    ┌──────▼──────┐    ┌──────────────┐    ┌─────────────┐ │
    │  STT Agent  │───►│   LLM Agent  │───►│  TTS Agent  │ │
    │  (Whisper)  │    │  (Llama-3)   │    │  (TTS API)  │ │
    └─────────────┘    └──────────────┘    └─────────────┘ │
                                                            │
    Each stage is a specialized AI sub-agent. The Call      │
    Agent loops through them until [END_CALL] is emitted.   │
    ──────────────────────────────────────────────────────── ┘

After each call the orchestrator posts a log event to the backend,
which broadcasts it in real-time to all connected dashboard clients.
"""
import os
import sys
import time
import importlib
import pathlib
import requests

# Make agent/ importable when spawned as a subprocess from any cwd
sys.path.insert(0, str(pathlib.Path(__file__).parent))

from config import API_URL, POLLING_INTERVAL

BOT_TYPE    = os.getenv("CAMPAIGN_BOT",    "conversational")
PERSONA     = os.getenv("CAMPAIGN_PERSONA", "order_update")

BOT_MODULES = {
    "simple":          "bots.simple_bot",
    "interactive":     "bots.interactive_bot",
    "conversational":  "bots.conversational_bot",
    "ramadan":         "bots.ramadan_bot",
}


# ---------------------------------------------------------------------------
# Event reporting — posts structured logs to the backend, which
# immediately broadcasts them via WebSocket to the dashboard.
# ---------------------------------------------------------------------------

def post_event(level: str, message: str, contact: str = None):
    try:
        requests.post(
            f"{API_URL}/api/logs",
            json={"level": level, "message": message, "contact": contact},
            timeout=3,
        )
    except Exception:
        pass  # Never let event reporting crash the orchestrator


# ---------------------------------------------------------------------------
# Bot loading — dynamically selects the agent module for this campaign.
# ---------------------------------------------------------------------------

def load_bot(bot_type: str):
    module_name = BOT_MODULES.get(bot_type)
    if not module_name:
        raise ValueError(f"Unknown bot type: '{bot_type}'")
    return importlib.import_module(module_name)


# ---------------------------------------------------------------------------
# Main orchestration loop
# ---------------------------------------------------------------------------

def run():
    post_event("system", f"Orchestrator online  ·  bot={BOT_TYPE}  ·  persona={PERSONA}")

    try:
        bot = load_bot(BOT_TYPE)
        post_event("system", f"Agent '{BOT_TYPE}' loaded and ready")
    except Exception as e:
        post_event("error", f"Failed to load agent '{BOT_TYPE}': {e}")
        return

    while True:
        try:
            response = requests.get(f"{API_URL}/api/queue", timeout=5)
            contacts = response.json()

            if contacts:
                post_event("info", f"Queue: {len(contacts)} contact(s) pending")

                for contact in contacts:
                    name = contact.get("Name", "Unknown")
                    post_event("call", f"Initiating call → {name}", contact=name)

                    try:
                        bot.handle_call(contact)
                        post_event("success", f"Call completed  ·  {name}", contact=name)
                    except Exception as e:
                        post_event("error", f"Call failed  ·  {name}  ·  {e}", contact=name)
            else:
                post_event("idle", "Queue empty — standing by")

            time.sleep(POLLING_INTERVAL)

        except requests.exceptions.ConnectionError:
            post_event("error", f"Cannot reach backend at {API_URL} — retrying")
            time.sleep(POLLING_INTERVAL)
        except Exception as e:
            post_event("error", f"Orchestrator error: {e}")
            time.sleep(POLLING_INTERVAL)


if __name__ == "__main__":
    run()
