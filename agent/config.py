import os
from dotenv import load_dotenv

load_dotenv()

# --- SERVER CONNECTION ---
API_URL = os.getenv("API_URL", "http://127.0.0.1:5000")

# --- TTS (Text-to-Speech) ---
# Compatible with OpenAI and Groq endpoints
TTS_API_URL = os.getenv("TTS_API_URL")
TTS_API_KEY = os.getenv("TTS_API_KEY")
TTS_MODEL   = os.getenv("TTS_MODEL")
TTS_VOICE   = os.getenv("TTS_VOICE")

# --- STT (Speech-to-Text) ---
STT_API_URL = os.getenv("STT_API_URL")
STT_API_KEY = os.getenv("STT_API_KEY")
STT_MODEL   = os.getenv("STT_MODEL")

# --- LLM (Large Language Model) ---
LLM_API_URL = os.getenv("LLM_API_URL")
LLM_API_KEY = os.getenv("LLM_API_KEY")
LLM_MODEL   = os.getenv("LLM_MODEL")

# --- HARDWARE ---
# False = Speakerphone (Phase 1), True = Audio Cable (Phase 2)
USE_AUDIO_CABLE = os.getenv("USE_AUDIO_CABLE", "False").lower() == "true"

# --- TIMING ---
WAIT_FOR_ANSWER_SECONDS = 12
POLLING_INTERVAL = 30
