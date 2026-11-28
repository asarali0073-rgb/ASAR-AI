import * as Crypto from 'expo-crypto';
import { taskTotals } from './taskStats';

type Row = Record<string, any>;
type State = Record<string, Row[]>;
const KEY = 'asar.db.v1';
const fresh = (): State => ({ profile: [{ id: 'me', name: 'Asar', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, email:'',phone:'',birthdate:'',gender:'',location:'',university:'',department:'',degree:'',semester:'',student_id:'',photo_uri:'' }], preferences: [], subjects: [], classes: [], attendance: [], tasks: [], notes: [], memories: [], projects: [], project_milestones: [], documents: [], document_chunks: [], embeddings: [], study_sessions: [], conversations: [{ id: 'main', created_at: new Date().toISOString() }], messages: [], reminders: [], agent_actions: [] });
const read = (): State => {
  if (typeof localStorage === 'undefined') return fresh();
  try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return fresh(); }
};
let state = read();
const save = () => { if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, JSON.stringify(state)); };
export const db = { getAllSync: <T,>(sql: string, p: any[] = []) => query<T>(sql, p), runSync: (sql: string, p: any[] = []) => mutate(sql, p) };
export const uid = () => Crypto.randomUUID();
export const now = () => new Date().toISOString();
export const q = <T,>(sql: string, ...p: any[]) => db.getAllSync<T>(sql, p);
export const x = (sql: string, ...p: any[]) => db.runSync(sql, p);
export function migrate() { state = read(); save(); }

function query<T>(sql: string, p: any[]): T[] {
  const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();
  let rows: Row[] = [];
  if (s.includes('count(*)') && s.includes('sum(done)') && s.includes('from tasks'))
    rows = [taskTotals(state.tasks)];
  else if (s.includes('count(*)') && s.includes("date('now')")) rows = [{ n: state.notes.filter(r => r.created_at?.slice(0,10) === new Date().toISOString().slice(0,10)).length }];
  else if (s.includes('count(*)') && s.includes('from tasks') && s.includes('done=0')) rows = [{ n: state.tasks.filter(r => !r.done).length }];
  else if (s.includes('count(*)')) { const table = s.match(/from (\w+)/)?.[1] || ''; rows = [{ n: (state[table] || []).length }]; }
  else if (s.includes('from profile')) rows = state.profile.slice(0, 1);
  else if (s.includes('from agent_actions where')) rows = state.agent_actions.filter(r => r.id === p[0] && r.outcome === p[1]).map(() => ({ 1: 1 }));
  else if (s.includes('from messages')) rows = state.messages.filter(r => r.conversation_id === 'main').sort((a,b) => a.created_at.localeCompare(b.created_at));
  else if (s.includes('from project_milestones')) rows = state.project_milestones.filter(r => r.project_id === p[0]).sort((a,b) => a.position - b.position || a.created_at.localeCompare(b.created_at));
  else if (s.includes('from projects')) rows = state.projects.slice().sort((a,b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
  else if (s.includes('from attendance') && s.includes('where class_date=?')) rows = state.attendance.filter(r => r.class_date === p[0]);
  else if (s.includes('from attendance')) rows = state.attendance.slice();
  else if (s.includes('from notes where')) { const term = String(p[0] || '').replaceAll('%','').toLowerCase(); rows = state.notes.filter(r => `${r.title} ${r.body || ''}`.toLowerCase().includes(term)).sort((a,b) => b.created_at.localeCompare(a.created_at)); }
  else if (s.includes('from tasks')) rows = state.tasks.filter(r => s.includes('where done=0') ? !r.done : true)
    .sort((a,b) => (a.done || 0) - (b.done || 0) || (b.created_at || '').localeCompare(a.created_at || ''));
  else if (s.includes('from classes')) rows = state.classes.filter(r => s.includes('weekday=?') ? r.weekday === p[0] : true).sort((a,b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time));
  else if (s.includes('from tasks')) rows = state.tasks.filter(r => s.includes('done=0') ? r.done === 0 : true).sort((a,b) => (a.done || 0) - (b.done || 0) || b.created_at.localeCompare(a.created_at));
  else if (s.includes('from memories')) rows = state.memories.slice().sort((a,b) => b.created_at.localeCompare(a.created_at));
  else if (s.includes('from reminders')) rows = state.reminders.slice();
  if (s.includes('select subject, weekday')) rows = rows.map(({subject,weekday,start_time,end_time}) => ({ subject, weekday, start: start_time, end: end_time }));
  if (s.includes('select id, role, text')) rows = rows.map(({id,role,text}) => ({id,role,text}));
  if (s.includes('limit ')) rows = rows.slice(0, Number(s.match(/limit (\d+)/)?.[1]));
  return rows as T[];
}
function mutate(sql: string, p: any[]) {
  const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();
  const add = (table: string, keys: string[]) => state[table].push(Object.fromEntries(keys.map((k,i) => [k,p[i]])));
  if (s.startsWith('update profile set')) {
    Object.assign(state.profile[0], { name:p[0],email:p[1],phone:p[2],birthdate:p[3],gender:p[4],location:p[5],university:p[6],department:p[7],degree:p[8],semester:p[9],student_id:p[10],photo_uri:p[11] });
  }
  else if (s.startsWith('insert into tasks')) state.tasks.push({ id:p[0], title:p[1], priority:p[2], deadline:p[3], category:p[4], created_at:p[5], done:0, recurrence:'none' });
  else if (s.startsWith('insert into notes')) add('notes',['id','title','body','category','created_at']);
  else if (s.startsWith('insert into classes')) state.classes.push({ id:p[0],subject:p[1],weekday:p[2],start_time:p[3],end_time:p[4],tz:p[5],room:p[6],teacher:p[7] });
  else if (s.startsWith('insert into attendance')) {
    const old=state.attendance.find(r=>r.class_id===p[1] && r.class_date===p[3]);
    if(old) Object.assign(old,{status:p[4],note:p[5]});
    else state.attendance.push({id:p[0],class_id:p[1],subject:p[2],class_date:p[3],status:p[4],note:p[5],created_at:p[6]});
  }
  else if (s.startsWith('insert into messages')) add('messages',['id','conversation_id','role','text','created_at']);
  else if (s.startsWith('insert into projects')) state.projects.push({ id:p[0], name:p[1], description:p[2], status:'active', created_at:p[3], updated_at:p[4] });
  else if (s.startsWith('insert into project_milestones')) state.project_milestones.push({ id:p[0], project_id:p[1], title:p[2], created_at:p[3], due_at:null, done:0, position:0 });
  else if (s.startsWith('insert into reminders')) add('reminders',['id','ref_type','ref_id','fire_at']);
  else if (s.startsWith('insert or replace into agent_actions')) { state.agent_actions = state.agent_actions.filter(r => r.id !== p[0]); add('agent_actions',['id','type','outcome','created_at']); }
  else if (s.startsWith('update tasks set done')) { const r=state.tasks.find(v=>v.id===p[1]); if(r) r.done=p[0]; }
  else if (s.startsWith('update tasks set title')) { const r=state.tasks.find(v=>v.id===p[4]); if(r) Object.assign(r,{title:p[0],priority:p[1],deadline:p[2],category:p[3]}); }
  else if (s.startsWith('update notes')) { const r=state.notes.find(v=>v.id===p[3]); if(r) Object.assign(r,{title:p[0],body:p[1],category:p[2]}); }
  else if (s.startsWith('update projects')) { const r=state.projects.find(v=>v.id===p[2]); if(r) Object.assign(r,{status:p[0],updated_at:p[1]}); }
  else if (s.startsWith('update project_milestones')) { const r=state.project_milestones.find(v=>v.id===p[1]); if(r) r.done=p[0]; }
  else if (s.startsWith('delete from tasks')) state.tasks = state.tasks.filter(r => r.id !== p[0]);
  else if (s.startsWith('delete from notes')) state.notes = state.notes.filter(r => r.id !== p[0]);
  else if (s.startsWith('delete from reminders')) state.reminders = s.includes('where id=?') ? state.reminders.filter(r => r.id !== p[0]) : [];
  else if (s.startsWith('delete from projects')) { state.projects = state.projects.filter(r => r.id !== p[0]); state.project_milestones = state.project_milestones.filter(r => r.project_id !== p[0]); }
  else if (s.startsWith('delete from project_milestones')) state.project_milestones = state.project_milestones.filter(r => r.id !== p[0]);
  else if (s.startsWith('delete from classes')) state.classes = state.classes.filter(r => r.id !== p[0]);
  save();
}

export type Task = { id: string; title: string; priority: string; done: number; deadline: string | null; category: string; recurrence?: string };
export type Note = { id: string; title: string; body: string; category: string };
export type Cls = { id: string; subject: string; weekday: number; start_time: string; end_time: string };
export const addTask = (title: string, priority = 'medium', deadline: string | null = null, category = 'Personal') => { const id=uid(); x('INSERT INTO tasks(id,title,priority,deadline,category,created_at) VALUES(?,?,?,?,?,?)',id,title,priority,deadline,category,now()); return id; };
export const updateTask = (id:string,title:string,priority:string,deadline:string|null,category:string) => x('UPDATE tasks SET title=?,priority=?,deadline=?,category=? WHERE id=?',title,priority,deadline,category,id);
export const deleteTask = (id:string) => x('DELETE FROM tasks WHERE id=?',id);
export const addNote = (title: string, body = '', category = 'Personal') => { const id=uid(); x('INSERT INTO notes(id,title,body,category,created_at) VALUES(?,?,?,?,?)',id,title,body,category,now()); return id; };
export const updateNote = (id:string,title:string,body:string,category:string) => x('UPDATE notes SET title=?,body=?,category=? WHERE id=?',title,body,category,id);
export const deleteNote = (id:string) => x('DELETE FROM notes WHERE id=?',id);
export const searchNotes = (term: string) => q<Note>('SELECT * FROM notes WHERE title LIKE ? OR body LIKE ? ORDER BY created_at DESC', `%${term}%`, `%${term}%`);
const pad=(t:string)=>t.replace(/^(\d):/,'0$1:');
export function addClass(subject:string,weekday:number,start:string,end:string,room:string|null=null,teacher:string|null=null) { start=pad(start); end=pad(end); if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(end)) throw new Error('Use 24-hour HH:MM times.'); if(end<=start) throw new Error('End time must be after start time.'); x('INSERT INTO classes(id,subject,weekday,start_time,end_time,tz,room,teacher) VALUES(?,?,?,?,?,?,?,?)',uid(),subject,weekday,start,end,Intl.DateTimeFormat().resolvedOptions().timeZone,room,teacher); }
export const deleteClass=(id:string)=>x('DELETE FROM classes WHERE id=?',id);
export const todayClasses=()=>q<Cls>('SELECT * FROM classes WHERE weekday=? ORDER BY start_time',new Date().getDay());
export const nextClass=()=>{ const d=new Date(); const t=`${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`; return todayClasses().find(c=>c.start_time>t); };
export const pendingCount=()=>q<{n:number}>('SELECT COUNT(*) n FROM tasks WHERE done=0')[0]?.n ?? 0;
export const logAction=(id:string,type:string,outcome:'success'|'failed')=>x('INSERT OR REPLACE INTO agent_actions(id,type,outcome,created_at) VALUES(?,?,?,?)',id,type,outcome,now());
