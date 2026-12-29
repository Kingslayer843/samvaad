"""The only file that knows about Sarvam. Swap this to change AI provider."""
import base64
import json
import os
import re
import time

import httpx

BASE = "https://api.sarvam.ai"
TTS_LANGS = {"en-IN", "hi-IN", "bn-IN", "ta-IN", "te-IN", "gu-IN",
             "kn-IN", "ml-IN", "mr-IN", "pa-IN", "od-IN"}
# Only speaker IDs seen in the docs. Other languages use the API's default voice.
SPEAKERS = {"en-IN": "simran_en_customer", "hi-IN": "simran_hi_conversation"}


class SarvamError(RuntimeError):
    pass


def is_mock() -> bool:
    return os.getenv("SARVAM_MOCK") == "1"


def _post(path: str, **kwargs) -> dict:
    key = os.getenv("SARVAM_API_KEY")
    if not key:
        raise SarvamError("SARVAM_API_KEY is not set in backend/.env")
    # One retry: these calls change nothing on Sarvam's side, and most failures are brief
    for attempt in (1, 2):
        try:
            res = httpx.post(BASE + path, headers={"api-subscription-key": key}, timeout=60, **kwargs)
        except httpx.ConnectError as exc:
            if attempt == 2:
                raise SarvamError("Could not reach Sarvam. Check your internet and try again.") from exc
        except httpx.HTTPError as exc:
            raise SarvamError("Sarvam took too long to answer. Please try again.") from exc
        else:
            if res.status_code not in (429, 502, 503, 504) or attempt == 2:
                break
        time.sleep(1.5)
    if res.status_code == 429:
        raise SarvamError("Sarvam is busy (rate limit). Wait a few seconds and try again.")
    if res.status_code >= 400:
        raise SarvamError(f"Sarvam {path} returned {res.status_code}: {res.text[:300]}")
    return res.json()


def transcribe(audio: bytes, filename: str, content_type: str) -> tuple[str, str | None]:
    if is_mock():
        return "नमस्ते, क्या मैं कल शाम 5 बजे आ सकता हूँ?", "hi-IN"
    data = _post("/speech-to-text",
                 files={"file": (filename, audio, content_type.split(";")[0])},
                 data={"model": "saaras:v4", "mode": "transcribe"})
    return data["transcript"], data.get("language_code")


def parse_json(text: str) -> dict:
    """Models sometimes wrap JSON in prose or code fences."""
    match = re.search(r"\{.*\}", text or "", re.S)
    if not match:
        raise SarvamError("The model did not return JSON")
    try:
        return json.loads(match.group())
    except json.JSONDecodeError as exc:
        raise SarvamError("The model returned broken JSON") from exc


def chat_json(system: str, user: str) -> dict:
    data = _post("/v2/chat/completions", json={
        "model": os.getenv("SARVAM_CHAT_MODEL", "sarvam-105b"),
        "messages": [{"role": "system", "content": system},
                     {"role": "user", "content": user}],
        "reasoning_effort": "none",
        "response_format": {"type": "json_object"},
        "temperature": 0.2,
        "max_tokens": 1500,
    })
    try:
        content = data["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as exc:
        raise SarvamError("Sarvam sent an unexpected reply. Please try again.") from exc
    return parse_json(content)


def speak(text: str, language: str) -> str | None:
    """Returns base64 WAV, or None if the language has no voice."""
    language = "od-IN" if language == "or-IN" else language
    if is_mock() or language not in TTS_LANGS:
        return None
    body = {"text": text[:2500], "target_language_code": language, "model": "bulbul:v4-flash"}
    if language in SPEAKERS:
        body["speaker"] = SPEAKERS[language]
    audios = _post("/text-to-speech", json=body).get("audios")
    if not audios:
        raise SarvamError("Sarvam returned no audio")
    audio = audios[0]
    base64.b64decode(audio[:16])  # fail early if it is not base64
    return audio
