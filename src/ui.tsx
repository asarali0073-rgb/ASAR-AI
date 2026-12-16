import { ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, GestureResponderEvent, LayoutChangeEvent, Platform, Pressable, ScrollView, StyleProp, StyleSheet, Text, TextInput, TextInputProps, TextProps, TextStyle, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { C, F } from './theme';
import { ease, spring, useReducedMotion } from './motion';

export type IconName = keyof typeof Ionicons.glyphMap;

// Reem Kufi's word space is very tight. Only the web can widen it alone; phones open the whole line slightly.
const airy = (Platform.OS === 'web' ? { wordSpacing: '0.14em' } : { letterSpacing: 0.4 }) as TextStyle;
const type = StyleSheet.create({
  hero: { ...airy, fontFamily: F.display, fontSize: 36, lineHeight: 46, color: C.text },
  title: { ...airy, fontFamily: F.display, fontSize: 30, lineHeight: 40, color: C.text },
  heading: { ...airy, fontFamily: F.display, fontSize: 20, lineHeight: 28, color: C.text },
  body: { fontFamily: F.body, fontSize: 16, lineHeight: 23, color: C.text },
  strong: { fontFamily: F.bold, fontSize: 16, lineHeight: 23, color: C.text },
  small: { fontFamily: F.medium, fontSize: 14, lineHeight: 20, color: C.muted },
});
export const T = ({ v = 'body', color, style, ...rest }: TextProps & { v?: keyof typeof type; color?: string }) => (
  <Text {...rest} accessibilityRole={rest.accessibilityRole ?? (v === 'hero' || v === 'title' || v === 'heading' ? 'header' : undefined)}
    style={[type[v], color ? { color } : null, style]} />
);

export function Screen({ title, action, back, children, scroll = true }: { title?: string; action?: ReactNode; back?: boolean; children: ReactNode; scroll?: boolean }) {
  const router = useRouter();
  const head = title ? (
    <View style={s.head}>
      {back && <IconButton name="arrow-back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/more'))} color={C.text} />}
      <T v="title" style={{ flex: 1 }}>{title}</T>{action}
    </View>) : null;
  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      {scroll
        ? <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">{head}{children}</ScrollView>
        : <View style={[s.page, { flex: 1, paddingBottom: 0 }]}>{head}{children}</View>}
    </SafeAreaView>
  );
}

/** A pressable surface that leans toward the finger, like pressing one edge of a plate. */
export function Press({ children, onPress, label, style, disabled, selected, role = 'button', onLongPress }: {
  children: ReactNode; onPress?: () => void; onLongPress?: () => void; label?: string; style?: StyleProp<ViewStyle>; disabled?: boolean; selected?: boolean;
  role?: 'button' | 'link' | 'checkbox' | 'radio' | 'tab';
}) {
  const down = useRef(new Animated.Value(0)).current;
  const size = useRef({ w: 1, h: 1 });
  const [lean, setLean] = useState({ x: 0, y: 0 });
  const reduced = useReducedMotion();
  const pressIn = (e: GestureResponderEvent) => {
    if (reduced) return;
    const { locationX = 0, locationY = 0 } = e.nativeEvent; const { w, h } = size.current;
    const at = (v: number, max: number) => Math.max(-1, Math.min(1, (v / max) * 2 - 1)) || 0;
    const deg = Math.min(9, 700 / w);
    setLean({ x: -at(locationY, h) * deg, y: at(locationX, w) * deg });
    spring(down, 1, 0).start();
  };
  const turn = (d: number) => down.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${d}deg`] });
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} disabled={disabled} onPressIn={pressIn} onPressOut={() => spring(down, 0, 10).start()}
      onLayout={(e: LayoutChangeEvent) => { size.current = { w: e.nativeEvent.layout.width || 1, h: e.nativeEvent.layout.height || 1 }; }}
      accessibilityRole={role} accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, ...(role === 'checkbox' || role === 'radio' ? { checked: !!selected } : { selected: !!selected }) }}
      style={StyleSheet.flatten(style)?.flex ? { flex: StyleSheet.flatten(style)!.flex } : undefined}>
      <Animated.View style={[style, { opacity: disabled ? 0.45 : 1, transform: [{ perspective: 600 }, { rotateX: turn(lean.x) }, { rotateY: turn(lean.y) },
        { scale: down.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] }) }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

export const Button = ({ title, icon, onPress, kind = 'primary', disabled, style }: {
  title: string; icon?: IconName; onPress: () => void; kind?: 'primary' | 'quiet' | 'danger'; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) => {
  const color = kind === 'primary' ? C.ink : kind === 'danger' ? C.danger : C.text;
  return (
    <Press onPress={onPress} disabled={disabled} label={title} style={[s.button, kind === 'primary' ? s.primary : s.quiet, style]}>
      {icon && <Ionicons name={icon} size={18} color={color} />}
      <Text style={{ fontFamily: F.bold, fontSize: 15, color }}>{title}</Text>
    </Press>
  );
};
export const IconButton = ({ name, label, onPress, color = C.muted }: { name: IconName; label: string; onPress: () => void; color?: string }) => (
  <Press onPress={onPress} label={label} style={s.icon}><Ionicons name={name} size={20} color={color} /></Press>
);
export const Chips = <V extends string | number>({ options, value, onChange, label }: {
  options: { value: V; label: string }[]; value: V | null; onChange: (v: V) => void; label: string;
}) => (
  <View accessibilityRole="radiogroup" accessibilityLabel={label} style={s.chips}>
    {options.map(o => { const on = o.value === value; return (
      <Press key={String(o.value)} role="radio" selected={on} onPress={() => onChange(o.value)} label={o.label} style={[s.chip, on && s.chipOn]}>
        <Text style={{ fontFamily: F.medium, fontSize: 14, color: on ? C.goldSoft : C.muted }}>{o.label}</Text>
      </Press>); })}
  </View>
);
export function Field({ style, onFocus, onBlur, ...rest }: TextInputProps) {
  const [focus, setFocus] = useState(false);
  return <TextInput placeholderTextColor={C.muted} accessibilityLabel={rest.placeholder} {...rest}
    onFocus={e => { setFocus(true); onFocus?.(e); }} onBlur={e => { setFocus(false); onBlur?.(e); }}
    style={[s.field, focus && { borderColor: C.gold }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null, style]} />;
}
export const Panel = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[s.panel, style]}>{children}</View>;
export const Section = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => (
  <View style={{ marginTop: 12 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40 }}><T v="heading" style={{ flex: 1 }}>{title}</T>{action}</View>
    {children}
  </View>
);
export const Row = ({ children, first }: { children: ReactNode; first?: boolean }) => <View style={[s.row, first && { borderTopWidth: 0 }]}>{children}</View>;
export const Empty = ({ children }: { children: ReactNode }) => <T color={C.muted} style={{ paddingVertical: 10 }}>{children}</T>;

/** Turns a new item into view on its top edge, like a card laid on a desk. */
export function Unfold({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current; const reduced = useReducedMotion();
  useEffect(() => { if (reduced) v.setValue(1); else ease(v, 1, 420).start(); }, [reduced, v]);
  return <Animated.View style={[style, { opacity: v, transform: [{ perspective: 800 }, { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) },
    { rotateX: v.interpolate({ inputRange: [0, 1], outputRange: ['-55deg', '0deg'] }) }] }]}>{children}</Animated.View>;
}

/** The check fills, and a ring leaves it once. */
export function Check({ done, label, onPress }: { done: boolean; label: string; onPress: () => void }) {
  const fill = useRef(new Animated.Value(done ? 1 : 0)).current; const ring = useRef(new Animated.Value(0)).current;
  const before = useRef(done); const reduced = useReducedMotion();
  useEffect(() => {
    if (before.current === done) return; before.current = done;
    if (reduced) { fill.setValue(done ? 1 : 0); return; }
    spring(fill, done ? 1 : 0, 14).start();
    if (done) { ring.setValue(0); ease(ring, 1, 480).start(); }
  }, [done, reduced, fill, ring]);
  return (
    <Press role="checkbox" selected={done} onPress={onPress} label={label} style={s.icon}>
      <Animated.View style={[s.ring, { opacity: ring.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 0.8, 0] }), transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.8, 2] }) }] }]} />
      <View style={[s.check, { borderColor: done ? C.ok : C.gold }]}>
        <Animated.View style={[s.checkFill, { transform: [{ scale: fill }] }]}><Ionicons name="checkmark" size={15} color={C.bg} /></Animated.View>
      </View>
    </Press>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  page: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 40, gap: 14, width: '100%', maxWidth: 760, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  button: { minHeight: 46, borderRadius: 12, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primary: { backgroundColor: C.gold },
  quiet: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card },
  icon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 99, borderWidth: 1, borderColor: C.border, paddingVertical: 8, paddingHorizontal: 14 },
  chipOn: { borderColor: C.gold, backgroundColor: C.goldDim },
  field: { backgroundColor: C.bg, color: C.text, fontFamily: F.body, fontSize: 16, borderRadius: 12, minHeight: 48, paddingVertical: 12, paddingHorizontal: 14, borderWidth: 1, borderColor: C.border },
  panel: { backgroundColor: C.card, borderRadius: 20, borderWidth: 1, borderColor: C.border, padding: 16, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.border },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  checkFill: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.ok, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: C.ok },
});
