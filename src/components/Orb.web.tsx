import React, { Component, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useIsFocused } from '@react-navigation/native';
import * as THREE from 'three';
import Svg, { Circle, Ellipse } from 'react-native-svg';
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
  const { pointer } = useThree();
  const geometry = useMemo(() => {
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
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return g;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame((_, delta) => {
    if (group.current && !reduced) {
      const speed = state === 'thinking' ? 0.75 : state === 'listening' ? 0.45 : state === 'responding' ? 0.32 : 0.12;
      group.current.rotation.y += Math.min(delta, 1 / 30) * speed;
      group.current.rotation.x += (pointer.y * 0.12 - group.current.rotation.x) * 0.025;
      group.current.rotation.z += (pointer.x * 0.05 - group.current.rotation.z) * 0.018;
    }
  });
  const dim = state === 'offline' ? 0.38 : 1;
  const flash = state === 'error' ? '#B75A42' : state === 'success' ? '#FFE9A6' : C.goldSoft;
  return <group ref={group}>
    <mesh><sphereGeometry args={[1.18, 40, 40]} /><meshStandardMaterial color="#100F0D" roughness={0.72} metalness={0.15} emissive={flash} emissiveIntensity={state === 'success' ? 0.28 : 0.04} /></mesh>
    <points><primitive object={geometry} attach="geometry" /><pointsMaterial color={flash} size={0.018} transparent opacity={0.95 * dim} sizeAttenuation depthWrite={false} blending={THREE.AdditiveBlending} /></points>
  </group>;
}

function Rings({ state, reduced }: { state: OrbState; reduced: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (ref.current && !reduced) ref.current.rotation.z += Math.min(delta, 1 / 30) * (state === 'listening' ? 0.9 : state === 'thinking' ? 0.65 : 0.15);
  });
  const dim = state === 'offline' ? 0.35 : 1;
  return <group ref={ref}>{[[1.55,.20,.44],[1.68,-.42,-.18],[1.75,.58,.28]].map(([r,z,t],i)=><mesh key={i} rotation={[t,z,z]}><torusGeometry args={[r,0.008,6,128]} /><meshBasicMaterial color={C.goldSoft} transparent opacity={(i===0?0.58:0.38)*dim} blending={THREE.AdditiveBlending} /></mesh>)}</group>;
}

const WebFallback = ({size, state}:{size:number;state:OrbState}) => <View style={{width:size,height:size,alignItems:'center',justifyContent:'center'}}>
  <Svg width={size} height={size}><Circle cx={size/2} cy={size/2} r={size*.34} fill="#100F0D" stroke={state==='offline'?C.border:C.gold}/><Ellipse cx={size/2} cy={size/2} rx={size*.43} ry={size*.15} stroke={C.gold} strokeOpacity={state==='offline'?.22:.5} fill="none"/></Svg>
  {state==='offline'&&<Text style={{position:'absolute',bottom:2,color:C.danger,fontSize:11,fontWeight:'700'}}>Offline</Text>}
</View>;
class OrbCanvasBoundary extends Component<{fallback:ReactNode;children:ReactNode},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed?this.props.fallback:this.props.children;}
}

export function Orb({ size = 220, state = 'idle' }: { size?: number; state?: OrbState }) {
  const focused = useIsFocused();
  const [reduce, setReduce] = useState(false);
  // Static rendering has no WebGL context. Start on the safe SVG and mount Canvas only after the browser check.
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    const canvas = document.createElement('canvas');
    setSupported(Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl')));
    let reduceMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduce(reduceMedia.matches);
    update(); reduceMedia.addEventListener?.('change', update);
    return () => reduceMedia.removeEventListener?.('change', update);
  }, []);
  if (!focused) return <View accessible={false} style={{width:size,height:size}} />;
  if (!supported) return <WebFallback size={size} state={state}/>;
  return <View style={{ width:size,height:size,alignItems:'center',justifyContent:'center' }}>
    <OrbCanvasBoundary fallback={<WebFallback size={size} state={state}/> }>
      <Canvas dpr={1} frameloop="demand" camera={{ position:[0,0,4.3],fov:42 }} gl={{alpha:true,antialias:true}}>
        <FrameTicker />
        <ambientLight intensity={0.35}/><pointLight position={[3,3,4]} color={C.goldSoft} intensity={2.2}/>
        <Surface state={state} reduced={reduce}/><Rings state={state} reduced={reduce}/>
      </Canvas>
      {state==='offline'&&<Text style={{position:'absolute',bottom:2,color:C.danger,fontSize:11,fontWeight:'700'}}>Offline</Text>}
    </OrbCanvasBoundary>
  </View>;
}
