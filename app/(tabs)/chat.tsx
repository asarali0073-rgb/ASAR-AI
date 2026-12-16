import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, FlatList, KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Button, Field, IconButton, Press, Screen, T, Unfold } from '../../src/ui';
import { C, F } from '../../src/theme';
import { addMessage, clearMessages, listMessages, logAction, Message, uid } from '../../src/db';
import { runCommand } from '../../src/commands';
import { buildHistory, buildSnapshot } from '../../src/snapshot';
import { Proposal, isValidProposal, describe, execProposal } from '../../src/actions';
import { connection } from '../../src/api';
import { confirmDelete } from '../../src/feedback';
import { native, useReducedMotion } from '../../src/motion';

type Shown = Message & { failed?: boolean };
const starters = ['What classes do I have today?', 'Plan two hours of study for tomorrow', 'Add task finish lab report high'];

/** Three beads circling on a tilted orbit, like the dial's rings. */
function Thinking() {
  const v = useRef(new Animated.Value(0)).current; const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) return; const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1500, easing: Easing.linear, useNativeDriver: native })); loop.start(); return () => loop.stop();
  }, [v, reduced]);
  const steps = Array.from({ length: 13 }, (_, i) => i / 12);
  return <View accessibilityLabel="ASAR is thinking" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, paddingLeft: 6 }}>
    <View style={{ width: 44, height: 24, alignItems: 'center', justifyContent: 'center' }}>{[0, 1, 2].map(i => {
      const path = (f: (a: number) => number) => v.interpolate({ inputRange: steps, outputRange: steps.map(t => f((t + i / 3) * Math.PI * 2)) });
      return <Animated.View key={i} style={{ position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: C.gold, opacity: path(a => 0.65 + 0.35 * Math.sin(a)),
        transform: [{ translateX: path(a => 16 * Math.cos(a)) }, { translateY: path(a => 6 * Math.sin(a)) }, { scale: path(a => 0.8 + 0.3 * Math.sin(a)) }] }} />; })}</View>
    <T v="small">Thinking</T>
  </View>;
}

export default function Chat() {
  const [msgs, setMsgs] = useState<Shown[]>([]); const [input, setInput] = useState(''); const [pending, setPending] = useState<Proposal[]>([]);
  const [busy, setBusy] = useState(false); const working = useRef(false); const list = useRef<FlatList>(null);
  useFocusEffect(useCallback(() => { if (!working.current) setMsgs(m => (m.some(i => i.failed) ? m : listMessages())); }, []));
  const push = (role: Message['role'], text: string, source: Message['source']) => { const m = { id: uid(), role, text, source }; setMsgs(p => [...p, m]); addMessage(m); };
  /** Errors are shown but not stored, and never become part of the conversation. */
  const fail = (text: string) => setMsgs(p => [...p, { id: uid(), role: 'assistant', text, source: 'local', failed: true }]);

  const send = async () => {
    const text = input.trim(); if (!text || working.current) return; working.current = true; setInput('');
    try {
      const local = await runCommand(text);
      if (local) { push('user', text, 'local'); push('assistant', local, 'local'); return; }
      const history = buildHistory(msgs); const last = history[history.length - 1];
      if (pending.length && last?.role === 'assistant') last.text = `${last.text}\n(Suggested, waiting for the user to confirm: ${pending.map(describe).join('; ')})`.slice(0, 4000);
      push('user', text, 'online'); setBusy(true);
      const { base, token } = await connection(); let r: Response;
      const body = JSON.stringify({ message: text, history, snapshot: await buildSnapshot() });
      try { r = await fetch(`${base}/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body }); }
      catch { throw new Error(`No answer from ${base}. Check that the backend is running.`); }
      if (!r.ok) {
        const detail = (await r.json().catch(() => null))?.detail;
        throw new Error(r.status === 401 ? 'The server rejected the access token. Paste the current one in More.' : typeof detail === 'string' ? detail : `The server returned an error (${r.status}).`);
      }
      const d = await r.json(); push('assistant', String(d.reply ?? ''), 'online');
      const all: any[] = Array.isArray(d.proposals) ? d.proposals : []; const ok = all.filter(isValidProposal);
      if (ok.length < all.length) { logAction(uid(), 'invalid_proposal', 'failed'); fail(`I skipped ${all.length - ok.length} suggestion(s) that weren’t valid.`); }
      setPending(p => [...p, ...ok]);
    } catch (e: any) { fail(e.message); }
    finally { working.current = false; setBusy(false); }
  };

  const dismiss = (p: Proposal) => setPending(l => l.filter(i => i.id !== p.id));
  const running = useRef(new Set<string>());
  const confirm = async (p: Proposal) => {
    if (running.current.has(p.id)) return; running.current.add(p.id);
    try { push('assistant', await execProposal(p), 'online'); dismiss(p); } catch (e: any) { fail(`Not saved. ${e.message}`); } finally { running.current.delete(p.id); }
  };
  const clear = () => confirmDelete('Clear this conversation?', 'Messages are removed from this device. Your tasks, notes and classes stay.', () => { clearMessages(); setMsgs([]); setPending([]); }, 'Clear');

  return (
    <Screen title="Chat" scroll={false} action={msgs.length ? <IconButton name="trash-outline" label="Clear conversation" onPress={clear} /> : undefined}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList ref={list} data={msgs} keyExtractor={m => m.id} style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 8, gap: 12 }} keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => { if (msgs.length) list.current?.scrollToEnd(); }}
          ListEmptyComponent={<View style={{ gap: 10, alignItems: 'flex-start' }}>
            <T color={C.muted} style={{ maxWidth: 520, marginBottom: 6 }}>Ask about your day, or tell ASAR what to add. Quick commands work offline, and nothing the assistant suggests is saved until you confirm it.</T>
            {starters.map(t => <Press key={t} onPress={() => setInput(t)} label={`Use: ${t}`} style={{ borderWidth: 1, borderColor: C.border, borderRadius: 14, paddingVertical: 11, paddingHorizontal: 16 }}><T>{t}</T></Press>)}
          </View>}
          renderItem={({ item }) => { const me = item.role === 'user'; return (
            <View style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '86%', paddingVertical: me ? 10 : 2, paddingRight: me ? 16 : 0, paddingLeft: item.failed ? 12 : me ? 16 : 0,
              borderRadius: me ? 18 : 0, borderBottomRightRadius: me ? 5 : 0, backgroundColor: me ? C.goldDim : 'transparent', borderLeftWidth: item.failed ? 3 : 0, borderLeftColor: C.danger }}>
              <T selectable color={item.failed ? C.danger : C.text}>{item.text}</T>
            </View>); }}
          ListFooterComponent={<View style={{ gap: 12 }}>
            {pending.map(p => <Unfold key={p.id} style={{ padding: 16, borderRadius: 16, backgroundColor: C.card, borderWidth: 1, borderColor: C.gold, gap: 12, maxWidth: 520 }}>
              <T v="strong">{describe(p)}</T>{p.type === 'add_note' && !!p.body && <T color={C.muted}>{p.body}</T>}
              <View style={{ flexDirection: 'row', gap: 10 }}><Button title="Confirm" icon="checkmark" onPress={() => confirm(p)} /><Button title="Dismiss" kind="quiet" onPress={() => dismiss(p)} /></View>
            </Unfold>)}
            {busy && <Thinking />}
          </View>} />
        <View style={{ flexDirection: 'row', gap: 10, paddingVertical: 14, alignItems: 'center' }}>
          <Field value={input} onChangeText={setInput} onSubmitEditing={send} blurOnSubmit={false} maxLength={2000} placeholder="Message ASAR" style={{ flex: 1, minWidth: 0, backgroundColor: C.card, borderRadius: 24, paddingHorizontal: 20 }} />
          <Press onPress={send} disabled={busy || !input.trim()} label="Send" style={{ height: 48, borderRadius: 24, paddingHorizontal: 22, backgroundColor: C.gold, justifyContent: 'center' }}>
            <Text style={{ fontFamily: F.bold, fontSize: 15, color: C.ink }}>Send</Text></Press>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
