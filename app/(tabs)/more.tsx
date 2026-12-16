import { useCallback, useState } from 'react';
import { Platform, Switch, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as SecureStore from '../../src/secureStore';
import { Button, Empty, Field, IconButton, IconName, Panel, Press, Row, Screen, Section, T } from '../../src/ui';
import { C } from '../../src/theme';
import { addMemory, deleteMemory, listMemories, listMessages, Memory, q, setName as saveName } from '../../src/db';
import { buildHistory, buildSnapshot } from '../../src/snapshot';
import { cancelReminders, Reminder, upcomingReminders } from '../../src/reminders';
import { checkConnection } from '../../src/api';
import { confirmDelete, showDetails, toast } from '../../src/feedback';
import { useWide } from '../../src/motion';

const count = (t: string) => q<{ n: number }>(`SELECT COUNT(*) n FROM ${t}`)[0]?.n ?? 0;

export default function More() {
  const router = useRouter(); const wide = useWide();
  const [name, setName] = useState(''); const [url, setUrl] = useState(''); const [token, setToken] = useState(''); const [share, setShare] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null); const [memories, setMemories] = useState<Memory[]>([]); const [draft, setDraft] = useState('');
  const [reminders, setReminders] = useState<Reminder[]>([]); const [totals, setTotals] = useState('');
  const refresh = useCallback(() => {
    setMemories(listMemories()); setReminders(upcomingReminders()); setTotals(`${count('tasks')} tasks, ${count('notes')} notes and ${count('classes')} classes`);
  }, []);
  useFocusEffect(useCallback(() => {
    refresh(); setName(q<{ name: string }>('SELECT name FROM profile LIMIT 1')[0]?.name ?? '');
    SecureStore.getItemAsync('api_url').then(v => setUrl(v || process.env.EXPO_PUBLIC_API_URL || ''));
    SecureStore.getItemAsync('share_context').then(v => setShare(v === 'on'));
    checkConnection().then(setStatus);
  }, [refresh]));

  const toggle = async (v: boolean) => {
    setShare(v);
    try { await SecureStore.setItemAsync('share_context', v ? 'on' : 'off'); } catch { setShare(!v); toast('That setting could not be saved.', 'error'); }
  };
  const preview = async () => showDetails('What the assistant receives', 'Your message, plus this:', JSON.stringify({ history: buildHistory(listMessages()), snapshot: await buildSnapshot() }, null, 2));
  const save = async () => {
    if (url.trim() && !/^https?:\/\//.test(url.trim())) return toast('Start the server address with http:// or https://', 'error');
    try {
      await SecureStore.setItemAsync('api_url', url.trim()); if (token.trim()) await SecureStore.setItemAsync('api_token', token.trim());
      setToken(''); const s = await checkConnection(); setStatus(s); toast(s.ok ? 'Connected' : 'Saved, but not connected yet', s.ok ? 'ok' : 'error');
    } catch (e: any) { toast(`Could not save. ${e.message}`, 'error'); }
  };
  const remember = () => { if (!draft.trim()) return; addMemory(draft); setDraft(''); refresh(); toast('Saved to memory'); };
  const link = (icon: IconName, title: string, text: string, href: '/schedule' | '/projects') => (
    <Press role="link" onPress={() => router.navigate(href)} label={title} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.border, padding: 16 }}>
      <Ionicons name={icon} size={22} color={C.gold} /><View style={{ flex: 1 }}><T v="strong">{title}</T><T v="small">{text}</T></View><Ionicons name="chevron-forward" size={18} color={C.muted} />
    </Press>);

  return (
    <Screen title="More">
      {!wide && <>{link('calendar-outline', 'Schedule', 'Weekly classes and attendance', '/schedule')}{link('flag-outline', 'Projects', 'Goals broken into milestones', '/projects')}</>}

      <Section title="Assistant connection">
        <Panel>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: !status ? C.muted : status.ok ? C.ok : C.danger }} /><T style={{ flex: 1 }}>{status?.text ?? 'Checking the connection'}</T>
          </View>
          <T v="small">Server address</T>
          <Field value={url} onChangeText={setUrl} placeholder="http://127.0.0.1:8000" accessibilityLabel="Server address" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
          <T v="small">Access token</T>
          <Field value={token} onChangeText={setToken} placeholder="ASAR_API_TOKEN from backend/.env" accessibilityLabel="Access token" secureTextEntry autoCapitalize="none" autoCorrect={false} />
          <Button title="Save and check" onPress={save} />
        </Panel>
      </Section>

      <Section title="Privacy">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ flex: 1 }}><T>Share my schedule, open tasks and memory</T><T v="small">Sent with each assistant message so it can plan around them. Off by default.</T></View>
          <Switch value={share} onValueChange={toggle} accessibilityLabel="Share my schedule, open tasks and memory" trackColor={{ true: C.gold, false: C.border }} thumbColor={C.text} {...(Platform.OS === 'web' ? ({ activeThumbColor: C.text } as any) : {})} />
        </View>
        <View style={{ flexDirection: 'row', marginTop: 12 }}><Button title="See what is sent" kind="quiet" onPress={preview} /></View>
      </Section>

      <Section title="Memory">
        <T color={C.muted} style={{ marginBottom: 10 }}>Facts the assistant can use when sharing is on.</T>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Field value={draft} onChangeText={setDraft} onSubmitEditing={remember} maxLength={300} placeholder="I study best after 9 pm" accessibilityLabel="Something to remember" style={{ flex: 1, minWidth: 0 }} /><Button title="Add" kind="quiet" onPress={remember} />
        </View>
        {memories.map((m, i) => <Row key={m.id} first={i === 0}><T style={{ flex: 1 }}>{m.content}</T><IconButton name="close" label={`Forget: ${m.content}`} onPress={() => { deleteMemory(m.id); refresh(); }} /></Row>)}
      </Section>

      <Section title="Reminders">
        {reminders.length === 0 && <Empty>{Platform.OS === 'web' ? 'Reminders work in the mobile app only.' : 'None scheduled. In Chat, try “remind me in 20 minutes to call home”.'}</Empty>}
        {reminders.map((r, i) => <Row key={r.id} first={i === 0}><View style={{ flex: 1 }}><T>{r.title}</T><T v="small">{new Date(r.fire_at).toLocaleString()}</T></View>
          <IconButton name="close" label={`Cancel reminder ${r.title}`} onPress={() => confirmDelete('Cancel this reminder?', r.title, () => { cancelReminders(r.ref_id).then(refresh).catch(() => toast('The reminder could not be cancelled.', 'error')); }, 'Cancel reminder')} /></Row>)}
      </Section>

      <Section title="Your name">
        <View style={{ flexDirection: 'row', gap: 10 }}><Field value={name} onChangeText={setName} maxLength={60} placeholder="Your name" style={{ flex: 1, minWidth: 0 }} />
          <Button title="Save" kind="quiet" onPress={() => { if (!name.trim()) return toast('Enter a name first.', 'error'); saveName(name.trim()); toast('Name saved'); }} /></View>
        <T v="small" style={{ marginTop: 16 }}>{totals} are stored on this device only.</T>
      </Section>
    </Screen>
  );
}
