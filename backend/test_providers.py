from types import SimpleNamespace

from providers import AnthropicProvider, GeminiProvider, OpenAIProvider, _openai_messages


TOOLS = [{
    "name": "list_tasks", "description": "List pending tasks.",
    "parameters": {"type": "object", "properties": {}, "required": [], "additionalProperties": False},
}]


class FakeOpenAI:
    def __init__(self):
        self.kwargs = None
        call = SimpleNamespace(id="call-1", function=SimpleNamespace(name="list_tasks", arguments="{}"))
        message = SimpleNamespace(content="Checking.", tool_calls=[call])
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self.create))
        self.response = SimpleNamespace(choices=[SimpleNamespace(message=message)])

    def create(self, **kwargs):
        self.kwargs = kwargs
        return self.response


def test_openai_adapter_normalizes_tool_calls_and_history():
    client = FakeOpenAI()
    provider = OpenAIProvider("gpt-test", client=client)
    messages = [
        {"role": "user", "content": "List my tasks"},
        {"role": "assistant", "content": [{"type": "tool_use", "id": "call-0", "name": "list_tasks", "input": {}}]},
        {"role": "user", "content": [{"type": "tool_result", "tool_use_id": "call-0", "content": "[]"}]},
    ]

    blocks = provider.complete("You are ASAR", messages, TOOLS)

    assert blocks == [
        {"type": "text", "text": "Checking."},
        {"type": "tool_use", "id": "call-1", "name": "list_tasks", "input": {}},
    ]
    assert client.kwargs["messages"][0] == {"role": "system", "content": "You are ASAR"}
    assert client.kwargs["messages"][-1] == {"role": "tool", "tool_call_id": "call-0", "content": "[]"}
    assert client.kwargs["tools"][0]["function"]["parameters"] == TOOLS[0]["parameters"]


def test_openai_tool_arguments_with_invalid_json_are_not_executed():
    client = FakeOpenAI()
    client.response.choices[0].message.tool_calls[0].function.arguments = "not-json"
    blocks = OpenAIProvider("gpt-test", client=client).complete("system", [], TOOLS)
    assert blocks[-1]["input"] == {}


def test_anthropic_adapter_translates_provider_neutral_tool_schema():
    class FakeAnthropic:
        def __init__(self):
            self.kwargs = None
            block = SimpleNamespace(type="text", text="Ready")
            self.response = SimpleNamespace(content=[block])
            self.messages = SimpleNamespace(create=self.create)

        def create(self, **kwargs):
            self.kwargs = kwargs
            return self.response

    client = FakeAnthropic()
    blocks = AnthropicProvider("claude-test", client=client).complete("system", [], TOOLS)
    assert blocks == [{"type": "text", "text": "Ready"}]
    assert client.kwargs["tools"][0]["input_schema"] == TOOLS[0]["parameters"]


def test_gemini_adapter_translates_history_and_disables_automatic_execution():
    from google.genai import types

    class FakeGemini:
        def __init__(self):
            self.kwargs = None
            text = SimpleNamespace(text="Checking.", function_call=None)
            call = SimpleNamespace(text=None, function_call=SimpleNamespace(name="list_tasks", args={}))
            self.response = SimpleNamespace(parts=[text, call])
            self.models = SimpleNamespace(generate_content=self.generate_content)

        def generate_content(self, **kwargs):
            self.kwargs = kwargs
            return self.response

    client = FakeGemini()
    provider = GeminiProvider("gemini-test", client=client)
    blocks = provider.complete("You are ASAR", [
        {"role": "user", "content": "List my tasks"},
        {"role": "assistant", "content": [{"type": "tool_use", "id": "call-0", "name": "list_tasks", "input": {}}]},
        {"role": "user", "content": [{"type": "tool_result", "tool_use_id": "call-0", "content": "[]"}]},
    ], TOOLS)

    assert blocks[0] == {"type": "text", "text": "Checking."}
    assert blocks[1]["type"] == "tool_use" and blocks[1]["name"] == "list_tasks"
    assert client.kwargs["contents"][-1].role == "tool"
    assert client.kwargs["config"].automatic_function_calling.disable is True
    assert isinstance(client.kwargs["config"].tools[0].function_declarations[0], types.FunctionDeclaration)


def test_gemini_thought_signature_is_replayed_and_thoughts_are_hidden():
    from google.genai import types
    seen = {}
    parts = [types.Part(text="private reasoning", thought=True),
             types.Part(function_call=types.FunctionCall(name="list_tasks", args={}), thought_signature=b"sig")]
    def generate_content(**kwargs):
        seen.update(kwargs)
        return SimpleNamespace(parts=parts)
    provider = GeminiProvider("gemini-test", client=SimpleNamespace(models=SimpleNamespace(generate_content=generate_content)))
    blocks = provider.complete("s", [{"role": "user", "content": "hi"}], TOOLS)
    assert [b["type"] for b in blocks] == ["tool_use"]
    provider.complete("s", [{"role": "user", "content": "hi"}, {"role": "assistant", "content": blocks}], TOOLS)
    assert seen["contents"][-1].parts[0].thought_signature == b"sig"


def test_provider_follows_the_key_that_is_set(monkeypatch):
    from providers import provider_settings
    for k in ("ASAR_LLM_PROVIDER", "ASAR_MODEL", "OPENAI_API_KEY", "ANTHROPIC_API_KEY"):
        monkeypatch.delenv(k, raising=False)
    monkeypatch.setenv("GEMINI_API_KEY", "k")
    name, model, key = provider_settings()
    assert name == "gemini" and model.startswith("gemini-") and key == "k"
