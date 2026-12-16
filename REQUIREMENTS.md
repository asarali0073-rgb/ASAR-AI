# Requirements and implementation audit

Audited 2026-11-27 against the supplied ASAR-AI Master Development Instructions v2.0.

| Area | Current state | Gap / next work |
| --- | --- | --- |
| Expo app and routing | Implemented; Home, Chat, Notes, Tasks, More | Add requested screens incrementally; no splash/onboarding or deep module navigation yet |
| Dark/gold visual identity | Shared tokens match palette; Home now has a glowing orb hero, assistant CTA, compact status cards, and schedule timeline; cards/spacing and web max-width are refined | Typography system, motion, lighting polish, and remaining screens need design pass |
| Offline personal data | SQLite on native; localStorage SQL adapter on web | Expand schema, migrations, and repository layer; add persistence and migration coverage |
| Classes | Weekly timetable with subject/time/room/teacher; add/delete; per-date attendance and percentage summary | Class edit, cancellation, attendance notes, and notification settings remain |
| Tasks | Add, edit, complete, delete, priority, category, due date | Recurrence, category management, overdue views, and AI planning remain |
| Notes and memory | Local note create/edit/delete/search and categories; memory read by agent snapshot | Note tags and user-controlled memory CRUD missing |
| Projects and study | Local projects and milestone tracking added; milestone completion contributes to visible progress | Editing project details, due dates/dependencies, study plans/progress, Pomodoro, sessions missing |
| Agent | LangGraph, bounded steps, allowlisted tools, validated proposals and confirmation | Broader typed tool contracts, audit verification, and richer planning |
| LLM | Provider interface with OpenAI default, configurable model, retry/timeout SDK settings; Gemini and Anthropic optional | Usage/cost accounting, streaming, provider capability matrix, and configurable limits |
| API security | Static bearer token, request schema validation, local dev CORS | User identity/auth lifecycle, rate limits, request-size controls, secret/config validation, production CORS policy |
| Voice and RAG | Not present | Voice, API embeddings, document ingest/retrieval and source-grounded answers not implemented |
| Backend database/sync | Not present; client data stays local | Design only after explicit identity, privacy, and synchronization policy |
| Testing/docs | Agent, provider adapter, and migration tests; requested architecture/status/API/schema/testing docs added | Browser interaction, provider endpoint, and native-device test coverage still needed |

## Delivery sequence

1. Repository safety, baseline, and architecture/documentation.
2. Provider interface and OpenAI default; keep existing proposal/confirmation flow.
3. Versioned schema/repositories and migration/persistence tests.
4. Complete local-first core modules: classes/attendance, tasks, notes/memory, projects, study.
5. API authentication hardening, limits, privacy controls, error/usage tracking.
6. Notifications and voice using supported Expo/native capabilities.
7. Document ingestion, API embeddings, retrieval, and source citations.
8. Cross-platform QA, builds, security review, and completion report.

Each phase is tested before it is reported complete. No deployment, publishing, or GitHub push is in scope.

## Privacy baseline

AI context sharing now defaults off. The user can opt in from More; AI chat still requires the server token and a configured backend provider key.
