# AI Robo-Caller — How It Works

---

## Overview

This system is an **AI-powered voice calling agent** that autonomously makes phone calls, speaks to customers in Arabic, listens to their responses, and holds natural conversations — all without any human operator.

It combines three separate AI services into a single pipeline:

| Role | AI Service | Model |
|------|-----------|-------|
| **Speak** (Text → Voice) | Groq TTS | `canopylabs/orpheus-arabic-saudi` |
| **Listen** (Voice → Text) | Groq Whisper | `whisper-large-v3` |
| **Think** (Text → Reply) | Groq LLM | `llama-3.3-70b-versatile` |

All three services are provided by **Groq** using an OpenAI-compatible API, making the system easy to swap or upgrade.

---

## System Architecture

```
┌─────────────────────────────────────────┐
│               Dashboard (Web UI)        │
│   Start Campaign · View Conversation    │
└────────────────────┬────────────────────┘
                     │ HTTP + WebSocket
┌────────────────────▼────────────────────┐
│              Backend Server             │
│   Contact Queue · Logs · Personas       │
└────────────────────┬────────────────────┘
                     │ Polls every 30s
┌────────────────────▼────────────────────┐
│             Orchestrator                │
│   Picks contact → calls bot → logs      │
└────────────────────┬────────────────────┘
                     │ Selects bot type
        ┌────────────┼─────────────┐
        ▼            ▼             ▼
   Simple Bot  Interactive Bot  Conversational Bot
   (announce)  (yes/no check)  (full AI dialogue)
        │            │             │
        └────────────┴─────────────┘
                     │
              ┌──────▼──────┐
              │  Groq APIs  │
              │  TTS·STT·LLM│
              └──────┬──────┘
                     │
              ┌──────▼──────┐
              │Android Phone│
              │  via  ADB   │
              └─────────────┘
```

---

## The Three AI Services

### 1. Text-to-Speech (TTS) — Making the Bot Speak

**What it does:** Converts the bot's text reply into a spoken Arabic audio file.

**Model:** `canopylabs/orpheus-arabic-saudi`
**Voice:** `fahad` (Egyptian Arabic, masculine)
**Provider:** Groq

**How it works:**
1. Bot generates a text response
2. Text is sent to the Groq TTS API
3. API returns a `.wav` audio file
4. The audio file is cached on disk (so the same phrase is never re-generated)
5. Audio is played through the phone's speaker via ADB

**API Request:**
```json
POST https://api.groq.com/openai/v1/audio/speech

{
  "model": "canopylabs/orpheus-arabic-saudi",
  "input": "السلام عليكم، أنا سامي من كايرو كورييرز",
  "voice": "fahad",
  "response_format": "wav"
}
```

**Caching:** Each unique phrase is saved as `{hash(text)}.wav` — if the bot says the same sentence again, no API call is made.

---

### 2. Speech-to-Text (STT) — Making the Bot Listen

**What it does:** Records the customer's voice and converts it to text the system can understand.

**Model:** `whisper-large-v3` (OpenAI Whisper, hosted on Groq)
**Provider:** Groq
**Language:** Automatic — handles Arabic, English, and mixed speech

**How it works:**
1. The computer's microphone records audio for a fixed number of seconds
2. Audio is saved as a temporary `.wav` file
3. The file is uploaded to Groq Whisper
4. Whisper returns the transcribed text
5. The text is passed to the LLM (or matched against keywords)

**API Request:**
```
POST https://api.groq.com/openai/v1/audio/transcriptions

file:  [binary WAV audio, 16kHz mono]
model: whisper-large-v3
```

**API Response:**
```json
{ "text": "نعم، استلمت الطلب شكراً" }
```

---

### 3. Large Language Model (LLM) — Making the Bot Think

**What it does:** Given the conversation so far, generates the next natural reply for the bot.

**Model:** `llama-3.3-70b-versatile` (Meta Llama 3.3, hosted on Groq)
**Provider:** Groq
**Temperature:** 0.7 (balanced between consistency and natural variation)

**How it works:**
1. The full conversation history is assembled as a list of messages
2. A system prompt (the "persona") defines who the bot is and how it should behave
3. The LLM generates the next reply
4. If the reply contains `[END_CALL]`, the call is ended politely

**API Request:**
```json
POST https://api.groq.com/openai/v1/chat/completions

{
  "model": "llama-3.3-70b-versatile",
  "temperature": 0.7,
  "messages": [
    { "role": "system",    "content": "You are Sami, a voice assistant for Cairo Couriers..." },
    { "role": "assistant", "content": "السلام عليكم، أنا سامي. كيف حال طلبك؟" },
    { "role": "user",      "content": "متى يوصل الطلب؟" }
  ]
}
```

**API Response:**
```json
{
  "choices": [{
    "message": { "content": "طلبك في الطريق وهيوصل النهارده إن شاء الله." }
  }]
}
```

**The `[END_CALL]` Token:** The persona instructs the LLM to append `[END_CALL]` when the conversation is naturally over. The system detects this token and hangs up.

---

## Personas — Giving the Bot a Character

A **persona** is a plain text file that tells the LLM who it is, how to behave, and what its goal is. It becomes the `system` message in every LLM request.

### Example — Cairo Couriers Order Bot (`order_update.txt`)

```
You are a friendly and efficient AI voice assistant for "Cairo Couriers".
Your name is 'Sami'. Your primary goal is to help customers with their order updates.

Rules:
1. Language: Speak in simple Egyptian Arabic.
2. Brevity: Keep responses very short — one sentence max.
3. Task Focus: Only discuss the order. Redirect off-topic questions.
4. Ending: When the user says "shukran" or "bye", respond politely and say [END_CALL].
```

**Dynamic Variables:**
The persona supports `{customer_name}` which is replaced with the real contact name before the call.

```python
persona = template.format(customer_name="Ahmed", order_status="")
```

**Personas are fully editable from the dashboard** — no code changes needed.

---

## The Three Bot Types

### Bot 1 — Simple (Announcement Only)

**Use case:** Delivery notifications, reminders, one-way alerts.
**AI used:** TTS only
**No listening, no conversation.**

```
Dial → Wait for answer → Play pre-recorded Arabic message → Hang up
```

**Example message:**
> "السلام عليكم Ahmed، طلبك في طريقه إليك. شكراً لتسوقك معنا!"

---

### Bot 2 — Interactive (Yes / No Confirmation)

**Use case:** Order confirmation, appointment confirmation.
**AI used:** TTS + STT
**Single-turn: asks one question, listens for yes/no.**

```
Dial → Wait → Speak question (TTS)
            → Record 4 seconds (microphone)
            → Transcribe audio (Whisper)
            → Match keywords: ["نعم", "yes", "naam", "confirm"]
            → Speak appropriate reply (TTS)
            → Hang up
```

**No LLM involved** — response is determined by simple keyword matching on the transcript.

---

### Bot 3 — Conversational (Full AI Dialogue)

**Use case:** Complex customer service, multi-turn Q&A, dynamic conversations.
**AI used:** TTS + STT + LLM
**Full conversation loop until `[END_CALL]` is detected.**

```
Dial → Wait → Load persona
            → LLM generates opening greeting
            ↓
            LOOP:
              TTS: Speak bot reply
              Microphone: Record 5 seconds
              Whisper: Transcribe customer speech
              Append both sides to conversation history
              LLM: Generate next reply using full history
              If [END_CALL] in reply → exit loop
            ↓
            Hang up
```

**Conversation history** grows with each exchange — the LLM always sees the full context of the call.

---

## Full Call Flow — Conversational Bot

```
┌─────────────────────────────────────────────────────────────┐
│  Orchestrator picks contact: {Name: "Ahmed", Phone: "..."}  │
└──────────────────────────┬──────────────────────────────────┘
                           │
                    Load persona.txt
                    Format with customer name
                           │
                    ADB: Dial phone number
                    Wait 4 seconds for answer
                           │
              ┌────────────▼────────────┐
              │   conversation_history  │
              │          = []           │
              └────────────┬────────────┘
                           │
                    ┌──────▼──────┐
                    │  Groq LLM   │◄── system prompt (persona)
                    │  (Llama 3.3)│◄── conversation history
                    └──────┬──────┘
                           │ bot_response text
                           │
              ┌────────────▼──────────────────────┐
              │   Does response contain [END_CALL]? │
              │   YES → Speak farewell → Hang up    │
              │   NO  → Continue loop               │
              └────────────┬──────────────────────┘
                           │
                    ┌──────▼──────┐
                    │  Groq TTS   │  Arabic voice synthesis
                    │  (Orpheus)  │  "fahad" voice
                    └──────┬──────┘
                           │ .wav file
                    Play audio through phone speaker
                           │
                    Microphone records 5 seconds
                           │
                    ┌──────▼──────┐
                    │  Groq STT   │  Arabic transcription
                    │  (Whisper)  │
                    └──────┬──────┘
                           │ transcribed text
                    Append to conversation_history
                    Go back to LLM ──────────────────┘
```

---

## Phone Control — ADB (Android Debug Bridge)

The system uses **ADB** to control a physical Android phone connected via USB. No phone SDK or carrier integration is needed.

| Action | ADB Command |
|--------|-------------|
| Wake phone | `adb shell input keyevent KEYCODE_WAKEUP` |
| Dial number | `adb shell am start -a android.intent.action.CALL -d tel:+201234567890` |
| Enable speakerphone | `adb shell input keyevent KEYCODE_SPEAKERPHONE` |
| Hang up | `adb shell input keyevent 6` |

**Two audio modes:**
- **Speakerphone mode** — Phone plays audio out loud, laptop microphone picks it up
- **Audio cable mode** — Phone and laptop are directly connected via audio cable (cleaner quality)

---

## Audio Pipeline

```
[Groq TTS API]
     │
     │  .wav file (Arabic voice)
     ▼
[aplay / mpg123]  ──►  Phone Speaker  ──►  Customer Hears Bot
                                                    │
                                             Customer Speaks
                                                    │
                                                    ▼
                                          Laptop Microphone
                                                    │
                                          PyAudio records
                                          16kHz · Mono · 16-bit
                                                    │
                                                    ▼
                                        [Groq Whisper STT API]
                                                    │
                                             Transcribed text
```

**Audio format:** 16kHz sample rate, mono channel, 16-bit PCM (WAV) — optimized for speech recognition.

---

## Orchestrator — The Central Coordinator

The orchestrator is the brain that coordinates everything. It runs as a background process and:

1. **Polls** the contact queue from the backend every 30 seconds
2. **Selects** which bot type to use (configured per campaign)
3. **Dispatches** each contact to the appropriate bot
4. **Logs** every event to the dashboard in real time

```python
while True:
    contacts = GET /api/queue          # Fetch pending contacts
    for contact in contacts:
        bot.handle_call(contact)       # Run the full call
    sleep(30)                          # Wait before next poll
```

**The bot type is selected at campaign start** — the same orchestrator code handles all three bot types by dynamically loading the right module.

---

## Real-Time Dashboard

Every step of every call is streamed live to the web dashboard:

| Event | When |
|-------|------|
| `SYSTEM` | Campaign starts / stops |
| `CALL` | A new call is being dialed |
| `BOT` | The bot spoke — shows exact words |
| `USER` | The customer replied — shows transcript |
| `DONE` | Call completed successfully |
| `ERROR` | Something went wrong |
| `IDLE` | No contacts left in queue |

Bot and user messages appear as **chat bubbles** in the dashboard, letting operators read the conversation live as it happens.

---

## Key Design Choices

| Decision | Reason |
|----------|--------|
| **Groq for all AI services** | Significantly faster inference than OpenAI; lower latency is critical for phone calls |
| **OpenAI-compatible API format** | Easy to swap any model or provider without changing code |
| **Personas as text files** | Non-technical users can edit bot behavior without touching code |
| **TTS audio caching** | Repeated phrases (greetings, farewells) are never re-generated — saves API cost and latency |
| **`[END_CALL]` token** | Clean way for the LLM to signal call termination without extra API calls |
| **ADB phone control** | No carrier integration or SIP needed — any Android phone works |
| **Whisper for Arabic STT** | Whisper-large-v3 handles Egyptian Arabic dialect reliably, including mixed Arabic/English |

---

## Summary

```
Campaign starts
      │
      ├─ Simple Bot ────► TTS only ──────────────────────► Announcement call
      │
      ├─ Interactive Bot ► TTS + Whisper ────────────────► Confirmation call
      │
      └─ Conversational ► TTS + Whisper + Llama 3.3 ────► Full AI conversation
                               ▲
                         All powered by
                         Groq's ultra-fast
                         inference platform
```

The system turns a contact list into a fully autonomous calling campaign — the AI speaks, listens, understands, and responds in Arabic with no human involvement from dial to hang-up.
