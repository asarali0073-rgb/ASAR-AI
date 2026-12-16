import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, useWindowDimensions } from 'react-native';

export const native = Platform.OS !== 'web';
export const spring = (v: Animated.Value, toValue: number, bounciness = 6) =>
  Animated.spring(v, { toValue, useNativeDriver: native, speed: 18, bounciness });
export const ease = (v: Animated.Value, toValue: number, duration = 260) =>
  Animated.timing(v, { toValue, duration, easing: Easing.out(Easing.cubic), useNativeDriver: native });

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => sub?.remove?.();
  }, []);
  return reduced;
}

/** False on the first render, so statically exported HTML and the browser agree before switching layout. */
export function useWide(min = 900) {
  const { width } = useWindowDimensions();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready && width >= min;
}
