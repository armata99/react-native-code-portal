import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from './PrimaryButton';

type ProfileCardProps = {
  name: string;
  role: string;
  color: string;
};

function getInitials(name: string) {
  return name
    .split(' ')
    .map(part => part.charAt(0))
    .join('');
}

export function ProfileCard({ name, role, color }: ProfileCardProps) {
  const [isFollowing, setIsFollowing] = useState(false);

  return (
    <View style={styles.card}>
      <View style={[styles.avatar, { backgroundColor: color }]}>
        <Text style={styles.initials}>{getInitials(name)}</Text>
      </View>
      <View style={styles.details}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.role}>{role}</Text>
      </View>
      <PrimaryButton
        label={isFollowing ? 'Following' : 'Follow'}
        isActive={isFollowing}
        onPress={() => setIsFollowing(wasFollowing => !wasFollowing)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    marginBottom: 12,
    borderRadius: 16,
    backgroundColor: '#fff',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { color: '#fff', fontSize: 18, fontWeight: '700' },
  details: { flex: 1, marginHorizontal: 12 },
  name: { fontSize: 16, fontWeight: '600', color: '#1C1C1E' },
  role: { marginTop: 2, color: '#6E6E73' },
});
