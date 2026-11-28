import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { C } from '../../src/theme';
import { View } from 'react-native';

const icon = (name: any) => ({ color, size }: { color: string; size: number }) => <Ionicons name={name} color={color} size={size} />;

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: C.gold, tabBarInactiveTintColor: C.muted,
      tabBarStyle: { backgroundColor:C.bg,borderTopColor:'rgba(214,173,98,.32)',borderTopWidth:1,height:76,paddingTop:7,paddingBottom:7,shadowColor:C.gold,shadowOpacity:.12,shadowRadius:18 },
      tabBarLabelStyle: { fontSize: 11, fontWeight: '600' } }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('home') }} />
      <Tabs.Screen name="chat" options={{ title: 'Assistant', tabBarIcon: ({color,size}) => (
        <View style={{ width:36,height:36,borderRadius:18,transform:[{translateY:-4}],backgroundColor:'#17120A',borderWidth:1.25,borderColor:C.gold,alignItems:'center',justifyContent:'center',shadowColor:C.gold,shadowOpacity:.22,shadowRadius:7,elevation:4 }}>
          <Ionicons name="sparkles" color={C.goldSoft} size={18}/>
        </View>
      ) }} />
      <Tabs.Screen name="notes" options={{ title: 'Notes', tabBarIcon: icon('document-text-outline') }} />
      <Tabs.Screen name="tasks" options={{ title: 'Tasks', tabBarIcon: icon('checkmark-circle-outline') }} />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: icon('ellipsis-horizontal') }} />
    </Tabs>
  );
}
