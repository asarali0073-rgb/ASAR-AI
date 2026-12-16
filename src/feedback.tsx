import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from './theme';
import { Button, T, Unfold } from './ui';
import { ease, spring } from './motion';

/** In-app messages. React Native's Alert does nothing on the web, so the app draws its own. */
type Toast = { text: string; tone: 'ok' | 'error'; key: number };
type Dialog = { title: string; body?: string; code?: string; action?: string; run?: () => void };
let showToast: (t: Toast) => void = () => {};
let showDialog: (d: Dialog) => void = () => {};
export const toast = (text: string, tone: Toast['tone'] = 'ok') => showToast({ text, tone, key: Date.now() });
export const confirmDelete = (title: string, body: string, run: () => void, action = 'Delete') => showDialog({ title, body, action, run });
export const showDetails = (title: string, body: string, code: string) => showDialog({ title, body, code });

export function FeedbackHost() {
  const [t, setT] = useState<Toast | null>(null); const [d, setD] = useState<Dialog | null>(null);
  const v = useRef(new Animated.Value(0)).current; const insets = useSafeAreaInsets();
  useEffect(() => { showToast = setT; showDialog = setD; return () => { showToast = () => {}; showDialog = () => {}; }; }, []);
  useEffect(() => {
    if (!t) return; v.setValue(0); spring(v, 1, 8).start();
    const timer = setTimeout(() => ease(v, 0, 200).start(() => setT(c => (c?.key === t.key ? null : c))), t.tone === 'error' ? 6000 : 2600);
    return () => clearTimeout(timer);
  }, [t, v]);
  const close = () => setD(null);
  return (<>
    {t && <Animated.View pointerEvents="none" accessibilityLiveRegion="polite" accessibilityRole="alert"
      style={[s.toast, { top: insets.top + 14, opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-30, 0] }) }] }]}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.tone === 'ok' ? C.ok : C.danger }} /><T style={{ flexShrink: 1 }}>{t.text}</T>
    </Animated.View>}
    <Modal visible={!!d} transparent animationType="fade" onRequestClose={close}>
      <View style={s.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close" />
        {d && <Unfold style={s.dialog}>
          <T v="heading">{d.title}</T>
          {!!d.body && <T color={C.muted}>{d.body}</T>}
          {!!d.code && <ScrollView style={s.code}><T v="small" selectable>{d.code}</T></ScrollView>}
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
            <Button title={d.run ? 'Cancel' : 'Close'} kind="quiet" onPress={close} />
            {d.run && <Button title={d.action!} kind="danger" onPress={() => { close(); d.run!(); }} />}
          </View>
        </Unfold>}
      </View>
    </Modal>
  </>);
}
const s = StyleSheet.create({
  toast: { position: 'absolute', alignSelf: 'center', maxWidth: 460, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 18, marginHorizontal: 20, zIndex: 10 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  dialog: { width: '100%', maxWidth: 440, backgroundColor: C.card, borderRadius: 20, borderWidth: 1, borderColor: C.border, padding: 22, gap: 10 },
  code: { maxHeight: 320, backgroundColor: C.bg, borderRadius: 12, padding: 12 },
});
