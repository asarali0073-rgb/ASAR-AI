"""ASAR-AI backend. POST /chat runs the LangGraph agent and returns a reply plus proposals the app must confirm."""
import os
import secrets
import hashlib
import time
from datetime import datetime
from typing import Annotated, Literal, Optional

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from starlette.responses import JSONResponse

from agent import Proposal, run_agent
from providers import ProviderError, configured_provider, provider_llm

app = FastAPI(title="ASAR-AI")
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_origins=[origin.strip() for origin in os.environ.get("ASAR_WEB_ORIGINS", "").split(",") if origin.strip()],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)
bearer = HTTPBearer(auto_error=False)
CHAT_BODY_LIMIT = 32 * 1024
CHAT_RATE_LIMIT = 30
CHAT_RATE_WINDOW = 60
chat_windows: dict[str, list[float]] = {}

class ChatBodyLimitMiddleware:
    """Limit request bytes without consuming/starving Starlette's request stream."""
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST" or scope["path"] != "/chat":
            await self.app(scope, receive, send)
            return

        length = next((v for k, v in scope.get("headers", []) if k.lower() == b"content-length"), None)
        if length:
            try:
                if int(length) > CHAT_BODY_LIMIT:
                    response = JSONResponse(status_code=413, content={"detail": "Request body too large"})
                    await response(scope, receive, send)
                    return
            except ValueError:
                pass

        received = 0
        class BodyTooLarge(Exception):
            pass

        async def limited_receive():
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > CHAT_BODY_LIMIT:
                    raise BodyTooLarge
            return message

        try:
            await self.app(scope, limited_receive, send)
        except BodyTooLarge:
            response = JSONResponse(status_code=413, content={"detail": "Request body too large"})
            await response(scope, receive, send)


app.add_middleware(ChatBodyLimitMiddleware)


def chat_rate_limit(credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer)):
    # auth dependency runs first; do not retain or rate-limit arbitrary bad tokens.
    if not credentials:
        raise HTTPException(401, "Unauthorized")
    token = credentials.credentials
    token_id = hashlib.sha256(token.encode("utf-8")).hexdigest()
    now = time.monotonic()
    if len(chat_windows) > 1024:
        expired = [key for key, values in chat_windows.items()
                   if not values or now - values[-1] >= CHAT_RATE_WINDOW]
        for key in expired:
            chat_windows.pop(key, None)
    window = chat_windows.setdefault(token_id, [])
    window[:] = [timestamp for timestamp in window if now - timestamp < CHAT_RATE_WINDOW]
    if len(window) >= CHAT_RATE_LIMIT:
        raise HTTPException(429, "Too many requests")
    window.append(now)
def call_llm(system, messages, tools):
    return provider_llm(configured_provider())(system, messages, tools)


def auth(c: Optional[HTTPAuthorizationCredentials] = Depends(bearer)):
    token = os.environ.get("ASAR_API_TOKEN", "")
    if not c or not token or not secrets.compare_digest(c.credentials, token):  # fails closed if unset
        raise HTTPException(401, "Unauthorized")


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


class HistoryIn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(max_length=1000)


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    snapshot: Optional[Snapshot] = None
    history: list[HistoryIn] = Field(default_factory=list, max_length=12)  # conversation memory (recent turns)


class ChatOut(BaseModel):
    reply: str
    proposals: list[Proposal] = []


@app.post("/chat", response_model=ChatOut, dependencies=[Depends(auth), Depends(chat_rate_limit)])
def chat(body: ChatIn):
    snap = body.snapshot.model_dump() if body.snapshot else {"now": datetime.now().isoformat(timespec="seconds"), "sharing": False}
    try:
        return run_agent(call_llm, body.message, snap, [h.model_dump() for h in body.history])
    except ProviderError as exc:
        raise HTTPException(502, "The AI service is unavailable. Try again.") from exc
    except Exception as exc:
        raise HTTPException(502, "The AI service is unavailable. Try again.") from exc

@app.get('/health')
def health():
    return {'status': 'ok'}


@app.get('/provider')
def provider():
    name = os.environ.get("ASAR_LLM_PROVIDER", "gemini").strip().lower()
    display_names = {"gemini": "Gemini", "google": "Gemini", "openai": "OpenAI", "anthropic": "Anthropic", "claude": "Anthropic"}
    return {"provider": display_names.get(name, name.title())}

\n