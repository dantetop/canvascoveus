import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { useTheme } from '@components/ThemeSettings';
import { supabase } from 'lib/supabase';
import ArtCard from './ArtCard';
import { useRouter } from 'expo-router';
import ClickableUserInfo from "./ClickableUserInfo";
import { Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';


type SharedArtCardProps = {
  sharedPostId: string;
  currentUserId?: string;
};

export default function SharedArtCard({
  sharedPostId,
  currentUserId,
}: SharedArtCardProps) {
  const { colors } = useTheme();
  const router = useRouter();

  const [sharedData, setSharedData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const canDelete = currentUserId === sharer?.id;



  useEffect(() => {
    if (!sharedPostId) return;
    fetchSharedPost();
  }, [sharedPostId]);

  const fetchSharedPost = async () => {
    try {
      const { data, error } = await supabase
        .from('shared_posts')
        .select(`
          id,
          message,
          created_at,
          shared_by (
            id,
            username,
            avatar_url
          ),
          original_post_id (
            id,
            title,
            media_url,
            description,
            users (
              id,
              username,
              avatar_url
            )
          )
        `)
        .eq('id', sharedPostId)
        .single();

      if (error) throw error;
      setSharedData(data);
    } catch (err) {
      console.error('SharedArtCard fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading || !sharedData) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const originalPost = sharedData.original_post_id;
  const sharer = sharedData.shared_by;

  const handlePressSharer = () => {
    if (!sharer?.id) return;
    router.push(`/user/${sharer.id}`);
  };

const confirmDelete = () => {
  Alert.alert(
    'Delete shared post?',
    'This will remove this shared post from all feeds. The original artwork will not be deleted.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: handleDeleteSharedPost,
      },
    ]
  );
};

const handleDeleteSharedPost = async () => {
  try {
    const { error } = await supabase
      .from('shared_posts')
      .delete()
      .eq('id', sharedPostId);

    if (error) throw error;

    setSharedData(null);
  } catch (err) {
    console.error('Delete shared post error:', err);
    Alert.alert('Error', 'Could not delete shared post.');
  }
};




  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.1,
          shadowRadius: 3,
          elevation: 2,
        },
      ]}
    >
      {/* Shared By Header */}
      <TouchableOpacity
        style={[styles.header, { backgroundColor: colors.background }]}
        onPress={handlePressSharer}
      >
        <Image
          source={
            sharer?.avatar_url
              ? { uri: sharer.avatar_url }
              : undefined
          }
          style={styles.avatar}
        />
        <Text style={[styles.username, { color: colors.text }]}>
          {sharer?.username || 'Unknown user'} shared{' '}
          <Text
            style={[styles.link, { color: colors.primary }]}
            onPress={() => {
              if (!originalPost?.users?.id) return;
              router.push(`/user/${originalPost.users.id}`);
            }}
          >
            {originalPost?.users?.username || 'an artist'}’s
          </Text>{' '}
          post
        </Text>
      </TouchableOpacity>

      {/* Original Artwork */}
      <ClickableUserInfo
  userId={originalPost?.users?.id}
  username={originalPost?.users?.username}
  avatarUrl={originalPost?.users?.avatar_url}
  route="profile"   // 👈 THIS is the key
/>
      <ArtCard
  artwork={{
    ...originalPost,
    user: originalPost?.users,
    mediaUrls: Array.isArray(originalPost?.media_url)
      ? originalPost.media_url
      : originalPost?.media_url
      ? [originalPost.media_url]
      : [],
    mediaTypes: Array.isArray(originalPost?.media_type)
      ? originalPost.media_type
      : originalPost?.media_type
      ? [originalPost.media_type]
      : [],
  }}
  isShared
  hideUserHeader
  isVisible
/>

      {canDelete && (
  <TouchableOpacity
    onPress={confirmDelete}
    style={[
      styles.deleteButton,
      {
    backgroundColor: colors.primary, // 🍑 peach
    shadowColor: colors.primary,
  },
]}
  >
    <Ionicons name="trash-outline" size={18} color="#fff" />
  </TouchableOpacity>
)}


      {/* Optional share message */}
      {sharedData.message ? (
        <Text style={[styles.message, { color: colors.text }]}>
          {sharedData.message}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({

  deleteButton: {
  position: 'absolute',
  top: 8,
  right: 8,
  zIndex: 10,
  padding: 8,
  borderRadius: 20,

  // subtle lift
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.25,
  shadowRadius: 3,
  elevation: 4,
},


  container: {
    marginVertical: 8,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 2, // added outline
  },
  center: {
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginRight: 8,
  },
  username: {
    fontWeight: '600',
    fontSize: 14,
  },
  message: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
});
