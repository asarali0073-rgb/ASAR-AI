import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Button, Chips, Empty, Field, IconButton, Panel, Screen, Section, T, Unfold } from '../../src/ui';
import { C } from '../../src/theme';
import { Attendance, ScheduledClass, scheduleRepository as repo } from '../../src/repositories';
import { confirmDelete, toast } from '../../src/feedback';
import { dateKey, dayLabel, isDate } from '../../src/dates';
import { useWide } from '../../src/motion';

const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dayChips = days.map((d, value) => ({ value, label: d.slice(0, 3) }));
const marks: { value: Attendance['status']; label: string }[] = [{ value: 'present', label: 'Present' }, { value: 'absent', label: 'Absent' }, { value: 'excused', label: 'Excused' }];
const shift = (date: string, n: number) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + n); return dateKey(d); };

export default function Schedule() {
  const [classes, setClasses] = useState<ScheduledClass[]>([]); const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [date, setDate] = useState(() => dateKey(new Date())); const [form, setForm] = useState({ subject: '', start: '09:00', end: '10:00', room: '', teacher: '' });
  const [weekday, setWeekday] = useState(() => new Date().getDay()); const wide = useWide();
  const set = (patch: Partial<typeof form>) => setForm(f => ({ ...f, ...patch }));
  const load = useCallback(() => { setClasses(repo.list()); setAttendance(repo.allAttendance()); }, []);
  useFocusEffect(load);
  const day = isDate(date) ? new Date(`${date}T12:00:00`).getDay() : -1; const today = classes.filter(c => c.weekday === day);
  const counted = attendance.filter(a => a.status !== 'excused'); const present = counted.filter(a => a.status === 'present').length;

  const create = () => {
    if (!form.subject.trim()) return toast('Enter the subject first.', 'error');
    try { repo.add(form.subject.trim(), weekday, form.start.trim(), form.end.trim(), form.room.trim(), form.teacher.trim()); set({ subject: '', room: '', teacher: '' }); load(); toast(`Added to ${days[weekday]}`); }
    catch (e: any) { toast(e.message, 'error'); }
  };
  const remove = (c: ScheduledClass) => confirmDelete('Delete this class?', `${c.subject} will leave the weekly timetable. Attendance you already marked is kept.`, () => { repo.remove(c.id); load(); toast('Class deleted'); });

  return (
    <Screen title="Schedule" back={!wide}>
      <Panel>
        <Field value={form.subject} onChangeText={subject => set({ subject })} maxLength={100} placeholder="Add a weekly class" />
        {!!form.subject && <Unfold style={{ gap: 12 }}>
          <Chips label="Day" options={dayChips} value={weekday} onChange={setWeekday} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Field value={form.start} onChangeText={start => set({ start })} maxLength={5} placeholder="Starts, 09:00" style={{ flex: 1, minWidth: 0 }} />
            <Field value={form.end} onChangeText={end => set({ end })} maxLength={5} placeholder="Ends, 10:00" style={{ flex: 1, minWidth: 0 }} />
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Field value={form.room} onChangeText={room => set({ room })} placeholder="Room (optional)" style={{ flex: 1, minWidth: 0 }} />
            <Field value={form.teacher} onChangeText={teacher => set({ teacher })} placeholder="Teacher (optional)" style={{ flex: 1, minWidth: 0 }} />
          </View>
          <Button title="Add class" onPress={create} />
        </Unfold>}
      </Panel>

      <Section title="Attendance">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <IconButton name="chevron-back" label="Previous day" onPress={() => isDate(date) && setDate(shift(date, -1))} color={C.text} />
          <Field value={date} onChangeText={setDate} maxLength={10} placeholder="Date, YYYY-MM-DD" style={{ width: 130, textAlign: 'center' }} />
          <IconButton name="chevron-forward" label="Next day" onPress={() => isDate(date) && setDate(shift(date, 1))} color={C.text} />
          <T color={day < 0 ? C.danger : C.muted} style={{ flex: 1, marginLeft: 6 }}>{day < 0 ? 'Use YYYY-MM-DD' : `${days[day]}${['today', 'tomorrow', 'yesterday'].includes(dayLabel(date)) ? `, ${dayLabel(date)}` : ''}`}</T>
        </View>
        {counted.length > 0 && <T color={C.muted} style={{ marginTop: 8 }}>You attended {present} of {counted.length} classes overall, {Math.round(present / counted.length * 100)}%.</T>}
        {day >= 0 && today.length === 0 && <Empty>No classes on {days[day]}.</Empty>}
        {today.map(c => <View key={c.id} style={{ borderTopWidth: 1, borderTopColor: C.border, marginTop: 14, paddingTop: 14, gap: 10 }}>
          <T v="strong">{c.subject}, {c.start_time} to {c.end_time}</T>
          <Chips label={`Attendance for ${c.subject}`} options={marks} value={attendance.find(a => a.class_id === c.id && a.class_date === date)?.status ?? null} onChange={status => { repo.markAttendance(c, date, status); setAttendance(repo.allAttendance()); }} />
        </View>)}
      </Section>

      <Section title="Weekly timetable">
        {classes.length === 0 && <Empty>Your timetable is empty. Add your first class above.</Empty>}
        {days.map((label, i) => { const items = classes.filter(c => c.weekday === i); return items.length ? (
          <View key={label} style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.border, paddingVertical: 10 }}>
            <T v="strong" color={i === new Date().getDay() ? C.goldSoft : C.muted} style={{ width: 52, paddingTop: 6 }}>{label.slice(0, 3)}</T>
            <View style={{ flex: 1 }}>{items.map(c => <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1, paddingVertical: 6 }}><T>{c.subject}</T><T v="small">{[`${c.start_time} to ${c.end_time}`, c.room, c.teacher].filter(Boolean).join(', ')}</T></View>
              <IconButton name="trash-outline" label={`Delete ${c.subject}`} onPress={() => remove(c)} />
            </View>)}</View>
          </View>) : null; })}
      </Section>
    </Screen>
  );
}
