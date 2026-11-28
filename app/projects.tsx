import { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Screen, Card } from '../src/ui';
import { C } from '../src/theme';
import { Milestone, Project, projectsRepository } from '../src/repositories';

const field = { backgroundColor: C.bg, color: C.text, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: C.border, marginTop: 8 } as const;
type MilestonesByProject = Record<string, Milestone[]>;

export default function Projects() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [milestones, setMilestones] = useState<MilestonesByProject>({});
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const load = useCallback(() => {
    const all = projectsRepository.list();
    setProjects(all);
    setMilestones(Object.fromEntries(all.map(project => [project.id, projectsRepository.milestones(project.id)])));
  }, []);
  useFocusEffect(load);

  const create = () => {
    if (!name.trim()) return;
    projectsRepository.create(name, description);
    setName(''); setDescription(''); load();
  };
  const addMilestone = (projectId: string) => {
    const title = (drafts[projectId] || '').trim();
    if (!title) return;
    projectsRepository.addMilestone(projectId, title);
    setDrafts(current => ({ ...current, [projectId]: '' })); load();
  };
  const remove = (project: Project) => {
    const confirm = () => { projectsRepository.remove(project.id); load(); };
    if (Platform.OS === 'web') { if (window.confirm(`Delete project “${project.name}” and its milestones?`)) confirm(); return; }
    Alert.alert('Delete project?', `${project.name} and its milestones will be removed.`, [
      { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: confirm },
    ]);
  };
  const removeMilestone = (item: Milestone) => {
    const confirm = () => { projectsRepository.removeMilestone(item.id); load(); };
    if (Platform.OS === 'web') { if (window.confirm(`Delete milestone “${item.title}”?`)) confirm(); return; }
    Alert.alert('Delete milestone?', item.title, [
      { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: confirm },
    ]);
  };

  return (
    <Screen title="Projects">
      <Card gold>
        <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>Start a project</Text>
        <TextInput value={name} onChangeText={setName} onSubmitEditing={create} placeholder="Project name" placeholderTextColor={C.muted} style={field} />
        <TextInput value={description} onChangeText={setDescription} placeholder="What are you working toward? (optional)" placeholderTextColor={C.muted} style={field} />
        <Pressable onPress={create} style={{ backgroundColor: C.gold, borderRadius: 12, padding: 12, marginTop: 10, alignItems: 'center' }}>
          <Text style={{ color: C.bg, fontWeight: '700' }}>Create project</Text>
        </Pressable>
      </Card>
      {projects.length === 0 && <Text style={{ color: C.muted }}>Your projects and milestones will appear here.</Text>}
      {projects.map(project => {
        const items = milestones[project.id] || [];
        const done = items.filter(item => item.done).length;
        const nextStatus = project.status === 'completed' ? 'active' : 'completed';
        return <Card key={project.id}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>{project.name}</Text>
              {!!project.description && <Text style={{ color: C.muted, marginTop: 4 }}>{project.description}</Text>}
              <Text style={{ color: C.goldSoft, marginTop: 7, textTransform: 'capitalize' }}>{project.status} · {done}/{items.length} milestones complete</Text>
            </View>
            <Pressable onPress={() => { projectsRepository.setStatus(project.id, nextStatus); load(); }} accessibilityLabel="Toggle project completion" style={{ padding: 6 }}>
              <Text style={{ color: C.goldSoft }}>{project.status === 'completed' ? 'Reopen' : 'Complete'}</Text>
            </Pressable>
            <Pressable onPress={() => remove(project)} accessibilityLabel="Delete project" style={{ padding: 6 }}><Text style={{ color: C.danger }}>Delete</Text></Pressable>
          </View>
          {items.map(item => <Pressable key={item.id} onPress={() => { projectsRepository.setMilestoneDone(item.id, !item.done); load(); }}
            onLongPress={() => removeMilestone(item)}
            style={{ paddingVertical: 9, borderTopWidth: 1, borderTopColor: C.border, marginTop: 7, flexDirection: 'row', gap: 8 }}>
            <Text style={{ color: item.done ? C.ok : C.gold }}>{item.done ? '✓' : '○'}</Text>
            <Text style={{ color: item.done ? C.muted : C.text, textDecorationLine: item.done ? 'line-through' : 'none', flex: 1 }}>{item.title}</Text>
          </Pressable>)}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 7 }}>
            <TextInput value={drafts[project.id] || ''} onChangeText={value => setDrafts(current => ({ ...current, [project.id]: value }))}
              onSubmitEditing={() => addMilestone(project.id)} placeholder="Add a milestone" placeholderTextColor={C.muted} style={[field, { flex: 1, marginTop: 0 }]} />
            <Pressable onPress={() => addMilestone(project.id)} style={{ borderRadius: 12, borderWidth: 1, borderColor: C.gold, paddingHorizontal: 14, justifyContent: 'center' }}>
              <Text style={{ color: C.gold }}>Add</Text>
            </Pressable>
          </View>
          {items.length > 0 && <Text style={{ color: C.muted, fontSize: 12, marginTop: 8 }}>Long press a milestone to remove it.</Text>}
        </Card>;
      })}
    </Screen>
  );
}
