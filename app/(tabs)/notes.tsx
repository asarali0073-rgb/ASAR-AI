import { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Screen, Card } from '../../src/ui';
import { C } from '../../src/theme';
import { searchNotes, addNote, updateNote, deleteNote, Note } from '../../src/db';

const categories = ['Personal', 'Study', 'Work'];
const field = { backgroundColor: C.card, color: C.text, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: C.border } as const;

export default function Notes() {
  const [term, setTerm] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('Personal');
  const [editing, setEditing] = useState<Note | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const load = useCallback(() => setNotes(searchNotes(term)), [term]);
  useFocusEffect(load);

  const reset = () => { setEditing(null); setTitle(''); setBody(''); setCategory('Personal'); };
  const save = () => {
    const text = body.trim();
    const heading = title.trim() || text.slice(0, 60);
    if (!text || !heading) return;
    if (editing) updateNote(editing.id, heading, text, category);
    else addNote(heading, text, category);
    reset(); load();
  };
  const edit = (note: Note) => { setEditing(note); setTitle(note.title); setBody(note.body || ''); setCategory(note.category || 'Personal'); };
  const remove = (note: Note) => {
    const confirm = () => { deleteNote(note.id); if (editing?.id === note.id) reset(); load(); };
    if (Platform.OS === 'web') { if (window.confirm(`Delete note “${note.title}”?`)) confirm(); return; }
    Alert.alert('Delete note?', note.title, [
      { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: confirm },
    ]);
  };

  return (
    <Screen title="Notes">
      <TextInput value={term} onChangeText={setTerm} placeholder="Search notes" placeholderTextColor={C.muted} style={field} />
      <Card gold>
        <Text style={{ color: C.text, fontSize: 17, fontWeight: '700', marginBottom: 10 }}>{editing ? 'Edit note' : 'Quick note'}</Text>
        <TextInput value={title} onChangeText={setTitle} placeholder="Title (optional)" placeholderTextColor={C.muted} style={field} />
        <TextInput value={body} onChangeText={setBody} placeholder="Write a note" placeholderTextColor={C.muted}
          multiline textAlignVertical="top" style={[field, { minHeight: 100, marginTop: 8 }]} />
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          {categories.map(value => <Pressable key={value} onPress={() => setCategory(value)} style={{ borderRadius: 18, borderWidth: 1, borderColor: category === value ? C.gold : C.border, paddingVertical: 7, paddingHorizontal: 12 }}>
            <Text style={{ color: category === value ? C.goldSoft : C.muted }}>{value}</Text>
          </Pressable>)}
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <Pressable onPress={save} style={{ backgroundColor: C.gold, borderRadius: 12, padding: 12, flex: 1, alignItems: 'center' }}>
            <Text style={{ color: C.bg, fontWeight: '700' }}>{editing ? 'Save changes' : 'Save note'}</Text>
          </Pressable>
          {editing && <Pressable onPress={reset} style={{ borderColor: C.border, borderWidth: 1, borderRadius: 12, padding: 12 }}><Text style={{ color: C.muted }}>Cancel</Text></Pressable>}
        </View>
      </Card>
      {notes.length === 0 && <Text style={{ color: C.muted }}>No notes found.</Text>}
      {notes.map(note => <Card key={note.id}>
        <Text style={{ color: C.text, fontWeight: '600', fontSize: 16 }}>{note.title}</Text>
        <Text style={{ color: C.muted, marginTop: 5 }} numberOfLines={4}>{note.body}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
          <Text style={{ color: C.goldSoft, flex: 1 }}>{note.category || 'Personal'}</Text>
          <Pressable onPress={() => edit(note)} accessibilityLabel="Edit note" style={{ padding: 8 }}><Text style={{ color: C.goldSoft }}>Edit</Text></Pressable>
          <Pressable onPress={() => remove(note)} accessibilityLabel="Delete note" style={{ padding: 8 }}><Text style={{ color: C.danger }}>Delete</Text></Pressable>
        </View>
      </Card>)}
    </Screen>
  );
}
