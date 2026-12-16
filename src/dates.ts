const pad = (n: number) => String(n).padStart(2, '0');
export const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const daysFromNow = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return dateKey(d); };

/** True only for real calendar dates: 2026-02-31 is rejected. */
export function isDate(s: string) {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) return false;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  return dateKey(d) === s;
}
export const isTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

/** A deadline without a chosen time is stored as 23:59:59. */
const END = '23:59:59';
export const toDeadline = (date: string, time: string) => (date ? `${date}T${time ? `${time}:00` : END}` : null);
export function splitDeadline(deadline: string | null): { date: string; time: string } {
  if (!deadline) return { date: '', time: '' };
  const d = new Date(deadline);
  if (Number.isNaN(d.getTime())) return { date: '', time: '' };
  const allDay = deadline.length <= 10 || deadline.includes(`T${END}`);
  return { date: deadline.length <= 10 ? deadline : dateKey(d), time: allDay ? '' : `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}
export function dayLabel(date: string) {
  if (date === daysFromNow(0)) return 'today';
  if (date === daysFromNow(1)) return 'tomorrow';
  if (date === daysFromNow(-1)) return 'yesterday';
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}
export function formatDue(deadline: string) {
  const { date, time } = splitDeadline(deadline);
  return date ? `${dayLabel(date)}${time ? ` at ${time}` : ''}` : '';
}
export function isOverdue(deadline: string | null) {
  if (!deadline) return false;
  const { date, time } = splitDeadline(deadline);
  return !!date && new Date(`${date}T${time || '23:59'}:59`).getTime() < Date.now();
}
