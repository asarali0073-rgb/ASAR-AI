import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Button, Check, Empty, Field, IconButton, Panel, Screen, T, Unfold } from '../../src/ui';
import { C } from '../../src/theme';
import { Milestone, Project, projectsRepository as repo } from '../../src/repositories';
import { confirmDelete, toast } from '../../src/feedback';
import { useReducedMotion, useWide } from '../../src/motion';

function Progress({ done, total }: { done: number; total: number }) {
  const to = total ? done / total : 0; const v = useRef(new Animated.Value(to)).current; const reduced = useReducedMotion();
  useEffect(() => { if (reduced) v.setValue(to); else Animated.spring(v, { toValue: to, useNativeDriver: false, bounciness: 4 }).start(); }, [to, reduced, v]);
  return <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: done }} style={{ height: 6, borderRadius: 3, backgroundColor: C.surface, overflow: 'hidden' }}>
    <Animated.View style={{ height: 6, borderRadius: 3, backgroundColor: total && done === total ? C.ok : C.gold, width: v.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'], extrapolate: 'clamp' }) }} />
  </View>;
}

export default function Projects() {
  const [projects, setProjects] = useState<Project[]>([]); const [steps, setSteps] = useState<Record<string, Milestone[]>>({});
  const [name, setName] = useState(''); const [description, setDescription] = useState(''); const [drafts, setDrafts] = useState<Record<string, string>>({});
  const wide = useWide();
  const load = useCallback(() => { const all = repo.list(); setProjects(all); setSteps(Object.fromEntries(all.map(p => [p.id, repo.milestones(p.id)]))); }, []);
  useFocusEffect(load);
  const create = () => { if (!name.trim()) return toast('Give the project a name first.', 'error'); repo.create(name, description); setName(''); setDescription(''); load(); toast('Project created'); };
  const addStep = (id: string) => { const title = (drafts[id] || '').trim(); if (!title) return; repo.addMilestone(id, title); setDrafts(d => ({ ...d, [id]: '' })); load(); };

  return (
    <Screen title="Projects" back={!wide}>
      <Panel>
        <Field value={name} onChangeText={setName} onSubmitEditing={create} maxLength={120} placeholder="Name a new project" />
        {!!name && <Unfold style={{ gap: 12 }}><Field value={description} onChangeText={setDescription} placeholder="What does finished look like? (optional)" /><Button title="Create project" onPress={create} /></Unfold>}
      </Panel>
      {projects.length === 0 && <Empty>No projects yet. Create one above, then break it into milestones.</Empty>}
      {projects.map(p => {
        const items = steps[p.id] || []; const done = items.filter(i => i.done).length; const finished = p.status === 'completed';
        return <Panel key={p.id}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}><T v="heading" color={finished ? C.muted : C.text}>{p.name}</T>{!!p.description && <T color={C.muted}>{p.description}</T>}</View>
            <IconButton name="trash-outline" label={`Delete ${p.name}`} onPress={() => confirmDelete('Delete this project?', `${p.name} and its milestones will be removed.`, () => { repo.remove(p.id); load(); toast('Project deleted'); })} />
          </View>
          {items.length > 0 && <><Progress done={done} total={items.length} /><T v="small">{done} of {items.length} milestones done</T></>}
          {items.map(i => <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Check done={!!i.done} label={i.title} onPress={() => { repo.setMilestoneDone(i.id, !i.done); load(); }} />
            <T style={{ flex: 1, textDecorationLine: i.done ? 'line-through' : 'none' }} color={i.done ? C.muted : C.text}>{i.title}</T>
            <IconButton name="close" label={`Delete milestone ${i.title}`} onPress={() => confirmDelete('Delete this milestone?', i.title, () => { repo.removeMilestone(i.id); load(); })} />
          </View>)}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Field value={drafts[p.id] || ''} onChangeText={v => setDrafts(d => ({ ...d, [p.id]: v }))} onSubmitEditing={() => addStep(p.id)} maxLength={200} placeholder="Add a milestone" style={{ flex: 1, minWidth: 0 }} />
            <Button title="Add" kind="quiet" onPress={() => addStep(p.id)} />
          </View>
          <Button title={finished ? 'Reopen project' : 'Mark project complete'} kind="quiet" onPress={() => { repo.setStatus(p.id, finished ? 'active' : 'completed'); load(); toast(finished ? 'Project reopened' : 'Project completed'); }} />
        </Panel>;
      })}
    </Screen>
  );
}
