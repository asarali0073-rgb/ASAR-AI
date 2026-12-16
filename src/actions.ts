import { addTask, addNote, addClass, logAction, q } from './db';
import { remindAt } from './reminders';
import { formatDue } from './dates';

export type Proposal = {
  id: string; type: 'add_task' | 'add_note' | 'add_class' | 'add_reminder'; title: string;
  priority?: string; deadline?: string; body?: string; weekday?: number; start?: string; end?: string; when?: string;
};
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HHMM = /^([01]?\d|2[0-3]):[0-5]\d$/;

/** The app validates every proposal itself; the backend is not trusted (FR-09). */
export function isValidProposal(p: any): p is Proposal {
  if (!p || typeof p.id !== 'string' || typeof p.title !== 'string' || !p.title || p.title.length > 200) return false;
  switch (p.type) {
    case 'add_task': return p.deadline == null || (typeof p.deadline === 'string' && !Number.isNaN(Date.parse(p.deadline)));
    case 'add_note': return p.body == null || typeof p.body === 'string';
    case 'add_class': return Number.isInteger(p.weekday) && p.weekday >= 0 && p.weekday <= 6 && HHMM.test(p.start) && HHMM.test(p.end);
    case 'add_reminder': return typeof p.when === 'string' && Date.parse(p.when) > Date.now();
    default: return false;
  }
}

export const describe = (p: Proposal) => {
  switch (p.type) {
    case 'add_task': return `Task: ${p.title}${p.priority ? ` (${p.priority})` : ''}${p.deadline ? `, due ${formatDue(p.deadline)}` : ''}`;
    case 'add_note': return `Note: ${p.title}`;
    case 'add_class': return `Class: ${p.title}, ${DAYS[p.weekday!]} ${p.start}–${p.end}`;
    case 'add_reminder': return `Reminder: ${p.title}, ${new Date(p.when!).toLocaleString()}`;
  }
};

/** Runs a confirmed proposal. Resolves only after the real operation succeeded; replaying the same id does nothing (NFR-05). */
export async function execProposal(p: Proposal): Promise<string> {
  if (q('SELECT 1 FROM agent_actions WHERE id=? AND outcome=?', p.id, 'success').length) return 'That was already saved.';
  try {
    if (p.type === 'add_task') addTask(p.title, p.priority ?? 'medium', p.deadline ?? null);
    else if (p.type === 'add_note') addNote(p.title, p.body ?? '');
    else if (p.type === 'add_class') addClass(p.title, p.weekday!, p.start!, p.end!);
    else { const err = await remindAt(p.title, new Date(p.when!), p.id, 'reminder'); if (err) throw new Error(err); }
    logAction(p.id, p.type, 'success');
    return `Saved. ${describe(p)}`;
  } catch (e) { logAction(p.id, p.type, 'failed'); throw e; }
}
