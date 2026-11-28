import { addTask, addNote, addClass, nextClass, todayClasses, pendingCount, logAction, uid, now, x, q } from './db';
import { remindAt } from './reminders';

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** Offline command rules (FR-07). Returns a reply, or null when no local rule matches. */
export async function runCommand(text: string): Promise<string | null> {
  const t = text.trim(); let m: RegExpMatchArray | null;
  try {
    if ((m = t.match(/^(?:add|create) task (.+?)(?: (high|medium|low))?$/i))) {
      addTask(m[1], (m[2] ?? 'medium').toLowerCase()); logAction(uid(), 'add_task', 'success');
      return `Task saved: ${m[1]}`;
    }
    if ((m = t.match(/^(?:save|add) note[: ]+(.+)$/i))) { addNote(m[1].slice(0, 60), m[1]); return 'Note saved.'; }
    if ((m = t.match(/^add class (.+?) (sun|mon|tue|wed|thu|fri|sat) (\d{1,2}:\d{2})-(\d{1,2}:\d{2})$/i))) {
      addClass(m[1], DAYS.indexOf(m[2].toLowerCase()), m[3], m[4]); return `Class saved: ${m[1]} on ${m[2]}.`;
    }
    if ((m = t.match(/^remind me in (\d+) (minute|hour)s? to (.+)$/i))) {
      const ms = Number(m[1]) * (m[2].toLowerCase() === 'hour' ? 3600000 : 60000);
      const id = addTask(m[3], 'high');
      const err = await remindAt(m[3], new Date(Date.now() + ms), id);
      return err ? `Task saved, but no reminder: ${err}` : `Reminder set for ${m[1]} ${m[2]}(s) from now.`;
    }
    if ((m = t.match(/^(?:remember|remember that|note that)[: ]+(.+)$/i))) {
      x('INSERT INTO memories(id,content,created_at) VALUES(?,?,?)', uid(), m[1].slice(0, 300), now());
      return `Remembered: ${m[1].slice(0, 300)}`;
    }
    if (/^(what do you remember|show (my )?memories|list memories)\??$/i.test(t)) {
      const rows = q<{ content: string }>('SELECT content FROM memories ORDER BY created_at DESC LIMIT 20');
      return rows.length ? rows.map(r => `• ${r.content}`).join('\n') : 'Nothing saved to memory yet. Try: "remember that my exam is on Friday".';
    }
    if (/^(what'?s |what is |when is |show me )?(my |the )?next class\??$/i.test(t)) { const c = nextClass(); return c ? `${c.subject}, ${c.start_time}–${c.end_time} today.` : 'No more classes today.'; }
    if (/^(show |what'?s |what is |list )?(my )?(today'?s?|todays) (classes|schedule)\??$/i.test(t)) {
      const l = todayClasses(); return l.length ? l.map(c => `${c.start_time} ${c.subject}`).join('\n') : 'No classes today.';
    }
    if (/^(how many |show |list )?(my )?pending tasks\??$/i.test(t)) return `You have ${pendingCount()} pending task(s).`;
  } catch (e: any) { return `Could not do that: ${e.message}`; }
  return null;
}
