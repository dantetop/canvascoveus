// app/reels.tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Dimensions,
  Platform,
  Image,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import type { ViewToken } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useVideoPlayer, VideoView } from 'expo-video';

import { supabase } from 'lib/supabase';
import AuthGuard from '@components/AuthGuard';
import { useTheme } from '@components/ThemeSettings';

const PAGE_SIZE = 30;

const { height: SCREEN_H, width: SCREEN_W } = Dimensions.get('window');

const looksLikeVideoUrl = (url?: string | null) => {
  if (!url) return false;
  const lower = url.toLowerCase();
  return (
    lower.includes('.mp4') ||
    lower.includes('.mov') ||
    lower.includes('.m4v') ||
    lower.includes('.webm') ||
    lower.includes('.m3u8')
  );
};

// Flatten one artwork row into one or more video reels (matches your Explore logic)
const flattenArtworkToReels = (artwork: any) => {
  const out: any[] = [];

  const mediaUrls = Array.isArray(artwork?.media_urls) ? artwork.media_urls : [];
  const previewUrls = Array.isArray(artwork?.preview_urls) ? artwork.preview_urls : [];
  const mediaTypes = Array.isArray(artwork?.media_types) ? artwork.media_types : [];

  if (mediaUrls.length > 0) {
    mediaUrls.forEach((url: string, idx: number) => {
      if (!url) return;

      const mediaType = mediaTypes[idx];
      const isVideo = mediaType === 'video' || (!mediaType && looksLikeVideoUrl(url));
      if (!isVideo) return;

      out.push({
        id: `${artwork.id}-video-${idx}`,
        artwork_id: artwork.id,
        created_at: artwork.created_at,
        user_id: artwork.user_id,
        title: artwork.title,
        description: artwork.description,
        video_url: url,
        preview_url: previewUrls[idx] || artwork.preview_url || artwork.thumbnail_url || null,
        users: artwork.users,
      });
    });
  }

  if (out.length === 0) {
    const legacyVideoUrl =
      artwork?.video_url ||
      (artwork?.media_type === 'video' ? artwork?.media_url : null) ||
      (looksLikeVideoUrl(artwork?.media_url) ? artwork?.media_url : null);

    if (legacyVideoUrl) {
      out.push({
        id: `${artwork.id}-video-0`,
        artwork_id: artwork.id,
        created_at: artwork.created_at,
        user_id: artwork.user_id,
        title: artwork.title,
        description: artwork.description,
        video_url: legacyVideoUrl,
        preview_url: artwork?.preview_url || artwork?.thumbnail_url || null,
        users: artwork.users,
      });
    }
  }

  return out;
};

function ReelVideo({
  uri,
  active,
}: {
  uri: string;
  active: boolean;
}) {
  const player = useVideoPlayer(uri, (p) => {
    p.muted = false;
    p.loop = true;
  });

  useEffect(() => {
    try {
      if (active) {
        player.play();
      } else {
        player.pause();
      }
    } catch {}
  }, [active, player]);

  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFillObject}
      contentFit="cover"
      nativeControls={false}
      allowsFullscreen={false}
      allowsPictureInPicture={false}
    />
  );
}

export default function Reels() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const params = useLocalSearchParams<{
    startId?: string; // artwork_id we want to start on
    source?: string;  // optional: "profile" | "explore" etc
  }>();

  const startId = params?.startId ? String(params.startId) : null;

  const ITEM_H = Math.floor(SCREEN_H - insets.top - insets.bottom); // snap height

  const listRef = useRef<FlashList<any>>(null);

  const [loading, setLoading] = useState(true);
  const [reels, setReels] = useState<any[]>([]);
  const [startIndex, setStartIndex] = useState(0);

  const [activeIndex, setActiveIndex] = useState(0);

  const viewabilityConfig = useMemo(
    () => ({
      itemVisiblePercentThreshold: 80,
      minimumViewTime: 120,
    }),
    []
  );

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: Array<ViewToken> }) => {
      if (!viewableItems?.length) return;

      // Choose the most visible item
      let best: any = null;
      for (const v of viewableItems) {
        if (!v?.isViewable) continue;
        if (best == null) best = v;
        else if ((v?.index ?? 0) > (best?.index ?? 0)) best = v;
      }
      const idx = best?.index ?? 0;
      setActiveIndex(idx);
    }
  ).current;

  const getItemLayout = useCallback(
    (_: any, index: number) => ({
      length: ITEM_H,
      offset: ITEM_H * index,
      index,
    }),
    [ITEM_H]
  );

  const fetchReels = useCallback(async () => {
    setLoading(true);
    try {
      // Pull a chunk of recent artworks with user info
      // NOTE: Adjust select fields if your schema differs.
      const { data, error } = await supabase
        .from('artworks')
        .select(
          `
          id,
          created_at,
          user_id,
          title,
          description,
          media_urls,
          preview_urls,
          media_types,
          media_url,
          media_type,
          video_url,
          preview_url,
          thumbnail_url,
          users:users (
            id,
            username,
            avatar_url
          )
        `
        )
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE);

      if (error) throw error;

      const flattened = (data || [])
        .flatMap((row: any) => flattenArtworkToReels(row))
        .filter((x: any) => !!x?.video_url);

      // If a startId was provided but not in this page,
      // try to fetch that single artwork and prepend it.
      let final = flattened;

      if (startId) {
        const foundIndex = flattened.findIndex((r: any) => String(r.artwork_id) === startId);
        if (foundIndex >= 0) {
          setStartIndex(foundIndex);
          setActiveIndex(foundIndex);
        } else {
          const { data: one, error: e2 } = await supabase
            .from('artworks')
            .select(
              `
              id,
              created_at,
              user_id,
              title,
              description,
              media_urls,
              preview_urls,
              media_types,
              media_url,
              media_type,
              video_url,
              preview_url,
              thumbnail_url,
              users:users (
                id,
                username,
                avatar_url
              )
            `
            )
            .eq('id', startId)
            .maybeSingle();

          if (!e2 && one) {
            const oneFlat = flattenArtworkToReels(one);
            const firstVideo = oneFlat.find((x: any) => !!x?.video_url);
            if (firstVideo) {
              final = [firstVideo, ...flattened];
              setStartIndex(0);
              setActiveIndex(0);
            } else {
              setStartIndex(0);
              setActiveIndex(0);
            }
          } else {
            setStartIndex(0);
            setActiveIndex(0);
          }
        }
      } else {
        setStartIndex(0);
        setActiveIndex(0);
      }

      setReels(final);
    } catch (err: any) {
      console.error('Reels fetch error:', err?.message || err);
      setReels([]);
      setStartIndex(0);
      setActiveIndex(0);
    } finally {
      setLoading(false);
    }
  }, [startId]);

  useEffect(() => {
    void fetchReels();
  }, [fetchReels]);

  // Scroll to initial index once we have data
  useEffect(() => {
    if (loading) return;
    if (!reels.length) return;

    requestAnimationFrame(() => {
      try {
        listRef.current?.scrollToIndex({ index: startIndex, animated: false });
      } catch {}
    });
  }, [loading, reels.length, startIndex]);

  const renderItem = useCallback(
    ({ item, index }: { item: any; index: number }) => {
      const isActive = index === activeIndex;

      // Mount video only for active + neighbors (keeps memory stable)
      const shouldMountVideo = Math.abs(index - activeIndex) <= 1;

      return (
        <View style={[styles.page, { height: ITEM_H, backgroundColor: '#000' }]}>
          {/* Poster behind to avoid black flash */}
          {item?.preview_url ? (
            <Image
              source={{ uri: item.preview_url }}
              style={StyleSheet.absoluteFillObject}
              resizeMode="cover"
              blurRadius={Platform.OS === 'android' ? 0 : 0}
            />
          ) : null}

          {shouldMountVideo && item?.video_url ? (
            <ReelVideo uri={item.video_url} active={isActive} />
          ) : null}

          {/* Top bar */}
          <View style={[styles.topBar, { paddingTop: insets.top + 10 }]}>
            <TouchableOpacity
              onPress={() => router.back()}
              style={styles.topBtn}
              activeOpacity={0.85}
            >
              <Ionicons name="chevron-back" size={22} color="#fff" />
              <Text style={styles.topBtnText}>Back</Text>
            </TouchableOpacity>

            <View style={{ flex: 1 }} />

            <TouchableOpacity
              onPress={() => router.push(`/artwork/${item.artwork_id}` as any)}
              style={styles.topBtn}
              activeOpacity={0.85}
            >
              <Ionicons name="open-outline" size={20} color="#fff" />
            </TouchableOpacity>
          </View>

          {/* Bottom meta */}
          <View style={[styles.bottomMeta, { paddingBottom: insets.bottom + 14 }]}>
            <View style={styles.userRow}>
              {item?.users?.avatar_url ? (
                <Image source={{ uri: item.users.avatar_url }} style={styles.avatar} />
              ) : (
                <Ionicons name="person-circle-outline" size={32} color="#fff" />
              )}
              <Text style={styles.username} numberOfLines={1}>
                {item?.users?.username || 'user'}
              </Text>
            </View>

            {!!item?.title && (
              <Text style={styles.title} numberOfLines={2}>
                {item.title}
              </Text>
            )}

            {!!item?.description && (
              <Text style={styles.desc} numberOfLines={3}>
                {item.description}
              </Text>
            )}
          </View>
        </View>
      );
    },
    [ITEM_H, activeIndex, insets.bottom, insets.top, router]
  );

  if (loading) {
    return (
      <AuthGuard>
        <View style={[styles.center, { backgroundColor: '#000' }]}>
          <ActivityIndicator color={colors.primary} />
          <Text style={{ color: '#fff', marginTop: 10 }}>Loading reels…</Text>
        </View>
      </AuthGuard>
    );
  }

  return (
    <AuthGuard>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <FlashList
          ref={listRef}
          data={reels}
          keyExtractor={(it) => String(it.id)}
          renderItem={renderItem}
          estimatedItemSize={ITEM_H}
          showsVerticalScrollIndicator={false}
          pagingEnabled={Platform.OS === 'ios'}
          snapToInterval={ITEM_H}
          snapToAlignment="start"
          decelerationRate="fast"
          disableIntervalMomentum
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          getItemLayout={getItemLayout as any}
          onScrollToIndexFailed={() => {
            // If initialScrollIndex fails (rare), try again a tick later
            setTimeout(() => {
              try {
                listRef.current?.scrollToIndex({ index: startIndex, animated: false });
              } catch {}
            }, 50);
          }}
        />

        {!reels.length ? (
          <View style={[styles.emptyOverlay, { paddingTop: insets.top + 80 }]}>
            <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>No videos yet</Text>
            <Text style={{ color: 'rgba(255,255,255,0.75)', marginTop: 6 }}>
              Upload a video post and it’ll show here.
            </Text>
            <TouchableOpacity
              onPress={() => router.back()}
              style={[styles.emptyBtn, { borderColor: 'rgba(255,255,255,0.25)' }]}
              activeOpacity={0.85}
            >
              <Text style={{ color: '#fff', fontWeight: '700' }}>Go back</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
    </AuthGuard>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  page: {
    width: SCREEN_W,
    backgroundColor: '#000',
  },

  topBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  topBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  topBtnText: {
    color: '#fff',
    marginLeft: 4,
    fontWeight: '700',
    fontSize: 13,
  },

  bottomMeta: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
  },

  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  avatar: { width: 30, height: 30, borderRadius: 15 },

  username: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 15,
    maxWidth: '80%',
  },
  title: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 14,
    marginBottom: 6,
  },
  desc: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    lineHeight: 18,
  },

  emptyOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  emptyBtn: {
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
});