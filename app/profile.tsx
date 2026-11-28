import { useEffect, useState } from 'react';
import { Alert, Image, Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card } from '../src/ui';
import { C } from '../src/theme';
import { q, x } from '../src/db';
import * as SecureStore from '../src/secureStore';
import { notificationAgent } from '../src/notificationAgent';

type Profile = {
  name:string; email:string; phone:string; birthdate:string; gender:string; location:string;
  university:string; department:string; degree:string; semester:string; student_id:string;
  photo_uri:string; timezone:string;
};

const field = {
  backgroundColor:'#0E0E10', color:C.text, borderRadius:14, borderWidth:1, borderColor:C.border,
  paddingHorizontal:14,paddingVertical:12,marginTop:8,
} as const;

export default function ProfileScreen() {
  const router = useRouter();
  const original = q<Profile>('SELECT * FROM profile LIMIT 1')[0] as Profile;
  const [profile,setProfile] = useState<Profile>(original || {name:'Asar',timezone:'',email:'',phone:'',birthdate:'',gender:'',location:'',university:'',department:'',degree:'',semester:'',student_id:'',photo_uri:''});
  const [draft,setDraft] = useState<Profile>(profile);
  const [editing,setEditing] = useState(false);
  const [notifications,setNotifications] = useState(true);
  const [privacy,setPrivacy] = useState(true);
  const [passwords,setPasswords] = useState({current:'',next:'',confirm:''});

  useEffect(() => {
    SecureStore.getItemAsync('profile_notifications').then(v => setNotifications(v !== 'off'));
    SecureStore.getItemAsync('profile_privacy').then(v => setPrivacy(v !== 'off'));
  }, []);

  const set = (key:keyof Profile,value:string) => setDraft(p => ({...p,[key]:value}));
  const save = () => {
    x('UPDATE profile SET name=?,email=?,phone=?,birthdate=?,gender=?,location=?,university=?,department=?,degree=?,semester=?,student_id=?,photo_uri=? WHERE id=?',
      draft.name.trim(),draft.email.trim(),draft.phone.trim(),draft.birthdate.trim(),draft.gender.trim(),draft.location.trim(),
      draft.university.trim(),draft.department.trim(),draft.degree.trim(),draft.semester.trim(),draft.student_id.trim(),draft.photo_uri,'me');
    setProfile(draft); setEditing(false);
    Alert.alert('Profile updated','Your changes were saved successfully.');
  };
  const cancel = () => { setDraft(profile); setEditing(false); };
  const pickPhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert('Permission needed','Allow photo library access to change your profile picture.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:true,aspect:[1,1],quality:.82});
    if (!result.canceled) setDraft(p => ({...p,photo_uri:result.assets[0].uri}));
  };
  const changeNotifications = async (value:boolean) => {
    const previous = notifications;
    setNotifications(value);
    try {
      await notificationAgent.setEnabled(value);
      if (!value && Platform.OS !== 'web') Alert.alert('Notifications turned off', 'Scheduled reminders were canceled. You can turn notifications back on any time.');
    } catch (error:any) {
      setNotifications(previous);
      Alert.alert('Could not update notifications', error?.message ?? 'Please try again.');
    }
  };
  const changePrivacy = (value:boolean) => { setPrivacy(value); SecureStore.setItemAsync('profile_privacy',value?'on':'off'); };
  const updatePassword = async () => {
    if (passwords.next.length < 6) { Alert.alert('Password too short','Use at least 6 characters.'); return; }
    if (passwords.next !== passwords.confirm) { Alert.alert('Passwords do not match','Confirm your new password again.'); return; }
    await SecureStore.setItemAsync('local_password',passwords.next);
    setPasswords({current:'',next:'',confirm:''});
    Alert.alert('Password updated','Your local password setting was saved.');
  };
  const logout = () => {
    const action = () => { SecureStore.setItemAsync('api_token','').finally(() => router.replace('/(tabs)/more')); };
    if (Platform.OS === 'web') { if (window.confirm('Log out and remove the saved app access token?')) action(); }
    else Alert.alert('Log out','Remove the saved app access token?',[{text:'Cancel',style:'cancel'},{text:'Log out',style:'destructive',onPress:action}]);
  };

  const Input = ({label,keyName,placeholder='',secure=false}:{label:string;keyName:keyof Profile;placeholder?:string;secure?:boolean}) => (
    <View style={{flex:1,minWidth:220}}>
      <Text style={{color:C.muted,fontSize:12,marginBottom:2}}>{label}</Text>
      <TextInput value={draft[keyName]} onChangeText={v=>set(keyName,v)} placeholder={placeholder} placeholderTextColor={C.muted}
        editable={editing} secureTextEntry={secure} style={[field,!editing&&{opacity:.78}]} />
    </View>
  );

  return (
    <Screen scroll>
      <View style={{flexDirection:'row',alignItems:'center',gap:12}}>
        <Pressable onPress={()=>router.back()} accessibilityLabel="Go back" style={{width:42,height:42,borderRadius:21,borderWidth:1,borderColor:C.border,backgroundColor:C.card,alignItems:'center',justifyContent:'center'}}>
          <Ionicons name="arrow-back" size={20} color={C.goldSoft}/>
        </Pressable>
        <Text style={{color:C.text,fontSize:22,fontWeight:'800',flex:1}}>Profile</Text>
        {!editing ? <Pressable onPress={()=>setEditing(true)} style={{borderRadius:12,borderWidth:1,borderColor:C.gold,paddingHorizontal:14,paddingVertical:9}}><Text style={{color:C.goldSoft,fontWeight:'700'}}>Edit Profile</Text></Pressable>
        : <View style={{flexDirection:'row',gap:8}}><Pressable onPress={cancel} style={{borderRadius:12,paddingHorizontal:12,paddingVertical:9,borderWidth:1,borderColor:C.border}}><Text style={{color:C.muted}}>Cancel</Text></Pressable><Pressable onPress={save} style={{borderRadius:12,paddingHorizontal:12,paddingVertical:9,backgroundColor:C.gold}}><Text style={{color:C.bg,fontWeight:'800'}}>Save</Text></Pressable></View>}
      </View>

      <Card gold>
        <View style={{alignItems:'center',gap:10}}>
          {draft.photo_uri ? <Image source={{uri:draft.photo_uri}} style={{width:118,height:118,borderRadius:59,borderWidth:2,borderColor:C.gold}}/> :
            <View style={{width:118,height:118,borderRadius:59,borderWidth:2,borderColor:C.gold,backgroundColor:'#18150F',alignItems:'center',justifyContent:'center'}}>
              <Text style={{color:C.goldSoft,fontSize:44,fontWeight:'800'}}>{(draft.name||'A').slice(0,1).toUpperCase()}</Text>
            </View>}
          {editing && <View style={{flexDirection:'row',gap:8}}>
            <Pressable onPress={pickPhoto} style={{borderRadius:12,backgroundColor:C.gold,paddingHorizontal:12,paddingVertical:8}}><Text style={{color:C.bg,fontWeight:'800'}}>Change photo</Text></Pressable>
            {draft.photo_uri ? <Pressable onPress={()=>set('photo_uri','')} style={{borderRadius:12,borderWidth:1,borderColor:C.border,paddingHorizontal:12,paddingVertical:8}}><Text style={{color:C.muted}}>Remove</Text></Pressable>:null}
          </View>}
          <Text style={{color:C.text,fontSize:24,fontWeight:'800'}}>{draft.name || 'Your Name'}</Text>
          <Text style={{color:C.goldSoft}}>{draft.department || draft.email || 'ASAR-AI student'}</Text>
        </View>
      </Card>

      <Card><Text style={{color:C.text,fontSize:18,fontWeight:'800',marginBottom:12}}>Personal Information</Text>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>
          <Input label="Full Name" keyName="name"/><Input label="Email Address" keyName="email" placeholder="name@example.com"/>
          <Input label="Phone Number" keyName="phone"/><Input label="Date of Birth" keyName="birthdate" placeholder="YYYY-MM-DD"/>
          <Input label="Gender" keyName="gender"/><Input label="Location" keyName="location"/>
        </View>
      </Card>

      <Card><Text style={{color:C.text,fontSize:18,fontWeight:'800',marginBottom:12}}>Academic Information</Text>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>
          <Input label="University Name" keyName="university"/><Input label="Department" keyName="department"/>
          <Input label="Degree Program" keyName="degree"/><Input label="Semester" keyName="semester"/>
          <Input label="Student ID" keyName="student_id"/>
        </View>
      </Card>

      <Card><Text style={{color:C.text,fontSize:18,fontWeight:'800',marginBottom:12}}>Account Settings</Text>
        <View style={{gap:10}}>
          <View style={{flexDirection:'row',alignItems:'center'}}><Ionicons name="notifications-outline" size={20} color={C.gold}/><Text style={{color:C.text,flex:1,marginLeft:10}}>Notifications</Text><Switch value={notifications} onValueChange={changeNotifications} trackColor={{true:C.gold}}/></View>
          <View style={{flexDirection:'row',alignItems:'center'}}><Ionicons name="shield-checkmark-outline" size={20} color={C.gold}/><Text style={{color:C.text,flex:1,marginLeft:10}}>Share privacy settings</Text><Switch value={privacy} onValueChange={changePrivacy} trackColor={{true:C.gold}}/></View>
        </View>
        <View style={{height:1,backgroundColor:C.border,marginVertical:16}}/>
        <Text style={{color:C.goldSoft,fontWeight:'800',marginBottom:8}}>Change local password</Text>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:10}}>
          <TextInput value={passwords.current} onChangeText={v=>setPasswords(p=>({...p,current:v}))} placeholder="Current password" placeholderTextColor={C.muted} secureTextEntry style={{...field,minWidth:220,flex:1}}/>
          <TextInput value={passwords.next} onChangeText={v=>setPasswords(p=>({...p,next:v}))} placeholder="New password" placeholderTextColor={C.muted} secureTextEntry style={{...field,minWidth:220,flex:1}}/>
          <TextInput value={passwords.confirm} onChangeText={v=>setPasswords(p=>({...p,confirm:v}))} placeholder="Confirm password" placeholderTextColor={C.muted} secureTextEntry style={{...field,minWidth:220,flex:1}}/>
        </View>
        <Pressable onPress={updatePassword} style={{alignSelf:'flex-start',marginTop:10,borderRadius:12,borderWidth:1,borderColor:C.gold,paddingHorizontal:14,paddingVertical:9}}><Text style={{color:C.goldSoft,fontWeight:'800'}}>Update Password</Text></Pressable>
      </Card>

      <Pressable onPress={logout} style={{borderRadius:16,borderWidth:1,borderColor:'#7A3A34',backgroundColor:'#1D1110',paddingVertical:14,alignItems:'center',marginBottom:20}}>
        <Text style={{color:'#E98A7E',fontWeight:'800'}}>Logout</Text>
      </Pressable>
    </Screen>
  );
}
