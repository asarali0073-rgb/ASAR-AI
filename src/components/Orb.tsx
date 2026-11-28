import React, { Component, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Canvas, useFrame, useThree } from '@react-three/fiber/native';
import * as THREE from 'three';
import Svg, { Circle, Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { C } from '../theme';

export type OrbState = 'idle' | 'listening' | 'thinking' | 'responding' | 'success' | 'error' | 'offline';

function FrameTicker() {
  const invalidate = useThree(s => s.invalidate);
  useEffect(() => {
    invalidate();
    const timer = setInterval(invalidate, 1000 / 30);
    return () => clearInterval(timer);
  }, [invalidate]);
  return null;
}

function Surface({ state, reduced }: { state: OrbState; reduced: boolean }) {
  const group = useRef<THREE.Group>(null);
  const surface = useMemo(() => {
    const positions = new Float32Array(4200 * 3);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < 4200; i++) {
      const y = 1 - (i + 0.5) * (2 / 4200);
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const a = golden * i;
      positions[i * 3] = Math.cos(a) * r * 1.28;
      positions[i * 3 + 1] = y * 1.28;
      positions[i * 3 + 2] = Math.sin(a) * r * 1.28;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geometry;
  }, []);
  useEffect(() => () => { surface.dispose(); }, [surface]);
  useFrame((_, delta) => {
    if (!group.current || reduced) return;
    const speed = state === 'thinking' ? 0.75 : state === 'listening' ? 0.45 : state === 'responding' ? 0.32 : 0.12;
    group.current.rotation.y += Math.min(delta, 1 / 30) * speed;
  });
  const dim = state === 'offline' ? 0.38 : 1;
  const flash = state === 'error' ? '#B75A42' : state === 'success' ? '#FFE9A6' : C.goldSoft;
  return (
    <group ref={group}>
      <mesh>
        <sphereGeometry args={[1.18, 40, 40]} />
        <meshStandardMaterial color="#100F0D" roughness={0.72} metalness={0.15} emissive={flash} emissiveIntensity={state === 'success' ? 0.28 : 0.04} />
      </mesh>
      <points>
        <primitive object={surface} attach="geometry" />
        <pointsMaterial color={flash} size={0.018} transparent opacity={0.95 * dim} sizeAttenuation depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
      <mesh>
        <sphereGeometry args={[1.31, 32, 32]} />
        <meshBasicMaterial color={C.gold} transparent opacity={0.055 * dim} side={THREE.BackSide} blending={THREE.AdditiveBlending} />
      </mesh>
    </group>
  );
}

function Rings({ state, reduced }: { state: OrbState; reduced: boolean }) {
  const group = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (!group.current || reduced) return;
    const speed = state === 'listening' ? 0.9 : state === 'thinking' ? 0.65 : 0.15;
    group.current.rotation.z += Math.min(delta, 1 / 30) * speed;
  });
  const dim = state === 'offline' ? 0.35 : 1;
  return (
    <group ref={group}>
      {[
        [0.20, 1.55, 0.44],
        [-0.42, 1.68, -0.18],
        [0.58, 1.75, 0.28],
      ].map(([z, radius, tilt], i) => (
        <mesh key={i} rotation={[tilt, z, z]} >
          <torusGeometry args={[radius, 0.008, 6, 128]} />
          <meshBasicMaterial color={C.goldSoft} transparent opacity={(i === 0 ? 0.58 : 0.38) * dim} blending={THREE.AdditiveBlending} />
        </mesh>
      ))}
    </group>
  );
}

function Dust({ reduced, state }: { reduced: boolean; state: OrbState }) {
  const ref = useRef<THREE.Points>(null);
  const geometry = useMemo(() => {
    const p = new Float32Array(220 * 3);
    for (let i = 0; i < 220; i++) {
      const r = 1.7 + Math.random() * 0.8;
      const a = Math.random() * Math.PI * 2;
      p[i * 3] = Math.cos(a) * r;
      p[i * 3 + 1] = (Math.random() - 0.5) * 2.5;
      p[i * 3 + 2] = Math.sin(a) * r;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    return g;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame((_, delta) => {
    if (ref.current && !reduced) ref.current.rotation.y += Math.min(delta, 1 / 30) * (state === 'thinking' ? 0.28 : 0.06);
  });
  return (
    <points ref={ref}>
      <primitive object={geometry} attach="geometry" />
      <pointsMaterial color={C.goldSoft} size={0.012} transparent opacity={0.5} sizeAttenuation depthWrite={false} />
    </points>
  );
}

const SvgFallback = ({ size, state }: { size: number; state: OrbState }) => (
  <Svg width={size} height={size}>
    <Defs>
      <RadialGradient id="fallback-core" cx="50%" cy="50%" rx="50%" ry="50%">
        <Stop offset="0" stopColor="#2A2116" /><Stop offset="1" stopColor="#060504" />
      </RadialGradient>
    </Defs>
    <Circle cx={size / 2} cy={size / 2} r={size * 0.34} fill="url(#fallback-core)" stroke={C.gold} strokeWidth={1} />
    <Ellipse cx={size / 2} cy={size / 2} rx={size * 0.43} ry={size * 0.15} stroke={C.gold} strokeOpacity={state === 'offline' ? 0.2 : 0.5} fill="none" />
  </Svg>
);

class OrbCanvasBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export function Orb({ size = 220, state = 'idle' }: { size?: number; state?: OrbState }) {
  const focused = useIsFocused();
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then(v => mounted && setReduce(v)).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('change', v => mounted && setReduce(v));
    return () => { mounted = false; sub?.remove?.(); };
  }, []);

  return (
    <View accessible={false} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {focused ? (
        <OrbCanvasBoundary fallback={<SvgFallback size={size} state={state} />}>
          <Canvas frameloop="demand" camera={{ position: [0, 0, 4.3], fov: 42 }} gl={{ alpha: true, antialias: true }} style={{ width: size, height: size }}>
            <FrameTicker />
            <ambientLight intensity={0.35} />
            <pointLight position={[3, 3, 4]} color={C.goldSoft} intensity={2.2} />
            <Surface state={state} reduced={reduce} />
            <Rings state={state} reduced={reduce} />
            <Dust state={state} reduced={reduce} />
          </Canvas>
        </OrbCanvasBoundary>
      ) : <SvgFallback size={size} state={state} />}
      {state === 'offline' && <Text style={{ position: 'absolute', bottom: 2, color: C.danger, fontSize: 11, fontWeight: '700' }}>Offline</Text>}
    </View>
  );
}
