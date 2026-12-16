"""ASAR-AI backend. POST /chat runs the LangGraph agent and returns a reply plus proposals the app must confirm."""
import logging
import os
import secrets
import threading
import time
from collections import deque
from datetime import datetime
from typing import Annotated, Literal, Optional

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

from agent import Proposal, run_agent
from providers import ProviderConfigError, configured_provider, provider_llm, provider_settings

log = logging.getLogger("uvicorn.error")

app = FastAPI(title="ASAR-AI")
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_origins=[origin.strip() for origin in os.environ.get("ASAR_WEB_ORIGINS", "").split(",") if origin.strip()],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)
bearer = HTTPBearer()


def call_llm(system, messages, tools):
    return provider_llm(configured_provider())(system, messages, tools)


def auth(c: HTTPAuthorizationCredentials = Depends(bearer)):
    token = os.environ.get("ASAR_API_TOKEN", "")
    if not token or not secrets.compare_digest(c.credentials.encode(), token.encode()):  # fails closed if unset
        raise HTTPException(401, "Unauthorized")


_calls: deque = deque()
_calls_lock = threading.Lock()


def rate_limit():
    """Caps model calls per minute. There is one shared token, so the limit is shared too."""
    limit, now = int(os.environ.get("ASAR_RATE_PER_MINUTE") or 20), time.monotonic()
    with _calls_lock:
        while _calls and now - _calls[0] > 60:
            _calls.popleft()
        if len(_calls) >= limit:
            raise HTTPException(429, "Too many messages. Wait a minute and try again.")
        _calls.append(now)


class ClassIn(BaseModel):
    subject: str = Field(max_length=100)
    weekday: int = Field(ge=0, le=6)
    start: str = Field(max_length=5)
    end: str = Field(max_length=5)


class TaskIn(BaseModel):
    title: str = Field(max_length=200)
    priority: str = Field(default="medium", max_length=10)
    deadline: Optional[str] = Field(default=None, max_length=40)


class Snapshot(BaseModel):  # the only context the app shares (NFR-04)
    now: str = Field(max_length=40)
    tz: str = Field(default="", max_length=60)
    sharing: bool = True
    classes: list[ClassIn] = Field(default_factory=list, max_length=60)
    tasks: list[TaskIn] = Field(default_factory=list, max_length=50)
    memories: list[Annotated[str, Field(max_length=300)]] = Field(default_factory=list, max_length=30)


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=4000)


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    history: list[Turn] = Field(default_factory=list, max_length=12)
    snapshot: Optional[Snapshot] = None


class ChatOut(BaseModel):
    reply: str
    proposals: list[Proposal] = []


@app.get("/health", dependencies=[Depends(auth)])
def health():
    """Confirms the token works and says whether a model is configured. Makes no model call."""
    name, model, key = provider_settings()
    return {"provider": name, "model": model, "configured": bool(key)}


@app.post("/chat", response_model=ChatOut, dependencies=[Depends(auth), Depends(rate_limit)])
def chat(body: ChatIn):
    snap = body.snapshot.model_dump() if body.snapshot else {"now": datetime.now().isoformat(timespec="seconds"), "sharing": False}
    try:
        return run_agent(call_llm, body.message, snap, [t.model_dump() for t in body.history])
    except ProviderConfigError as exc:
        log.error("AI provider is not configured: %s", exc)
        raise HTTPException(503, str(exc)) from exc
    except Exception as exc:
        # The cause goes to the server log; the message and snapshot never do.
        log.error("AI request failed: %s: %s", type(exc).__name__, str(exc)[:500])
        raise HTTPException(502, "The AI service is unavailable. Try again.") from exc
