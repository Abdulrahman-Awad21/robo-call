"""
Simple one-way robocaller.
Fetches the queue, generates a TTS announcement for each contact, dials, plays, and hangs up.
"""
import os
import sys
import time
import pathlib
import requests

# Allow running this file directly as a script
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from config import (
    API_URL, TTS_API_URL, TTS_API_KEY, TTS_MODEL, TTS_VOICE,
    USE_AUDIO_CABLE, WAIT_FOR_ANSWER_SECONDS, POLLING_INTERVAL,
)

CACHE_DIR = pathlib.Path(__file__).parent.parent / "cache"

_current_contact = None


def _post_event(level, message):
    try:
        requests.post(
            f"{API_URL}/api/logs",
            json={"level": level, "message": message, "contact": _current_contact},
            timeout=3,
        )
    except Exception:
        pass


def ensure_cache_dir():
    CACHE_DIR.mkdir(exist_ok=True)


def generate_voice(text, order_id):
    filename = CACHE_DIR / f"order_{order_id}.wav"

    if filename.exists():
        print(f"   [CACHE] Found existing audio for Order #{order_id}")
        return filename

    print(f"   [AI] Generating voice via {TTS_MODEL}...")
    headers = {"Authorization": f"Bearer {TTS_API_KEY}", "Content-Type": "application/json"}
    data = {"model": TTS_MODEL, "input": text, "voice": TTS_VOICE, "response_format": "wav"}

    try:
        response = requests.post(TTS_API_URL, headers=headers, json=data, stream=True)
        if response.status_code != 200:
            print(f"   [ERROR] API returned {response.status_code}: {response.text}")
            return None
        with open(filename, "wb") as f:
            for chunk in response.iter_content(chunk_size=1024):
                if chunk:
                    f.write(chunk)
        return filename
    except Exception as e:
        print(f"   [ERROR] Request failed: {e}")
        return None


def android_dial(phone_number):
    print(f"   [ADB] Waking phone and dialing {phone_number}...")
    os.system("adb shell input keyevent KEYCODE_WAKEUP")
    os.system(f"adb shell am start -a android.intent.action.CALL -d tel:{phone_number}")


def android_hangup():
    print("   [ADB] Hanging up...")
    os.system("adb shell input keyevent 6")


def play_audio(file_path):
    print(f"   [AUDIO] Playing {file_path}...")
    if not USE_AUDIO_CABLE:
        time.sleep(1)
        os.system("adb shell input keyevent KEYCODE_SPEAKERPHONE")
    exit_code = os.system(f'aplay -q "{file_path}"')
    if exit_code != 0:
        os.system(f'mpg123 -q "{file_path}"')


def process_queue():
    try:
        response = requests.get(f"{API_URL}/api/queue")
        if response.status_code != 200:
            print(f"[ERROR] Server returned {response.status_code}")
            return

        orders = response.json()
        if not orders:
            print("[IDLE] No pending orders. Waiting...")
            return

        print(f"[JOB] Found {len(orders)} orders to call.")

        for order in orders:
            print(f"\n--- Processing Order #{order['id']} for {order['name']} ---")
            message = f"السلام عليكم {order['name']}، طلبك رقم {order['id']} في طريقه إليك. شكراً لتسوقك معنا!"
            audio_file = generate_voice(message, order["id"])

            if audio_file:
                android_dial(order["phone"])
                print(f"   [WAIT] Waiting {WAIT_FOR_ANSWER_SECONDS}s for answer...")
                time.sleep(WAIT_FOR_ANSWER_SECONDS)
                play_audio(audio_file)
                android_hangup()
                time.sleep(2)
                requests.post(f"{API_URL}/api/complete", json={"id": order["id"]})
                print("   [API] Marked as complete.")

    except Exception as e:
        print(f"[ERROR] Main loop failed: {e}")


def handle_call(contact):
    """Standard entry point used by the orchestrator. Accepts {Name, Phone} format."""
    global _current_contact
    name  = contact["Name"]
    phone = contact["Phone"]
    _current_contact = name
    CACHE_DIR.mkdir(exist_ok=True)

    message = f"السلام عليكم {name}، طلبك في طريقه إليك. شكراً لتسوقك معنا!"
    _post_event("bot", message)
    audio_file = generate_voice(message, name)

    if audio_file:
        android_dial(phone)
        print(f"   [WAIT] Waiting {WAIT_FOR_ANSWER_SECONDS}s for answer...")
        time.sleep(WAIT_FOR_ANSWER_SECONDS)
        play_audio(audio_file)
        android_hangup()
        time.sleep(2)
        requests.post(f"{API_URL}/api/complete", json={"name": name})
        print("   [API] Marked as complete.")


if __name__ == "__main__":
    ensure_cache_dir()
    print("--- ROBO-CALLER STARTED ---")
    print(f"Target Server: {API_URL}")
    print(f"AI Provider:   {TTS_API_URL}")
    print(f"AI Model:      {TTS_MODEL}")

    while True:
        process_queue()
        time.sleep(POLLING_INTERVAL)
