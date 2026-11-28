"""LangGraph agent for ASAR-AI.

Flow:  agent (Claude) -> tools -> agent ... -> finish
Read tools only see the snapshot the app sent (BR-01). propose_* tools execute nothing: they queue
proposals that the app validates and the user confirms (BR-02, BR-05).
"""
import json
import re
import uuid
from datetime import datetime
from typing import Callable, Literal, Optional, TypedDict

from langgraph.graph import END, START, StateGraph
from pydantic import BaseModel, Field, ValidationError, model_validator

MAX_STEPS = 4
MAX_PROPOSALS = 5
HHMM = re.compile(r"^([01]?\d|2[0-3]):[0-5]\d$")
DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
LLM = Callable[[str, list, list], list]  # (system, messages, tools) -> content blocks (dicts)


def _parse(iso: str) -> datetime:
    return datetime.fromisoformat(iso.replace("Z", "+00:00")).replace(tzinfo=None)


def _mins(t: str) -> int:
    h, m = t.split(":")
    return int(h) * 60 + int(m)


class Proposal(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    type: Literal["add_task", "add_note", "add_class", "add_reminder"]
    title: str = Field(min_length=1, max_length=200)
    priority: Optional[Literal["low", "medium", "high"]] = None
    deadline: Optional[str] = None
    body: Optional[str] = Field(default=None, max_length=2000)
    weekday: Optional[int] = Field(default=None, ge=0, le=6)  # 0 = Sunday
    start: Optional[str] = None
    end: Optional[str] = None
    when: Optional[str] = None

    @model_validator(mode="after")
    def _check(self):
        for t in (self.start, self.end):
            if t is not None and not HHMM.match(t):
                raise ValueError("times must be HH:MM")
        if self.type == "add_class":
            if self.weekday is None or not self.start or not self.end:
                raise ValueError("a class needs weekday, start and end")
            if _mins(self.end) <= _mins(self.start):
                raise ValueError("end must be after start")
        if self.type == "add_reminder" and not self.when:
            raise ValueError("a reminder needs a time")
        for iso in (self.deadline, self.when):
            if iso is not None:
                _parse(iso)
        return self


def _tool(name, description, props, required=()):
    return {"name": name, "description": description,
            "parameters": {"type": "object", "properties": props, "required": list(required), "additionalProperties": False}}


_S, _I = {"type": "string"}, {"type": "integer"}
_DAY = {"type": "string", "description": "today, tomorrow, or a weekday name"}
TOOLS = [
    _tool("get_schedule", "List the user's classes on a day.", {"day": _DAY}, ["day"]),
    _tool("list_tasks", "List the user's pending tasks.", {}),
    _tool("find_free_slots", "Find free time between 08:00 and 20:00 on a day, around classes.",
          {"day": _DAY, "min_minutes": _I}, ["day"]),
    _tool("search_memory", "Search the user's saved memory entries.", {"query": _S}, ["query"]),
    _tool("propose_task", "Suggest a task. deadline is a local ISO datetime.",
          {"title": _S, "priority": {"type": "string", "enum": ["low", "medium", "high"]}, "deadline": _S}, ["title"]),
    _tool("propose_note", "Suggest a note.", {"title": _S, "body": _S}, ["title"]),
    _tool("propose_class", "Suggest a weekly class. weekday: 0=Sunday..6=Saturday; times are 24h HH:MM.",
          {"subject": _S, "weekday": _I, "start": _S, "end": _S}, ["subject", "weekday", "start", "end"]),
    _tool("propose_reminder", "Suggest a reminder. when is a future local ISO datetime.",
          {"title": _S, "when": _S}, ["title", "when"]),
]
PROPOSE = {"propose_task": "add_task", "propose_note": "add_note",
           "propose_class": "add_class", "propose_reminder": "add_reminder"}


def _now(snap: dict) -> datetime:
    try:
        return _parse(snap["now"])
    except Exception:
        return datetime.now()


def _day_index(day: str, now: datetime) -> Optional[int]:
    d = day.strip().lower()
    today = (now.weekday() + 1) % 7  # Python Monday=0 -> app Sunday=0
    if d in ("today", "aaj"):
        return today
    if d in ("tomorrow", "kal"):
        return (today + 1) % 7
    return next((i for i, n in enumerate(DAYS) if len(d) >= 3 and n[:3] == d[:3]), None)


def _hhmm(m: int) -> str:
    return f"{m // 60:02d}:{m % 60:02d}"


def _free_slots(classes: list, min_minutes: int, start: int = 8 * 60, end: int = 20 * 60) -> list:
    slots, cur = [], start
    for c in classes:
        s, e = _mins(c["start"]), _mins(c["end"])
        if s - cur >= min_minutes:
            slots.append({"from": _hhmm(cur), "to": _hhmm(s)})
        cur = max(cur, e)
    if end - cur >= min_minutes:
        slots.append({"from": _hhmm(cur), "to": _hhmm(end)})
    return slots


def _read_tool(name: str, args: dict, snap: dict, now: datetime) -> str:
    if name == "list_tasks":
        return json.dumps(snap.get("tasks", []))
    if name == "search_memory":
        term = str(args.get("query", "")).lower()
        return json.dumps([m for m in snap.get("memories", []) if term in m.lower()][:10])
    if name in ("get_schedule", "find_free_slots"):
        idx = _day_index(str(args.get("day", "")), now)
        if idx is None:
            return json.dumps({"error": "unknown day"})
        classes = sorted((c for c in snap.get("classes", []) if c.get("weekday") == idx), key=lambda c: _mins(c["start"]))
        if name == "get_schedule":
            return json.dumps({"day": DAYS[idx], "classes": classes})
        return json.dumps({"day": DAYS[idx], "free": _free_slots(classes, int(args.get("min_minutes") or 60))})
    return json.dumps({"error": f"unknown tool {name}"})


class State(TypedDict):
    messages: list
    snapshot: dict
    proposals: list
    steps: int
    reply: str


def system_prompt(snap: dict) -> str:
    sharing = snap.get("sharing", True)
    return (
        "You are ASAR, a concise assistant inside a student's personal productivity app. "
        f"The user's local time is {snap.get('now')} ({snap.get('tz', '')}). Reply in the user's language, briefly.\n"
        "Use the read tools to check the schedule, tasks and memory before answering questions about them. "
        "To change anything, call a propose_* tool. Proposals are NOT executed: the user confirms each one in the app, "
        "so say you have suggested them, never that they are done. Propose only what the user asked for."
        + ("" if sharing else "\nThe user has not shared their schedule, tasks or memory. If you need them, "
           "tell the user to turn sharing on in the More tab.")
    )


def build_graph(llm: LLM):
    def agent(state: State):
        blocks = llm(system_prompt(state["snapshot"]), state["messages"], TOOLS)
        return {"messages": state["messages"] + [{"role": "assistant", "content": blocks}], "steps": state["steps"] + 1}

    def route(state: State):
        wants_tools = any(b["type"] == "tool_use" for b in state["messages"][-1]["content"])
        return "tools" if wants_tools and state["steps"] < MAX_STEPS else "finish"

    def tools(state: State):
        snap, proposals, results = state["snapshot"], list(state["proposals"]), []
        now = _now(snap)
        for b in state["messages"][-1]["content"]:
            if b["type"] != "tool_use":
                continue
            name, args, error = b["name"], b.get("input") or {}, False
            try:
                if name in PROPOSE:
                    fields = {"title": args.get("title") or args.get("subject")}
                    fields.update({k: args[k] for k in ("priority", "deadline", "body", "weekday", "start", "end", "when") if k in args})
                    proposals.append(Proposal(type=PROPOSE[name], **fields).model_dump(exclude_none=True))
                    out = "Queued. Nothing is saved until the user confirms."
                else:
                    out = _read_tool(name, args, snap, now)
            except ValidationError as e:
                out, error = "Invalid proposal: " + "; ".join(x["msg"] for x in e.errors()), True
            except Exception as e:  # a bad tool call must not crash the request
                out, error = f"Tool failed: {e}", True
            results.append({"type": "tool_result", "tool_use_id": b["id"], "content": out, **({"is_error": True} if error else {})})
        return {"messages": state["messages"] + [{"role": "user", "content": results}], "proposals": proposals}

    def finish(state: State):
        now, kept, skipped = _now(state["snapshot"]), [], 0
        for p in state["proposals"][:MAX_PROPOSALS]:
            if p["type"] == "add_reminder" and _parse(p["when"]) <= now:
                skipped += 1
            else:
                kept.append(p)
        text = "".join(b.get("text", "") for b in state["messages"][-1]["content"] if b["type"] == "text").strip()
        text = text or "Sorry, I could not finish that. Please try again."
        if skipped:
            text += f"\n({skipped} reminder(s) in the past were skipped.)"
        return {"proposals": kept, "reply": text}

    g = StateGraph(State)
    g.add_node("agent", agent)
    g.add_node("tools", tools)
    g.add_node("finish", finish)
    g.add_edge(START, "agent")
    g.add_conditional_edges("agent", route, {"tools": "tools", "finish": "finish"})
    g.add_edge("tools", "agent")
    g.add_edge("finish", END)
    return g.compile()


MAX_HISTORY = 12
MAX_HISTORY_CHARS = 1000


def clean_history(history: list) -> list:
    """Turn app chat rows into alternating user/assistant messages, oldest first, starting with a user turn."""
    turns: list = []
    for item in history[-MAX_HISTORY:]:
        role = item.get("role") if isinstance(item, dict) else None
        text = str(item.get("text", ""))[:MAX_HISTORY_CHARS].strip() if isinstance(item, dict) else ""
        if role not in ("user", "assistant") or not text:
            continue
        if turns and turns[-1]["role"] == role:
            turns[-1]["content"] += "\n" + text
        else:
            turns.append({"role": role, "content": text})
    while turns and turns[0]["role"] != "user":
        turns.pop(0)
    if turns and turns[-1]["role"] == "user":  # the current message is appended next; keep alternation
        turns.pop()
    return turns


def run_agent(llm: LLM, message: str, snapshot: dict, history: list | None = None) -> dict:
    """history = earlier chat turns from the app (conversation memory). The current message comes last."""
    past = clean_history(history or [])
    if past and past[-1]["role"] == "user":
        past.pop()
    messages = past + [{"role": "user", "content": message}]
    out = build_graph(llm).invoke({"messages": messages, "snapshot": snapshot,
                                   "proposals": [], "steps": 0, "reply": ""})
    return {"reply": out["reply"], "proposals": out["proposals"]}


\n