import { useEffect, useState } from 'react';
import { Link } from 'expo-router';
import { Text, TextInput, Pressable, Alert, Switch, View } from 'react-native';
import * as SecureStore from '../../src/secureStore';
import { Screen, Card } from '../../src/ui';
import { C } from '../../src/theme';
import { q } from '../../src/db';
import { buildSnapshot } from '../../src/snapshot';

const field = { backgroundColor: C.bg, color: C.text, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: C.border, marginTop: 8 } as const;

export default function More() {
  const p = q<{ name: string; timezone: string }>('SELECT name, timezone FROM profile LIMIT 1')[0];
  const n = (t: string) => q<{ n: number }>(`SELECT COUNT(*) n FROM ${t}`)[0]?.n ?? 0;
  const [url, setUrl] = useState(process.env.EXPO_PUBLIC_API_URL ?? ''); const [token, setToken] = useState(''); const [tokenSaved, setTokenSaved] = useState(false); const [share, setShare] = useState(false);
  useEffect(() => {
    SecureStore.getItemAsync('api_url').then(v => setUrl(v ?? process.env.EXPO_PUBLIC_API_URL ?? ''));
    SecureStore.getItemAsync('api_token').then(v => setTokenSaved(Boolean(v)));
    SecureStore.getItemAsync('share_context').then(v => setShare(v === 'on'));
  }, []);
  const toggle = (v: boolean) => { setShare(v); SecureStore.setItemAsync('share_context', v ? 'on' : 'off'); };
  const preview = async () => Alert.alert('Sent with each AI request', JSON.stringify(await buildSnapshot(), null, 1).slice(0, 1800));
  const save = async () => {
    try {
      const existingToken = await SecureStore.getItemAsync('api_token');
      if (!token.trim() && !existingToken) throw new Error('Paste ASAR_API_TOKEN from backend/.env into Access token first.');
      await SecureStore.setItemAsync('api_url', url.trim());
      if (token.trim()) await SecureStore.setItemAsync('api_token', token.trim());
      setTokenSaved(true); setToken(''); Alert.alert('Saved', 'Online assistant settings saved on this device.');
    } catch (e: any) { Alert.alert('Could not save', e.message); }
  };
  return (
    <Screen title="More">
      <Link href="/profile" asChild><Pressable accessibilityLabel="Open profile"><Card gold><View style={{flexDirection:'row',alignItems:'center',gap:14}}><View style={{width:54,height:54,borderRadius:27,borderWidth:1,borderColor:C.gold,backgroundColor:'#201A10',alignItems:'center',justifyContent:'center'}}><Text style={{color:C.goldSoft,fontSize:22,fontWeight:'800'}}>{(p?.name || 'A').slice(0,1).toUpperCase()}</Text></View><View style={{flex:1}}><Text style={{color:C.text,fontSize:18,fontWeight:'700'}}>My Profile</Text><Text style={{color:C.muted,marginTop:3}}>Personal and academic information</Text></View><Text style={{color:C.goldSoft,fontSize:20}}>›</Text></View></Card></Pressable></Link>
      <Link href="/projects" asChild><Pressable accessibilityLabel="Open projects"><Card><Text style={{ color: C.goldSoft, fontWeight: '600' }}>Projects & milestones  →</Text><Text style={{ color: C.muted, marginTop: 4 }}>Track work toward a goal</Text></Card></Pressable></Link>
      <Link href="/schedule" asChild><Pressable accessibilityLabel="Open schedule and attendance"><Card><Text style={{ color: C.goldSoft, fontWeight: '600' }}>Schedule & attendance  →</Text><Text style={{ color: C.muted, marginTop: 4 }}>Manage classes and mark attendance</Text></Card></Pressable></Link>
      <Card gold><Text style={{ color: C.text, fontSize: 20, fontWeight: '700' }}>{p?.name}</Text>
        <Text style={{ color: C.muted }}>Time zone: {p?.timezone}</Text></Card>
      <Card><Text style={{ color: C.text }}>Stored on this device only: {n('tasks')} tasks, {n('notes')} notes, {n('classes')} classes.</Text></Card>
      <Card>
        <Text style={{ color: C.text, fontWeight: '600' }}>Online assistant</Text>
        <Text style={{ color: url.trim() ? C.ok : C.danger, marginTop: 8 }}>{url.trim() ? 'Backend URL is set.' : 'Backend URL missing. Set it below.'}</Text>
        <Text style={{ color: tokenSaved ? C.ok : C.danger, marginTop: 8 }}>{tokenSaved ? 'App access token saved on this device.' : 'App access token missing. Paste ASAR_API_TOKEN below.'}</Text>
        <TextInput value={url} onChangeText={setUrl} placeholder="Backend URL, e.g. http://192.168.0.100:8000" placeholderTextColor={C.muted} autoCapitalize="none" style={field} />
        <TextInput value={token} onChangeText={setToken} placeholder="Access token (leave empty to keep current)" placeholderTextColor={C.muted} secureTextEntry autoCapitalize="none" style={field} />
        <Pressable onPress={save} accessibilityLabel="Save settings" style={{ backgroundColor: C.gold, borderRadius: 12, padding: 12, marginTop: 12, alignItems: 'center' }}>
          <Text style={{ fontWeight: '700' }}>Save</Text></Pressable>
      </Card>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ color: C.text, flex: 1 }}>Share schedule, pending tasks and memory with the assistant</Text>
          <Switch value={share} onValueChange={toggle} trackColor={{ true: C.gold }} />
        </View>
        <Pressable onPress={preview} accessibilityLabel="See what is sent"><Text style={{ color: C.goldSoft, marginTop: 10 }}>See what is sent</Text></Pressable>
      </Card>
    </Screen>
  );
}
