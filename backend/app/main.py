from contextlib import asynccontextmanager
from typing import Literal

from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI, File, Form, HTTPException, UploadFile  # noqa: E402
from fastapi.responses import JSONResponse  # noqa: E402
from pydantic import BaseModel, Field  # noqa: E402
from sqlalchemy import select  # noqa: E402

from . import db, engine, sarvam  # noqa: E402

BUSINESS_ID = 1  # single demo business; every row already carries business_id
Channel = Literal["whatsapp", "webchat", "voice"]


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init()
    yield


app = FastAPI(title="Samvaad", lifespan=lifespan)


@app.exception_handler(sarvam.SarvamError)
def sarvam_failed(_, exc):
    return JSONResponse({"detail": str(exc)}, status_code=502)


def row(obj) -> dict:
    return {c.name: getattr(obj, c.name) for c in obj.__table__.columns}


def find(session, model, item_id):
    item = session.get(model, item_id)
    if not item or item.business_id != BUSINESS_ID:
        raise HTTPException(404, f"{model.__name__} not found")
    return item


def receive(text: str, channel: str, name: str, conversation_id: int | None,
            is_voice: bool, detected: str | None) -> dict:
    """Common inbound path for every channel."""
    with db.Session() as s:
        business = s.get(db.Business, BUSINESS_ID)
        convo, history = None, []
        if conversation_id:
            convo = find(s, db.Conversation, conversation_id)
            history = [{"from": m.sender, "text": m.owner_text} for m in s.scalars(
                select(db.Message).where(db.Message.conversation_id == convo.id).order_by(db.Message.id))]

    # AI call happens outside any database transaction
    result = engine.analyze(text, history, business.profile, business.owner_language, detected)

    with db.Session.begin() as s:
        if convo:
            convo = s.merge(convo)
        else:
            convo = db.Conversation(business_id=BUSINESS_ID, channel=channel, customer_name=name)
            s.add(convo)
            s.flush()
        convo.language, convo.intent = result["language"], result["intent"]
        convo.draft_owner, convo.draft_customer = result["reply_owner"], result["reply_customer"]
        convo.updated_at = db.now()
        s.add(db.Message(conversation_id=convo.id, sender="customer", text=text,
                         owner_text=result["translation"], is_voice=is_voice))

        found = result["lead"]
        if any(found.values()) or result["intent"] in ("appointment", "pricing", "enquiry"):
            lead = s.scalar(select(db.Lead).where(db.Lead.conversation_id == convo.id))
            if not lead:
                lead = db.Lead(business_id=BUSINESS_ID, conversation_id=convo.id, name=name)
                s.add(lead)
            for key, value in found.items():
                if value:
                    setattr(lead, key, value)

        if result["appointment"]["requested"]:
            appt = s.scalar(select(db.Appointment).where(
                db.Appointment.conversation_id == convo.id, db.Appointment.status == "pending"))
            if not appt:
                appt = db.Appointment(business_id=BUSINESS_ID, conversation_id=convo.id)
                s.add(appt)
            appt.when_text = result["appointment"]["when"] or appt.when_text
        return {"conversation_id": convo.id}


class TextIn(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    channel: Channel = "webchat"
    customer_name: str = Field("Guest", max_length=60)
    conversation_id: int | None = None


@app.post("/api/messages/text")
def text_message(body: TextIn):
    return receive(body.text, body.channel, body.customer_name, body.conversation_id, False, None)


def read_note(file: UploadFile) -> bytes:
    audio = file.file.read(5_000_001)
    if not audio or len(audio) > 5_000_000:
        raise HTTPException(400, "Voice note must be between 1 byte and 5 MB")
    return audio


def hear(file: UploadFile) -> tuple[str, str | None]:
    text, language = sarvam.transcribe(read_note(file), file.filename or "note.webm",
                                       file.content_type or "audio/webm")
    if not text.strip():
        raise HTTPException(422, "No speech was heard in that recording")
    return text, language


@app.post("/api/transcribe")
def preview_transcript(file: UploadFile = File(...)):
    """What was heard, shown to the customer before the note is sent."""
    text, language = hear(file)
    return {"text": text, "language": language}


@app.post("/api/messages/voice")
def voice_message(file: UploadFile = File(...), channel: Channel = Form("whatsapp"),
                  customer_name: str = Form("Guest"), conversation_id: int | None = Form(None),
                  transcript: str | None = Form(None, max_length=2000), language: str | None = Form(None)):
    # Reuse the previewed transcript, so what was shown is what gets sent
    if transcript and transcript.strip():
        read_note(file)
        text = transcript
    else:
        text, language = hear(file)
    return receive(text, channel, customer_name[:60], conversation_id, True, language)


class ReplyIn(BaseModel):
    text: str = Field(min_length=1, max_length=1500)  # in the owner's language
    voice: bool = True


@app.post("/api/conversations/{conversation_id}/reply")
def reply(conversation_id: int, body: ReplyIn):
    with db.Session() as s:
        convo = find(s, db.Conversation, conversation_id)
    # Always translate what the owner approved, so the two versions cannot disagree
    text = engine.translate(body.text, convo.language or "en-IN")
    audio, warning = None, None
    if body.voice:
        try:
            audio = sarvam.speak(text, convo.language or "en-IN")
            if not audio:
                warning = "No voice available, sent as text"
        except sarvam.SarvamError as exc:
            warning = f"Sent as text. {exc}"
    with db.Session.begin() as s:
        convo = s.merge(convo)
        convo.draft_owner = convo.draft_customer = None
        convo.updated_at = db.now()
        s.add(db.Message(conversation_id=convo.id, sender="business", text=text,
                         owner_text=body.text, is_voice=bool(audio), audio=audio))
    return {"warning": warning}


class AppointmentIn(BaseModel):
    status: Literal["approved", "declined"]


@app.patch("/api/appointments/{appointment_id}")
def set_appointment(appointment_id: int, body: AppointmentIn):
    with db.Session.begin() as s:
        appt = find(s, db.Appointment, appointment_id)
        appt.status = body.status
        convo = s.get(db.Conversation, appt.conversation_id)
        language = s.get(db.Business, BUSINESS_ID).owner_language
        # Draft the answer to the customer; the owner still reviews and sends it
        convo.draft_owner = engine.decision_reply(body.status, appt.when_text, language)
        convo.draft_customer = None
        convo.updated_at = db.now()
        conversation_id = convo.id
    return {"conversation_id": conversation_id}


class BusinessIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    profile: str = Field(min_length=1, max_length=4000)
    owner_language: Literal["English", "Hindi"]


@app.put("/api/business")
def set_business(body: BusinessIn):
    with db.Session.begin() as s:
        business = s.get(db.Business, BUSINESS_ID)
        for key, value in body.model_dump().items():
            setattr(business, key, value)
    return {"ok": True}


@app.get("/api/state")
def state():
    with db.Session() as s:
        def mine(model):
            return s.scalars(select(model).where(model.business_id == BUSINESS_ID)).all()
        convos = sorted(mine(db.Conversation), key=lambda c: c.updated_at, reverse=True)
        messages = s.scalars(select(db.Message).where(
            db.Message.conversation_id.in_([c.id for c in convos])).order_by(db.Message.id)).all()
        return {
            "mock": sarvam.is_mock(),
            "business": row(s.get(db.Business, BUSINESS_ID)),
            "conversations": [{**row(c), "messages": [row(m) for m in messages if m.conversation_id == c.id]}
                              for c in convos],
            "leads": [row(x) for x in mine(db.Lead)],
            "appointments": [row(x) for x in mine(db.Appointment)],
        }
