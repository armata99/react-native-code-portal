import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type TaskRowProps = {
  title: string;
  isDone: boolean;
  onToggle: () => void;
};

export function TaskRow({ title, isDone, onToggle }: TaskRowProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: isDone }}
      style={styles.row}
      onPress={onToggle}
    >
      <View style={[styles.checkbox, isDone && styles.checkedBox]}>
        {isDone && <Text style={styles.checkmark}>✓</Text>}
      </View>
      <Text style={[styles.title, isDone && styles.doneTitle]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#D1D1D6',
    backgroundColor: '#fff',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#0A84FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkedBox: { backgroundColor: '#0A84FF' },
  checkmark: { color: '#fff', fontSize: 13, fontWeight: '700' },
  title: { flex: 1, marginStart: 12, fontSize: 15, color: '#1C1C1E' },
  doneTitle: { color: '#8E8E93', textDecorationLine: 'line-through' },
});
