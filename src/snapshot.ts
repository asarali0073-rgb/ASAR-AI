import * as SecureStore from './secureStore';
import { q } from './db';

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
    classes: q('SELECT subject, weekday, start_time AS "start", end_time AS "end" FROM classes ORDER BY weekday, start_time LIMIT 60'),
    tasks: q('SELECT title, priority, deadline FROM tasks WHERE done=0 ORDER BY created_at DESC LIMIT 50'),
    memories: q<{ content: string }>('SELECT content FROM memories ORDER BY created_at DESC LIMIT 30').map(m => m.content),
  };
}
