import os
from datetime import datetime, timezone

from sqlalchemy import ForeignKey, create_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

URL = os.getenv("DATABASE_URL", "sqlite:///./samvaad.db")
engine = create_engine(URL, connect_args={"check_same_thread": False} if URL.startswith("sqlite") else {})
Session = sessionmaker(engine, expire_on_commit=False)


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


class Base(DeclarativeBase):
    pass


class Business(Base):
    __tablename__ = "businesses"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str]
    profile: Mapped[str]
    owner_language: Mapped[str] = mapped_column(default="English")


class Conversation(Base):
    __tablename__ = "conversations"
    id: Mapped[int] = mapped_column(primary_key=True)
    business_id: Mapped[int] = mapped_column(ForeignKey("businesses.id"), index=True)
    channel: Mapped[str]
    customer_name: Mapped[str]
    language: Mapped[str | None]
    intent: Mapped[str | None]
    draft_owner: Mapped[str | None]
    draft_customer: Mapped[str | None]
    updated_at: Mapped[str] = mapped_column(default=now)


class Message(Base):
    __tablename__ = "messages"
    id: Mapped[int] = mapped_column(primary_key=True)
    conversation_id: Mapped[int] = mapped_column(ForeignKey("conversations.id"), index=True)
    sender: Mapped[str]  # customer | business
    text: Mapped[str]  # in the customer's language
    owner_text: Mapped[str]  # in the owner's language
    is_voice: Mapped[bool] = mapped_column(default=False)
    audio: Mapped[str | None]  # base64 WAV of voice replies
    created_at: Mapped[str] = mapped_column(default=now)


class Lead(Base):
    __tablename__ = "leads"
    id: Mapped[int] = mapped_column(primary_key=True)
    business_id: Mapped[int] = mapped_column(index=True)
    conversation_id: Mapped[int] = mapped_column(ForeignKey("conversations.id"), unique=True)
    name: Mapped[str | None]
    phone: Mapped[str | None]
    interest: Mapped[str | None]


class Appointment(Base):
    __tablename__ = "appointments"
    id: Mapped[int] = mapped_column(primary_key=True)
    business_id: Mapped[int] = mapped_column(index=True)
    conversation_id: Mapped[int] = mapped_column(ForeignKey("conversations.id"), index=True)
    when_text: Mapped[str | None]
    status: Mapped[str] = mapped_column(default="pending")


def init() -> None:
    Base.metadata.create_all(engine)
    with Session.begin() as s:
        if not s.get(Business, 1):
            s.add(Business(id=1, name="Sunrise Studio", profile=(
                "Sunrise Studio, a salon and wellness studio. Open 10am to 8pm, closed Tuesdays. "
                "Haircut Rs 300. Facial Rs 900. Head massage Rs 400. Appointments need owner approval.")))
