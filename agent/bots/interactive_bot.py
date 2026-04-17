"""
Interactive bot — single-turn voice confirmation.
Dials, asks for order confirmation, listens for yes/no, then hangs up.
"""
import os
import sys
import time
import wave
import pathlib
import requests
import pyaudio

sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))
from config import (
    API_URL, TTS_API_URL, TTS_API_KEY, TTS_MODEL, TTS_VOICE,
    STT_API_URL, STT_API_KEY, STT_MODEL,
    WAIT_FOR_ANSWER_SECONDS, POLLING_INTERVAL,
)

CACHE_DIR = pathlib.Path(__file__).parent.parent / "cache"
CHUNK = 1024
RATE = 16000
RECORD_SECONDS = 4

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


def speak(text):
    print(f"   [BOT SAYS] '{text}'")
    _post_event("bot", text)
    filename = CACHE_DIR / f"{hash(text)}.wav"

    if not filename.exists():
        headers = {"Authorization": f"Bearer {TTS_API_KEY}", "Content-Type": "application/json"}
        data = {"model": TTS_MODEL, "input": text, "response_format": "wav"}
        if TTS_VOICE:
            data["voice"] = TTS_VOICE
        response = requests.post(TTS_API_URL, headers=headers, json=data)
        if response.status_code != 200:
            print(f"   [ERROR] TTS API failed: {response.text}")
            return False
        with open(filename, "wb") as f:
            f.write(response.content)

    os.system(f'play -q "{filename}"')
    return True


def listen_and_transcribe():
    p = pyaudio.PyAudio()
    stream = p.open(format=pyaudio.paInt16, channels=1, rate=RATE, input=True, frames_per_buffer=CHUNK)

    print("   [BOT LISTENS] Recording...")
    frames = [stream.read(CHUNK) for _ in range(int(RATE / CHUNK * RECORD_SECONDS))]

    print("   [BOT LISTENS] Finished recording.")
    stream.stop_stream()
    stream.close()
    p.terminate()

    temp_file = CACHE_DIR / "input.wav"
    with wave.open(str(temp_file), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(p.get_sample_size(pyaudio.paInt16))
        wf.setframerate(RATE)
        wf.writeframes(b"".join(frames))

    print("   [BOT THINKS] Transcribing speech...")
    headers = {"Authorization": f"Bearer {STT_API_KEY}"}
    with open(temp_file, "rb") as audio_file:
        response = requests.post(STT_API_URL, headers=headers, files={"file": audio_file}, data={"model": STT_MODEL})

    if response.status_code == 200:
        text = response.json().get("text", "")
        print(f"   [USER SAID] '{text}'")
        _post_event("user", text)
        return text.lower()
    print(f"   [ERROR] STT API failed: {response.text}")
    return ""


def android_dial(phone_number):
    os.system(f"adb shell am start -a android.intent.action.CALL -d tel:{phone_number}")


def android_hangup():
    os.system("adb shell input keyevent 6")


def handle_call(contact):
    """Standard entry point used by the orchestrator. Accepts {Name, Phone} format."""
    global _current_contact
    name  = contact["Name"]
    phone = contact["Phone"]
    _current_contact = name
    print(f"\n--- Starting Interactive Call to {name} ---")
    android_dial(phone)
    print(f"   [WAIT] Waiting {WAIT_FOR_ANSWER_SECONDS}s for answer...")
    time.sleep(WAIT_FOR_ANSWER_SECONDS)

    speak(f"هذه المكالمة من خدمة العملاء. هل أنت {name}؟ هل تأكدت من استلام طلبك؟ يرجى الرد بنعم أو لا.")
    user_response = listen_and_transcribe()

    if any(word in user_response for word in ["confirm", "na'am", "naam", "yes", "نعم"]):
        speak("شكراً لتأكيدك! إذا كان لديك أي استفسار آخر، لا تتردد في الاتصال بنا. مع السلامة!")
    else:
        speak("اسف لسماع ذلك. سنقوم بإعادة الاتصال بك لاحقاً. شكراً لوقتك!")

    android_hangup()
    requests.post(f"{API_URL}/api/complete", json={"name": name})
    print("--- Call Finished ---")


if __name__ == "__main__":
    CACHE_DIR.mkdir(exist_ok=True)
    while True:
        try:
            orders = requests.get(f"{API_URL}/api/queue").json()
            if orders:
                for order in orders:
                    handle_call(order)
            else:
                print("[IDLE] No pending orders. Waiting...")
            time.sleep(POLLING_INTERVAL)
        except Exception as e:
            print(f"[ERROR] {e}")
            time.sleep(POLLING_INTERVAL)
