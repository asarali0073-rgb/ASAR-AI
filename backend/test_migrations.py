import re
import sqlite3
from pathlib import Path


def load_client_migrations():
    source = (Path(__file__).resolve().parents[1] / "src" / "db.ts").read_text(encoding="utf-8")
    match = re.search(r"const MIGRATIONS = \[(.*?)\];", source, re.DOTALL)
    assert match, "Could not find the versioned client migrations"
    migrations = re.findall(r"`([\s\S]*?)`", match.group(1))
    return [sql.replace("${Intl.DateTimeFormat().resolvedOptions().timeZone}", "UTC")
               .replace("${new Date().toISOString()}", "2026-01-01T00:00:00.000Z") for sql in migrations]


def test_client_migrations_are_additive_and_enforce_relations():
    migrations = load_client_migrations()
    assert len(migrations) == 2
    connection = sqlite3.connect(":memory:")
    connection.execute("PRAGMA foreign_keys=ON")
    for migration in migrations:
        connection.executescript(migration)

    tables = {row[0] for row in connection.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    assert {"attendance", "projects", "project_milestones", "documents", "document_chunks", "embeddings", "study_sessions"} <= tables
    task_columns = {row[1] for row in connection.execute("PRAGMA table_info(tasks)")}
    assert {"category", "recurrence"} <= task_columns

    connection.execute("INSERT INTO projects(id,name,created_at,updated_at) VALUES('p','Project','now','now')")
    connection.execute("INSERT INTO project_milestones(id,project_id,title,created_at) VALUES('m','p','Milestone','now')")
    connection.execute("DELETE FROM projects WHERE id='p'")
    assert connection.execute("SELECT COUNT(*) FROM project_milestones").fetchone()[0] == 0

    connection.execute("INSERT INTO classes(id,subject,weekday,start_time,end_time) VALUES('c','Math',1,'09:00','10:00')")
    connection.execute("INSERT INTO attendance(id,class_id,subject,class_date,status,created_at) VALUES('a','c','Math','2026-01-05','present','now')")
    connection.execute("DELETE FROM classes WHERE id='c'")
    assert connection.execute("SELECT class_id FROM attendance WHERE id='a'").fetchone()[0] is None
    connection.close()
