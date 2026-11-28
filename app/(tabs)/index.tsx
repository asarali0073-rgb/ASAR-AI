import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { Link, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card } from '../../src/ui';
import { C } from '../../src/theme';
import { q, todayClasses, nextClass, pendingCount, Cls } from '../../src/db';
import { Orb } from '../../src/components/Orb';
import { CinematicBackground } from '../../src/components/CinematicBackground';
import Svg, { Circle } from 'react-native-svg';

export default function Home() {
  const entrance = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(entrance,{toValue:1,duration:520,useNativeDriver:true}).start(); },[entrance]);
  const [d, setD] = useState({
    name: 'Asar', classes: [] as Cls[], next: undefined as Cls | undefined, pending: 0, notes: 0, done: 0, total: 0,
  });
  useFocusEffect(useCallback(() => {
    const totals = q<{ total: number; done: number }>('SELECT COUNT(*) total, COALESCE(SUM(done),0) done FROM tasks')[0];
    setD({
      name: q<{ name: string }>('SELECT name FROM profile LIMIT 1')[0]?.name ?? 'Asar',
      classes: todayClasses(), next: nextClass(), pending: pendingCount(),
      notes: q<{ n: number }>("SELECT COUNT(*) n FROM notes WHERE date(created_at)=date('now')")[0]?.n ?? 0,
      done: totals?.done ?? 0, total: totals?.total ?? 0,
    });
  }, []));

  const dateLabel = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date());
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning,' : hour < 18 ? 'Good afternoon,' : 'Good evening,';
  const pct = d.total ? Math.round((d.done / d.total) * 100) : 0;
  const nextIn = d.next ? (() => {
    const [h, m] = d.next.start_time.split(':').map(Number);
    const minutes = h * 60 + m - (new Date().getHours() * 60 + new Date().getMinutes());
    if (minutes <= 0) return 'Now';
    if (minutes < 60) return `In ${minutes}m`;
    const hours = Math.floor(minutes / 60);
    return `In ${hours}h${minutes % 60 ? ` ${minutes % 60}m` : ''}`;
  })() : null;

  return (
    <Screen>
      <CinematicBackground />
      <Animated.View style={{opacity:entrance,transform:[{translateY:entrance.interpolate({inputRange:[0,1],outputRange:[18,0]})}]}}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 }}>
        <View style={{flexDirection:'row',alignItems:'center',gap:10}}>
          <View style={{width:34,height:34,borderRadius:17,borderWidth:1,borderColor:C.gold,backgroundColor:'#17120A',alignItems:'center',justifyContent:'center',shadowColor:C.gold,shadowOpacity:.35,shadowRadius:12}}><Ionicons name="sparkles" size={17} color={C.goldSoft}/></View>
          <Text style={{ color: C.goldSoft, fontSize: 18, fontWeight: '800', letterSpacing: 1.4 }}>ASAR-AI</Text>
        </View>
        <Link href="/(tabs)/more" asChild>
          <Pressable accessibilityLabel="Notifications and settings" accessibilityRole="button"
            style={{ width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="notifications-outline" size={19} color={C.goldSoft} />
          </Pressable>
        </Link>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.text, fontSize: 26, fontWeight: '400' }}>{greeting}</Text>
          <Text style={{ color: C.text, fontSize: 36, fontWeight: '700' }}>{d.name}</Text>
          <View style={{ height: 3, width: 70, backgroundColor: C.gold, borderRadius: 2, marginTop: 4 }} />
          <Text style={{ color: C.goldSoft, fontSize: 15, marginTop: 10 }}>Your AI workspace</Text>
        </View>
        <Orb size={170} />
      </View>

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Ionicons name="calendar-outline" size={20} color={C.goldSoft} />
          <Text style={{ color: C.text, fontSize: 15, flex: 1 }}>{dateLabel}</Text>
          <Ionicons name="chevron-forward" size={18} color={C.muted} />
        </View>
      </Card>

      <Link href="/(tabs)/chat" asChild>
        <Pressable accessibilityRole="button" accessibilityLabel="Open AI assistant"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.gold, padding: 16 }}>
          <Ionicons name="sparkles" size={26} color={C.gold} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>AI Assistant</Text>
            <Text style={{ color: C.muted, marginTop: 2 }}>Ask anything, get things done…</Text>
          </View>
          <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="arrow-forward" size={20} color={C.bg} />
          </View>
        </Pressable>
      </Link>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Link href="/schedule" asChild>
          <Pressable accessibilityRole="button" accessibilityLabel="Open classes" style={{ flex: 1 }}>
            <Card>
              <Ionicons name="school-outline" size={22} color={C.gold} />
              <Text style={{ color: C.text, fontSize: 17, fontWeight: '700', marginTop: 10 }}>Classes</Text>
              <Text style={{ color: C.muted, marginTop: 2 }}>Today • {d.classes.length} {d.classes.length === 1 ? 'class' : 'classes'}</Text>
            </Card>
          </Pressable>
        </Link>
        <Link href="/(tabs)/tasks" asChild>
          <Pressable accessibilityRole="button" accessibilityLabel="Open tasks" style={{ flex: 1 }}>
            <Card>
              <Ionicons name="checkbox-outline" size={22} color={C.gold} />
              <Text style={{ color: C.text, fontSize: 17, fontWeight: '700', marginTop: 10 }}>Tasks</Text>
              <Text style={{ color: C.muted, marginTop: 2 }}>{d.pending} pending</Text>
            </Card>
          </Pressable>
        </Link>
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
        <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>Quick overview</Text>
      </View>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 68, height: 68, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={68} height={68} style={{position:'absolute'}}>
              <Circle cx={34} cy={34} r={28} stroke={C.border} strokeWidth={5} fill="none" />
              {d.total > 0 ? <Circle cx={34} cy={34} r={28} stroke={C.gold} strokeWidth={5} fill="none"
                strokeDasharray={`${2 * Math.PI * 28}`} strokeDashoffset={`${2 * Math.PI * 28 * (1 - pct / 100)}`}
                strokeLinecap="round" rotation={-90} origin="34, 34" /> : null}
            </Svg>
            <Text style={{ color: C.text, fontWeight: '700', fontSize:12 }}>{d.total ? `${pct}%` : '—'}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.text, fontSize: 16, fontWeight: '700' }}>Task progress</Text>
            <Text style={{ color: C.muted, marginTop: 3 }}>{d.total ? `${d.done} of ${d.total} tasks done` : 'Add tasks to see your progress.'}</Text>
          </View>
        </View>
      </Card>

      <Card gold>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <Ionicons name="time-outline" size={18} color={C.goldSoft} />
          <Text style={{ color: C.goldSoft, fontSize: 12, fontWeight: '700', letterSpacing: 1.5, flex: 1 }}>UPCOMING</Text>
          <Text style={{ color: C.muted, fontSize: 12 }}>{d.notes} {d.notes === 1 ? 'note' : 'notes'} today</Text>
        </View>
        <Text style={{ color: C.text, fontSize: 19, fontWeight: '700' }}>{d.next?.subject ?? 'You are all clear'}</Text>
        <View style={{ flexDirection:'row', alignItems:'center', justifyContent:'space-between', marginTop:4 }}>
          <Text style={{ color: C.muted }}>{d.next ? `${d.next.start_time} – ${d.next.end_time}` : 'No more classes today.'}</Text>
          {nextIn ? <View style={{ borderRadius:10, backgroundColor:C.gold,paddingHorizontal:10,paddingVertical:5 }}><Text style={{ color:C.bg,fontSize:12,fontWeight:'700' }}>{nextIn}</Text></View> : null}
        </View>
      </Card>
      </Animated.View>
    </Screen>
  );
}
