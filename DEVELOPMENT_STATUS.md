# Development status

Updated 2026-11-27.

## Working today

- Expo Router mobile app and web export.
- Local-first classes, tasks, notes, profile, conversations, action log.
- Web-specific localStorage store; mobile SQLite.
- Rule-based offline chat commands.
- FastAPI `/chat` with request validation, shared bearer token, LangGraph orchestration, provider interface (OpenAI default; Gemini and Anthropic optional), and bounded snapshot.
- Registered read tools and typed proposal tools; client confirmation before persistence.
- Combined development launcher (`npm run dev`).

## Known gaps / not complete

- Account-level auth, production CORS configuration review, rate limiting, usage/cost tracking.
- Task CRUD, project/milestone tracking, note CRUD/search/categories, class room/teacher fields, date-based attendance, and opt-in AI context sharing are present; class editing, study plans, and memory controls remain.
- Voice, document import/RAG, API embeddings, cloud persistence/sync.
- Full design pass on secondary screens, motion, and typography remains; Home's orb dashboard is implemented.
- Web reminders are not supported; web storage and phone SQLite are independent.

## Current phase

Phase 1: audit, secret hygiene, and documentation complete. Phase 2: OpenAI-default provider interface and optional Anthropic adapter; provider tests pass, while the HTTP integration test stalls on this runner's Windows asyncio socket pair. Phase 3: additive local schema migration passes SQLite validation. Phase 4: tasks, projects/milestones, notes, schedule/attendance, and opt-in context sharing have local implementations for SQLite and web storage. Design tokens match the specified palette. TypeScript check, web export (14 routes), and 8 focused backend tests pass; the endpoint integration test remains environment-blocked. Study plans, voice/RAG, auth hardening, and broader screen coverage remain. See `REQUIREMENTS.md` and `TESTING.md`.
