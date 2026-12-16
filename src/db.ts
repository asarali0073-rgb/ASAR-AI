import * as SQLite from 'expo-sqlite';
import * as Crypto from 'expo-crypto';

export const db = SQLite.openDatabaseSync('asar.db');
export const uid = () => Crypto.randomUUID();
export const now = () => new Date().toISOString();
export const q = <T,>(sql: string, ...p: any[]) => db.getAllSync<T>(sql, p);
export const x = (sql: string, ...p: any[]) => db.runSync(sql, p);

// Versioned migrations (NFR-08). Append new strings; never edit old ones.
const MIGRATIONS = [`
CREATE TABLE profile(id TEXT PRIMARY KEY, name TEXT NOT NULL, timezone TEXT, remind_before_min INTEGER DEFAULT 15);
CREATE TABLE classes(id TEXT PRIMARY KEY, subject TEXT NOT NULL, weekday INTEGER NOT NULL CHECK(weekday BETWEEN 0 AND 6),
  start_time TEXT NOT NULL, end_time TEXT NOT NULL, tz TEXT);
CREATE TABLE tasks(id TEXT PRIMARY KEY, title TEXT NOT NULL, priority TEXT DEFAULT 'medium', deadline TEXT,
  done INTEGER DEFAULT 0, created_at TEXT);
CREATE TABLE notes(id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT, category TEXT DEFAULT 'Personal', created_at TEXT);
CREATE TABLE memories(id TEXT PRIMARY KEY, content TEXT NOT NULL, created_at TEXT);
CREATE TABLE conversations(id TEXT PRIMARY KEY, created_at TEXT);
CREATE TABLE messages(id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL, text TEXT NOT NULL, created_at TEXT);
CREATE TABLE reminders(id TEXT PRIMARY KEY, ref_type TEXT, ref_id TEXT, fire_at TEXT);
CREATE TABLE agent_actions(id TEXT PRIMARY KEY, type TEXT NOT NULL, outcome TEXT NOT NULL, created_at TEXT);
INSERT INTO profile(id,name,timezone) VALUES('me','Asar','${Intl.DateTimeFormat().resolvedOptions().timeZone}');
INSERT INTO conversations(id,created_at) VALUES('main','${new Date().toISOString()}');
`, `
ALTER TABLE tasks ADD COLUMN category TEXT NOT NULL DEFAULT 'Personal';
ALTER TABLE tasks ADD COLUMN recurrence TEXT NOT NULL DEFAULT 'none';
ALTER TABLE classes ADD COLUMN room TEXT;
ALTER TABLE classes ADD COLUMN teacher TEXT;
CREATE TABLE preferences(key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE subjects(id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, color TEXT, created_at TEXT NOT NULL);
CREATE TABLE attendance(id TEXT PRIMARY KEY, class_id TEXT REFERENCES classes(id) ON DELETE SET NULL,
  subject TEXT NOT NULL, class_date TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('present','absent','excused')),
  note TEXT, created_at TEXT NOT NULL, UNIQUE(class_id,class_date));
CREATE TABLE projects(id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'active'
  CHECK(status IN ('active','paused','completed','archived')), created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE project_milestones(id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL, due_at TEXT, done INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE documents(id TEXT PRIMARY KEY, title TEXT NOT NULL, uri TEXT, mime_type TEXT, status TEXT NOT NULL DEFAULT 'pending'
  CHECK(status IN ('pending','processing','ready','failed')), error TEXT, created_at TEXT NOT NULL);
CREATE TABLE document_chunks(id TEXT PRIMARY KEY, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL, content TEXT NOT NULL, page_number INTEGER, created_at TEXT NOT NULL, UNIQUE(document_id,chunk_index));
CREATE TABLE embeddings(id TEXT PRIMARY KEY, chunk_id TEXT NOT NULL REFERENCES document_chunks(id) ON DELETE CASCADE,
  provider TEXT NOT NULL, model TEXT NOT NULL, vector_json TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(chunk_id,provider,model));
CREATE TABLE study_sessions(id TEXT PRIMARY KEY, subject TEXT, project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  started_at TEXT NOT NULL, ended_at TEXT, planned_minutes INTEGER, actual_minutes INTEGER, note TEXT, created_at TEXT NOT NULL);
CREATE INDEX idx_tasks_done_deadline ON tasks(done,deadline);
CREATE INDEX idx_classes_weekday_start ON classes(weekday,start_time);
CREATE INDEX idx_attendance_date_subject ON attendance(class_date,subject);
CREATE INDEX idx_milestones_project_position ON project_milestones(project_id,position);
CREATE INDEX idx_chunks_document ON document_chunks(document_id,chunk_index);
CREATE INDEX idx_study_started ON study_sessions(started_at);
`, `
ALTER TABLE messages ADD COLUMN source TEXT NOT NULL DEFAULT 'local';
ALTER TABLE reminders ADD COLUMN notification_id TEXT;
ALTER TABLE reminders ADD COLUMN title TEXT;
`];

export function migrate() {
  db.execSync('PRAGMA foreign_keys = ON;');
  const v = db.getFirstSync<{ user_version: number }>('PRAGMA user_version')!.user_version;
  for (let i = v; i < MIGRATIONS.length; i++)
    db.withTransactionSync(() => { db.execSync(MIGRATIONS[i]); db.execSync(`PRAGMA user_version=${i + 1}`); });
}

export type Task = { id: string; title: string; priority: string; done: number; deadline: string | null; category: string; recurrence?: string };
export type Note = { id: string; title: string; body: string; category: string };
export type Cls = { id: string; subject: string; weekday: number; start_time: string; end_time: string };

export const addTask = (title: string, priority = 'medium', deadline: string | null = null, category = 'Personal') => {
  const id = uid(); x('INSERT INTO tasks(id,title,priority,deadline,category,created_at) VALUES(?,?,?,?,?,?)', id, title, priority, deadline, category, now()); return id;
};
export const updateTask = (id: string, title: string, priority: string, deadline: string | null, category: string) =>
  x('UPDATE tasks SET title=?,priority=?,deadline=?,category=? WHERE id=?', title, priority, deadline, category, id);
export const deleteTask = (id: string) => x('DELETE FROM tasks WHERE id=?', id);
export const addNote = (title: string, body = '', category = 'Personal') => {
  const id = uid(); x('INSERT INTO notes(id,title,body,category,created_at) VALUES(?,?,?,?,?)', id, title, body, category, now()); return id;
};
export const updateNote = (id: string, title: string, body: string, category: string) =>
  x('UPDATE notes SET title=?,body=?,category=? WHERE id=?', title, body, category, id);
export const deleteNote = (id: string) => x('DELETE FROM notes WHERE id=?', id);
export const searchNotes = (term: string) =>
  q<Note>('SELECT * FROM notes WHERE title LIKE ? OR body LIKE ? ORDER BY created_at DESC', `%${term}%`, `%${term}%`);

const pad = (t: string) => t.replace(/^(\d):/, '0$1:');
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
export function addClass(subject: string, weekday: number, start: string, end: string, room: string | null = null, teacher: string | null = null) {
  start = pad(start); end = pad(end);
  if (!HHMM.test(start) || !HHMM.test(end)) throw new Error('Use 24-hour HH:MM times.');
  if (end <= start) throw new Error('End time must be after start time.');
  x('INSERT INTO classes(id,subject,weekday,start_time,end_time,tz,room,teacher) VALUES(?,?,?,?,?,?,?,?)', uid(), subject, weekday, start, end,
    Intl.DateTimeFormat().resolvedOptions().timeZone, room, teacher);
}
export const deleteClass = (id: string) => x('DELETE FROM classes WHERE id=?', id);
export const todayClasses = () => q<Cls>('SELECT * FROM classes WHERE weekday=? ORDER BY start_time', new Date().getDay());
export const nextClass = () => {
  const d = new Date(); const t = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return todayClasses().find(c => c.start_time > t);
};
export const pendingCount = () => q<{ n: number }>('SELECT COUNT(*) n FROM tasks WHERE done=0')[0].n;

// Idempotent: replaying the same action id never creates a duplicate record (NFR-05).
export const logAction = (id: string, type: string, outcome: 'success' | 'failed') =>
  x('INSERT OR REPLACE INTO agent_actions(id,type,outcome,created_at) VALUES(?,?,?,?)', id, type, outcome, now());

/** Notes captured since local midnight (created_at is stored in UTC). */
export const notesToday = () => {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  return q<{ n: number }>('SELECT COUNT(*) n FROM notes WHERE created_at>=?', start.toISOString())[0]?.n ?? 0;
};
export type Memory = { id: string; content: string; created_at: string };
export const listMemories = () => q<Memory>('SELECT * FROM memories ORDER BY created_at DESC');
export const addMemory = (content: string) => x('INSERT INTO memories(id,content,created_at) VALUES(?,?,?)', uid(), content.trim().slice(0, 300), now());
export const deleteMemory = (id: string) => x('DELETE FROM memories WHERE id=?', id);
export const setName = (name: string) => x('UPDATE profile SET name=?', name);

export type Message = { id: string; role: 'user' | 'assistant'; text: string; source: 'local' | 'online' };
export const listMessages = () => q<Message>("SELECT id, role, text, source FROM messages WHERE conversation_id='main' ORDER BY created_at");
/** source 'local' marks exchanges answered on the device. Those are never sent to the server. */
export const addMessage = (m: Message) => x('INSERT INTO messages(id,conversation_id,role,text,source,created_at) VALUES(?,?,?,?,?,?)', m.id, 'main', m.role, m.text, m.source, now());
export const clearMessages = () => x("DELETE FROM messages WHERE conversation_id='main'");
