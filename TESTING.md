# Testing

## Available checks

- Backend suite: `py -3.13 -m pytest -q` from `backend/` (or use the Python interpreter selected for the backend).
- Provider adapter tests: `py -3.13 -m pytest -q test_providers.py` from `backend/`.
- Client SQLite migration validation: `py -3.13 -m pytest -q test_migrations.py` from `backend/`.
- TypeScript: `node_modules/.bin/tsc --noEmit` from the project root (PowerShell: `node_modules\.bin\tsc.cmd --noEmit`).
- Web export: `npm run web:build`.

## Baseline audit

- TypeScript strict check passed during the 2026-11-27 audit.
- Four OpenAI/Anthropic/Gemini adapter tests, one migration test, and four non-HTTP agent tests pass together (9 passed, 1 endpoint test deselected).
- TypeScript check and web static export passed after task, project, note, schedule, attendance, and sharing changes; export includes all 14 static routes.
- 2026-12-16: the full backend suite passes (16 tests), including the HTTP tests that stalled earlier. TypeScript, web export and the Android JS bundle pass. The redesigned UI was exercised in a browser; it has not been run on a physical phone.
- Web static export passed after the recent web count-query fix.
- 2026-12-17 (v2.0.0 release): backend suite 17 passed (added `/chat` body-limit test), `tsc --noEmit` clean, `expo export -p web` succeeded. Local export needed `--max-workers 1` because the dev machine hit a Node worker out-of-memory error with default workers.

Do not mark a feature complete until its relevant tests/checks pass. Add tests for each new security boundary, provider adapter, migration, and user-visible local workflow.
