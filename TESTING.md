# Testing

## Available checks

- Backend suite: `py -3.13 -m pytest -q` from `backend/` (or use the Python interpreter selected for the backend).
- Provider adapter tests: `py -3.13 -m pytest -q test_providers.py` from `backend/`.
- Client SQLite migration validation: `py -3.13 -m pytest -q test_migrations.py` from `backend/`.
- TypeScript: `node_modules/.bin/tsc --noEmit` from the project root (PowerShell: `node_modules\.bin\tsc.cmd --noEmit`).
- Web export: `npm run web:build`.
- App behavior tests: `npm run test:app` (notification agent and web task-summary regression tests).

## Baseline audit

- TypeScript strict check passes on the current source.
- The app behavior suite has 10 checks for notification scheduling, permissions, deduplication, cancellation, tap routing, and web task totals.
- Fourteen non-HTTP backend tests pass across separate runs in the current restricted runner. Five HTTP/async endpoint tests are not verified here: even a minimal FastAPI `TestClient` request and `asyncio.run(asyncio.sleep(0))` stall in this Windows environment.
- The web task-summary regression test verifies the corrected total/completed count calculation.
- The most recent web export attempt stalled in Metro under this runner's memory limits, so a current static bundle was not verified.

Do not mark a feature complete until its relevant tests/checks pass. Add tests for each new security boundary, provider adapter, migration, and user-visible local workflow.
