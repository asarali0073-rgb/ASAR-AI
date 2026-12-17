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


def _client(monkeypatch):
    monkeypatch.setenv("ASAR_API_TOKEN", "secret")
    main._calls.clear()
    return TestClient(main.app), {"Authorization": "Bearer secret"}

def test_history_reaches_the_model_in_alternating_order():
    llm = scripted(text("ok"))
    agent.run_agent(llm, "make it 5pm", SNAP, [{"role": "assistant", "text": "stray"}, {"role": "user", "text": "remind me to call"},
                                                {"role": "assistant", "text": "When?"}, {"role": "assistant", "text": "Today?"}])
    assert llm.seen[0] == [{"role": "user", "content": "remind me to call"}, {"role": "assistant", "content": "When?\nToday?"},
                           {"role": "user", "content": "make it 5pm"}]

def test_missing_key_is_explained_not_hidden(monkeypatch):
    c, h = _client(monkeypatch)
    for k in ("ASAR_LLM_PROVIDER", "OPENAI_API_KEY", "GEMINI_API_KEY", "ANTHROPIC_API_KEY"):
        monkeypatch.delenv(k, raising=False)
    r = c.post("/chat", json={"message": "hi"}, headers=h)
    assert r.status_code == 503 and "OPENAI_API_KEY" in r.json()["detail"]
    assert c.get("/health", headers=h).json()["configured"] is False

def test_unexpected_failure_is_logged_without_the_message(monkeypatch, caplog):
    c, h = _client(monkeypatch)
    def boom(*_): raise RuntimeError("quota exceeded")
    monkeypatch.setattr(main, "call_llm", boom)
    assert c.post("/chat", json={"message": "private words"}, headers=h).status_code == 502
    assert "quota exceeded" in caplog.text and "private words" not in caplog.text

def test_rate_limit(monkeypatch):
    c, h = _client(monkeypatch)
    monkeypatch.setenv("ASAR_RATE_PER_MINUTE", "2")
    monkeypatch.setattr(main, "call_llm", lambda *_: text("ok"))
    assert [c.post("/chat", json={"message": "hi"}, headers=h).status_code for _ in range(3)] == [200, 200, 429]


def test_oversized_chat_body_is_rejected(monkeypatch):
    c, h = _client(monkeypatch)
    r = c.post("/chat", content=b"x" * (main.CHAT_BODY_LIMIT + 1), headers={**h, "Content-Type": "application/json"})
    assert r.status_code == 413
