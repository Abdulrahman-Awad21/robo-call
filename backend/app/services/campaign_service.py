"""
Campaign Service — spawns and manages the agent orchestrator subprocess.

The orchestrator runs as a child process on the same machine.
It inherits environment variables (API keys, etc.) from the parent
and receives CAMPAIGN_BOT and CAMPAIGN_PERSONA to configure its run.
"""
import subprocess
import sys
import os
import pathlib
from typing import Optional

_process: Optional[subprocess.Popen] = None
_config: dict = {}


def start(bot_type: str, persona: str) -> dict:
    global _process, _config

    if _process and _process.poll() is None:
        return {"status": "already_running", "pid": _process.pid}

    agent_dir = pathlib.Path(__file__).parent.parent.parent.parent / "agent"
    orchestrator_path = agent_dir / "orchestrator.py"

    env = os.environ.copy()
    env["CAMPAIGN_BOT"] = bot_type
    env["CAMPAIGN_PERSONA"] = persona

    _process = subprocess.Popen(
        [sys.executable, str(orchestrator_path)],
        cwd=str(agent_dir),
        env=env,
    )
    _config = {"bot_type": bot_type, "persona": persona}
    return {"status": "started", "pid": _process.pid}


def stop() -> dict:
    global _process, _config

    if _process and _process.poll() is None:
        _process.terminate()
        try:
            _process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            _process.kill()

    _process = None
    _config = {}
    return {"status": "stopped"}


def get_status() -> dict:
    global _process, _config
    running = _process is not None and _process.poll() is None
    return {
        "status": "running" if running else "idle",
        "pid": _process.pid if running else None,
        **_config,
    }
