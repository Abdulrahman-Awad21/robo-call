"""
Conversational bot — full multi-turn LLM-powered conversation.
Uses a persona file to greet and converse with the customer until [END_CALL] is detected.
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
    LLM_API_URL, LLM_API_KEY, LLM_MODEL,
    WAIT_FOR_ANSWER_SECONDS, POLLING_INTERVAL,
)

CACHE_DIR = pathlib.Path(__file__).parent.parent / "cache"
PERSONAS_DIR = pathlib.Path(__file__).parent.parent / "personas"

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
        try:
            response = requests.post(TTS_API_URL, headers=headers, json=data)
            if response.status_code != 200:
                print(f"   [ERROR] TTS API failed: {response.text}")
                return False
            with open(filename, "wb") as f:
                f.write(response.content)
        except requests.exceptions.RequestException as e:
            print(f"   [ERROR] TTS request failed: {e}")
            return False

    os.system(f'play -q "{filename}"')
    return True


def listen_and_transcribe():
    p = pyaudio.PyAudio()
    stream = p.open(format=pyaudio.paInt16, channels=1, rate=16000, input=True, frames_per_buffer=1024)

    print("   [BOT LISTENS] Recording for 5 seconds...")
    frames = [stream.read(1024) for _ in range(int(16000 / 1024 * 5))]

    print("   [BOT LISTENS] Finished recording.")
    stream.stop_stream()
    stream.close()
    p.terminate()

    temp_file = CACHE_DIR / "input.wav"
    with wave.open(str(temp_file), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(p.get_sample_size(pyaudio.paInt16))
        wf.setframerate(16000)
        wf.writeframes(b"".join(frames))

    print("   [BOT THINKS] Transcribing speech...")
    headers = {"Authorization": f"Bearer {STT_API_KEY}"}
    try:
        with open(temp_file, "rb") as audio_file:
            response = requests.post(STT_API_URL, headers=headers, files={"file": audio_file}, data={"model": STT_MODEL})
        if response.status_code == 200:
            text = response.json().get("text", "")
            print(f"   [USER SAID] '{text}'")
            _post_event("user", text)
            return text
        print(f"   [ERROR] STT API failed: {response.text}")
    except requests.exceptions.RequestException as e:
        print(f"   [ERROR] STT request failed: {e}")
    return ""


def get_llm_response(conversation_history, persona):
    print("   [BOT THINKS] Getting LLM response...")
    headers = {"Authorization": f"Bearer {LLM_API_KEY}", "Content-Type": "application/json"}
    messages = [{"role": "system", "content": persona}] + conversation_history
    data = {"model": LLM_MODEL, "messages": messages, "temperature": 0.7}

    try:
        response = requests.post(LLM_API_URL, headers=headers, json=data)
        if response.status_code == 200:
            return response.json()["choices"][0]["message"]["content"]
        print(f"   [ERROR] LLM API failed: {response.text}")
        return "عفواً، حدث خطأ فني. مع السلامة. [END_CALL]"
    except requests.exceptions.RequestException as e:
        print(f"   [ERROR] LLM request failed: {e}")
        return "يبدو أن هناك مشكلة في الاتصال. مع السلامة. [END_CALL]"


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
    print(f"\n--- Starting Conversational Call to {name} ---")

    persona_name = os.getenv("CAMPAIGN_PERSONA", "order_update")
    with open(PERSONAS_DIR / f"{persona_name}.txt", "r", encoding="utf-8") as f:
        persona = f.read().format(customer_name=name, order_status="")

    android_dial(phone)
    print(f"   [WAIT] Waiting {WAIT_FOR_ANSWER_SECONDS}s for answer...")
    time.sleep(WAIT_FOR_ANSWER_SECONDS)

    conversation_history = []
    bot_response = get_llm_response([], persona)

    while True:
        if "[END_CALL]" in bot_response:
            speak(bot_response.replace("[END_CALL]", ""))
            break

        speak(bot_response)
        conversation_history.append({"role": "assistant", "content": bot_response})

        user_response = listen_and_transcribe()

        if not user_response.strip():
            speak("اسف لا استطيع سماعك. هل يمكنك الرد مرة أخرى؟")
            user_response = listen_and_transcribe()
            if not user_response.strip():
                speak("يبدو أنك غير قادر على الرد. سأقوم بإنهاء المكالمة الآن. شكراً لوقتك!")
                break

        conversation_history.append({"role": "user", "content": user_response})
        bot_response = get_llm_response(conversation_history, persona)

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
            print(f"[ERROR] Main loop failed: {e}")
            time.sleep(POLLING_INTERVAL)
