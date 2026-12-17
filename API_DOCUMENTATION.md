# API documentation

## Current API

### `POST /chat`

Authentication: `Authorization: Bearer <ASAR_API_TOKEN>`.

Request JSON:

```json
{
  "message": "What classes do I have tomorrow?",
  "history": [{ "role": "user", "text": "Hi" }, { "role": "assistant", "text": "Hello" }],
  "snapshot": {
    "now": "2026-11-27T09:00:00",
    "tz": "Asia/Karachi",
    "sharing": true,
    "classes": [],
    "tasks": [],
    "memories": []
  }
}
```

`history` is optional: at most 12 turns. The snapshot is optional and field/collection lengths are bounded by Pydantic models in `backend/main.py`. Response is `{ "reply": string, "proposals": Proposal[] }`. Proposals are suggestions only; the client validates and asks for confirmation before applying them. Current auth is one shared static token, not user accounts.

Provider is selected on the backend with `ASAR_LLM_PROVIDER` (`openai`, `gemini` or `anthropic`; if empty, the first provider with a key). Configure `ASAR_MODEL` (optional) and the matching server-only provider key (`OPENAI_API_KEY`, `GEMINI_API_KEY`, or `ANTHROPIC_API_KEY`). The agent uses one internal tool/message format; adapters translate it into each provider's request schema. Gemini automatic function execution is disabled; tool calls return to the LangGraph allowlist for validation and execution.

### `GET /health`

Same authentication. Returns `{ "provider", "model", "configured" }` without calling a model.

### Errors and limitations

- `401`: absent/incorrect bearer token.
- `413`: `/chat` request body larger than 256 KB.
- `422`: invalid request shape/field bounds.
- `429`: more than `ASAR_RATE_PER_MINUTE` messages in a minute (default 20, shared by all clients).
- `503`: provider or API key not configured; `detail` says what to set.
- `502`: the model call failed. The cause is in the server log, never the message contents.
- There is currently no streaming contract, per-user authorization, usage endpoint, or server-side conversation persistence.

Provider changes must preserve the agent's typed internal tool protocol and the proposal confirmation boundary.
