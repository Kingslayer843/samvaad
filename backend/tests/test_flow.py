import os

os.environ["SARVAM_MOCK"] = "1"
os.environ["DATABASE_URL"] = "sqlite:///./test.db"

from fastapi.testclient import TestClient  # noqa: E402

from app import db, engine  # noqa: E402
from app.main import app  # noqa: E402


def test_voice_to_reply_flow():
    db.Base.metadata.drop_all(db.engine)
    with TestClient(app) as c:
        r = c.post("/api/messages/voice", files={"file": ("a.webm", b"x", "audio/webm")},
                   data={"customer_name": "Asha"})
        assert r.status_code == 200, r.text
        cid = r.json()["conversation_id"]
        c.post("/api/messages/text", json={"text": "again", "conversation_id": cid})
        state = c.get("/api/state").json()
        assert len(state["leads"]) == 1 and len(state["appointments"]) == 1
        assert c.post(f"/api/conversations/{cid}/reply", json={"text": "See you"}).status_code == 200
        aid = state["appointments"][0]["id"]
        assert c.patch(f"/api/appointments/{aid}", json={"status": "approved"}).status_code == 200
        convo = c.get("/api/state").json()["conversations"][0]
        assert "confirmed" in convo["draft_owner"]
        assert c.post(f"/api/conversations/{cid}/reply", json={"text": convo["draft_owner"]}).status_code == 200
        sent = c.get("/api/state").json()["conversations"][0]["messages"][-1]
        assert "confirmed" in sent["text"]  # customer copy comes from the approved text
        assert len(c.get("/api/state").json()["conversations"][0]["messages"]) == 4
        assert c.post("/api/conversations/999/reply", json={"text": "x"}).status_code == 404


def test_model_output_is_coerced():
    out = engine.clean({"intent": "drop tables", "lead": "junk", "appointment": {"requested": "yes"}}, "hi", None)
    assert out["intent"] == "other" and out["appointment"]["requested"] is False
    assert out["lead"] == {"name": None, "phone": None, "interest": None}
