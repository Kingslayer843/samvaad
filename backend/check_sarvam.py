"""Run once with a real key: python smoke_test.py  (uses a few paise of credit)."""
import base64

from dotenv import load_dotenv

load_dotenv()

from app import engine, sarvam  # noqa: E402

print("1/3 Bulbul ...", end=" ", flush=True)
audio = sarvam.speak("नमस्ते, क्या मैं कल शाम पाँच बजे आ सकता हूँ?", "hi-IN")
assert audio, "No audio. Is SARVAM_MOCK=0?"
wav = base64.b64decode(audio)
print("OK")
print("2/3 Saaras ...", end=" ", flush=True)
text, language = sarvam.transcribe(wav, "test.wav", "audio/wav")
print("OK:", language, text)
print("3/3 Sarvam 105B ...", end=" ", flush=True)
result = engine.analyze(text, [], "A salon. Open 10am to 8pm.", "English", language)
print("OK:", result)
