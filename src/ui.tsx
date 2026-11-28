import { ReactNode } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { C } from './theme';

export const Screen = ({ title, children, scroll = true }: { title?: string; children: ReactNode; scroll?: boolean }) => (
  <SafeAreaView style={s.screen} edges={['top']}>
    {title ? <Text style={s.title}>{title}</Text> : null}
    {scroll ? <ScrollView contentContainerStyle={{ padding: 16, paddingTop:20, paddingBottom:32, gap: 14, width: '100%', maxWidth: 760, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
            : <View style={{ flex: 1 }}>{children}</View>}
  </SafeAreaView>
);
export const Card = ({ children, gold }: { children: ReactNode; gold?: boolean }) => (
  <View style={[s.card, gold && { borderColor: C.gold }]}>{children}</View>
);
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  title: { color: C.text, fontSize: 24, fontWeight: '700', paddingHorizontal: 16, paddingTop: 8 },
  card: { backgroundColor: C.card, borderRadius: 22, borderWidth: 1, borderColor: C.border, padding: 18,
    shadowColor: '#000000', shadowOpacity: 0.22, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 3 },
});
