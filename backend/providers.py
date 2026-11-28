"""Provider adapters for the agent's provider-neutral message and tool protocol."""
import json
import os
import time
import uuid
import base64
from functools import lru_cache
from typing import Protocol

from agent import LLM


class ProviderError(RuntimeError):
    """An upstream model provider failed or returned an unusable response."""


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
            tools=definitions, tool_choice="auto", max_tokens=1000,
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
        response = self.client.messages.create(model=self.model, max_tokens=1000, system=system, tools=definitions, messages=messages)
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
                        signature = block.get("thought_signature")
                        kwargs = {}
                        if signature:
                            try:
                                kwargs["thoughtSignature"] = base64.b64decode(signature)
                            except Exception:
                                pass
                        parts.append(types.Part(
                            functionCall=types.FunctionCall(name=block["name"], args=block.get("input") or {}),
                            **kwargs,
                        ))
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
        last_error = None
        for attempt in range(2):
            try:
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
                break
            except Exception as exc:
                last_error = exc
                if attempt == 0 and getattr(exc, "code", None) in {"UNAVAILABLE", "DEADLINE_EXCEEDED", 503, 504}:
                    time.sleep(1)
                    continue
                raise
        if last_error is not None and 'response' not in locals():
            raise last_error
        blocks = []
        for part in getattr(response, "parts", None) or []:
            if getattr(part, "text", None):
                blocks.append({"type": "text", "text": part.text})
            call = getattr(part, "function_call", None)
            if call:
                signature = getattr(part, "thought_signature", None)
                block = {"type": "tool_use", "id": str(uuid.uuid4()), "name": call.name, "input": dict(call.args or {})}
                if signature:
                    block["thought_signature"] = base64.b64encode(signature).decode()
                blocks.append(block)
        return blocks


@lru_cache(maxsize=8)
def _provider_for(name: str, model: str) -> Provider:
    if name == "openai":
        return OpenAIProvider(model)
    if name in {"anthropic", "claude"}:
        return AnthropicProvider(model)
    if name in {"gemini", "google"}:
        return GeminiProvider(model)
    raise ProviderError(f"Unsupported ASAR_LLM_PROVIDER: {name}")


DEFAULT_MODELS = {"gemini": "gemini-3.1-flash-lite", "google": "gemini-3.1-flash-lite",
                  "anthropic": "claude-sonnet-4-5", "claude": "claude-sonnet-4-5", "openai": "gpt-4.1-mini"}


def configured_provider() -> Provider:
    name = os.environ.get("ASAR_LLM_PROVIDER", "gemini").strip().lower()
    model = os.environ.get("ASAR_MODEL", "").strip()
    if not model or (
        name in {"gemini", "google"} and not model.lower().startswith("gemini")
    ) or (
        name in {"openai"} and not model.lower().startswith(("gpt-", "o1", "o3", "o4"))
    ) or (
        name in {"anthropic", "claude"} and not model.lower().startswith("claude")
    ):
        model = DEFAULT_MODELS.get(name, "gemini-3.1-flash-lite")
    return _provider_for(name, model)


def provider_llm(provider: Provider) -> LLM:
    return provider.complete
