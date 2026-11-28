import { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card } from '../../src/ui';
import { C } from '../../src/theme';
import { q, x, addTask, updateTask, deleteTask, Task } from '../../src/db';
import { notificationAgent } from '../../src/notificationAgent';

const priorities = ['low', 'medium', 'high'];
const categories = ['Personal', 'Study', 'Work'];
const field = { backgroundColor: C.card, color: C.text, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: C.border } as const;

export default function Tasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Personal');
  const [priority, setPriority] = useState('medium');
  const [deadline, setDeadline] = useState('');
  const [editing, setEditing] = useState<Task | null>(null);
  const load = useCallback(() => setTasks(q<Task>('SELECT * FROM tasks ORDER BY done, created_at DESC')), []);
  useFocusEffect(load);

  const reset = () => { setEditing(null); setTitle(''); setCategory('Personal'); setPriority('medium'); setDeadline(''); };
  const save = () => {
    const clean = title.trim();
    if (!clean) return;
    const date = deadline.trim();
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      if (Platform.OS === 'web') window.alert('Enter the due date as YYYY-MM-DD.');
      else Alert.alert('Invalid date', 'Enter the due date as YYYY-MM-DD.');
      return;
    }
    const due = date ? `${date}T23:59:59` : null;
    if (editing) updateTask(editing.id, clean, priority, due, category);
    else addTask(clean, priority, due, category);
    reset(); load();
  };
  const edit = (task: Task) => {
    setEditing(task); setTitle(task.title); setPriority(task.priority || 'medium');
    setCategory(task.category || 'Personal'); setDeadline(task.deadline?.slice(0, 10) || '');
  };
  const remove = (task: Task) => {
    const confirm = async () => {
      try { await notificationAgent.cancelFor(task.id); }
      catch (error:any) { Alert.alert('Could not cancel reminder', error?.message ?? 'Try again.'); return; }
      deleteTask(task.id); if (editing?.id === task.id) reset(); load();
    };
    if (Platform.OS === 'web') { if (window.confirm(`Delete “${task.title}”?`)) confirm(); return; }
    Alert.alert('Delete task?', task.title, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: confirm },
    ]);
  };
  const toggle = async (task: Task) => {
    if (!task.done) {
      try { await notificationAgent.cancelFor(task.id); }
      catch (error:any) { Alert.alert('Could not cancel reminder', error?.message ?? 'Try again.'); return; }
    }
    x('UPDATE tasks SET done=? WHERE id=?', task.done ? 0 : 1, task.id);
    load();
  };

  return (
    <Screen title="Tasks">
      <Card gold>
        <Text style={{ color: C.text, fontSize: 17, fontWeight: '700', marginBottom: 10 }}>{editing ? 'Edit task' : 'Create a task'}</Text>
        <TextInput value={title} onChangeText={setTitle} onSubmitEditing={save} placeholder="What needs to get done?" placeholderTextColor={C.muted} style={field} />
        <TextInput value={deadline} onChangeText={setDeadline} placeholder="Due date · YYYY-MM-DD (optional)" placeholderTextColor={C.muted} style={field} />
        <Text style={{ color: C.muted, marginTop: 6 }}>Priority</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {priorities.map(value => <Pressable key={value} onPress={() => setPriority(value)} style={{ borderRadius: 18, borderWidth: 1, borderColor: priority === value ? C.gold : C.border, paddingVertical: 7, paddingHorizontal: 12 }}>
            <Text style={{ color: priority === value ? C.goldSoft : C.muted, textTransform: 'capitalize' }}>{value}</Text>
          </Pressable>)}
        </View>
        <Text style={{ color: C.muted, marginTop: 6 }}>Category</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {categories.map(value => <Pressable key={value} onPress={() => setCategory(value)} style={{ borderRadius: 18, borderWidth: 1, borderColor: category === value ? C.gold : C.border, paddingVertical: 7, paddingHorizontal: 12 }}>
            <Text style={{ color: category === value ? C.goldSoft : C.muted }}>{value}</Text>
          </Pressable>)}
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
          <Pressable onPress={save} style={{ backgroundColor: C.gold, borderRadius: 12, padding: 12, flex: 1, alignItems: 'center' }}>
            <Text style={{ color: C.bg, fontWeight: '700' }}>{editing ? 'Save changes' : 'Add task'}</Text>
          </Pressable>
          {editing && <Pressable onPress={reset} style={{ borderColor: C.border, borderWidth: 1, borderRadius: 12, padding: 12 }}><Text style={{ color: C.muted }}>Cancel</Text></Pressable>}
        </View>
      </Card>
      {tasks.length === 0 && <Text style={{ color: C.muted }}>No tasks yet. Add one above.</Text>}
      {tasks.map(task => (
        <Card key={task.id}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Pressable onPress={() => toggle(task)} accessibilityLabel={`${task.title}, ${task.done ? 'done' : 'not done'}`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
              <Ionicons name={task.done ? 'checkmark-circle' : 'ellipse-outline'} color={task.done ? C.ok : C.gold} size={20} />
              <Text style={{ color: task.done ? C.muted : C.text, fontSize: 16, flex: 1, textDecorationLine: task.done ? 'line-through' : 'none' }}>{task.title}</Text>
            </Pressable>
            <Pressable onPress={() => edit(task)} accessibilityLabel="Edit task" style={{ padding: 7 }}><Ionicons name="create-outline" color={C.goldSoft} size={20} /></Pressable>
            <Pressable onPress={() => remove(task)} accessibilityLabel="Delete task" style={{ padding: 7 }}><Ionicons name="trash-outline" color={C.muted} size={19} /></Pressable>
          </View>
          <Text style={{ color: task.priority === 'high' ? C.danger : C.muted, marginTop: 8, marginLeft: 29, textTransform: 'capitalize' }}>
            {task.category || 'Personal'} · {task.priority || 'medium'} priority{task.deadline ? ` · due ${task.deadline.slice(0, 10)}` : ''}
          </Text>
        </Card>
      ))}
    </Screen>
  );
}
