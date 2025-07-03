import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { useTheme } from '@components/ThemeSettings';
import LiveStreamPlaceholder from '@components/LiveStreamPlaceholder';

export default function LiveStreamPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();

  if (!id) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.text }}>Missing session ID</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <LiveStreamPlaceholder sessionId={id} />
    </View>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
