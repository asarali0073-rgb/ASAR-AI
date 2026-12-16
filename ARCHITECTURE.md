# ASAR-AI Architecture

## Current implementation (audited 2026-11-27)

- Client: Expo SDK 52, React Native 0.76, TypeScript strict mode, Expo Router.
- Native persistence: synchronous `expo-sqlite` migrations in `src/db.ts`.
- Web persistence: a browser-localStorage compatibility implementation in `src/db.web.ts`; it is separate from mobile data and currently implements the SQL shapes used by the app.
- Offline behavior: task, note, class, and reminder commands in `src/commands.ts`.
- AI path: client sends a bounded context snapshot to FastAPI. LangGraph reads that snapshot and generates proposals; the client validates proposals and requires user confirmation before saving.
- Backend: FastAPI, bearer token, LangGraph, OpenAI/Gemini/Anthropic adapters, shared per-minute rate limit. Multi-user identity, server database, and usage tracking are not implemented yet.
- Interface: `src/theme.ts` (tokens), `src/ui.tsx` (components), `src/feedback.tsx` (toasts and dialogs; React Native's `Alert` does nothing on web), `src/Dial.tsx` (the 3D day dial, one WebGL fragment shader via `expo-gl`). Motion respects the system's reduced-motion setting.
- Web dev: `npm run dev` launches Expo web and the API; `backend/.env` configures the API process.

## Target boundaries

1. **Client and local data:** Expo screens, platform-aware persistence, offline-first repositories, and explicit consent for data leaving the device.
2. **API boundary:** authenticated, validated requests; bounded context; request limits; sanitized errors; audit metadata without logging message contents or secrets.
3. **Agent orchestration:** provider-neutral graph receives typed messages and registered tools. The LLM can propose typed operations only; the app validates and confirms writes.
4. **Provider adapters:** OpenAI is the initial default. Gemini and Claude implement the same internal interface. Keys remain in backend environment/secret storage.
5. **Data evolution:** versioned mobile migrations and repositories first. Backend persistence and synchronization are separate opt-in decisions; SQLite does not synchronize by itself.

## Safety invariants

- No model key in app code or bundled environment.
- Do not send notes, documents, memories, or schedules without clear, scoped user awareness.
- Never execute model-generated SQL or arbitrary commands.
- Validate tool inputs and verify writes before reporting success.
- Destructive or externally consequential actions require confirmation.
- Offline actions must remain local and must not be described as cloud-AI results.
- Context sharing defaults off. Sending schedule, tasks, and memory requires the user to turn sharing on in More.

## Decisions still required during implementation

- Identity and account model before adding multi-user cloud storage.
- Backend database and synchronization policy before syncing personal records.
- Supported speech APIs and target native development-build matrix.
- Embedding provider, vector store, retention, and document privacy rules before RAG.
