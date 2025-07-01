import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, Image, FlatList } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../app/lib/supabase';
import ProfileImageUpload from './ProfileImageUpload';
import ArtCard from './ArtCard';
import { router } from 'expo-router';

interface UserProfileProps {
  userId: string;
  isCurrentUser?: boolean;
}

interface UserData {
  id: string;
  username: string;
  full_name: string;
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
  const [isFollowing, setIsFollowing] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (userId) {
      loadUserProfile();
      loadUserArtworks();
      if (!isCurrentUser) {
        checkFollowStatus();
      }
    }
    
    // Set up real-time subscription for artworks
    const artworkSubscription = supabase
      .channel('user_artworks')
      .on('postgres_changes', 
        { event: '*', schema: 'public', table: 'artworks', filter: `user_id=eq.${userId}` },
        () => {
          loadUserArtworks();
          loadUserProfile(); // Update artwork count
        }
      )
      .subscribe();

    // Set up real-time subscription for follower count updates
    const followSubscription = supabase
      .channel('follows')
      .on('postgres_changes', 
        { event: '*', schema: 'public', table: 'follows', filter: `following_id=eq.${userId}` },
        () => {
          loadUserProfile();
        }
      )
      .subscribe();

    return () => {
      artworkSubscription.unsubscribe();
      followSubscription.unsubscribe();
    };
  }, [userId]);

  const loadUserProfile = async () => {
    if (!userId) return;
    
    try {
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();

      if (userError) throw userError;

      const { count: followersCount } = await supabase
        .from('follows')
        .select('*', { count: 'exact', head: true })
        .eq('following_id', userId);

      const { count: followingCount } = await supabase
        .from('follows')
        .select('*', { count: 'exact', head: true })
        .eq('follower_id', userId);

      const { count: artworksCount } = await supabase
        .from('artworks')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId);

      setUser({
        ...userData,
        followers_count: followersCount || 0,
        following_count: followingCount || 0,
        artworks_count: artworksCount || 0
      });
    } catch (error) {
      console.error('Error loading profile:', error);
      Alert.alert('Error', 'Failed to load profile');
    } finally {
      setLoading(false);
    }
  };

  const loadUserArtworks = async () => {
    if (!userId) return;
    
    try {
      const { data, error } = await supabase
        .from('artworks')
        .select(`
          *,
          users!artworks_user_id_fkey(username, avatar_url)
        `)
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setArtworks(data || []);
    } catch (error) {
      console.error('Error loading artworks:', error);
    }
  };

  const checkFollowStatus = async () => {
    if (!userId) return;
    
    try {
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      if (!currentUser) return;

      const { data } = await supabase
        .from('follows')
        .select('id')
        .eq('follower_id', currentUser.id)
        .eq('following_id', userId)
        .single();

      setIsFollowing(!!data);
    } catch (error) {
      // Not following
    }
  };

  const handleFollow = async () => {
    if (!userId) return;
    
    try {
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      if (!currentUser) return;

      if (isFollowing) {
        await supabase
          .from('follows')
          .delete()
          .eq('follower_id', currentUser.id)
          .eq('following_id', userId);
      } else {
        await supabase
          .from('follows')
          .insert({
            follower_id: currentUser.id,
            following_id: userId
          });
      }

      setIsFollowing(!isFollowing);
      loadUserProfile();
    } catch (error) {
      Alert.alert('Error', 'Failed to update follow status');
    }
  };

  const handleMessage = () => {
    if (userId) {
      router.push(`/messages?userId=${userId}`);
    }
  };

  const handleImageUploaded = (url: string) => {
    if (user) {
      setUser({ ...user, avatar_url: url });
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Text>Loading...</Text>
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.errorContainer}>
        <Text>User not found</Text>
      </View>
    );
  }

  return (
  <FlatList
    data={artworks}
    keyExtractor={(item) => item.id}
    ListHeaderComponent={
      <View style={styles.header}>
        <View style={styles.profileImageContainer}>
          {isCurrentUser ? (
            <ProfileImageUpload
              currentImageUrl={user.avatar_url}
              onImageUploaded={handleImageUploaded}
              size={120}
            />
          ) : (
            <View style={styles.imageContainer}>
              {user.avatar_url ? (
                <Image source={{ uri: user.avatar_url }} style={styles.profileImage} />
              ) : (
                <View style={styles.defaultAvatar}>
                  <Ionicons name="person" size={60} color="#666" />
                </View>
              )}
            </View>
          )}
        </View>

        <Text style={styles.username}>{user.username}</Text>
        <Text style={styles.fullName}>{user.full_name}</Text>
        {user.bio && <Text style={styles.bio}>{user.bio}</Text>}

        <View style={styles.statsContainer}>
          <View style={styles.stat}>
            <Text style={styles.statNumber}>{user.artworks_count || 0}</Text>
            <Text style={styles.statLabel}>Artworks</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statNumber}>{user.followers_count || 0}</Text>
            <Text style={styles.statLabel}>Followers</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statNumber}>{user.following_count || 0}</Text>
            <Text style={styles.statLabel}>Following</Text>
          </View>
        </View>

        {!isCurrentUser && (
          <View style={styles.actionButtons}>
            <TouchableOpacity
              style={[styles.button, isFollowing ? styles.followingButton : styles.followButton]}
              onPress={handleFollow}
            >
              <Text style={[styles.buttonText, isFollowing && styles.followingText]}>
                {isFollowing ? 'Following' : 'Follow'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.messageButton} onPress={handleMessage}>
              <Ionicons name="chatbubble" size={20} color="#007AFF" />
              <Text style={styles.messageText}>Message</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ marginTop: 30 }}>
          <Text style={styles.sectionTitle}>Artworks</Text>
        </View>
      </View>
    }
    renderItem={({ item }) => (
      <View style={{ paddingHorizontal: 20, marginBottom: 16 }}>
        <ArtCard artwork={item} />
      </View>
    )}
    contentContainerStyle={{ paddingBottom: 100 }}
  />
);
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  errorContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { padding: 20, alignItems: 'center' },
  profileImageContainer: { marginBottom: 16 },
  imageContainer: { width: 120, height: 120, borderRadius: 60, overflow: 'hidden' },
  profileImage: { width: 120, height: 120, borderRadius: 60 },
  defaultAvatar: { width: 120, height: 120, borderRadius: 60, backgroundColor: '#f0f0f0', justifyContent: 'center', alignItems: 'center' },
  username: { fontSize: 24, fontWeight: 'bold', marginBottom: 4 },
  fullName: { fontSize: 16, color: '#666', marginBottom: 8 },
  bio: { fontSize: 14, textAlign: 'center', marginBottom: 16, paddingHorizontal: 20 },
  statsContainer: { flexDirection: 'row', justifyContent: 'space-around', width: '100%', marginBottom: 20 },
  stat: { alignItems: 'center' },
  statNumber: { fontSize: 20, fontWeight: 'bold' },
  statLabel: { fontSize: 12, color: '#666' },
  actionButtons: { flexDirection: 'row', gap: 12 },
  button: { paddingHorizontal: 24, paddingVertical: 8, borderRadius: 20, minWidth: 100, alignItems: 'center' },
  followButton: { backgroundColor: '#007AFF' },
  followingButton: { backgroundColor: '#f0f0f0', borderWidth: 1, borderColor: '#ddd' },
  buttonText: { color: 'white', fontWeight: '600' },
  followingText: { color: '#333' },
  messageButton: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: '#007AFF', gap: 6 },
  messageText: { color: '#007AFF', fontWeight: '600' },
  artworksSection: { padding: 20, paddingTop: 0 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 16 },
  artworksGrid: { gap: 16 },
});