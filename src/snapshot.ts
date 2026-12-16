import * as SecureStore from './secureStore';
import { q, Message } from './db';

const p = (n: number) => String(n).padStart(2, '0');
export const localIso = (d: Date) =>
  `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;

/** The only context sent to the backend (Option A). Empty lists when the user turned sharing off. */
export async function buildSnapshot() {
  const sharing = (await SecureStore.getItemAsync('share_context')) === 'on';
  const base = { now: localIso(new Date()), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, sharing };
  if (!sharing) return { ...base, classes: [], tasks: [], memories: [] };
  return {
    ...base,
    // Lengths match the limits in backend/main.py. One long title must not make the server reject the request.
    classes: q<{ subject: string }>('SELECT subject, weekday, start_time AS "start", end_time AS "end" FROM classes ORDER BY weekday, start_time LIMIT 60').map(c => ({ ...c, subject: c.subject.slice(0, 100) })),
    tasks: q<{ title: string; priority: string | null; deadline: string | null }>('SELECT title, priority, deadline FROM tasks WHERE done=0 ORDER BY created_at DESC LIMIT 50')
      .map(t => ({ title: t.title.slice(0, 200), priority: (t.priority || 'medium').slice(0, 10), deadline: t.deadline?.slice(0, 40) ?? null })),
    memories: q<{ content: string }>('SELECT content FROM memories ORDER BY created_at DESC LIMIT 30').map(m => m.content.slice(0, 300)),
  };
}

/** Recent turns the assistant already took part in. Exchanges answered on the device stay on the device. */
export const buildHistory = (messages: Message[]) =>
  messages.filter(m => m.source === 'online' && m.text.trim()).slice(-12).map(m => ({ role: m.role, text: m.text.slice(0, 4000) }));
