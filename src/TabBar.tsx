import { useEffect, useRef, useState } from 'react';
import { Animated, Image, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { C, F } from './theme';
import { IconName, T } from './ui';
import { spring, useReducedMotion } from './motion';

const ITEMS: { name: string; label: string; icon: IconName; phone: boolean }[] = [
  { name: 'index', label: 'Today', icon: 'sunny', phone: true },
  { name: 'chat', label: 'Chat', icon: 'chatbubble', phone: true },
  { name: 'tasks', label: 'Tasks', icon: 'checkmark-circle', phone: true },
  { name: 'notes', label: 'Notes', icon: 'document-text', phone: true },
  { name: 'schedule', label: 'Schedule', icon: 'calendar', phone: false },
  { name: 'projects', label: 'Projects', icon: 'flag', phone: false },
  { name: 'more', label: 'More', icon: 'ellipsis-horizontal', phone: true },
];
const RAIL_ROW = 50;

/** Bottom bar on phones, side rail on wide screens. One brass bead slides to the open section. */
export function TabBar({ state, navigation, wide }: BottomTabBarProps & { wide: boolean }) {
  const insets = useSafeAreaInsets(); const reduced = useReducedMotion(); const [width, setWidth] = useState(0);
  const items = wide ? ITEMS : ITEMS.filter(i => i.phone);
  const open = state.routes[state.index].name;
  const index = Math.max(0, items.findIndex(i => i.name === (!wide && (open === 'schedule' || open === 'projects') ? 'more' : open)));
  const step = wide ? RAIL_ROW : width / items.length;
  const pos = useRef(new Animated.Value(0)).current;
  useEffect(() => { if (reduced) pos.setValue(index * step); else spring(pos, index * step, 8).start(); }, [index, step, pos, reduced]);

  const go = (name: string) => {
    const route = state.routes.find(r => r.name === name); if (!route) return;
    const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (open !== name && !e.defaultPrevented) navigation.navigate(name);
  };
  return (
    <View style={wide ? s.rail : [s.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {wide && <View style={s.brand}><Image source={require('../assets/mark.png')} style={{ width: 38, height: 38 }} accessibilityIgnoresInvertColors /><T v="heading">ASAR</T></View>}
      <View accessibilityRole="tablist" onLayout={e => setWidth(e.nativeEvent.layout.width)} style={wide ? undefined : { flexDirection: 'row' }}>
        {(wide || width > 0) && <Animated.View pointerEvents="none" style={[wide ? s.railGlide : [s.barGlide, { width: step }], { transform: wide ? [{ translateY: pos }] : [{ translateX: pos }] }]}><View style={s.bead} /></Animated.View>}
        {items.map((item, i) => { const on = i === index; return (
          <Pressable key={item.name} onPress={() => go(item.name)} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected: on }} style={wide ? s.railItem : s.barItem}>
            <Ionicons name={(on || item.name === 'more' ? item.icon : `${item.icon}-outline`) as IconName} size={wide ? 20 : 22} color={on ? C.gold : C.muted} />
            <T v="small" color={on ? C.text : C.muted} style={wide ? { fontSize: 15 } : { fontSize: 12, lineHeight: 16, fontFamily: F.medium }}>{item.label}</T>
          </Pressable>); })}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  bar: { backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.border },
  barItem: { flex: 1, alignItems: 'center', gap: 3, paddingTop: 13, paddingBottom: 4 },
  barGlide: { position: 'absolute', top: -4, alignItems: 'center' },
  bead: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.goldSoft },
  rail: { width: 216, backgroundColor: C.bg, borderRightWidth: 1, borderRightColor: C.border, paddingTop: 22 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, marginBottom: 22 },
  railItem: { height: RAIL_ROW, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 28 },
  railGlide: { position: 'absolute', left: 12, top: 0, height: RAIL_ROW, justifyContent: 'center' },
});
