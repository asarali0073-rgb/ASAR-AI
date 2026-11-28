# API documentation

## Current API

### `POST /chat`

Authentication: `Authorization: Bearer <ASAR_API_TOKEN>`.

Request JSON:

```json
{
  "message": "What classes do I have tomorrow?",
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

The snapshot is optional and field/collection lengths are bounded by Pydantic models in `backend/main.py`. Response is `{ "reply": string, "proposals": Proposal[] }`. Proposals are suggestions only; the client validates and asks for confirmation before applying them. Current auth is one shared static token, not user accounts.

Provider is selected on the backend with `ASAR_LLM_PROVIDER` (`openai` by default; `gemini` and `anthropic` are optional adapters). Configure `ASAR_MODEL` and the matching server-only provider key (`OPENAI_API_KEY`, `GEMINI_API_KEY`, or `ANTHROPIC_API_KEY`). The agent uses one internal tool/message format; adapters translate it into each provider's request schema. Gemini automatic function execution is disabled; tool calls return to the LangGraph allowlist for validation and execution.

### Errors and limitations

- `401`: absent/incorrect bearer token.
- `422`: invalid request shape/field bounds.
- `502`: upstream Anthropic API failure.
- There is currently no health endpoint, streaming contract, per-user authorization, rate limit, usage endpoint, or server-side conversation persistence.

Provider changes must preserve the agent's typed internal tool protocol and the proposal confirmation boundary.
