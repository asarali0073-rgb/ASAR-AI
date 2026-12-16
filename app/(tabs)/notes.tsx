import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Button, Chips, Empty, Field, IconButton, Panel, Press, Row, Screen, T, Unfold } from '../../src/ui';
import { C } from '../../src/theme';
import { searchNotes, addNote, updateNote, deleteNote, Note } from '../../src/db';
import { confirmDelete, toast } from '../../src/feedback';

const categories = ['Personal', 'Study', 'Work'].map(v => ({ value: v, label: v }));
const blank = { title: '', body: '', category: 'Personal' };

export default function Notes() {
  const [term, setTerm] = useState(''); const [form, setForm] = useState(blank); const [editing, setEditing] = useState<Note | null>(null);
  const [notes, setNotes] = useState<Note[]>([]); const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => setNotes(searchNotes(term.trim())), [term]);
  useFocusEffect(load);
  const reset = () => { setEditing(null); setForm(blank); };
  const save = () => {
    const body = form.body.trim(); const title = form.title.trim() || body.split('\n')[0].slice(0, 60);
    if (!title) return toast('Write something first.', 'error');
    if (editing) updateNote(editing.id, title, body, form.category); else addNote(title, body, form.category);
    toast(editing ? 'Changes saved' : 'Note saved'); reset(); load();
  };
  const edit = (n: Note) => { setEditing(n); setForm({ title: n.title, body: n.body || '', category: n.category || 'Personal' }); };
  const remove = (n: Note) => confirmDelete('Delete this note?', n.title, () => { deleteNote(n.id); if (editing?.id === n.id) reset(); load(); toast('Note deleted'); });
  const writing = !!form.body || !!form.title || !!editing;

  return (
    <Screen title="Notes">
      <Panel>
        <Field value={form.body} onChangeText={body => setForm(f => ({ ...f, body }))} placeholder="Write a note" multiline textAlignVertical="top" style={{ minHeight: writing ? 130 : 64, lineHeight: 23 }} />
        {writing && <Unfold style={{ gap: 12 }}>
          <Field value={form.title} onChangeText={title => setForm(f => ({ ...f, title }))} maxLength={200} placeholder="Title (uses the first line if empty)" />
          <Chips label="Category" options={categories} value={form.category} onChange={category => setForm(f => ({ ...f, category }))} />
          <View style={{ flexDirection: 'row', gap: 10 }}><Button title={editing ? 'Save changes' : 'Save note'} onPress={save} style={{ flex: 1 }} /><Button title="Cancel" kind="quiet" onPress={reset} /></View>
        </Unfold>}
      </Panel>
      <Field value={term} onChangeText={setTerm} placeholder="Search notes" />
      <View>
        {notes.length === 0 && <Empty>{term.trim() ? `No notes contain “${term.trim()}”.` : 'Your notes will appear here.'}</Empty>}
        {notes.map((n, i) => <Row key={n.id} first={i === 0}>
          <View style={{ flex: 1 }}>
            <Press onPress={() => setOpen(open === n.id ? null : n.id)} label={`${open === n.id ? 'Collapse' : 'Expand'} ${n.title}`}>
              <T v="strong">{n.title}</T>
              {!!n.body && n.body !== n.title && <T color={C.muted} numberOfLines={open === n.id ? undefined : 2}>{n.body}</T>}
              <T v="small" color={C.goldSoft}>{n.category || 'Personal'}</T>
            </Press>
          </View>
          <IconButton name="create-outline" label={`Edit ${n.title}`} onPress={() => edit(n)} />
          <IconButton name="trash-outline" label={`Delete ${n.title}`} onPress={() => remove(n)} />
        </Row>)}
      </View>
    </Screen>
  );
}
