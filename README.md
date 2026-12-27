# Samvaad

**The customer and the business owner don't need to share a language.**

A customer sends a voice note or text in their language. The owner reads it in theirs, sees the intent, lead and appointment request, approves an AI-drafted reply, and the customer receives it back in their own language, as voice.

Built for the Sarvam AI Year-End Hackathon 2026.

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

## Design

Channels feed one common inbound path. `engine.py` knows nothing about channels or the database, and `sarvam.py` is the only provider-specific file. The model only proposes; the server validates, and the owner approves replies and appointments.

## Current limits

Channels are simulated. Voice notes are up to 30 seconds. There is no login, so do not expose it publicly with a real API key.
