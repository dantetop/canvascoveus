import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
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
import { SUPABASE_EDGE_FUNCTIONS } from 'supabase/functions/constants';
import { FlashList } from '@shopify/flash-list';
import { ViewToken } from 'react-native';

export default function UserProfile() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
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
  const [refreshing, setRefreshing] = useState(false);
  const [visibleIds, setVisibleIds] = useState<string[]>([]);
  const [followRequestStatus, setFollowRequestStatus] = useState<'none' | 'requested'>('none');


  const flatListRef = useRef<any>(null);

  const viewabilityConfig = {
    itemVisiblePercentThreshold: 20,
  };

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      setVisibleIds(viewableItems.map((v) => v.item.id));
    }
  ).current;

  const sendNotification = async ({
    type,
    sender_id,
    recipient_id,
    message,
  }: {
    type: 'follow';
    sender_id: string;
    recipient_id: string;
    message: string;
  }) => {
    await fetch(
      'https://vbgeyjtjfxvajhscqazh.supabase.co/functions/v1/send_notification',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          sender_id,
          recipient_id,
          message,
        }),
      }
    );
  };

  useEffect(() => {
    if (!userId) return;

    fetchCurrentUser();
    loadUserProfile();

    const artworkSub = supabase
      .channel('user_artworks')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'artworks',
          filter: `user_id=eq.${userId}`,
        },
        loadUserProfile
      )
      .subscribe();

    const followSub = supabase
      .channel('follows')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'follows',
          filter: `followed_id=eq.${userId}`,
        },
        loadUserProfile
      )
      .subscribe();

    return () => {
      artworkSub.unsubscribe();
      followSub.unsubscribe();
    };
  }, [userId]);

  useEffect(() => {
    setTimeout(() => {
      flatListRef.current?.recordInteraction();
    }, 300);
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadUserProfile();
    setRefreshing(false);
  };

  const handleLoadMore = () => {
    console.log('Pagination not implemented');
  };

  const handleSupportArtist = async () => {
    try {
      const stripeUrl =
        'https://donate.stripe.com/14A3cw2xKcbKawCe8j3VC01';
      await Linking.openURL(stripeUrl);
    } catch {
      Alert.alert('Error', 'Unable to open Stripe checkout');
    }
  };

  const fetchCurrentUser = async () => {
    const { data } = await supabase.auth.getUser();
    setCurrentUserId(data.user?.id || null);
  };

  const loadUserProfile = async () => {
    if (!userId) return;

    setLoading(true);

    try {
      const { data: profileData } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();

      setProfile(profileData);

      const { data: artworksData } = await supabase
        .from('artworks')
        .select('*, users(username, avatar_url)')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      const { data: sharedPostsData } = await supabase
        .from('shared_posts')
        .select(`
          id,
          created_at,
          message,
          shared_by (
            id,
            username,
            avatar_url
          ),
          original_post_id (
            id,
            title,
            media_url,
            image_url,
            description,
            users (
              id,
              username,
              avatar_url
            )
          )
        `)
        .eq('shared_by', userId)
        .order('created_at', { ascending: false });

      const combined = [
        ...(artworksData || []),
        ...(sharedPostsData || []),
      ].sort(
        (a, b) =>
          new Date(b.created_at).getTime() -
          new Date(a.created_at).getTime()
      );

      setArtworks(combined);
      await fetchFollowAndBlockStatus();
    } catch (err) {
      console.error(err);
    }

    setLoading(false);
  };

  const fetchFollowAndBlockStatus = async () => {
  const { data } = await supabase.auth.getUser();
  if (!data.user) return;

  const uid = data.user.id;
  setCurrentUserId(uid);

  // 🔹 1) Check actual follow status (authoritative)
  const { data: followData } = await supabase
    .from('follows')
    .select('status')
    .eq('follower_id', uid)
    .eq('followed_id', userId)
    .maybeSingle();

  if (followData?.status === 'accepted') {
    setIsFollowing(true);
    setFollowRequestStatus('none'); // clear request state
  } else {
    setIsFollowing(false);

    // 🔹 2) Only treat PENDING requests as requested
    if (profile?.is_private) {
      const { data: requestData } = await supabase
        .from('follow_requests')
        .select('status')
        .eq('requester_id', uid)
        .eq('requested_id', userId)
        .eq('status', 'pending') // 🔥 CRITICAL FIX
        .maybeSingle();

      setFollowRequestStatus(requestData ? 'requested' : 'none');
    } else {
      setFollowRequestStatus('none');
    }
  }

  // 🔹 Block status (unchanged)
  const { data: blockData } = await supabase
    .from('blocked_users')
    .select('id')
    .eq('blocker_id', uid)
    .eq('blocked_id', userId)
    .maybeSingle();

  setIsBlocked(!!blockData);


  // Followers & following counts
 const { count: followerCount } = await supabase
  .from('follows')
  .select('*', { count: 'exact', head: true })
  .eq('followed_id', userId)
  .eq('status', 'accepted'); // 🔥 important

const { count: followingCount } = await supabase
  .from('follows')
  .select('*', { count: 'exact', head: true })
  .eq('follower_id', userId)
  .eq('status', 'accepted'); // 🔥 important

setFollowersCount(followerCount || 0);
setFollowingCount(followingCount || 0);
};

const handleToggleFollow = async () => {
  if (!currentUserId || !userId) return;

  // 🔹 FIRST: if already following → unfollow
  if (isFollowing) {
    await supabase
      .from('follows')
      .delete()
      .eq('follower_id', currentUserId)
      .eq('followed_id', userId)
      .eq('status', 'accepted');

    setIsFollowing(false);
    setFollowersCount((p) => Math.max(p - 1, 0));
    return;
  }

  // 🔹 PRIVATE ACCOUNT LOGIC
  if (profile?.is_private) {
    if (followRequestStatus === 'none') {
      await supabase.from('follow_requests').insert([
        { requester_id: currentUserId, requested_id: userId },
      ]);

      setFollowRequestStatus('requested');

      Alert.alert('Request sent', 'Your follow request has been sent.');
    }

    return; // stop here for private
  }

  // 🔹 PUBLIC ACCOUNT LOGIC
  await supabase.from('follows').insert([
    {
      follower_id: currentUserId,
      followed_id: userId,
      status: 'accepted',
      is_confirmed: true,
    },
  ]);

  setIsFollowing(true);
  setFollowersCount((p) => p + 1);

  await sendNotification({
    type: 'follow',
    sender_id: currentUserId,
    recipient_id: userId,
    message: 'Someone followed you',
  });
};




  const handleBlock = () => {
    if (!currentUserId || !userId) return;

    if (isBlocked) {
      supabase
        .from('blocked_users')
        .delete()
        .eq('blocker_id', currentUserId)
        .eq('blocked_id', userId)
        .then(() => setIsBlocked(false));
    } else {
      Alert.alert('Block User', 'Are you sure?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            await supabase.from('blocked_users').insert([
              { blocker_id: currentUserId, blocked_id: userId },
            ]);
            setIsBlocked(true);
          },
        },
      ]);
    }
  };

  const handleMessage = async () => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    const senderId = data.session?.user.id;

    if (!token || !senderId || !userId) return;

    const res = await fetch(
      SUPABASE_EDGE_FUNCTIONS.conversationFunction,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          participant1_id: senderId,
          participant2_id: userId,
        }),
      }
    );

    const json = await res.json();
    if (json?.conversation_id) {
      router.push(`/conversation/${json.conversation_id}`);
    }
  };

  const renderHeader = () => (
    <View>
      <View style={styles.bannerContainer}>
        <Image
          source={{
            uri:
              profile?.banner_url ||
              'https://images.pexels.com/photos/3131634/pexels-photo-3131634.jpeg',
          }}
          style={styles.banner}
        />
      </View>

      <View style={{ alignItems: 'center', padding: 20 }}>
        <Image
          source={{
            uri:
              profile?.avatar_url ||
              'https://placehold.co/100x100?text=No+Avatar',
          }}
          style={styles.avatar}
        />

        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={[styles.username, { color: colors.text }]}>
            {profile?.username || 'Unnamed Artist'}
          </Text>

          {profile?.is_pro && (
            <Ionicons
              name="star"
              size={18}
              color="#FFD700"
              style={{ marginLeft: 6 }}
            />
          )}
        </View>

        <Text style={[styles.bio, { color: colors.text }]}>
          {profile?.bio || 'No bio available'}
        </Text>

        <View style={styles.statsRow}>
          <TouchableOpacity
            onPress={() =>
              router.push(`/followinfo/${userId}?tab=followers`)
            }
          >
            <Text style={[styles.statText, { color: colors.text }]}>
              Followers: {followersCount}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() =>
              router.push(`/followinfo/${userId}?tab=following`)
            }
          >
            <Text style={[styles.statText, { color: colors.text }]}>
              Following: {followingCount}
            </Text>
          </TouchableOpacity>
        </View>

        {currentUserId !== userId && (
  <>
    {profile?.is_private && !isFollowing && (
  <Text style={{ color: colors.text, marginTop: 10 }}>
    This account is private
  </Text>
)}

    <View style={styles.buttonRow}>
      <TouchableOpacity
        style={[styles.button, { borderColor: colors.text }]}
        onPress={handleSupportArtist}
      >
        <Ionicons
          name="heart-outline"
          size={16}
          color={colors.text}
        />
        <Text style={[styles.buttonText, { color: colors.text }]}>
          Support this Artist
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.button, { borderColor: colors.text }]}
        onPress={handleMessage}
disabled={profile?.is_private && !isFollowing}
      >
        <Ionicons
          name="chatbubble-ellipses-outline"
          size={16}
          color={colors.text}
        />
        <Text style={[styles.buttonText, { color: colors.text }]}>
          Message
        </Text>
      </TouchableOpacity>
    </View>

    <View style={styles.followBlockRow}>
      <TouchableOpacity
        style={[styles.button, { borderColor: colors.text }]}
        onPress={handleToggleFollow}
      >
        <Ionicons
          name={
  isFollowing
    ? 'person-remove-outline'
    : 'person-add-outline'
}
          size={16}
          color={colors.text}
        />
        <Text style={[styles.buttonText, { color: colors.text }]}>
  {isFollowing
    ? 'Following'
    : profile?.is_private
    ? followRequestStatus === 'requested'
      ? 'Requested'
      : 'Request'
    : 'Follow'}
</Text>

      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.button, { borderColor: colors.text }]}
        onPress={handleBlock}
      >
        <Ionicons
          name="hand-left-outline"
          size={16}
          color={colors.text}
        />
        <Text style={[styles.buttonText, { color: colors.text }]}>
          {isBlocked ? 'Unblock' : 'Block'}
        </Text>
      </TouchableOpacity>
    </View>
  </>
)}
      </View>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {isBlocked ? (
        <View style={styles.centered}>
          <Text style={{ color: colors.text }}>
            You have blocked this user.
          </Text>
        </View>
      ) : (
        <FlashList
          ref={flatListRef}
            data={
    !profile?.is_private ||
    currentUserId === userId ||
    isFollowing
      ? artworks
      : []
  }

          estimatedItemSize={400}
          keyExtractor={(item) =>
            item.id?.toString() ?? Math.random().toString()
          }
          renderItem={({ item }) => {
            const isShared = !!item.original_post_id;
            return (
              <ArtCard
                artwork={isShared ? item.original_post_id : item}
                isShared={isShared}
                sharedByName={isShared ? item.shared_by?.username : null}
                isVisible={visibleIds.includes(item.id)}
              />
            );
          }}
          ListHeaderComponent={renderHeader}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.05}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 80 }}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          ListEmptyComponent={
            <Text style={{ color: colors.text, padding: 16 }}>
     {profile?.is_private && currentUserId !== userId && !isFollowing
  ? 'This account is private.'
  : 'No posts yet.'}
    </Text>
          }
        />
      )}

      <SupportArtistModal
        visible={showSupportModal}
        onClose={() => setShowSupportModal(false)}
        recipientId={userId}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  bannerContainer: { width: '100%' },
  banner: { width: '100%', height: 200 },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    marginTop: -40,
  },
  username: { fontSize: 18, fontWeight: 'bold' },
  bio: { fontSize: 14, textAlign: 'center', marginTop: 4 },
  statsRow: { flexDirection: 'row', gap: 20, marginTop: 12 },
  statText: { fontSize: 14, fontWeight: '500' },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  followBlockRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderRadius: 20,
  },
  buttonText: { fontSize: 14, marginLeft: 6 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
