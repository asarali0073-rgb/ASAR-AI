"""Provider adapters for the agent's provider-neutral message and tool protocol."""
import json
import os
import uuid
from functools import lru_cache
from typing import Protocol

from agent import LLM


class ProviderError(RuntimeError):
    """An upstream model provider failed or returned an unusable response."""


class ProviderConfigError(ProviderError):
    """The provider, its model or its key is not set up. The message is safe to show to the user."""


class Provider(Protocol):
    def complete(self, system: str, messages: list, tools: list) -> list[dict]: ...


def _openai_messages(system: str, messages: list) -> list[dict]:
    out: list[dict] = [{"role": "system", "content": system}]
    for message in messages:
        role, content = message["role"], message["content"]
        if isinstance(content, str):
            out.append({"role": role, "content": content})
        elif role == "assistant":
            texts = [block["text"] for block in content if block.get("type") == "text"]
            calls = [
                {"id": block["id"], "type": "function", "function": {
                    "name": block["name"], "arguments": json.dumps(block.get("input") or {})}}
                for block in content if block.get("type") == "tool_use"
            ]
            out.append({"role": "assistant", "content": "\n".join(texts) or None, **({"tool_calls": calls} if calls else {})})
        else:
            for block in content:
                if block.get("type") == "tool_result":
                    out.append({"role": "tool", "tool_call_id": block["tool_use_id"], "content": str(block.get("content", ""))})
    return out


class OpenAIProvider:
    def __init__(self, model: str, client=None):
        if client is None:
            from openai import OpenAI
            client = OpenAI(timeout=30.0, max_retries=2)
        self.client, self.model = client, model

    def complete(self, system: str, messages: list, tools: list) -> list[dict]:
        definitions = [{"type": "function", "function": {
            "name": tool["name"], "description": tool["description"], "parameters": tool["parameters"]}}
            for tool in tools]
        response = self.client.chat.completions.create(
            model=self.model, messages=_openai_messages(system, messages),
            tools=definitions, tool_choice="auto", max_completion_tokens=2000,
        )
        choice = response.choices[0].message
        blocks = []
        if choice.content:
            blocks.append({"type": "text", "text": choice.content})
        for call in choice.tool_calls or []:
            try:
                args = json.loads(call.function.arguments or "{}")
            except (TypeError, json.JSONDecodeError):
                args = {}
            blocks.append({"type": "tool_use", "id": call.id, "name": call.function.name, "input": args})
        return blocks


class AnthropicProvider:
    def __init__(self, model: str, client=None):
        if client is None:
            import anthropic
            client = anthropic.Anthropic(timeout=30.0, max_retries=2)
        self.client, self.model = client, model

    def complete(self, system: str, messages: list, tools: list) -> list[dict]:
        definitions = [{"name": tool["name"], "description": tool["description"], "input_schema": tool["parameters"]} for tool in tools]
        response = self.client.messages.create(model=self.model, max_tokens=2000, system=system, tools=definitions, messages=messages)
        blocks = []
        for block in response.content:
            if block.type == "text":
                blocks.append({"type": "text", "text": block.text})
            elif block.type == "tool_use":
                blocks.append({"type": "tool_use", "id": block.id, "name": block.name, "input": block.input})
        return blocks


class GeminiProvider:
    def __init__(self, model: str, client=None):
        from google import genai
        from google.genai import types
        if client is None:
            client = genai.Client(api_key=os.environ.get("GEMINI_API_KEY"))
        self.client, self.model, self.types = client, model, types

    def complete(self, system: str, messages: list, tools: list) -> list[dict]:
        types = self.types
        declarations = [types.FunctionDeclaration(
            name=tool["name"], description=tool["description"], parameters_json_schema=tool["parameters"]
        ) for tool in tools]
        tool_ids: dict[str, str] = {}
        contents = []
        for message in messages:
            role, content = message["role"], message["content"]
            if isinstance(content, str):
                contents.append(types.Content(role="user" if role == "user" else "model", parts=[types.Part.from_text(text=content)]))
            elif role == "assistant":
                parts = []
                for block in content:
                    if block.get("type") == "text":
                        parts.append(types.Part.from_text(text=block["text"]))
                    elif block.get("type") == "tool_use":
                        tool_ids[block["id"]] = block["name"]
                        # Gemini 3 rejects replayed calls that arrive without their thought signature.
                        parts.append(types.Part(
                            function_call=types.FunctionCall(name=block["name"], args=block.get("input") or {}),
                            thought_signature=block.get("signature")))
                if parts:
                    contents.append(types.Content(role="model", parts=parts))
            else:
                parts = []
                for block in content:
                    if block.get("type") != "tool_result":
                        continue
                    name = tool_ids.get(block.get("tool_use_id"))
                    if name:
                        parts.append(types.Part.from_function_response(name=name, response={"result": str(block.get("content", ""))}))
                if parts:
                    contents.append(types.Content(role="tool", parts=parts))
        response = self.client.models.generate_content(
            model=self.model,
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=system,
                tools=[types.Tool(function_declarations=declarations)],
                automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
                http_options=types.HttpOptions(timeout=30_000),
            ),
        )
        blocks = []
        for part in getattr(response, "parts", None) or []:
            if getattr(part, "text", None) and not getattr(part, "thought", None):
                blocks.append({"type": "text", "text": part.text})
            call = getattr(part, "function_call", None)
            if call:
                blocks.append({"type": "tool_use", "id": str(uuid.uuid4()), "name": call.name, "input": dict(call.args or {}),
                               "signature": getattr(part, "thought_signature", None)})
        return blocks


@lru_cache(maxsize=8)
def _provider_for(name: str, model: str) -> Provider:
    if name == "openai":
        return OpenAIProvider(model)
    if name == "anthropic":
        return AnthropicProvider(model)
    if name == "gemini":
        return GeminiProvider(model)
    raise ProviderError(f"Unsupported ASAR_LLM_PROVIDER: {name}")


# provider -> (API key variable, model used when ASAR_MODEL is empty)
DEFAULTS = {
    "openai": ("OPENAI_API_KEY", "gpt-4.1-mini"),
    "gemini": ("GEMINI_API_KEY", "gemini-3.7-flash"),
    "anthropic": ("ANTHROPIC_API_KEY", "claude-haiku-5-5"),
}
ALIASES = {"google": "gemini", "claude": "anthropic"}


def provider_settings() -> tuple[str, str, str]:
    """(provider, model, API key). With no provider chosen, uses the first one that has a key."""
    name = os.environ.get("ASAR_LLM_PROVIDER", "").strip().lower()
    name = ALIASES.get(name, name)
    if not name:
        name = next((n for n, (key, _) in DEFAULTS.items() if os.environ.get(key, "").strip()), "openai")
    if name not in DEFAULTS:
        raise ProviderConfigError(f"ASAR_LLM_PROVIDER is '{name}'. Use openai, gemini or anthropic.")
    key_name, default_model = DEFAULTS[name]
    return name, os.environ.get("ASAR_MODEL", "").strip() or default_model, os.environ.get(key_name, "").strip()


def configured_provider() -> Provider:
    name, model, key = provider_settings()
    if not key:
        raise ProviderConfigError(f"No AI key on the server. Add {DEFAULTS[name][0]} to backend/.env and restart it.")
    return _provider_for(name, model)


def provider_llm(provider: Provider) -> LLM:
    return provider.complete
