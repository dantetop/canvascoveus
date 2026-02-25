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
import SupportArtistModal from './SupportArtistModal';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SUPABASE_EDGE_FUNCTIONS } from 'supabase/functions/constants';
import MarketplaceCard from './MarketplaceCard';
import { FlashList } from '@shopify/flash-list';
import { ViewToken } from 'react-native';

export default function UserMarketProfile() {
  const { userId } = useLocalSearchParams();
  const { colors } = useTheme();
  const router = useRouter();

  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [marketplaceItems, setMarketplaceItems] = useState<any[]>([]);

  const [visibleIds, setVisibleIds] = useState<string[]>([]);

  
const viewabilityConfig = { itemVisiblePercentThreshold: 20 };

const onViewableItemsChanged = useRef(
  ({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const ids = viewableItems.map((v) => v.item.id);
    setVisibleIds(ids);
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
  await fetch('https://vbgeyjtjfxvajhscqazh.supabase.co/functions/v1/send_notification', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, sender_id, recipient_id, message }),
  });
};



  useEffect(() => {
    if (!userId) return;
    fetchCurrentUser();
    loadUserMarketProfile();

    const artworkSubscription = supabase
      .channel('user_artworks')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'artworks', filter: `user_id=eq.${userId}` },
        loadUserMarketProfile
      )
      .subscribe();

    const followSubscription = supabase
      .channel('follows')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'follows', filter: `followed_id=eq.${userId}` },
        loadUserMarketProfile
      )
      .subscribe();

    return () => {
      artworkSubscription.unsubscribe();
      followSubscription.unsubscribe();
    };
  }, [userId]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadUserMarketProfile();
    setRefreshing(false);
  };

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

  const loadUserMarketProfile = async () => {
    if (!userId) return;

    setLoading(true);

    try {
      const { data: profileData } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();

      setProfile(profileData || null);

      const { data: marketplaceData } = await supabase
        .from('marketplace_items')
        .select('*, users(username, avatar_url)')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

setMarketplaceItems(marketplaceData || []);


      await fetchFollowAndBlockStatus();
    } catch (error) {
      console.error('Error loading profile or Listings:', error);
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

      // ✅ send notification
      await sendNotification({
        type: 'follow',
        sender_id: currentUserId,
        recipient_id: userId,
        message: `${user?.user_metadata?.username || 'Someone'} followed you`,
      });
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

  const handleMessage = async () => {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token;
  const senderId = sessionData?.session?.user.id;

  if (!token || !senderId || !userId) return;

try {
  const response = await fetch(SUPABASE_EDGE_FUNCTIONS.conversationFunction, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      participant1_id: senderId,
      participant2_id: userId,
    }),
  });


    const result = await response.json();

    if (!result?.conversation_id) {
      Alert.alert('Error', 'Failed to start or load conversation.');
      return;
    }

    router.push(`/conversation/${result.conversation_id}`);
  } catch (error) {
    console.error('Failed to message user:', error);
    Alert.alert('Error', 'Something went wrong');
  }
};

const handleLoadMore = async () => {
  // You can expand this later to implement pagination if desired
  console.log('Load more triggered – no pagination implemented yet.');
};


  const renderHeader = () => (
    <View style={{ alignItems: 'center', padding: 20 }}>
      <Image
        source={{ uri: profile?.avatar_url || 'https://placehold.co/100x100?text=No+Avatar' }}
        style={{ width: 80, height: 80, borderRadius: 40 }}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
  <Text style={{ fontSize: 18, fontWeight: 'bold', color: colors.text }}>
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
  <>
    <View style={styles.followBlockRow}>
      <TouchableOpacity onPress={handleToggleFollow} style={[styles.button, { borderColor: colors.text }]}>
        <Ionicons name={isFollowing ? 'person-remove-outline' : 'person-add-outline'} size={16} color={colors.text} />
        <Text style={[styles.buttonText, { color: colors.text }]}>{isFollowing ? 'Following' : 'Follow'}</Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={handleBlock} style={[styles.button, { borderColor: colors.text, marginLeft: 10 }]}>
        <Ionicons name="hand-left-outline" size={16} color={colors.text} />
        <Text style={[styles.buttonText, { color: colors.text }]}>{isBlocked ? 'Unblock' : 'Block'}</Text>
      </TouchableOpacity>
    </View>

    <View style={styles.viewMainProfileRow}>
      <TouchableOpacity
        onPress={() => router.push(`/profile/${userId}`)}
        style={[styles.button, { borderColor: colors.primary, marginTop: 10 }]}
      >
        <Ionicons name="person-circle-outline" size={16} color={colors.primary} />
        <Text style={[styles.buttonText, { color: colors.primary }]}>View Main Profile</Text>
      </TouchableOpacity>
    </View>
  </>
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
      <FlashList
  data={marketplaceItems}
  estimatedItemSize={400}
  keyExtractor={(item, index) => item?.id?.toString() ?? index.toString()}
  renderItem={({ item }) => (
    <MarketplaceCard item={item} isVisible={visibleIds.includes(item.id)} />
  )}
  viewabilityConfig={viewabilityConfig}
  onViewableItemsChanged={onViewableItemsChanged}
  ListHeaderComponent={renderHeader}
  refreshing={refreshing}
  onRefresh={handleRefresh}
  onEndReached={handleLoadMore}
  onEndReachedThreshold={0.05}
  showsVerticalScrollIndicator={false}
  contentContainerStyle={{ paddingBottom: 80 }}
  ListEmptyComponent={
    <Text style={{ color: colors.text, padding: 16 }}>
      No posts yet.
    </Text>
  }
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
  container: { flex: 1 },

  statsRow: { flexDirection: 'row', gap: 20, marginTop: 12 },
  statText: { fontSize: 14, fontWeight: '500' },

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
   viewMainProfileRow: {
   flexDirection: 'row',
   justifyContent: 'center',
   marginTop: 6,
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
  buttonText: { fontSize: 14, marginLeft: 5 },

  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  // 🔽 ADD THESE FOR MARKETPLACE DISPLAY
  sectionHeader: {
    fontSize: 20,
    fontWeight: 'bold',
    marginTop: 20,
    marginBottom: 12,
    textAlign: 'center',
  },
  marketplaceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    gap: 16,
  },
});
