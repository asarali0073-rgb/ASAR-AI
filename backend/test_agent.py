import os
from fastapi.testclient import TestClient
import agent, main

SNAP = {"now": "2026-11-27T09:00:00", "tz": "Asia/Karachi", "sharing": True,  # a Friday
        "classes": [{"subject": "HCI", "weekday": 6, "start": "10:00", "end": "11:00"}],
        "tasks": [{"title": "Review NLP", "priority": "medium"}], "memories": ["Likes studying at night"]}

def text(t): return [{"type": "text", "text": t}]
def use(i, name, **args): return {"type": "tool_use", "id": i, "name": name, "input": args}

def scripted(*turns):
    it, seen = iter(turns), []
    def llm(system, messages, tools):
        seen.append(list(messages)); return next(it)
    llm.seen = seen
    return llm

def test_reads_then_proposes_and_nothing_is_executed():
    llm = scripted([use("a", "get_schedule", day="tomorrow"), use("b", "find_free_slots", day="tomorrow", min_minutes=120)],
                   [use("c", "propose_task", title="AI project", priority="high")],
                   text("I suggested a task for tomorrow after HCI."))
    out = agent.run_agent(llm, "plan my AI project tomorrow", SNAP)
    assert [p["type"] for p in out["proposals"]] == ["add_task"] and out["reply"].startswith("I suggested")
    results = llm.seen[1][-1]["content"]  # tool results the model saw after turn 1
    assert "HCI" in results[0]["content"] and "11:00" in results[1]["content"]

def test_invalid_class_is_rejected_and_model_is_told():
    llm = scripted([use("a", "propose_class", subject="X", weekday=1, start="11:00", end="10:00")], text("Sorry."))
    out = agent.run_agent(llm, "add class", SNAP)
    assert out["proposals"] == [] and llm.seen[1][-1]["content"][0].get("is_error")

def test_past_reminder_is_dropped():
    llm = scripted([use("a", "propose_reminder", title="x", when="2026-11-27T08:00:00")], text("ok"))
    assert agent.run_agent(llm, "remind me", SNAP)["proposals"] == []

def test_step_cap_stops_runaway_loops():
    llm = lambda s, m, t: [use("a", "list_tasks")]
    out = agent.run_agent(llm, "loop", SNAP)
    assert "could not finish" in out["reply"]

def test_api_requires_token_and_returns_proposals(monkeypatch):
    monkeypatch.setenv("ASAR_API_TOKEN", "secret")
    monkeypatch.setattr(main, "call_llm", scripted([use("a", "propose_note", title="Idea")], text("Suggested a note.")))
    c = TestClient(main.app)
    assert c.post("/chat", json={"message": "hi"}, headers={"Authorization": "Bearer wrong"}).status_code == 401
    r = c.post("/chat", json={"message": "note idea", "snapshot": SNAP}, headers={"Authorization": "Bearer secret"})
    assert r.status_code == 200 and r.json()["proposals"][0]["type"] == "add_note"


def test_health_is_public_and_does_not_expose_secrets(monkeypatch):
    monkeypatch.setenv("ASAR_LLM_PROVIDER", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "do-not-return-this")
    c = TestClient(main.app)
    r = c.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


def test_chat_body_limit(monkeypatch):
    monkeypatch.setenv("ASAR_API_TOKEN", "secret")
    c = TestClient(main.app)
    r = c.post("/chat", content="x" * (main.CHAT_BODY_LIMIT + 1),
               headers={"Authorization": "Bearer secret", "Content-Type": "application/json"})
    assert r.status_code == 413


def test_streaming_chat_body_limit_returns_413_without_content_length():
    import asyncio
    sent = []

    async def receive():
        return {"type": "http.request", "body": b"x" * (main.CHAT_BODY_LIMIT + 1), "more_body": False}

    async def send(message):
        sent.append(message)

    async def downstream(scope, receive, send):
        await receive()
        await send({"type": "http.response.start", "status": 200, "headers": []})

    scope = {"type": "http", "method": "POST", "path": "/chat", "headers": []}
    asyncio.run(main.ChatBodyLimitMiddleware(downstream)(scope, receive, send))
    assert sent[0]["status"] == 413


def test_rate_limiter_applies_window_to_same_token():
    from fastapi import HTTPException
    from fastapi.security import HTTPAuthorizationCredentials
    main.chat_windows.clear()
    credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials="test-token")
    for _ in range(main.CHAT_RATE_LIMIT):
        main.chat_rate_limit(credentials)
    try:
        main.chat_rate_limit(credentials)
        assert False, "expected rate limit"
    except HTTPException as exc:
        assert exc.status_code == 429


def test_chat_rate_limit(monkeypatch):
    monkeypatch.setenv("ASAR_API_TOKEN", "secret")
    monkeypatch.setattr(main, "call_llm", lambda system, messages, tools: text("ok"))
    main.chat_windows.clear()
    c = TestClient(main.app)
    headers = {"Authorization": "Bearer secret"}
    for _ in range(main.CHAT_RATE_LIMIT):
        r = c.post("/chat", json={"message": "hi"}, headers=headers)
        assert r.status_code == 200
    assert c.post("/chat", json={"message": "hi"}, headers=headers).status_code == 429
