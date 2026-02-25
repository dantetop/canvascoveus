import React, { useState, useEffect } from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from 'lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@components/ThemeSettings';
import ImageViewing from 'react-native-image-viewing';

interface ProfileCardProps {
  user: {
    id: string;
    username: string;
    avatar_url?: string;
    bio?: string;
  };
  currentUserId: string;
}

export default function ProfileCard({ user, currentUserId }: ProfileCardProps) {
  const router = useRouter();
  const { colors } = useTheme();
  const [isFollowing, setIsFollowing] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [isViewerVisible, setIsViewerVisible] = useState(false);

  useEffect(() => {
    async function checkFollowing() {
      if (!currentUserId) return setIsFollowing(false);
      const { data, error } = await supabase
        .from('follows')
        .select('id')
        .eq('follower_id', currentUserId)
        .eq('followed_id', user.id)
        .single();
      setIsFollowing(!!data && !error);
    }
    checkFollowing();
  }, [currentUserId, user.id]);

  const toggleFollow = async () => {
    if (loading || isFollowing === null) return;
    setLoading(true);
    if (isFollowing) {
      const { error } = await supabase
        .from('follows')
        .delete()
        .eq('follower_id', currentUserId)
        .eq('followed_id', user.id);
      if (!error) setIsFollowing(false);
    } else {
      const { error } = await supabase.from('follows').insert({
        follower_id: currentUserId,
        followed_id: user.id,
      });
      if (!error) setIsFollowing(true);
    }
    setLoading(false);
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.card }]}>
      <TouchableOpacity
        style={styles.header}
        onPress={() => router.push(`/profile/${user.id}`)}
        activeOpacity={0.7}
      >
        <Text style={[styles.username, { color: colors.text }]}>{user.username}</Text>

        <TouchableOpacity onPress={() => user.avatar_url && setIsViewerVisible(true)}>
          <Image source={{ uri: user.avatar_url }} style={styles.avatar} />
        </TouchableOpacity>

        <ImageViewing
          images={[{ uri: user.avatar_url || '' }]}
          imageIndex={0}
          visible={isViewerVisible}
          onRequestClose={() => setIsViewerVisible(false)}
          swipeToCloseEnabled
          doubleTapToZoomEnabled
        />
      </TouchableOpacity>

      <Text style={[styles.bio, { color: colors.text }]} numberOfLines={3}>
        {user.bio || 'No bio yet.'}
      </Text>

      <TouchableOpacity
        style={[
          styles.followButton,
          { borderColor: isFollowing ? colors.text : colors.primary },
        ]}
        onPress={toggleFollow}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color={colors.text} />
        ) : (
          <>
            <Ionicons
              name={isFollowing ? 'person-remove-outline' : 'person-add-outline'}
              size={16}
              color={colors.text}
            />
            <Text style={[styles.followButtonText, { color: colors.text }]}>
              {isFollowing ? 'Following' : 'Follow'}
            </Text>
          </>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.moreButton, { borderColor: colors.primary }]}
        onPress={() => router.push(`/profile/${user.id}`)}
        activeOpacity={0.7}
      >
        <>
          <Text style={[styles.moreText, { color: colors.primary }]}>Artist's Profile</Text>
          <Ionicons name="chevron-forward-outline" size={16} color={colors.primary} />
        </>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderRadius: 14,
    marginLeft: 20,
    marginRight: 20,
    flex: 1,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'column',
    marginBottom: 8,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginRight: 0,
    marginTop: 4,
  },
  username: {
    fontSize: 16,
    margin: 4,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  bio: {
    fontSize: 14,
    marginBottom: 12,
    textAlign: 'center',
  },
  followButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderRadius: 20,
    marginBottom: 12,
  },
  followButtonText: {
    fontWeight: '500',
    fontSize: 14,
    marginLeft: 5,
  },
  moreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 2,
    borderRadius: 20,
    marginBottom: 8,
  },
  moreText: {
    fontWeight: '500',
    fontSize: 14,
    marginLeft: 5,
  },
});
