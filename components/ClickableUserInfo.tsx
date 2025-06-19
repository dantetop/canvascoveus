import React from 'react';
import { TouchableOpacity, View, Text, Image, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

interface ClickableUserInfoProps {
  userId: string;
  username: string;
  avatarUrl?: string;
  showUsername?: boolean;
  size?: number;
}

export default function ClickableUserInfo({ 
  userId, 
  username, 
  avatarUrl, 
  showUsername = true, 
  size = 40 
}: ClickableUserInfoProps) {
  const handlePress = () => {
    router.push(`/user-profile?userId=${userId}`);
  };

  return (
    <TouchableOpacity style={styles.container} onPress={handlePress}>
      <View style={[styles.avatarContainer, { width: size, height: size }]}>
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={[styles.avatar, { width: size, height: size }]} />
        ) : (
          <View style={[styles.defaultAvatar, { width: size, height: size }]}>
            <Ionicons name="person" size={size * 0.6} color="#666" />
          </View>
        )}
      </View>
      {showUsername && (
        <Text style={styles.username} numberOfLines={1}>
          {username}
        </Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatarContainer: { borderRadius: 20, overflow: 'hidden' },
  avatar: { borderRadius: 20 },
  defaultAvatar: { backgroundColor: '#f0f0f0', borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  username: { fontSize: 14, fontWeight: '500', color: '#333', flex: 1 },
});