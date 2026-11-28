import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import * as SecureStore from '../../src/secureStore';
import { Screen } from '../../src/ui';
import { C } from '../../src/theme';
import { q, x, uid, now, logAction } from '../../src/db';
import { runCommand } from '../../src/commands';
import { buildSnapshot } from '../../src/snapshot';
import { Proposal, isValidProposal, describe, execProposal } from '../../src/actions';
import { Orb, OrbState } from '../../src/components/Orb';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

type Msg = { id: string; role: 'user' | 'assistant'; text: string };
const ENV_API = process.env.EXPO_PUBLIC_API_URL; // fallback; the token lives in SecureStore, never in the bundle (NFR-03)
const HISTORY_TURNS = 12; // conversation memory sent with each request
const SUGGESTIONS = ['What are my classes tomorrow?', 'Add a task for this week', 'Summarize my notes', 'Plan my study schedule'];

export default function Chat() {
  const [msgs, setMsgs] = useState<Msg[]>([]); const [input, setInput] = useState('');
  const [pending, setPending] = useState<Proposal[]>([]); const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const [connectionIssue, setConnectionIssue] = useState<string | null>(null);
  const [needsSettings, setNeedsSettings] = useState(false);
  const [providerName, setProviderName] = useState('AI provider');
  const [orbState, setOrbState] = useState<OrbState>('idle');
  const [name] = useState(() => q<{name:string}>('SELECT name FROM profile LIMIT 1')[0]?.name ?? 'there');
  const router = useRouter();
  const list = useRef<FlatList>(null);
  const sending = useRef(false);
  const requestTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { setMsgs(q<Msg>("SELECT id, role, text FROM messages WHERE conversation_id='main' ORDER BY created_at")); }, []);
  useEffect(() => {
    let active = true;
    (async () => {
      const base = (await SecureStore.getItemAsync('api_url')) || ENV_API;
      if (!base) return;
      try {
        const r = await fetch(`${base.replace(/\/$/, '')}/provider`);
        if (r.ok) {
          const d = await r.json();
          if (active && d.provider) setProviderName(d.provider);
        }
      } catch {}
    })();
    return () => { active = false; };
  }, []);
  const push = (role: Msg['role'], text: string) => {
    const m = { id: uid(), role, text }; setMsgs(p => [...p, m]);
    x("INSERT INTO messages(id,conversation_id,role,text,created_at) VALUES(?,?,?,?,?)", m.id, 'main', role, text, now());
  };

  const send = async (override?: string) => {
    const text = (override ?? input).trim(); if (!text || sending.current) return;
    sending.current = true;
    const prior = msgs.slice(-HISTORY_TURNS).map(({ role, text: t }) => ({ role, text: t })); // before this message
    setInput(''); push('user', text);
    const local = await runCommand(text);
    if (local) { push('assistant', local); sending.current = false; return; }
    setBusy(true); setOrbState('thinking'); setOffline(false); setConnectionIssue(null); setNeedsSettings(false);
    let backendResponded = false;
    try {
      const token = await SecureStore.getItemAsync('api_token');
      const base = (await SecureStore.getItemAsync('api_url')) || ENV_API;
      if (!token) { setNeedsSettings(true); throw new Error('Open Settings to add the access token from backend/.env.'); }
      if (!base) { setNeedsSettings(true); throw new Error('Open Settings to add your backend address.'); }
      const controller = new AbortController();
      requestTimeout.current = setTimeout(() => controller.abort(), 45_000);
      const r = await fetch(`${base.replace(/\/$/, '')}/chat`, { method: 'POST', signal: controller.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ message: text, history: prior, snapshot: await buildSnapshot() }) });
      backendResponded = true;
      if (r.status === 429) throw new Error('the assistant is receiving too many requests. Wait a minute and try again.');
      if (r.status === 502) throw new Error('the AI provider is unavailable or not configured. Check backend settings.');
      if (r.status === 401) { setNeedsSettings(true); throw new Error('the saved access token was not accepted. Update it in Settings.'); }
      if (!r.ok) throw new Error(`the backend returned HTTP ${r.status}.`);
      const d = await r.json(); setOffline(false); setConnectionIssue(null); setOrbState('responding'); push('assistant', d.reply);
      setTimeout(() => setOrbState(okProposals(d.proposals).length ? 'success' : 'idle'), 900);
      const all: any[] = d.proposals ?? []; const ok = all.filter(isValidProposal);
      if (ok.length < all.length) { logAction(uid(), 'invalid_proposal', 'failed'); push('assistant', `I ignored ${all.length - ok.length} invalid suggestion(s).`); }
      setPending(p => [...p, ...ok]);
    } catch (e: any) {
      const isOffline = !backendResponded || e?.name === 'AbortError';
      setOffline(isOffline); setNeedsSettings(v => v || isOffline); setOrbState(isOffline ? 'offline' : 'error');
      const reason = e?.name === 'AbortError' ? 'The request timed out. Check your connection and try again.' : e.message;
      setConnectionIssue(reason);
      push('assistant', `I couldn't connect to the assistant. ${reason} Your local data is unchanged.`);
      if (isOffline) setTimeout(() => setOrbState('offline'), 900);
    } finally { if (requestTimeout.current) clearTimeout(requestTimeout.current); requestTimeout.current = null; setBusy(false); sending.current = false; }
  };

  const okProposals = (all: any[] = []) => all.filter(isValidProposal);

  const dismiss = (p: Proposal) => setPending(l => l.filter(i => i.id !== p.id));
  const confirm = async (p: Proposal) => {
    dismiss(p);
    setOrbState('success');
    try { push('assistant', await execProposal(p)); setTimeout(() => setOrbState('idle'), 900); } catch (e: any) { setOrbState('error'); push('assistant', `Not saved: ${e.message}`); }
  };

  return (
    <Screen scroll={false}>
      <KeyboardAvoidingView style={{ flex: 1, width:'100%', maxWidth:900, alignSelf:'center' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flexDirection:'row', alignItems:'center', justifyContent:'space-between', paddingHorizontal:8, paddingTop:4 }}>
          <Pressable onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)')} accessibilityLabel="Go back" style={{width:42,height:42,borderRadius:21,backgroundColor:C.card,alignItems:'center',justifyContent:'center'}}><Ionicons name="arrow-back" size={20} color={C.goldSoft}/></Pressable>
          <View style={{alignItems:'center'}}><Text style={{color:C.text,fontSize:18,fontWeight:'700'}}>AI Assistant</Text><Text style={{color:C.muted,fontSize:11}}>Your personal study companion</Text></View>
          <Link href="/(tabs)/more" asChild><Pressable accessibilityLabel="Settings" style={{width:42,height:42,borderRadius:21,backgroundColor:C.card,alignItems:'center',justifyContent:'center'}}><Ionicons name="settings-outline" size={19} color={C.goldSoft}/></Pressable></Link>
        </View>
        <View style={{ alignItems: 'center', paddingVertical: 4 }}>
          <Orb size={130} state={orbState} />
          <Text style={{ color: connectionIssue ? C.danger : C.muted, fontSize: 12, marginTop: 2 }}>
            {busy ? 'Thinking…' : connectionIssue || (offline ? 'Offline. Local commands still work.' : `Powered by ${providerName}`)}
          </Text>
        </View>
        <FlatList style={{flex:1,minHeight:0}} ref={list} data={msgs} keyExtractor={m => m.id} contentContainerStyle={{ padding: 16, paddingBottom:20, gap: 10, flexGrow:1 }}
          onContentSizeChange={() => list.current?.scrollToEnd()}
          ListEmptyComponent={
            <View style={{ gap: 10 }}>
              <View style={{padding:18,borderRadius:20,borderWidth:1,borderColor:'#806638',backgroundColor:'#17140F',gap:6}}>
                <Text style={{color:C.goldSoft,fontSize:13,letterSpacing:1}}>YOUR AI STUDY PARTNER</Text>
                <Text style={{ color: C.text, fontSize: 22, fontWeight: '700' }}>Hello {name}!</Text>
                <Text style={{ color: C.text, fontSize: 17, fontWeight: '600' }}>How can I help you today?</Text>
              </View>
              <Text style={{ color: C.muted, fontSize:12, letterSpacing:1, marginTop:8 }}>TRY ASKING</Text>
              <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
                {SUGGESTIONS.map(s => (
                  <Pressable key={s} onPress={() => send(s)} accessibilityRole="button" accessibilityLabel={s}
                    style={{ backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 12, width:'47%', minHeight:66, justifyContent:'center' }}>
                    <Text style={{ color: C.text, fontSize:13 }}>{s}</Text>
                  </Pressable>))}
              </View>
            </View>}
          ListFooterComponent={pending.length ? <View style={{gap:8,marginTop:8}}>{pending.map(p => (
            <View key={p.id} style={{padding:12,borderRadius:14,backgroundColor:C.card,borderWidth:1,borderColor:C.gold}}>
              <Text style={{color:C.text}}>{describe(p)}</Text>
              <View style={{flexDirection:'row',gap:10,marginTop:10}}>
                <Pressable onPress={() => confirm(p)} accessibilityLabel="Confirm" style={{backgroundColor:C.gold,borderRadius:10,paddingVertical:8,paddingHorizontal:16}}><Text style={{fontWeight:'700'}}>Confirm</Text></Pressable>
                <Pressable onPress={() => dismiss(p)} accessibilityLabel="Dismiss" style={{borderRadius:10,paddingVertical:8,paddingHorizontal:16,borderWidth:1,borderColor:C.border}}><Text style={{color:C.muted}}>Dismiss</Text></Pressable>
              </View>
            </View>))}</View> : null}
          renderItem={({ item }) => (
            <View style={{ alignSelf: item.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '85%', padding: 12, borderRadius: 14,
              backgroundColor: item.role === 'user' ? '#2A2619' : C.card, borderWidth: 1, borderColor: item.role === 'user' ? C.gold : C.border }}>
              <Text style={{ color: C.text }}>{item.text}</Text>
            </View>)} />
        {needsSettings ? <Link href="/(tabs)/more" asChild><Pressable accessibilityRole="button" style={{marginHorizontal:12,marginBottom:4,padding:12,borderRadius:14,borderWidth:1,borderColor:'#806638',backgroundColor:'#17140F',flexDirection:'row',alignItems:'center',gap:10}}>
          <Ionicons name="settings-outline" size={18} color={C.goldSoft}/><Text style={{color:C.goldSoft,flex:1}}>Check backend URL and access token in Settings</Text><Ionicons name="chevron-forward" size={18} color={C.goldSoft}/>
        </Pressable></Link> : null}
        <View style={{ flexDirection: 'row', gap: 8, padding: 12, paddingBottom:16, borderTopWidth:1, borderTopColor:C.border, backgroundColor:C.bg }}>
          <TextInput value={input} onChangeText={setInput} onSubmitEditing={() => send()} placeholder={busy ? 'Thinking…' : 'Ask me anything…'} placeholderTextColor={C.muted}
            style={{ flex: 1, minHeight:48, backgroundColor: C.card, color: C.text, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 10, borderWidth: 1, borderColor: C.border }} />
          <Pressable onPress={() => send()} accessibilityLabel="Send" accessibilityRole="button" style={{ width:50,height:48,backgroundColor: C.gold, borderRadius: 24, alignItems:'center',justifyContent: 'center' }}>
            <Ionicons name="arrow-up" size={22} color={C.bg}/></Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
