# Database schema

## Current native SQLite schema

Version 1 in `src/db.ts` creates: `profile`, `classes`, `tasks`, `notes`, `memories`, `conversations`, `messages`, `reminders`, and `agent_actions`. Version 2 is additive: task category/recurrence, class room/teacher, and tables for preferences, subjects, attendance, projects/milestones, documents/chunks, embedding metadata, and study sessions. Version 3 adds `messages.source` (`local` exchanges are never sent to the server) and `reminders.notification_id`/`title`, so reminders can be cancelled. Indexes cover common task, timetable, attendance, milestone, document, and study-session lookups. Foreign keys are enabled. Records use UUID text identifiers and timestamps where applicable. The web target stores the same application-level entities in browser localStorage through `src/db.web.ts`; it is not a shared database with the phone.

## Repository boundary and planned schema growth

Add new versioned migrations; never edit an already-applied migration. Projects/milestones/classes/attendance use `src/repositories.ts`; task and note operations still use exported database functions. Note tags and richer recurrence rules still need migration-backed changes. Define foreign keys, indexes, deletion behavior, timestamps, and UUID policy with each feature.

Cloud identity, backend records, vectors, and synchronization are intentionally not represented as existing features. They require separate privacy and retention design.
