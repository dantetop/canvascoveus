
import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, Image, FlatList, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import ArtCard from '../components/ArtCard';
import { router, useFocusEffect } from 'expo-router';
import SupportArtistModal from '@components/SupportArtistModal';

interface UserProfileProps {
  userId: string;
  isCurrentUser?: boolean;
}

interface UserData {
  id: string;
  username: string;
  avatar_url?: string;
  bio?: string;
  followers_count: number;
  following_count: number;
  artworks_count: number;
}

interface Artwork {
  id: string;
  title: string;
  description?: string;
  image_url?: string;
  likes_count: number;
  created_at: string;
  user_id: string;
  users?: {
    username: string;
    avatar_url?: string;
  };
}

export default function UserProfile({ userId, isCurrentUser = false }: UserProfileProps) {
  const [user, setUser] = useState<UserData | null>(null);
  const [artworks, setArtworks] = useState<Artwork[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCurrentUser();
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      fetchProfile();
      fetchUserArtworks();
    }, [userId])
  );

  const fetchCurrentUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    setCurrentUserId(user?.id || null);
  };

  const fetchProfile = async () => {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();
    if (data) setUser(data);
    setLoading(false);
  };

  const fetchUserArtworks = async () => {
    const { data } = await supabase
      .from('posts')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (data) setArtworks(data);
  };

  const handleBlockUser = async () => {
    Alert.alert('Block User', 'Are you sure you want to block this user?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Block', style: 'destructive', onPress: async () => {
          if (!currentUserId || !userId) return;

          const { data: existingBlock } = await supabase
            .from('blocked_users')
            .select('blocked_id')
            .eq('blocker_id', currentUserId)
            .eq('blocked_id', userId)
            .single();

          if (existingBlock) {
            Alert.alert('Already blocked.');
            return;
          }

          const { error } = await supabase.from('blocked_users').insert({
            blocker_id: currentUserId,
            blocked_id: userId,
          });

          if (!error) {
            Alert.alert('User blocked');
            router.back();
          } else {
            Alert.alert('Error', error.message);
          }
        }
      }
    ]);
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#4a90e2" />
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.centered}>
        <Text style={styles.bio}>This user profile could not be loaded.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Image source={{ uri: user.avatar_url || 'https://placehold.co/100x100' }} style={styles.avatar} />
        <Text style={styles.username}>{user.username || 'Unknown User'}</Text>
        <Text style={styles.bio}>{user.bio || 'No bio available'}</Text>

        {!isCurrentUser && (
          <>
            <TouchableOpacity onPress={() => setShowSupportModal(true)} style={styles.supportButton}>
              <Ionicons name="heart-outline" size={16} color="#fff" />
              <Text style={styles.supportText}> Support this Artist</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={handleBlockUser} style={styles.blockButton}>
              <Ionicons name="hand-left-outline" size={16} color="#fff" />
              <Text style={styles.blockText}> Block User</Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      <FlatList
        data={artworks}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <ArtCard
            id={item.id}
            imageUrl={item.image_url || ''}
            caption={item.description || ''}
            userId={user.id}
            username={user.username}
            avatarUrl={user.avatar_url}
            createdAt={item.created_at}
          />
        )}
        contentContainerStyle={styles.artList}
      />

      <SupportArtistModal
        visible={showSupportModal}
        onClose={() => setShowSupportModal(false)}
        userId={userId}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    alignItems: 'center',
    padding: 20,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    marginBottom: 10,
  },
  username: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  bio: {
    fontSize: 14,
    color: '#666',
    marginTop: 6,
    textAlign: 'center',
  },
  supportButton: {
    flexDirection: 'row',
    marginTop: 12,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: '#27ae60',
    borderRadius: 16,
  },
  supportText: {
    color: '#fff',
    fontSize: 14,
  },
  blockButton: {
    flexDirection: 'row',
    marginTop: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: 'red',
    borderRadius: 16,
  },
  blockText: {
    color: '#fff',
    fontSize: 14,
  },
  artList: {
    paddingHorizontal: 12,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
});
