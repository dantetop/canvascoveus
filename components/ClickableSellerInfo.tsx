import React from 'react';
import { TouchableOpacity, View, Text, Image, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@components/ThemeSettings';

interface ClickableSellerInfoProps {
  userId: string;
  username: string;
  avatarUrl?: string;
  showUsername?: boolean;
  size?: number;
}

export default function ClickableSellerInfo({ 
  username, 
  avatarUrl, 
  showUsername = true, 
  size = 40 
}: Omit<ClickableSellerInfoProps, 'userId'>) {
  const { colors } = useTheme();

  return (
    <View style={styles.container}>
      <View style={[styles.avatarContainer, { width: size, height: size }]}>
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={[styles.avatar, { width: size, height: size }]} />
        ) : (
          <View style={[styles.defaultAvatar, { width: size, height: size }]}>
            <Ionicons name="person" size={size * 0.8} color="#666" />
          </View>
        )}
      </View>
      {showUsername && (
        <Text style={[styles.username, { color: colors.text }]} numberOfLines={1}>
          {username}
        </Text>
      )}
    </View>
  );
}


const styles = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatarContainer: { borderRadius: 20, overflow: 'hidden' },
  avatar: { borderRadius: 20 },
  defaultAvatar: { backgroundColor: '#f0f0f0', borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  username: { fontSize: 16, fontWeight: '500', flex: 1 },
});
