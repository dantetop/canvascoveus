
import React from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { useLocalSearchParams, useFocusEffect } from 'expo-router';
import UserProfile from '../components/UserProfile';
import AuthGuard from '../components/AuthGuard';

export default function UserProfileScreen() {
  const { userId } = useLocalSearchParams<{ userId: string }>();

  if (!userId) {
    return (
      <View style={styles.container}>
        <Text>User not found</Text>
      </View>
    );
  }

  return (
    <AuthGuard>
      <View style={styles.container}>
        <UserProfile userId={userId} isCurrentUser={false} />
      </View>
    </AuthGuard>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
});
