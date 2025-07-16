import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@components/ThemeSettings';
import { supabase } from 'lib/supabase';
import ArtCard from './ArtCard';
import SupportArtistModal from './SupportArtistModal';
import { useRouter, useLocalSearchParams } from 'expo-router';

export default function UserProfile() {
  const { userId } = useLocalSearchParams();
  const { colors } = useTheme();
  const router = useRouter();

  const [profile, setProfile] = useState<any>(null);
  const [artworks, setArtworks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);

  useEffect(() => {
    if (!userId) return;
    fetchCurrentUser();
    loadUserProfile();

    const artworkSubscription = supabase
      .channel('user_artworks')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'artworks', filter: `user_id=eq.${userId}` },
        loadUserProfile
      )
      .subscribe();

    const followSubscription = supabase
      .channel('follows')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'follows', filter: `followed_id=eq.${userId}` },
        loadUserProfile
      )
      .subscribe();

    return () => {
      artworkSubscription.unsubscribe();
      followSubscription.unsubscribe();
    };
  }, [userId]);

  const handleSupportArtist = async () => {
    try {
      const stripeUrl = 'https://donate.stripe.com/14A3cw2xKcbKawCe8j3VC01';
      const supported = await Linking.canOpenURL(stripeUrl);
      if (supported) {
        await Linking.openURL(stripeUrl);
      } else {
        throw new Error('Cannot open Stripe URL');
      }
    } catch (err) {
      console.error('Stripe Checkout error:', err);
      Alert.alert('Error', 'Unable to redirect to checkout');
    }
  };

  const fetchCurrentUser = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    setCurrentUserId(user?.id || null);
  };

  const loadUserProfile = async () => {
    if (!userId) return;

    setLoading(true);

    try {
      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();
      setProfile(profileData || null);

      const { data: artworksData } = await supabase
        .from('artworks')
       .select(`*, user:profiles (id,username,avatar_url )`)
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      setArtworks(artworksData || []);

      await fetchFollowAndBlockStatus();
    } catch (err) {
      console.error('Error loading profile or artworks:', err);
    }

    setLoading(false);
  };

  const fetchFollowAndBlockStatus = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    setCurrentUserId(user.id);

    const { data: followData } = await supabase
      .from('follows')
      .select('id')
      .eq('follower_id', user.id)
      .eq('followed_id', userId)
      .maybeSingle();
    setIsFollowing(!!followData);

    const { data: blockData } = await supabase
      .from('blocked_users')
      .select('id')
      .eq('blocker_id', user.id)
      .eq('blocked_id', userId)
      .maybeSingle();
    setIsBlocked(!!blockData);

    const { count: followerCount } = await supabase
      .from('follows')
      .select('*', { count: 'exact', head: true })
      .eq('followed_id', userId);
    const { count: followingCount } = await supabase
      .from('follows')
      .select('*', { count: 'exact', head: true })
      .eq('follower_id', userId);

    setFollowersCount(followerCount || 0);
    setFollowingCount(followingCount || 0);
  };

  const handleToggleFollow = async () => {
    if (!currentUserId || !userId) return;

    if (isFollowing) {
      const { error } = await supabase
        .from('follows')
        .delete()
        .eq('follower_id', currentUserId)
        .eq('followed_id', userId);
      if (!error) {
        setIsFollowing(false);
        setFollowersCount((prev) => Math.max(prev - 1, 0));
      }
    } else {
      const { error } = await supabase.from('follows').insert([
        { follower_id: currentUserId, followed_id: userId },
      ]);
      if (!error) {
        setIsFollowing(true);
        setFollowersCount((prev) => prev + 1);
      }
    }
  };

  const handleBlock = () => {
    if (!currentUserId || !userId) return;

    if (isBlocked) {
      supabase
        .from('blocked_users')
        .delete()
        .eq('blocker_id', currentUserId)
        .eq('blocked_id', userId)
        .then(({ error }) => {
          if (!error) setIsBlocked(false);
        });
    } else {
      Alert.alert('Block User', 'Are you sure you want to block this user?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            const { error } = await supabase.from('blocked_users').insert([
              { blocker_id: currentUserId, blocked_id: userId },
            ]);
            if (!error) setIsBlocked(true);
          },
        },
      ]);
    }
  };

  const handleMessage = () => {
    router.push(`/conversation?recipient_id=${userId}&name=${profile?.username || ''}`);
  };

  const renderHeader = () => (
    <View style={{ alignItems: 'center', padding: 20 }}>
      <Image
        source={{ uri: profile?.avatar_url || 'https://placehold.co/100x100?text=No+Avatar' }}
        style={{ width: 80, height: 80, borderRadius: 40 }}
      />
      <Text style={{ fontSize: 18, fontWeight: 'bold', color: colors.text }}>
        {profile?.username || 'Unnamed Artist'}
      </Text>
      <Text style={{ fontSize: 14, color: colors.border, textAlign: 'center' }}>
        {profile?.bio || 'No bio available'}
      </Text>

      <View style={styles.statsRow}>
        <Text style={[styles.statText, { color: colors.text }]}>Followers: {followersCount}</Text>
        <Text style={[styles.statText, { color: colors.text }]}>Following: {followingCount}</Text>
      </View>

      {currentUserId !== userId && (
        <View style={styles.buttonRow}>
          <TouchableOpacity onPress={handleSupportArtist} style={[styles.button, { borderColor: colors.text }]}>
            <Ionicons name="heart-outline" size={16} color={colors.text} />
            <Text style={[styles.buttonText, { color: colors.text }]}>Support this Artist</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={handleMessage} style={[styles.button, { borderColor: colors.text }]}>
            <Ionicons name="chatbubble-ellipses-outline" size={16} color={colors.text} />
            <Text style={[styles.buttonText, { color: colors.text }]}>Message</Text>
          </TouchableOpacity>
        </View>
      )}

      {currentUserId !== userId && (
        <View style={styles.followBlockRow}>
          <TouchableOpacity onPress={handleToggleFollow} style={[styles.button, { borderColor: colors.text }]}>
            <Ionicons name={isFollowing ? 'person-remove-outline' : 'person-add-outline'} size={16} color={colors.text} />
            <Text style={[styles.buttonText, { color: colors.text }]}>
              {isFollowing ? 'Following' : 'Follow'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={handleBlock} style={[styles.button, { borderColor: colors.text, marginLeft: 10 }]}>
            <Ionicons name="hand-left-outline" size={16} color={colors.text} />
            <Text style={[styles.buttonText, { color: colors.text }]}>
              {isBlocked ? 'Unblock' : 'Block'}
            </Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  if (loading) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {isBlocked ? (
        <View style={styles.centered}>
          <Text style={{ color: colors.text }}>You have blocked this user.</Text>
        </View>
      ) : (
        <FlatList
          data={artworks}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <ArtCard artwork={item} />}
          ListHeaderComponent={renderHeader}
          contentContainerStyle={{ paddingBottom: 64 }}
        />
      )}

      <SupportArtistModal
        visible={showSupportModal}
        onClose={() => setShowSupportModal(false)}
        recipientId={userId as string}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 20,
    marginTop: 12,
  },
  statText: {
    fontSize: 14,
    fontWeight: '500',
  },
  buttonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginTop: 12,
    gap: 10,
  },
  followBlockRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 10,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderRadius: 20,
    marginTop: 6,
  },
  buttonText: {
    fontSize: 14,
    marginLeft: 5,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
