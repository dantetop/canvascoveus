import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  ActivityIndicator,
  StyleSheet,
  Image,
  TouchableOpacity,
  Text,
  Alert,
} from 'react-native';
import { supabase } from 'lib/supabase';
import { useTheme } from '@components/ThemeSettings';
import ArtCard from '@components/ArtCard';
import AuthGuard from '@components/AuthGuard';
import { FlashList } from '@shopify/flash-list';
import { ViewToken } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

export default function ProfileScreen() {
  const { colors } = useTheme();

  const [user, setUser] = useState<any>(null);
  const [artworks, setArtworks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);

  const PAGE_SIZE = 5;

  const [visibleIds, setVisibleIds] = useState<string[]>([]);
  const [localBanner, setLocalBanner] = useState<string | null>(null);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  


  const viewabilityConfig = {
    itemVisiblePercentThreshold: 20,
  };

  const pickBanner = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Permission required',
          'We need access to your photos to upload a banner.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 1,
      });

      if (result.canceled || !result.assets?.length) return;

      const uri = result.assets[0].uri;
      setLocalBanner(uri);
      await uploadBanner(uri);
    } catch (err) {
      console.error('Banner picker error:', err);
      Alert.alert('Error', 'Failed to pick banner image.');
    }
  };

  const uploadBanner = async (uri: string) => {
    try {
      setUploadingBanner(true);

      const { data: auth } = await supabase.auth.getUser();
      const { data: sessionData } = await supabase.auth.getSession();

      const userId = auth?.user?.id;
      const session = sessionData?.session;

      if (!userId || !session) throw new Error('Not authenticated');

      const fileExt = uri.split('.').pop() || 'jpg';
      const fileName = `${Date.now()}.${fileExt}`;
      const filePath = `${userId}/${fileName}`;

      const formData = new FormData();
      formData.append(
        'file',
        {
          uri,
          name: fileName,
          type: 'image/jpeg',
        } as any
      );

      const uploadRes = await fetch(
        `https://vbgeyjtjfxvajhscqazh.supabase.co/storage/v1/object/profilebanner/${filePath}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
          body: formData,
        }
      );

      if (!uploadRes.ok) {
        const errText = await uploadRes.text();
        throw new Error(errText);
      }

      const { data: urlData } = supabase.storage
        .from('profilebanner')
        .getPublicUrl(filePath);

      const publicUrl = urlData.publicUrl;

      const { error } = await supabase
        .from('users')
        .update({ banner_url: publicUrl })
        .eq('id', userId);

      if (error) throw error;

      setUser((prev: any) => ({
        ...prev,
        banner_url: publicUrl,
      }));

      setLocalBanner(null);
    } catch (err: any) {
      console.error('Banner upload error:', err);
      Alert.alert('Upload failed', err.message || 'Something went wrong');
      setLocalBanner(null);
    } finally {
      setUploadingBanner(false);
    }
  };

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      const ids = viewableItems.map((v) => v.item.id);
      setVisibleIds(ids);
    }
  ).current;

  const fetchUserData = async () => {
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth?.user?.id;
    if (!userId) return;

    const { data: userData } = await supabase
      .from('users')
      .select('id, username, avatar_url, banner_url, bio')
      .eq('id', userId)
      .single();

    if (userData) setUser(userData);
    return userId;
  };

  const fetchArtworks = async (userId: string, pageNumber = 0) => {
    const from = pageNumber * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    const { data: artworksData } = await supabase
      .from('artworks')
      .select('*, users(username, avatar_url, banner_url)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(from, to);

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

    return combined;
  };


 const fetchFollowCounts = async (userId: string) => {
  try {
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
  } catch (err) {
    console.error('Error fetching follow counts:', err);
  }
};




  const isBoosted = artworks.some(
    (art) =>
      art.boost_expires_at &&
      new Date(art.boost_expires_at) > new Date()
  );

  const renderHeader = () => (
  <View>
    {/* Banner */}
    <View style={styles.bannerContainer}>
      <Image
        source={{
          uri:
            localBanner ||
            user?.banner_url ||
            'Update your banner image',
        }}
        style={styles.banner}
      />

      <TouchableOpacity style={styles.editBannerButton} onPress={pickBanner}>
        {uploadingBanner ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.editBannerText}>Edit</Text>
        )}
      </TouchableOpacity>
    </View>

    {/* Avatar, Username, Boosted Star */}
    <View style={{ alignItems: 'center', padding: 20 }}>
      <Image
        source={{ uri: user?.avatar_url || 'https://placehold.co/100x100' }}
        style={{
          width: 80,
          height: 80,
          borderRadius: 40,
          marginTop: -40,
        }}
      />

      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
        <Text style={{ fontSize: 18, fontWeight: 'bold', color: colors.text }}>
          {user?.username || 'Unknown User'}
        </Text>

        {isBoosted && (
          <Text style={{ fontSize: 22, marginLeft: 8, color: '#f5a623' }}>⭐</Text>
        )}
      </View>

      {/* Bio */}
      <Text
        style={{
          fontSize: 14,
          color: colors.text,
          textAlign: 'center',
          marginTop: 12,
        }}
      >
        {user?.bio || 'No bio available'}
      </Text>
      {/* Followers / Following */}
      <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 8 }}>
        <View style={{ marginHorizontal: 16, alignItems: 'center' }}>
          <Text style={{ fontWeight: 'bold', fontSize: 16, color: colors.text }}>
            {followersCount}
          </Text>
          <Text style={{ fontSize: 12, color: colors.text }}>Followers</Text>
        </View>

        <View style={{ marginHorizontal: 16, alignItems: 'center' }}>
          <Text style={{ fontWeight: 'bold', fontSize: 16, color: colors.text }}>
            {followingCount}
          </Text>
          <Text style={{ fontSize: 12, color: colors.text }}>Following</Text>
        </View>
      </View>
    </View>
  </View>
);


  const loadInitialData = async () => {
  setLoading(true);
  const userId = await fetchUserData();
  if (!userId) return;

  // fetch artworks / shared posts
  const combinedFeed = await fetchArtworks(userId, 0);
  setArtworks(combinedFeed);
  setHasMore(combinedFeed.length === PAGE_SIZE);
  setPage(1);

  // fetch followers/following counts
  await fetchFollowCounts(userId); // <-- THIS IS THE KEY LINE

  setLoading(false);
};

  const handleRefresh = async () => {
    setRefreshing(true);
    const userId = await fetchUserData();
    if (!userId) return;

    const combinedFeed = await fetchArtworks(userId, 0);
    setArtworks(combinedFeed);
    setHasMore(combinedFeed.length === PAGE_SIZE);
    setPage(1);
    setRefreshing(false);
  };

  const handleLoadMore = async () => {
    if (!hasMore) return;

    const userId = await fetchUserData();
    if (!userId) return;

    const nextPage = await fetchArtworks(userId, page);

    if (nextPage.length > 0) {
      setArtworks((prev) => [...prev, ...nextPage]);
      setPage((prev) => prev + 1);
      setHasMore(nextPage.length === PAGE_SIZE);
    } else {
      setHasMore(false);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  if (loading) {
    return (
      <View
        style={[
          styles.center,
          { backgroundColor: colors.background },
        ]}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <AuthGuard>
      <View
        style={[
          styles.container,
          { backgroundColor: colors.background },
        ]}
      >
        <FlashList
  data={artworks}
  estimatedItemSize={520} // ✅ closer to your ArtCard height (was 400)

  // ✅ IMPORTANT: stable keys (avoid Math.random() causing remounts)
  keyExtractor={(item) =>
    String(item?.id ?? item?.original_post_id?.id ?? `row-${Math.random()}`)
  }

  renderItem={({ item }) => {
    const isShared = !!item.original_post_id;

    const artworkData = isShared
      ? {
          ...item.original_post_id,
          users:
            item.original_post_id.users || {
              id: "",
              username: "Unknown",
              avatar_url: "",
            },
        }
      : {
          ...item,
          users:
            item.users || {
              id: "",
              username: "Unknown",
              avatar_url: "",
            },
        };

    const sharedByName = isShared ? item.shared_by?.username : null;

    return (
      <ArtCard
        artwork={artworkData}
        isShared={isShared}
        sharedByName={sharedByName}
        // ✅ visibility should track the actual rendered post id
        isVisible={visibleIds.includes(String(artworkData.id))}
      />
    );
  }}

  viewabilityConfig={viewabilityConfig}
  onViewableItemsChanged={onViewableItemsChanged}

  ListHeaderComponent={renderHeader}
  refreshing={refreshing}
  onRefresh={handleRefresh}
  onEndReached={handleLoadMore}
  onEndReachedThreshold={0.05}
  showsVerticalScrollIndicator={false}

  // ✅ KEY: render ahead so videos mount BEFORE you reach them
  drawDistance={1600} // try 1200–2000

  // ✅ keep more items mounted around viewport (reduces “cold loads”)
  windowSize={9} // 7–11
  maxToRenderPerBatch={6}
  updateCellsBatchingPeriod={50}

  // ✅ help first scroll be warm
  initialNumToRender={5}

  ListEmptyComponent={
    <Text style={{ color: colors.text, padding: 16 }}>
      No posts yet.
    </Text>
  }
/>
      </View>
    </AuthGuard>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bannerContainer: {
    width: '100%',
    position: 'relative',
  },
  banner: {
    width: '100%',
    height: 200,
  },
  editBannerButton: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 10,
  },
  editBannerText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
});
