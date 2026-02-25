import React from 'react';
import { TouchableOpacity, View, Text, Image, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTheme } from '@components/ThemeSettings';

interface ClickableUserInfoProps {
  userId: string;
  username?: string;
  avatarUrl?: string | null;
  showUsername?: boolean;
  size?: number;
  disabled?: boolean;

  // NEW
  route?: 'profile' | 'legacy';
}

export default function ClickableUserInfo({
  userId,
  username,
  avatarUrl,
  showUsername = true,
  size = 35,
  disabled = false,
  route = 'legacy', // keeps ArtCard behavior intact
}: ClickableUserInfoProps) {
  const { colors } = useTheme();

  const handlePress = () => {
    if (disabled || !userId) return;

    if (route === 'profile') {
      router.push(`/user/${userId}`);
    } else {
      router.push(`/user-profile?userId=${userId}`);
    }
  };

  return (
    <TouchableOpacity style={styles.container} onPress={handlePress}>
      <View style={[styles.avatarContainer, { width: size, height: size }]}>
        {avatarUrl ? (
          <Image
            source={{ uri: avatarUrl }}
            style={[styles.avatar, { width: size, height: size }]}
          />
        ) : (
          <View
            style={[
              styles.defaultAvatar,
              { width: size, height: size },
            ]}
          >
            <Ionicons name="person" size={size * 0.8} color="#666" />
          </View>
        )}
      </View>

      {showUsername && (
        <Text
          style={[styles.username, { color: colors.text }]}
          numberOfLines={1}
        >
          {username}
        </Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: 10,
    paddingBottom: 10,
    paddingLeft: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatarContainer: {
    borderRadius: 25,
    overflow: 'hidden',
  },
  avatar: {
    borderRadius: 20,
  },
  defaultAvatar: {
    backgroundColor: '#f0f0f0',
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
  },
  username: {
    fontSize: 16,
    fontWeight: '500',
    flex: 1,
  },
});
