import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Button, Check, Chips, Empty, Field, IconButton, Panel, Row, Screen, Section, T, Unfold } from '../../src/ui';
import { C } from '../../src/theme';
import { q, x, addTask, updateTask, deleteTask, Task } from '../../src/db';
import { cancelReminders } from '../../src/reminders';
import { confirmDelete, toast } from '../../src/feedback';
import { dateKey, daysFromNow, formatDue, isDate, isOverdue, isTime, splitDeadline, toDeadline } from '../../src/dates';

const priorities = [{ value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }];
const categories = ['Personal', 'Study', 'Work'].map(v => ({ value: v, label: v }));
const blank = { title: '', category: 'Personal', priority: 'medium', date: '', time: '' };

export default function Tasks() {
  const [tasks, setTasks] = useState<Task[]>([]); const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState<Task | null>(null); const [view, setView] = useState<'open' | 'done'>('open'); const [leaving, setLeaving] = useState<string[]>([]);
  const load = useCallback(() => { setTasks(q<Task>('SELECT * FROM tasks ORDER BY done, created_at DESC')); setLeaving([]); }, []);
  useFocusEffect(load);
  const set = (patch: Partial<typeof blank>) => setForm(f => ({ ...f, ...patch }));
  const reset = () => { setEditing(null); setForm(blank); };

  const save = () => {
    const title = form.title.trim(), date = form.date.trim(); let time = form.time.trim();
    if (!title) return toast('Give the task a name first.', 'error');
    if (date && !isDate(date)) return toast('That date doesn’t exist. Use YYYY-MM-DD, like 2026-12-31.', 'error');
    if (/^\d:/.test(time)) time = `0${time}`;
    if (time && !isTime(time)) return toast('Use a 24-hour time, like 15:30.', 'error');
    if (time && !date) return toast('Choose a date to go with that time.', 'error');
    const due = toDeadline(date, time);
    if (editing) updateTask(editing.id, title, form.priority, due, form.category); else addTask(title, form.priority, due, form.category);
    toast(editing ? 'Changes saved' : 'Task added'); reset(); setView('open'); load();
  };
  const edit = (t: Task) => { setEditing(t); setForm({ title: t.title, priority: t.priority || 'medium', category: t.category || 'Personal', ...splitDeadline(t.deadline) }); };
  const remove = (t: Task) => confirmDelete('Delete this task?', t.title, () => {
    deleteTask(t.id); cancelReminders(t.id).catch(() => {}); if (editing?.id === t.id) reset(); load(); toast('Task deleted');
  });
  const toggle = (t: Task) => {
    if (leaving.includes(t.id)) return;
    x('UPDATE tasks SET done=? WHERE id=?', t.done ? 0 : 1, t.id); if (!t.done) cancelReminders(t.id).catch(() => {});
    setLeaving(l => [...l, t.id]); setTimeout(load, 650); // long enough to see the check land
  };

  const today = dateKey(new Date()); const day = (t: Task) => splitDeadline(t.deadline).date;
  const shown = tasks.filter(t => (view === 'done') === !!t.done);
  const byDue = (a: Task, b: Task) => (a.deadline ?? '').localeCompare(b.deadline ?? '');
  const groups = (view === 'done' ? [{ title: 'Done', items: shown }] : [
    { title: 'Overdue', items: shown.filter(t => isOverdue(t.deadline)).sort(byDue) },
    { title: 'Today', items: shown.filter(t => !isOverdue(t.deadline) && day(t) === today).sort(byDue) },
    { title: 'Later', items: shown.filter(t => !isOverdue(t.deadline) && day(t) > today).sort(byDue) },
    { title: 'No date', items: shown.filter(t => !day(t)) },
  ]).filter(g => g.items.length);
  const quick = [{ value: '', label: 'No date' }, { value: today, label: 'Today' }, { value: daysFromNow(1), label: 'Tomorrow' }, { value: daysFromNow(7), label: 'In a week' }];

  return (
    <Screen title="Tasks">
      <Panel>
        <Field value={form.title} onChangeText={title => set({ title })} onSubmitEditing={save} maxLength={200} placeholder="What needs to get done?" />
        {(!!form.title || !!editing) && <Unfold style={{ gap: 12 }}>
          <Chips label="Due date" options={quick} value={quick.some(o => o.value === form.date) ? form.date : null} onChange={date => set({ date, ...(date ? {} : { time: '' }) })} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Field value={form.date} onChangeText={date => set({ date })} maxLength={10} placeholder="Date, YYYY-MM-DD" style={{ flex: 3, minWidth: 0 }} />
            <Field value={form.time} onChangeText={time => set({ time })} maxLength={5} placeholder="Time, 15:30" style={{ flex: 2, minWidth: 0 }} />
          </View>
          <T v="small">Priority</T><Chips label="Priority" options={priorities} value={form.priority} onChange={priority => set({ priority })} />
          <T v="small">Category</T><Chips label="Category" options={categories} value={form.category} onChange={category => set({ category })} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title={editing ? 'Save changes' : 'Add task'} onPress={save} style={{ flex: 1 }} /><Button title="Cancel" kind="quiet" onPress={reset} />
          </View>
        </Unfold>}
      </Panel>
      <Chips label="Show" options={[{ value: 'open' as const, label: `To do (${tasks.filter(t => !t.done).length})` }, { value: 'done' as const, label: `Done (${tasks.filter(t => t.done).length})` }]} value={view} onChange={setView} />
      {groups.length === 0 && <Empty>{view === 'done' ? 'Finished tasks collect here.' : 'Nothing to do. Type a task above to add one.'}</Empty>}
      {groups.map(g => (
        <Section key={g.title} title={g.title}>
          {g.items.map((t, i) => { const done = leaving.includes(t.id) ? !t.done : !!t.done; return (
            <Row key={t.id} first={i === 0}>
              <Check done={done} label={t.title} onPress={() => toggle(t)} />
              <View style={{ flex: 1 }}>
                <T color={done ? C.muted : C.text} style={{ textDecorationLine: done ? 'line-through' : 'none' }}>{t.title}</T>
                <T v="small" color={!done && isOverdue(t.deadline) ? C.danger : C.muted}>
                  {[t.deadline ? `Due ${formatDue(t.deadline)}` : '', t.category || 'Personal', t.priority === 'high' ? 'high priority' : ''].filter(Boolean).join(', ')}</T>
              </View>
              <IconButton name="create-outline" label={`Edit ${t.title}`} onPress={() => edit(t)} />
              <IconButton name="trash-outline" label={`Delete ${t.title}`} onPress={() => remove(t)} />
            </Row>); })}
        </Section>))}
    </Screen>
  );
}
