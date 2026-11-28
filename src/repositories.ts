import { q, x, uid, now, addClass, deleteClass } from './db';

export type Project = { id: string; name: string; description: string; status: 'active' | 'paused' | 'completed' | 'archived'; created_at: string; updated_at: string };
export type Milestone = { id: string; project_id: string; title: string; due_at: string | null; done: number; position: number; created_at: string };

export const projectsRepository = {
  list: () => q<Project>('SELECT * FROM projects ORDER BY updated_at DESC'),
  create(name: string, description = '') {
    const id = uid(); const timestamp = now();
    x('INSERT INTO projects(id,name,description,status,created_at,updated_at) VALUES(?,?,?,\'active\',?,?)', id, name.trim(), description.trim(), timestamp, timestamp);
    return id;
  },
  setStatus: (id: string, status: Project['status']) => x('UPDATE projects SET status=?,updated_at=? WHERE id=?', status, now(), id),
  remove: (id: string) => x('DELETE FROM projects WHERE id=?', id),
  milestones: (projectId: string) => q<Milestone>('SELECT * FROM project_milestones WHERE project_id=? ORDER BY position,created_at', projectId),
  addMilestone(projectId: string, title: string) {
    const id = uid();
    x('INSERT INTO project_milestones(id,project_id,title,created_at) VALUES(?,?,?,?)', id, projectId, title.trim(), now());
    return id;
  },
  setMilestoneDone: (id: string, done: boolean) => x('UPDATE project_milestones SET done=? WHERE id=?', done ? 1 : 0, id),
  removeMilestone: (id: string) => x('DELETE FROM project_milestones WHERE id=?', id),
};

export type ScheduledClass = { id: string; subject: string; weekday: number; start_time: string; end_time: string; room: string | null; teacher: string | null };
export type Attendance = { id: string; class_id: string | null; subject: string; class_date: string; status: 'present' | 'absent' | 'excused'; note: string | null };

export const scheduleRepository = {
  list: () => q<ScheduledClass>('SELECT * FROM classes ORDER BY weekday,start_time'),
  add: (subject: string, weekday: number, start: string, end: string, room: string, teacher: string) => addClass(subject, weekday, start, end, room || null, teacher || null),
  remove: (id: string) => deleteClass(id),
  attendanceForDate: (date: string) => q<Attendance>('SELECT * FROM attendance WHERE class_date=?', date),
  allAttendance: () => q<Attendance>('SELECT * FROM attendance'),
  markAttendance(classItem: ScheduledClass, date: string, status: Attendance['status']) {
    x(`INSERT INTO attendance(id,class_id,subject,class_date,status,note,created_at) VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(class_id,class_date) DO UPDATE SET status=excluded.status`, uid(), classItem.id, classItem.subject, date, status, null, now());
  },
};
