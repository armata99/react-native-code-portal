import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

type PrimaryButtonProps = {
  label: string;
  isActive?: boolean;
  onPress: () => void;
};

export function PrimaryButton({ label, isActive, onPress }: PrimaryButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      style={[styles.button, isActive && styles.activeButton]}
      onPress={onPress}
    >
      <Text style={[styles.label, isActive && styles.activeLabel]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: '#0A84FF',
  },
  activeButton: { backgroundColor: '#E5E5EA' },
  label: { color: '#fff', fontWeight: '600' },
  activeLabel: { color: '#1C1C1E' },
});
