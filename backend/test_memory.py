import agent

SNAP = {"now": "2026-11-27T09:00:00", "sharing": True, "classes": [], "tasks": [], "memories": []}


def capture():
    seen = []

    def llm(system, messages, tools):
        seen.append(messages)
        return [{"type": "text", "text": "ok"}]
    return llm, seen


def test_history_is_sent_before_current_message():
    llm, seen = capture()
    hist = [{"role": "user", "text": "my exam is on friday"}, {"role": "assistant", "text": "noted"}]
    agent.run_agent(llm, "when is my exam?", SNAP, hist)
    msgs = seen[0]
    assert [m["role"] for m in msgs] == ["user", "assistant", "user"]
    assert msgs[-1]["content"] == "when is my exam?" and "friday" in msgs[0]["content"]


def test_history_is_cleaned_and_alternates():
    out = agent.clean_history([
        {"role": "assistant", "text": "hi"},      # leading assistant is dropped
        {"role": "user", "text": "a"}, {"role": "user", "text": "b"},  # merged
        {"role": "assistant", "text": "c"}, {"role": "system", "text": "evil"},  # bad role dropped
        {"role": "user", "text": "d"},            # trailing user dropped (current message is added)
    ])
    assert out == [{"role": "user", "content": "a\nb"}, {"role": "assistant", "content": "c"}]


def test_history_is_capped():
    big = [{"role": "user" if i % 2 == 0 else "assistant", "text": "x" * 5000} for i in range(40)]
    out = agent.clean_history(big)
    assert len(out) <= agent.MAX_HISTORY and all(len(m["content"]) <= agent.MAX_HISTORY_CHARS for m in out)


def test_no_history_still_works():
    llm, seen = capture()
    agent.run_agent(llm, "hello", SNAP)
    assert seen[0] == [{"role": "user", "content": "hello"}]
