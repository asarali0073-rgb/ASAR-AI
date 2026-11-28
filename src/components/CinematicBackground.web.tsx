import { useEffect, useRef } from 'react';
import { View } from 'react-native';

export function CinematicBackground() {
  const glow = useRef<any>(null);
  useEffect(() => {
    let frame = 0;
    const move = (event: MouseEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!glow.current) return;
        glow.current.style.transform = `translate(${event.clientX * 0.018}px, ${event.clientY * 0.018}px)`;
      });
    };
    window.addEventListener('mousemove', move);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('mousemove', move); };
  }, []);
  return (
    <View pointerEvents="none" style={{position:'absolute',inset:0 as any,overflow:'hidden',backgroundColor:'#050505'}}>
      <View ref={glow} style={{position:'absolute',width:620,height:620,borderRadius:310,right:-220,top:-280,backgroundColor:'rgba(214,173,98,0.055)',boxShadow:'0 0 180px rgba(214,173,98,0.12)' as any}} />
      <View style={{position:'absolute',width:430,height:430,borderRadius:215,left:-260,bottom:-180,backgroundColor:'rgba(214,173,98,0.04)',boxShadow:'0 0 160px rgba(214,173,98,0.08)' as any}} />
      {Array.from({length:18},(_,i)=><View key={i} style={{position:'absolute',width:i%3?2:3,height:i%3?2:3,borderRadius:3,left:`${(i*37)%96}%` as any,top:`${(i*53)%92}%` as any,backgroundColor:'rgba(242,214,155,.5)',boxShadow:'0 0 8px rgba(214,173,98,.8)' as any}}/>)}
    </View>
  );
}
