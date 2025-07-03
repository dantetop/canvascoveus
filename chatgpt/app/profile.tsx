
import React, { useState, useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@components/ThemeSettings';
import UserProfile from '@components/UserProfile';
import AuthGuard from '@components/AuthGuard';
import { useFocusEffect } from 'expo-router';

export default function ProfileScreen() {
  const { colors } = useTheme();
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  useFocusEffect(
    React.useCallback(() => {
      getCurrentUser();
    }, [])
  );

  const getCurrentUser = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setCurrentUserId(user.id);
      }
    } catch (error) {
      console.error('Error getting current user:', error);
    }
  };

  return (
    <AuthGuard>
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {currentUserId && (
          <UserProfile userId={currentUserId} isCurrentUser={true} />
        )}
      </View>
    </AuthGuard>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
