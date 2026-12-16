import { useCallback, useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Check, Empty, Row, Section, T } from '../../src/ui';
import { C } from '../../src/theme';
import { Dial } from '../../src/Dial';
import { useWide } from '../../src/motion';
import { q, x, todayClasses, notesToday, Cls, Task } from '../../src/db';
import { cancelReminders } from '../../src/reminders';
import { dateKey, formatDue, isOverdue } from '../../src/dates';

const clock = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const read = () => ({
  name: q<{ name: string }>('SELECT name FROM profile LIMIT 1')[0]?.name ?? '', classes: todayClasses(), notes: notesToday(), time: clock(),
  tasks: q<Task>('SELECT * FROM tasks WHERE done=0 ORDER BY created_at DESC'),
});

export default function Today() {
  const [d, setD] = useState({ name: '', classes: [] as Cls[], notes: 0, time: '', tasks: [] as Task[] });
  const [checked, setChecked] = useState<string[]>([]);
  const router = useRouter(); const wide = useWide(1060); const { width } = useWindowDimensions();
  useFocusEffect(useCallback(() => {
    setChecked([]); setD(read()); const timer = setInterval(() => setD(read()), 30000); return () => clearInterval(timer);
  }, []));

  const current = d.classes.find(c => c.start_time <= d.time && d.time < c.end_time);
  const next = d.classes.find(c => c.start_time > d.time);
  // Blank until this device's data has been read, so the page never claims an empty day.
  const ready = !!d.time;
  const headline = !ready ? ' ' : current ? `${current.subject} until ${current.end_time}` : next ? `${next.subject} starts at ${next.start_time}`
    : d.classes.length ? 'Classes are done for today' : 'No classes today';
  const soon = d.tasks.slice().sort((a, b) => (a.deadline ?? '9').localeCompare(b.deadline ?? '9')).slice(0, 4);
  const dueToday = d.tasks.filter(t => t.deadline && t.deadline.slice(0, 10) <= dateKey(new Date())).length;
  const summary = !ready ? ' ' : [d.tasks.length ? `${d.tasks.length} open ${d.tasks.length === 1 ? 'task' : 'tasks'}${dueToday ? `, ${dueToday} due by tonight` : ''}` : 'No open tasks',
    d.notes ? `${d.notes} ${d.notes === 1 ? 'note' : 'notes'} captured today` : ''].filter(Boolean).join('. ') + '.';
  const hour = Number(d.time.slice(0, 2)); const hello = !d.time ? '' : `Good ${hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}${d.name ? `, ${d.name}` : ''}`;
  const finish = (task: Task) => {
    setChecked(c => [...c, task.id]); x('UPDATE tasks SET done=? WHERE id=?', 1, task.id); cancelReminders(task.id).catch(() => {});
    setTimeout(() => setD(read()), 650);
  };

  const dial = <Dial size={wide ? Math.min(520, width - 216 - 560) : Math.min(340, Math.max(240, width - 48))} classes={d.classes} />;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ flexDirection: wide ? 'row' : 'column', width: '100%', maxWidth: wide ? 1160 : 620, alignSelf: 'center', padding: 20, paddingTop: wide ? 44 : 20, paddingBottom: 40, gap: wide ? 48 : 0 }}>
        <View style={wide ? { flex: 1 } : undefined}>
          <T color={C.muted}>{hello}</T>
          <T v="hero">{headline}</T>
          <T color={C.muted} style={{ marginTop: 4 }}>{summary}</T>
          {!wide && <View style={{ marginTop: 18 }}>{dial}</View>}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 20, marginBottom: 14 }}>
            <Button title="Ask ASAR" icon="chatbubble" onPress={() => router.navigate('/chat')} style={wide ? undefined : { flex: 1 }} />
            <Button title="Add a task" icon="add" kind="quiet" onPress={() => router.navigate('/tasks')} style={wide ? undefined : { flex: 1 }} />
          </View>
          <Section title="Classes" action={<Button title="Timetable" kind="quiet" onPress={() => router.navigate('/schedule')} style={{ minHeight: 38 }} />}>
            {ready && d.classes.length === 0 && <Empty>Nothing on the timetable today. Classes you add appear here and light up on the dial.</Empty>}
            {d.classes.map((c, i) => { const past = c.end_time <= d.time; const on = c === current; return (
              <Row key={c.id} first={i === 0}>
                <T v="strong" color={past ? C.muted : C.goldSoft} style={{ width: 58 }}>{c.start_time}</T>
                <T color={past ? C.muted : C.text} style={{ flex: 1 }}>{c.subject}</T>
                <T v="small" color={on ? C.ok : C.muted}>{on ? 'now' : past ? 'finished' : `until ${c.end_time}`}</T>
              </Row>); })}
          </Section>
          <Section title="Next tasks" action={d.tasks.length > soon.length ? <Button title={`See all ${d.tasks.length}`} kind="quiet" onPress={() => router.navigate('/tasks')} style={{ minHeight: 38 }} /> : undefined}>
            {ready && soon.length === 0 && <Empty>You have no open tasks.</Empty>}
            {soon.map((t, i) => { const done = checked.includes(t.id); return (
              <Row key={t.id} first={i === 0}>
                <Check done={done} label={`Mark ${t.title} as done`} onPress={() => { if (!done) finish(t); }} />
                <T style={{ flex: 1, textDecorationLine: done ? 'line-through' : 'none' }} color={done ? C.muted : C.text}>{t.title}</T>
                {t.deadline && <T v="small" color={isOverdue(t.deadline) ? C.danger : C.muted}>{formatDue(t.deadline)}</T>}
              </Row>); })}
          </Section>
        </View>
        {wide && <View style={{ justifyContent: 'flex-start', paddingTop: 10 }}>{dial}</View>}
      </ScrollView>
    </SafeAreaView>
  );
}
