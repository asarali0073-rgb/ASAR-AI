# Development status

Updated 2026-12-17 (v2.0.0).

## v2.0.0

- Released 2.0.0: combines the redesigned app with the Vercel/EAS deployment setup from the remote `main` history.
- Added `/chat` request body size limit (256 KB) on the backend and the deployment environment documentation (`DEPLOY.md`, root `.env.example`, `ASAR_WEB_ORIGINS`).
- Version bumped in `package.json`, `package-lock.json`, and `app.json` (EAS project linked).

## Working today

- Expo Router mobile app and web export.
- Local-first classes, tasks, notes, profile, conversations, action log.
- Web-specific localStorage store; mobile SQLite.
- Rule-based offline chat commands.
- FastAPI `/chat` with request validation, shared bearer token, LangGraph orchestration, provider interface (OpenAI default; Gemini and Anthropic optional), and bounded snapshot.
- Registered read tools and typed proposal tools; client confirmation before persistence.
- Conversation history, memory controls, cancellable reminders, connection check.
- Full design system, logo and app icons, 3D day dial on Today.
- Combined development launcher (`npm run dev`).

## Known gaps / not complete

- Account-level auth, production CORS configuration review, usage/cost tracking.
- Task CRUD, project/milestone tracking, note CRUD/search/categories, class room/teacher fields, date-based attendance, and opt-in AI context sharing are present; class editing and study plans remain.
- Voice, document import/RAG, API embeddings, cloud persistence/sync.
- Web reminders are not supported; web storage and phone SQLite are independent.

## Current phase

Core local-first modules, provider interface and design pass are complete. Next: device testing of notifications and the 3D dial, then study plans, voice/RAG, and account-level auth. See `REQUIREMENTS.md` and `TESTING.md`.
