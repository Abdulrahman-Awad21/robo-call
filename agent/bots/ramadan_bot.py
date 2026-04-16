"""
Ramadan bot — conversational Ramadan greetings bot.
Same flow as conversational_bot but uses the Ramadan persona.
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


def speak(text):
    print(f"   [BOT SAYS] '{text}'")
    filename = CACHE_DIR / f"{hash(text)}.wav"

    if not filename.exists():
        headers = {"Authorization": f"Bearer {TTS_API_KEY}", "Content-Type": "application/json"}
        data = {"model": TTS_MODEL, "input": text, "response_format": "wav"}
        if TTS_VOICE:
            data["voice"] = TTS_VOICE
        try:
            response = requests.post(TTS_API_URL, headers=headers, json=data)
            if response.status_code != 200:
                print(f"   [ERROR] TTS API failed ({response.status_code}): {response.text}")
                return False
            with open(filename, "wb") as f:
                f.write(response.content)
        except requests.exceptions.RequestException as e:
            print(f"   [ERROR] TTS request failed: {e}")
            return False

    os.system(f"play -q {filename}")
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
            return text
        print(f"   [ERROR] STT API failed ({response.status_code}): {response.text}")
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
        print(f"   [ERROR] LLM API failed ({response.status_code}): {response.text}")
        return "عفواً، حدث خطأ فني. مع السلامة. [END_CALL]"
    except requests.exceptions.RequestException as e:
        print(f"   [ERROR] LLM request failed: {e}")
        return "يبدو أن هناك مشكلة في الاتصال. مع السلامة. [END_CALL]"


def android_dial(phone_number):
    os.system(f"adb shell am start -a android.intent.action.CALL -d tel:{phone_number}")


def android_hangup():
    os.system("adb shell input keyevent 6")


def handle_call(contact):
    print(f"\n--- Starting Ramadan call to: {contact['Name']} ({contact['Phone']}) ---")

    try:
        with open(PERSONAS_DIR / "ramadan.txt", "r", encoding="utf-8") as f:
            persona = f.read().format(customer_name=contact["Name"])
    except FileNotFoundError:
        print("[CRITICAL] 'ramadan.txt' persona not found. Cannot proceed.")
        return
    except Exception as e:
        print(f"[CRITICAL] Failed to read persona file: {e}")
        return

    android_dial(contact["Phone"])
    print(f"   [DIALING] Waiting {WAIT_FOR_ANSWER_SECONDS}s for answer...")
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
            speak("عفواً، لم أسمع شيئاً. هل ما زلت معي؟")
            user_response = listen_and_transcribe()
            if not user_response.strip():
                speak("يبدو أن الخط قد انقطع. مع السلامة.")
                break

        conversation_history.append({"role": "user", "content": user_response})
        bot_response = get_llm_response(conversation_history, persona)

    android_hangup()
    try:
        requests.post(f"{API_URL}/api/complete", json={"name": contact["Name"]})
        print(f"--- Call with {contact['Name']} finished and marked complete. ---")
    except requests.exceptions.RequestException as e:
        print(f"   [ERROR] Could not mark contact as complete: {e}")


if __name__ == "__main__":
    CACHE_DIR.mkdir(exist_ok=True)
    print("--- Ramadan Bot Initialized ---")
    print(f"Connecting to server at: {API_URL}")

    while True:
        try:
            contacts = requests.get(f"{API_URL}/api/queue").json()
            if contacts:
                print(f"[INFO] Found {len(contacts)} contacts in the queue.")
                for contact in contacts:
                    handle_call(contact)
            else:
                print("[IDLE] No new contacts to call. Checking again soon...")
            time.sleep(POLLING_INTERVAL)
        except requests.exceptions.ConnectionError:
            print(f"[CRITICAL] Cannot connect to server at {API_URL}. Is it running?")
            time.sleep(POLLING_INTERVAL)
        except Exception as e:
            print(f"[CRITICAL] Main loop failed: {e}")
            time.sleep(POLLING_INTERVAL)
