import React, { useState } from 'react';
import { ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';
import { ProfileCard } from './components/ProfileCard';
import { TaskRow } from './components/TaskRow';

type Task = { id: string; title: string; isDone: boolean };

const INITIAL_TASKS: Task[] = [
  { id: 'toggle', title: 'Turn Code Portal on from the dev menu', isDone: false },
  { id: 'tap', title: 'Tap a view to see where it is written', isDone: false },
  { id: 'open', title: 'Open that line in VS Code', isDone: false },
  { id: 'claude', title: 'Send the line to Claude Code', isDone: false },
  { id: 'caller', title: 'Tap the path, then "Find caller"', isDone: false },
];

function TaskList() {
  const [tasks, setTasks] = useState(INITIAL_TASKS);

  const toggleTask = (id: string) =>
    setTasks(current =>
      current.map(task =>
        task.id === id ? { ...task, isDone: !task.isDone } : task,
      ),
    );

  return (
    <View style={styles.list}>
      {tasks.map(task => (
        <TaskRow
          key={task.id}
          title={task.title}
          isDone={task.isDone}
          onToggle={() => toggleTask(task.id)}
        />
      ))}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      <SafeAreaView style={styles.screen}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>Code Portal</Text>
          <Text style={styles.hint}>
            Open the dev menu, choose “Toggle Code Portal”, then tap anything on
            this screen.
          </Text>
          <Text style={styles.sectionTitle}>People</Text>
          <ProfileCard name="Sara Kim" role="Designer" color="#FF9F0A" />
          <ProfileCard name="Leo Park" role="Engineer" color="#30B0C7" />
          <Text style={styles.sectionTitle}>Things to try</Text>
          <TaskList />
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F2F2F7' },
  content: { padding: 20 },
  title: { fontSize: 32, fontWeight: '800', color: '#1C1C1E' },
  hint: { marginTop: 8, fontSize: 15, lineHeight: 21, color: '#3A3A3C' },
  sectionTitle: {
    marginTop: 28,
    marginBottom: 10,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.5,
    color: '#6E6E73',
    textTransform: 'uppercase',
  },
  list: { borderRadius: 16, overflow: 'hidden' },
});
