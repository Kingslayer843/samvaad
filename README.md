# Samvaad

**The customer and the business owner don't need to share a language.**

A customer sends a voice note or text in their language. The owner reads it in theirs, sees the intent, lead and appointment request, approves an AI-drafted reply, and the customer receives it back in their own language, as voice.

Built for the Sarvam AI Year-End Hackathon 2026.

**▶ [Watch the demo video](https://drive.google.com/file/d/1WsCpjmeDM-BSNIgbLw1EBmpOPYNyeBsI/view?usp=sharing)**

![Samvaad: a Hindi voice note, translated for the owner and answered in Hindi](screenshot.png)

## What it does

- **Voice or text in any language**, transcribed and translated for the owner
- **Intent, lead and appointment capture** from natural speech
- **Owner approves every reply**, written in English or Hindi
- **Reply goes back as a voice note** in the customer's language
- **One-tap booking decision** drafts the confirmation or a polite decline
- **Live 3D voice orb** that reacts to the microphone and the spoken reply

## How it works

```mermaid
flowchart LR
  A[Customer voice note] -->|Saaras v4| B[Transcript]
  B -->|Sarvam 105B| C[Translation, intent, lead, booking, draft]
  C --> D{Owner approves}
  D -->|Sarvam 105B| E[Customer's language]
  E -->|Bulbul v4 Flash| F[Voice reply]
```

## Sarvam products

| Product | Used for |
|---|---|
| Saaras v4 | Voice note to text, language detection |
| Sarvam 105B | Intent, lead and appointment extraction, draft reply, translation |
| Bulbul v4 Flash | Spoken replies |

## Run it

Needs Python 3.10+ and Node 22+.

```bash
# terminal 1
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # add your SARVAM_API_KEY
python check_sarvam.py      # checks all three APIs
uvicorn app.main:app --reload

# terminal 2
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

No key yet? Set `SARVAM_MOCK=1` for clearly labelled fake responses.

Tests: `cd backend && python -m pytest`

## Tech

React, TypeScript, Tailwind CSS, Three.js, FastAPI, SQLite.

## Design

Channels feed one common inbound path. `engine.py` knows nothing about channels or the database, and `sarvam.py` is the only provider-specific file. The model only proposes; the server validates, and the owner approves replies and appointments.

## Current limits

Channels are simulated. The voice flow has been tested end to end in Hindi. Spoken replies cover 11 languages. Voice notes are up to 30 seconds. There is no login, so do not expose it publicly with a real API key.
