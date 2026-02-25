import React, { useEffect } from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '@components/ThemeSettings';

export default function ProSuccess() {
  const { colors } = useTheme();
  const router = useRouter();

  useEffect(() => {
    // Automatically navigate to home/index after a short delay
    const timeout = setTimeout(() => {
      router.replace('/index'); // adjust to your landing page
    }, 1500);

    return () => clearTimeout(timeout);
  }, []);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={[styles.text, { color: colors.text }]}>
        Upgrading to Pro...
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  text: { marginTop: 16, fontSize: 16 },
});
