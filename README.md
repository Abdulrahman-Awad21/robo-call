# Autonomous AI Conversational Voice Agent

An end-to-end system that autonomously dials phone numbers, holds real-time natural-language conversations in Egyptian Arabic, and manages a full call campaign — without using Twilio, SIP trunks, or any cloud telephony provider. Includes a live web dashboard for campaign control and monitoring.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Why This Design](#2-why-this-design)
3. [System Architecture](#3-system-architecture)
4. [The Orchestration Engine](#4-the-orchestration-engine)
5. [The AI Pipeline (Listen — Think — Speak)](#5-the-ai-pipeline-listen--think--speak)
6. [The Hardware Gateway](#6-the-hardware-gateway)
7. [Project Structure](#7-project-structure)
8. [Setup & Installation](#8-setup--installation)
9. [Running the Project](#9-running-the-project)
10. [API Reference](#10-api-reference)
11. [Configuration Reference](#11-configuration-reference)
12. [Tech Stack](#12-tech-stack)

---

## 1. Project Overview

Most robocall or voice-agent projects depend on expensive cloud telephony platforms (Twilio, Vonage, Amazon Connect). These platforms have rate limits, strict country restrictions, and cost money per minute.

This project takes a different path: it physically connects a PC to an Android phone using audio cables and controls the phone wirelessly over ADB (Android Debug Bridge). An **Orchestration Engine** coordinates a pipeline of specialized AI agents to hold full conversations in Egyptian Arabic. A **React dashboard** lets you configure and launch campaigns, manage contacts, and watch every call event stream in real time.

What the system does:

- Presents a web dashboard where you select a bot type, a persona, and a contact list
- Launches an Orchestrator that pulls contacts from the queue and dispatches each one to the right Call Agent
- The Call Agent dials the number, then runs a live STT → LLM → TTS loop for the duration of the call
- Every event (dial, transcription, LLM response, hang-up) is broadcast via WebSocket to the dashboard

---

## 2. Why This Design

### Why an orchestration pattern?

The system models the AI pipeline as a hierarchy of agents:

- The **Orchestrator** is the campaign coordinator. It decides which bot to use, fetches the queue, and dispatches contacts.
- Each **Call Agent** (a bot module) handles one call from start to finish.
- Inside a Call Agent, three **Sub-Agents** run in sequence: the **STT Agent** (Whisper), the **LLM Agent** (Llama-3), and the **TTS Agent**. Each has a single, well-defined responsibility.

This separation means any agent can be swapped or upgraded without touching the others. Adding a new bot type is adding a new module with one function: `handle_call(contact)`.

### Why separate backend, agent, and frontend?

Each process has a different machine requirement:

- The **backend** only needs Python and a network connection. It can run on a VPS, a local machine, or the cloud.
- The **agent** must run on the machine physically wired to the Android phone — it needs PyAudio, ADB, and audio hardware.
- The **frontend** runs in any browser, anywhere on the same network.

This separation also means you can point multiple agents at the same backend for parallel calling campaigns.

### Why not use Twilio or SIP?

- **Cost:** Cloud telephony bills per minute. For bulk campaigns, costs grow fast.
- **Restrictions:** Platforms like Twilio block or heavily restrict outbound calls in many countries, including Egypt.
- **This approach:** Uses the phone's standard cellular connection. Any Android phone with a SIM card and ADB enabled works. No monthly fees, no API approvals, no country blocks.

### Why FastAPI?

FastAPI provides automatic Pydantic validation, native async/await support (required for WebSocket broadcasting), and auto-generated interactive API docs. The built-in WebSocket support lets the backend push events to the dashboard the moment the agent reports them.

### Why Groq + Whisper + Llama-3?

A phone conversation cannot tolerate 3-second delays between turns. The entire STT → LLM → TTS round trip must complete in under 2 seconds.

- **Groq** inference is 5–10x faster than standard OpenAI endpoints. Both Whisper and Llama-3 run through Groq.
- **Whisper large-v3** handles Arabic dialect speech well, including Egyptian colloquial.
- **Llama-3-8b** is fast and follows persona instructions reliably, keeping the AI on-topic.
- **TTS caching** stores generated audio by text hash so repeated phrases (greetings, sign-offs) are played instantly on every call.

### Why the persona pattern?

Every bot's personality, language, task, and termination logic is defined in a plain text file in `agent/personas/`. Switching the AI's role requires choosing a different file — no code changes. The `[END_CALL]` token is defined in the persona itself, giving the LLM autonomous control over when to hang up.

---

## 3. System Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                          BROWSER                                 │
│                     React Dashboard (:3000)                      │
│                                                                  │
│  Campaign Control  ──┐                                           │
│  Contact Manager   ──┤── HTTP/REST ──►  /api/*                   │
│  Activity Feed     ◄─┘── WebSocket ◄──  /ws                     │
└───────────────────────────────────────────────────────────────── ┘
                              │
                              │ HTTP + WebSocket
                              ▼
┌──────────────────────────────────────────────────────────────────┐
│                       BACKEND SERVER (:5000)                     │
│                        FastAPI + Uvicorn                         │
│                                                                  │
│  routes/contacts.py  ──► CRUD + queue management                 │
│  routes/campaign.py  ──► start / stop orchestrator subprocess    │
│  routes/logs.py      ──► ingest agent events, broadcast via WS   │
│  core/ws_manager.py  ──► broadcast to all connected dashboards   │
│  core/event_bus.py   ──► in-memory event store (300 entries)     │
│  services/campaign_service.py ──► subprocess lifecycle           │
│                                                                  │
│               contacts.json  (flat-file call state)              │
└──────────────────────────────┬───────────────────────────────────┘
                               │ spawns subprocess
                               │ POST /api/logs  (event reporting)
                               ▼
┌──────────────────────────────────────────────────────────────────┐
│                     AGENT — ORCHESTRATOR                         │
│                   (machine wired to the phone)                   │
│                                                                  │
│   orchestrator.py                                                │
│        │                                                         │
│        ├── GET /api/queue  ──► fetch pending contacts            │
│        │                                                         │
│        └── for each contact:                                     │
│                 │                                                │
│            Call Agent  (selected bot module)                     │
│                 │                                                │
│       ┌─────────┼──────────────┐                                 │
│       ▼         ▼              ▼                                  │
│   STT Agent  LLM Agent    TTS Agent                              │
│   (Whisper)  (Llama-3)   (TTS API)                              │
│       │         │              │                                  │
│       └─────────┴──────────────┘                                 │
│                 │                                                │
│            ADB over Wi-Fi ──► Android Phone ──► Cellular Call    │
│            USB Sound Card ──► AUX Cable crossover                │
└──────────────────────────────────────────────────────────────────┘
```

---

## 4. The Orchestration Engine

The orchestration layer is what separates this from a simple script. It coordinates agents at two levels.

### Campaign-level orchestration (backend → orchestrator)

When the user clicks **Launch Campaign** in the dashboard:

1. The frontend POSTs `{ bot_type, persona }` to `POST /api/campaign/start`
2. The backend's **Campaign Service** spawns `agent/orchestrator.py` as a subprocess, passing the config via environment variables
3. The orchestrator runs independently — the backend just monitors its process ID

When the user clicks **Stop**, the backend sends SIGTERM to the subprocess.

### Call-level orchestration (orchestrator → bot → sub-agents)

Inside the orchestrator:

```
poll GET /api/queue every 30s
      │
      ▼
for each pending contact:
      │
      ├── POST /api/logs  "Initiating call → {name}"
      │
      ├── bot.handle_call(contact)         ← dispatches to the right agent
      │         │
      │    ┌────┴─────────────────────────────────────────┐
      │    │  STT Agent      LLM Agent        TTS Agent   │
      │    │  records 5s ──► generates ──►  synthesizes  │
      │    │  → Whisper      reply text       audio        │
      │    │  → transcript   → history        → play wav   │
      │    │       └──── loop until [END_CALL] ────────────┘
      │    └──────────────────────────────────────────────┘
      │         │
      │    ADB hangup
      │    POST /api/complete
      │
      └── POST /api/logs  "Call completed · {name}"
```

Every event the orchestrator posts is immediately broadcast by the backend to all connected dashboard clients via WebSocket.

### The four bot agents

| Agent | Turns | LLM | STT | Use case |
|---|---|---|---|---|
| `simple_bot` | 0 | No | No | One-way announcement, no response expected |
| `interactive_bot` | 1 | No | Yes | Single yes/no confirmation |
| `conversational_bot` | Many | Yes | Yes | Full LLM conversation — order updates |
| `ramadan_bot` | Many | Yes | Yes | Full LLM conversation — Ramadan greetings |

All four expose the same interface: `handle_call(contact)` accepting `{ "Name": ..., "Phone": ... }`. The orchestrator can swap between them with no other changes.

---

## 5. The AI Pipeline (Listen — Think — Speak)

Each turn of a conversational call runs through three stages.

### Stage 1 — Listen (STT Agent)

`PyAudio` opens the USB sound card's input stream and records raw PCM audio for 5 seconds. The recording is written to `cache/input.wav` and posted to Groq's Whisper API.

If the transcription is empty (silence or noise), the bot prompts the customer once more. If still empty, it hangs up.

### Stage 2 — Think (LLM Agent)

The transcription is appended to a `conversation_history` list:
```
[{"role": "user", "content": "..."}, {"role": "assistant", "content": "..."}, ...]
```

This history plus the loaded persona (as the system prompt) is sent to the LLM. The response comes back in Egyptian Arabic, limited to one or two sentences.

When the LLM decides the conversation is over, it includes `[END_CALL]` anywhere in the response. The bot strips the token before speaking, then exits the loop.

### Stage 3 — Speak (TTS Agent + Cache)

The response text is hashed. If `cache/{hash}.wav` exists, it plays immediately — no API call. If not, the TTS API generates it, saves it, then plays it via `play` (SoX) or `aplay` (ALSA).

This means every common phrase (opening greeting, sign-off, silence prompt) is generated once and cached for the lifetime of the campaign.

### Conversation loop

```
start call
    │
    ▼
LLM generates opening greeting
    │
    ┌──────────────────────────────────────────────┐
    │  Speak (TTS Agent)                           │
    │  Listen 5s (STT Agent)                       │
    │    └── empty? → prompt once more → hang up   │
    │  Transcribe → append to history              │
    │  Think (LLM Agent) → next response           │
    │    └── [END_CALL] found? → speak & exit      │
    └──────────────────────── loop ────────────────┘
    │
    ▼
ADB hang up  →  POST /api/complete
```

---

## 6. The Hardware Gateway

Standard cloud telephony routes audio over the internet using VoIP. This project creates the same bidirectional audio stream using physical cables.

### Components

| Component | Role |
|---|---|
| Android phone (any) | Makes calls over the standard cellular network |
| USB sound card | Dual audio interface between the PC and the phone |
| TRRS splitter | Splits the phone's 3.5mm jack into separate mic and speaker channels |
| AUX cable 1 | PC audio output → phone microphone input (AI voice to customer) |
| AUX cable 2 | Phone speaker output → PC microphone input (customer voice to AI) |

### Why ADB over Wi-Fi?

Using both a USB data cable and two AUX cables on the same phone creates a ground loop — audible electrical hum in the audio. Wireless ADB eliminates the USB cable entirely. The phone sits on Wi-Fi; the PC sends `adb shell` commands over the network; only the two AUX cables are physically connected.

### Audio routing

```
LLM text response
      │
  TTS API → .wav file → aplay / play (Linux)
                              │
                        USB Sound Card (output channel)
                              │
                         AUX Cable 1
                              │
                     Phone Microphone Input
                              │
                [Customer hears the AI speaking]
                              │
                [Customer speaks their response]
                              │
                     Phone Speaker Output
                              │
                         AUX Cable 2
                              │
                        USB Sound Card (input channel)
                              │
                        PyAudio (5s recording)
                              │
                     Whisper API → transcript → LLM
```
![alt text](<The Analog.jpg>)
---

## 7. Project Structure

```
robocall/
│
├── .env.example                  # Copy to .env and fill in API keys
├── .gitignore
│
├── backend/                      # FastAPI server
│   ├── requirements.txt
│   └── app/
│       ├── main.py               # App entry point — routers, CORS, WebSocket endpoint
│       ├── core/
│       │   ├── ws_manager.py     # WebSocket connection pool + broadcast
│       │   └── event_bus.py      # In-memory event store (300-entry ring buffer)
│       ├── models/
│       │   ├── contact.py        # Contact, ContactCompletion
│       │   ├── campaign.py       # CampaignStart
│       │   └── log.py            # LogEntry
│       ├── routes/
│       │   ├── contacts.py       # Full CRUD + queue + mark-complete
│       │   ├── campaign.py       # Start / stop / status
│       │   └── logs.py           # Ingest from agent, serve to dashboard
│       ├── services/
│       │   └── campaign_service.py  # Subprocess lifecycle management
│       └── data/
│           └── contacts.json     # Flat-file contact store
│
├── agent/                        # Local worker — runs on the hardware machine
│   ├── orchestrator.py           # Campaign orchestrator — coordinates all agents
│   ├── config.py                 # Loads .env settings
│   ├── requirements.txt
│   ├── personas/
│   │   ├── order_update.txt      # Order update persona (Sami / Cairo Couriers)
│   │   ├── ramadan.txt           # Ramadan greeting persona
│   │   └── ramadan_v2.txt        # Alternative Ramadan persona (Karim)
│   ├── cache/                    # Generated audio files (auto-created, gitignored)
│   └── bots/
│       ├── simple_bot.py         # One-way broadcast
│       ├── interactive_bot.py    # Single-turn yes/no confirmation
│       ├── conversational_bot.py # Multi-turn LLM conversation
│       └── ramadan_bot.py        # Multi-turn Ramadan greeting
│
└── frontend/                     # React dashboard
    ├── package.json
    ├── vite.config.js            # Dev server + proxy to :5000
    ├── tailwind.config.js
    ├── index.html
    └── src/
        ├── main.jsx              # React entry point
        ├── App.jsx               # Root — state, WebSocket, data loading
        ├── index.css             # Tailwind base
        ├── api/
        │   └── client.js         # All fetch calls to the backend
        └── components/
            ├── Header.jsx        # Pipeline diagram, agent status, WS indicator
            ├── CampaignPanel.jsx # Bot/persona selector, stats, launch/stop
            ├── ContactManager.jsx# Add/delete contacts, status badges
            └── ActivityFeed.jsx  # Real-time WebSocket log stream
```

---

## 8. Setup & Installation

### Prerequisites

- Conda (Miniconda or Anaconda)
- Node.js 18+
- `sox` — `sudo apt install sox`
- `adb` — `sudo apt install adb`
- `portaudio` — `sudo apt install portaudio19-dev`
- An Android phone with USB debugging enabled and ADB over Wi-Fi active
- The USB sound card + two AUX cable setup described in Section 6
- API keys for Groq (or any OpenAI-compatible provider)

### Step 1 — Clone and configure

```bash
git clone <repo-url>
cd robocall
cp .env.example .env
# Fill in your API keys in .env
```

### Step 2 — Create the environment

One conda environment covers both the backend and the agent.

```bash
conda create -n robocall python=3.10 -y
conda activate robocall
pip install -r requirements.txt
```

### Step 3 — Frontend

```bash
cd frontend
npm install
cd ..
```

### Step 4 — Hardware

```bash
# Connect the phone over Wi-Fi
adb connect <phone-ip>:5555
adb devices   # phone should appear

# Test audio I/O
arecord -l    # list capture devices
aplay -l      # list playback devices
```

---

## 9. Running the Project

### Single command (recommended)

From the project root with the `robocall` environment active:

```bash
conda activate robocall
./start.sh
```

This starts the backend and the frontend in parallel. Press `Ctrl+C` to stop both.

- Dashboard: `http://localhost:3000`
- API: `http://localhost:5000`
- API docs: `http://localhost:5000/docs`

From the dashboard:
1. Add contacts using the **Contact Manager** form — enter a name and phone number (digits, +, spaces, and hyphens only)
2. Choose a bot type and persona in the **Campaign Panel**
3. Click **Launch Campaign** — the backend spawns the orchestrator
4. Watch every call event stream live in the **Activity Feed**
5. Click **Stop Campaign** to terminate the orchestrator

### Launch the agent manually (optional)

To run the orchestrator directly without the dashboard:

```bash
conda activate robocall
CAMPAIGN_BOT=conversational CAMPAIGN_PERSONA=order_update python agent/orchestrator.py
```

Or run a specific bot directly:

```bash
python agent/bots/ramadan_bot.py
```

---

## 10. API Reference

All endpoints are prefixed with `/api`. Interactive docs available at `/docs`.

### Contacts

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/contacts` | All contacts with call status |
| `POST` | `/api/contacts` | Add a contact `{ Name, Phone, Called }` |
| `POST` | `/api/contacts/delete` | Remove a contact `{ name }` |
| `POST` | `/api/contacts/reset` | Reset all contacts to `Called: no` |
| `GET` | `/api/queue` | Pending contacts only (used by the agent) |
| `POST` | `/api/complete` | Mark a contact as called `{ name }` (used by the agent) |

### Campaign

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/campaign` | Current status, bot type, persona, PID |
| `POST` | `/api/campaign/start` | Start `{ bot_type, persona }` |
| `POST` | `/api/campaign/stop` | Terminate the orchestrator process |

### Logs

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/logs` | All recent log entries |
| `POST` | `/api/logs` | Add a log entry (called by the orchestrator) |
| `DELETE` | `/api/logs` | Clear the log history |

### WebSocket

| Path | Description |
|---|---|
| `ws://host:5000/ws` | Real-time event stream |

Message types the dashboard receives:

```json
{ "type": "log", "level": "call", "message": "...", "contact": "Ahmed", "timestamp": "..." }
{ "type": "contacts_updated" }
{ "type": "campaign_updated" }
```

Log levels: `system`, `info`, `call`, `success`, `error`, `idle`

---

## 11. Configuration Reference

All settings are loaded from `.env` in the project root by `agent/config.py`.

| Variable | Description | Example |
|---|---|---|
| `API_URL` | Backend server URL | `http://127.0.0.1:5000` |
| `TTS_API_URL` | Text-to-Speech endpoint | `https://api.groq.com/openai/v1/audio/speech` |
| `TTS_API_KEY` | TTS API key | `gsk_...` |
| `TTS_MODEL` | TTS model name | `playai-tts-arabic` |
| `TTS_VOICE` | Voice ID (provider-specific) | `Nour-PlayAI` |
| `STT_API_URL` | Speech-to-Text endpoint | `https://api.groq.com/openai/v1/audio/transcriptions` |
| `STT_API_KEY` | STT API key | `gsk_...` |
| `STT_MODEL` | Whisper model name | `whisper-large-v3` |
| `LLM_API_URL` | Chat completions endpoint | `https://api.groq.com/openai/v1/chat/completions` |
| `LLM_API_KEY` | LLM API key | `gsk_...` |
| `LLM_MODEL` | LLM model name | `llama-3.3-70b-versatile` |
| `USE_AUDIO_CABLE` | `true` = cable mode, `false` = speakerphone | `false` |

All three AI services accept any OpenAI-compatible provider. You can share one Groq key across all three.

---

## 12. Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend framework | React 18 + Vite | Dashboard UI and build tooling |
| Frontend styling | Tailwind CSS | Utility-first dark theme |
| Real-time transport | WebSocket (native) | Push events from backend to dashboard |
| Backend framework | FastAPI + Uvicorn | Async REST API + WebSocket server |
| Data validation | Pydantic v2 | Request/response models |
| Contact storage | JSON file | Lightweight flat-file call state |
| Orchestration | Python subprocess | Agent lifecycle management |
| LLM | Llama-3.3-70b via Groq | Conversational response generation |
| Speech-to-Text | Whisper large-v3 via Groq | Arabic dialect speech transcription |
| Text-to-Speech | OpenAI-compatible TTS | Arabic voice synthesis |
| Audio I/O | PyAudio + wave | Real-time microphone capture and WAV encoding |
| Audio playback | SoX (`play`) / ALSA (`aplay`) | WAV playback into the phone line |
| Phone control | ADB over TCP/IP | Wireless dial, hang-up, speakerphone |
| Hardware bridge | USB sound card + AUX cables | Analog audio crossover between PC and phone |
| OS | Ubuntu / Linux | Required for ADB, ALSA, and PyAudio |
