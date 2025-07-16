import React from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useTheme } from '@components/ThemeSettings';
import AuthGuard from '@components/AuthGuard';
import UserProfile from '@components/UserProfile';

export default function UserProfileScreen() {
  const { userId } = useLocalSearchParams<{ userId?: string }>();
  const { colors } = useTheme();

  const safeUserId = userId?.trim();

  return (
    <AuthGuard>
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {safeUserId ? (
          <UserProfile userId={safeUserId} isCurrentUser={false} />
        ) : (
          <Text style={{ color: colors.text }}>User not found</Text>
        )}
      </View>
    </AuthGuard>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
});
