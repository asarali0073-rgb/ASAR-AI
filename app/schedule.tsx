import { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Screen, Card } from '../src/ui';
import { C } from '../src/theme';
import { Attendance, ScheduledClass, scheduleRepository } from '../src/repositories';

const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const marks: Attendance['status'][] = ['present', 'absent', 'excused'];
const field = { backgroundColor: C.bg, color: C.text, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: C.border, marginTop: 8 } as const;
const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };

export default function Schedule() {
  const [classes, setClasses] = useState<ScheduledClass[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [date, setDate] = useState(localDate());
  const [subject, setSubject] = useState('');
  const [weekday, setWeekday] = useState(new Date().getDay());
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('10:00');
  const [room, setRoom] = useState('');
  const [teacher, setTeacher] = useState('');

  const load = useCallback(() => { setClasses(scheduleRepository.list()); setAttendance(scheduleRepository.allAttendance()); }, []);
  useFocusEffect(load);
  const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(`${date}T12:00:00`));
  const day = dateOk ? new Date(`${date}T12:00:00`).getDay() : -1;
  const todaysClasses = classes.filter(item => item.weekday === day);
  const todayAttendance = dateOk ? scheduleRepository.attendanceForDate(date) : [];
  const validAttendance = attendance.filter(item => item.status === 'present' || item.status === 'absent');
  const presentCount = validAttendance.filter(item => item.status === 'present').length;
  const ratio = validAttendance.length ? Math.round(presentCount / validAttendance.length * 100) : null;

  const create = () => {
    if (!subject.trim()) return;
    try { scheduleRepository.add(subject, weekday, start, end, room, teacher); setSubject(''); setRoom(''); setTeacher(''); load(); }
    catch (error: any) { if (Platform.OS === 'web') window.alert(error.message); else Alert.alert('Could not add class', error.message); }
  };
  const mark = (item: ScheduledClass, status: Attendance['status']) => { scheduleRepository.markAttendance(item, date, status); setAttendance(scheduleRepository.allAttendance()); };
  const remove = (item: ScheduledClass) => {
    const confirm = () => { scheduleRepository.remove(item.id); load(); };
    if (Platform.OS === 'web') { if (window.confirm(`Delete ${item.subject} from the weekly schedule? Past attendance will be retained.`)) confirm(); return; }
    Alert.alert('Delete class?', `${item.subject} will be removed from the weekly schedule.`, [
      { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: confirm },
    ]);
  };

  return (
    <Screen title="Schedule & attendance">
      <Card gold>
        <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>Add weekly class</Text>
        <TextInput value={subject} onChangeText={setSubject} placeholder="Subject" placeholderTextColor={C.muted} style={field} />
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 9, flexWrap: 'wrap' }}>
          {days.map((label, index) => <Pressable key={label} onPress={() => setWeekday(index)} style={{ paddingVertical: 7, paddingHorizontal: 10, borderRadius: 16, borderWidth: 1, borderColor: weekday === index ? C.gold : C.border }}>
            <Text style={{ color: weekday === index ? C.goldSoft : C.muted }}>{label.slice(0,3)}</Text>
          </Pressable>)}
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput value={start} onChangeText={setStart} placeholder="Start · HH:MM" placeholderTextColor={C.muted} style={[field,{flex:1}]} />
          <TextInput value={end} onChangeText={setEnd} placeholder="End · HH:MM" placeholderTextColor={C.muted} style={[field,{flex:1}]} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput value={room} onChangeText={setRoom} placeholder="Room (optional)" placeholderTextColor={C.muted} style={[field,{flex:1}]} />
          <TextInput value={teacher} onChangeText={setTeacher} placeholder="Teacher (optional)" placeholderTextColor={C.muted} style={[field,{flex:1}]} />
        </View>
        <Pressable onPress={create} style={{ backgroundColor: C.gold, borderRadius: 12, padding: 12, marginTop: 10, alignItems: 'center' }}>
          <Text style={{ color: C.bg, fontWeight: '700' }}>Add to timetable</Text>
        </Pressable>
      </Card>

      <Card>
        <Text style={{ color: C.text, fontSize: 16, fontWeight: '700' }}>Take attendance</Text>
        <TextInput value={date} onChangeText={setDate} placeholder="Date · YYYY-MM-DD" placeholderTextColor={C.muted} style={field} />
        {dateOk && <Text style={{ color: C.goldSoft, marginTop: 8 }}>{days[day]} · {ratio === null ? 'No attendance recorded yet' : `${ratio}% attendance (${presentCount}/${validAttendance.length})`}</Text>}
        {!dateOk && <Text style={{ color: C.danger, marginTop: 8 }}>Enter a date as YYYY-MM-DD.</Text>}
        {todaysClasses.length === 0 && dateOk && <Text style={{ color: C.muted, marginTop: 10 }}>No classes on {days[day]}.</Text>}
        {todaysClasses.map(item => {
          const current = todayAttendance.find(row => row.class_id === item.id)?.status;
          return <View key={item.id} style={{ borderTopWidth: 1, borderTopColor: C.border, marginTop: 12, paddingTop: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.text, fontWeight: '600' }}>{item.subject} · {item.start_time}–{item.end_time}</Text>
                <Text style={{ color: C.muted, marginTop: 3 }}>{[item.room, item.teacher].filter(Boolean).join(' · ') || 'Room and teacher not set'}</Text>
              </View>
              <Pressable onPress={() => remove(item)} accessibilityLabel="Delete class"><Text style={{ color: C.danger }}>Delete</Text></Pressable>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 9 }}>
              {marks.map(status => <Pressable key={status} onPress={() => mark(item, status)} style={{ borderRadius: 16, borderWidth: 1, borderColor: current === status ? C.gold : C.border, paddingVertical: 7, paddingHorizontal: 12 }}>
                <Text style={{ color: current === status ? C.goldSoft : C.muted, textTransform: 'capitalize' }}>{status}</Text>
              </Pressable>)}
            </View>
          </View>;
        })}
      </Card>
    </Screen>
  );
}
