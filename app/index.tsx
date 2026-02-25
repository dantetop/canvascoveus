import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  ActivityIndicator,
  StyleSheet,
  Text,
  ViewToken,
  Platform,
  RefreshControl, //new
} from "react-native";

import Animated, {
  Easing,
  Extrapolate,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withTiming,
  cancelAnimation,
} from "react-native-reanimated";

import { supabase } from "lib/supabase";
import AuthGuard from "@components/AuthGuard";
import { useTheme } from "@components/ThemeSettings";
import { FlashList } from "@shopify/flash-list";
import ArtCard from "@components/ArtCard";
import SharedArtCard from "@components/SharedArtCard";
import { useRouter } from "expo-router";
import CreateStoryModal from "@components/CreateStoryModal";
import StoryRingSpinner from "@components/StoryRingSpinner"; //new



import StoriesHeader, { type StoryUser } from "@components/StoryUI";

type FeedItem =
  | ({ __type: "artwork"; __key: string } & any)
  | ({ __type: "shared"; __key: string } & any);

type ListRow =
  | { __type: "storiesHeader"; __key: "storiesHeader" }
  | { __type: "empty"; __key: "empty" }
  | FeedItem;

const HOURS_24_MS = 24 * 60 * 60 * 1000;

// Collapse tuning
const COLLAPSE_SCROLL_PX = 250;

export default function IndexScreen() {
  const { colors } = useTheme();
  const router = useRouter();

  // Feed
  const [posts, setPosts] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);

  const PAGE_SIZE = 6;

  // Visible IDs for ArtCard (keep this cheap)
  const [visibleIds, setVisibleIds] = useState<string[]>([]);

  const sameIds = (a: string[], b: string[]) =>
    a.length === b.length && a.every((v, i) => v === b[i]);

  const viewabilityConfig = useMemo(
    () => ({
      itemVisiblePercentThreshold: 45,
      minimumViewTime: 80,
    }),
    []
  );

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      const ids = viewableItems
        .map((v) => v.item as any)
        .filter((it) => it?.__type === "artwork" && !!it?.id)
        .map((it) => String(it.id));

      setVisibleIds((prev) => (sameIds(prev, ids) ? prev : ids));
    }
  ).current;

  // Stories
  const [storyUsers, setStoryUsers] = useState<StoryUser[]>([]);
  const [storiesLoading, setStoriesLoading] = useState(true);

  // CreateStoryModal
  const [createStoryOpen, setCreateStoryOpen] = useState(false);

  const inactiveRing = useMemo(() => {
    return colors.background === "#000" || colors.background?.toLowerCase?.() === "black"
      ? "#444"
      : "#D9D9D9";
  }, [colors.background]);

  // -----------------------------
  // ✅ Reanimated collapse driver
  // -----------------------------
  const collapsePx = useSharedValue(0);
  const isUserScrolling = useSharedValue(false);

  const clampW = (v: number) => {
    "worklet";
    return Math.max(0, Math.min(COLLAPSE_SCROLL_PX, v));
  };

  const t = useDerivedValue(() => collapsePx.value / COLLAPSE_SCROLL_PX);

  // Header wrap: computed height (NO leftover container gap)
  const headerWrapStyle = useAnimatedStyle(() => {
    const tv = t.value;

    const topPad = interpolate(tv, [0, 1], [6, 1], Extrapolate.CLAMP);
    const bottomPad = interpolate(tv, [0, 1], [2, 0], Extrapolate.CLAMP);

    const titleH = interpolate(tv, [0, 1], [24, 0], Extrapolate.CLAMP);
    const titleMb = interpolate(tv, [0, 1], [4, 0], Extrapolate.CLAMP);

    const avatarSlotH = 64;

    const nameMt = interpolate(tv, [0, 1], [4, 0], Extrapolate.CLAMP);
    const nameH = interpolate(tv, [0, 1], [16, 0], Extrapolate.CLAMP);

    const headerH = topPad + bottomPad + titleH + titleMb + avatarSlotH + nameMt + nameH;

    return {
      height: headerH,
      paddingTop: topPad,
      paddingBottom: bottomPad,
    };
  });

  const titleRowStyle = useAnimatedStyle(() => {
    const tv = t.value;
    return {
      height: interpolate(tv, [0, 1], [24, 0], Extrapolate.CLAMP),
      marginBottom: interpolate(tv, [0, 1], [4, 0], Extrapolate.CLAMP),
      opacity: interpolate(tv, [0, 0.55, 1], [1, 0, 0], Extrapolate.CLAMP),
      transform: [{ translateY: interpolate(tv, [0, 1], [0, -12], Extrapolate.CLAMP) }],
    };
  });

  const ringRowStyle = useAnimatedStyle(() => {
    const tv = t.value;
    return {
      transform: [{ translateY: interpolate(tv, [0, 1], [0, -2], Extrapolate.CLAMP) }],
    };
  });

  const avatarScaleStyle = useAnimatedStyle(() => {
    const tv = t.value;
    return {
      transform: [{ scale: interpolate(tv, [0, 1], [1, 0.62], Extrapolate.CLAMP) }],
    };
  });

  const nameWrapStyle = useAnimatedStyle(() => {
    const tv = t.value;
    return {
      height: interpolate(tv, [0, 1], [16, 0], Extrapolate.CLAMP),
      marginTop: interpolate(tv, [0, 1], [4, 0], Extrapolate.CLAMP),
      opacity: interpolate(tv, [0, 0.45, 1], [1, 0, 0], Extrapolate.CLAMP),
    };
  });

  type Ctx = { lastY?: number };

  const scrollHandler = useAnimatedScrollHandler<Ctx>({
    onBeginDrag: (e, ctx) => {
      isUserScrolling.value = true;
      cancelAnimation(collapsePx);
      ctx.lastY = e.contentOffset.y;
    },
    onMomentumBegin: (e, ctx) => {
      isUserScrolling.value = true;
      cancelAnimation(collapsePx);
      ctx.lastY = e.contentOffset.y;
    },
    onScroll: (e, ctx) => {
      if (!isUserScrolling.value) return;

      const y = e.contentOffset.y;

      if (y <= 0.5) {
        collapsePx.value = 0;
        ctx.lastY = y;
        return;
      }

      const last = ctx.lastY ?? y;
      const dy = y - last;
      ctx.lastY = y;

      if (Math.abs(dy) < 0.5) return;

      collapsePx.value = clampW(collapsePx.value + dy);
    },
    onEndDrag: () => {
      isUserScrolling.value = false;
      const target = collapsePx.value >= COLLAPSE_SCROLL_PX * 0.45 ? COLLAPSE_SCROLL_PX : 0;
      collapsePx.value = withDelay(
        70,
        withTiming(target, { duration: 180, easing: Easing.out(Easing.cubic) })
      );
    },
    onMomentumEnd: () => {
      isUserScrolling.value = false;
      const target = collapsePx.value >= COLLAPSE_SCROLL_PX * 0.45 ? COLLAPSE_SCROLL_PX : 0;
      collapsePx.value = withTiming(target, { duration: 180, easing: Easing.out(Easing.cubic) });
    },
  });

  // -----------------------------
  // Data fetching
  // -----------------------------
  const fetchStories = useCallback(async () => {
    setStoriesLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setStoryUsers([]);
        return;
      }

      const { data: followingData, error: followingError } = await supabase
        .from("follows")
        .select("followed_id")
        .eq("follower_id", user.id);

      if (followingError) console.error("Stories: follows error:", followingError.message);

      const followedIds = (followingData?.map((f: any) => f.followed_id) || []).filter(Boolean);
      const userIds = Array.from(new Set([user.id, ...followedIds]));

      const meFallback = {
        id: user.id,
        username: (user.user_metadata as any)?.username ?? "You",
        avatar_url: (user.user_metadata as any)?.avatar_url ?? null,
      };

      const { data: userRows, error: usersError } = await supabase
        .from("users")
        .select("id, username, avatar_url")
        .in("id", userIds);

      if (usersError) console.error("Stories: users fetch error:", usersError.message);

      const rows: Array<{ id: string; username: string | null; avatar_url: string | null }> =
        userRows && (userRows as any[]).length > 0
          ? (userRows as any)
          : [
              meFallback,
              ...followedIds.map((id: string) => ({
                id,
                username: "User",
                avatar_url: null,
              })),
            ];

      const cutoffIso = new Date(Date.now() - HOURS_24_MS).toISOString();

      const { data: storyRows, error: storyError } = await supabase
        .from("artworks")
        .select("id, user_id, created_at, media_url, preview_url")
        .eq("is_story", true)
        .in("user_id", userIds)
        .gte("created_at", cutoffIso)
        .order("created_at", { ascending: false });

      if (storyError) console.error("Stories: artworks fetch error:", storyError.message);

      const latestByUser = new Map<string, { id: string; created_at: string }>();
      (storyRows || []).forEach((r: any) => {
        if (!latestByUser.has(r.user_id)) latestByUser.set(r.user_id, { id: r.id, created_at: r.created_at });
      });

      const makeStoryUser = (
        r: { id: string; username: string | null; avatar_url: string | null },
        isMe?: boolean
      ): StoryUser => {
        const latest = latestByUser.get(r.id);
        return {
          id: r.id,
          username: r.username,
          avatar_url: r.avatar_url,
          hasActiveReel: !!latest,
          latestReelAt: latest?.created_at ?? null,
          storyId: latest?.id ?? null,
          isMe: !!isMe,
        };
      };

      const meRow = rows.find((r) => r.id === user.id) || meFallback;

      const others = rows
        .filter((r) => r.id !== user.id)
        .map((r) => makeStoryUser(r))
        .sort((a, b) => {
          if (a.hasActiveReel !== b.hasActiveReel) return a.hasActiveReel ? -1 : 1;
          const at = a.latestReelAt ? new Date(a.latestReelAt).getTime() : 0;
          const bt = b.latestReelAt ? new Date(b.latestReelAt).getTime() : 0;
          if (bt !== at) return bt - at;
          return (a.username || "").localeCompare(b.username || "");
        });

      setStoryUsers([makeStoryUser(meRow, true), ...others]);
    } catch (e) {
      console.error("fetchStories fatal:", e);
      setStoryUsers([]);
    } finally {
      setStoriesLoading(false);
    }
  }, []);

  const fetchPosts = useCallback(
    async (pageNumber = 0, isRefresh = false) => {
      if (!isRefresh) setLoading(true);

      try {
        const from = pageNumber * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;

        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          setLoading(false);
          return;
        }

        const { data: followingData, error: followingError } = await supabase
          .from("follows")
          .select("followed_id")
          .eq("follower_id", user.id);

        if (followingError) {
          console.error("Error fetching follows:", followingError.message);
          setLoading(false);
          return;
        }

        const followedIds = (followingData?.map((f: any) => f.followed_id) || []).filter(Boolean);
        const safeIds = followedIds.length ? followedIds : ["00000000-0000-0000-0000-000000000000"];

        const { data: sharedData, error: sharedError } = await supabase
          .from("shared_posts")
          .select("id, created_at, shared_by, original_post_id")
          .in("shared_by", safeIds)
          .order("created_at", { ascending: false })
          .range(from, to);

        if (sharedError) console.error("Shared posts fetch error:", sharedError.message);

        const { data: artworkData, error: artworkError } = await supabase
          .from("artworks")
          .select("*, users(username, avatar_url, is_pro)")
          .eq("type", "post")
          .or("is_story.is.null,is_story.eq.false")
          .in("user_id", safeIds)
          .order("created_at", { ascending: false })
          .range(from, to);

        if (artworkError) {
          console.error("Index fetch error:", artworkError.message);
          if (isRefresh) setPosts([]);
          setLoading(false);
          return;
        }

        const pageItems: FeedItem[] = [
          ...(artworkData || []).map((p: any) => ({ ...p, __type: "artwork", __key: `artwork:${p.id}` })),
          ...(sharedData || []).map((s: any) => ({ ...s, __type: "shared", __key: `shared:${s.id}` })),
        ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

        setPosts((prev) => {
          const merged = isRefresh ? pageItems : [...prev, ...pageItems];
          const map = new Map<string, FeedItem>();
          merged.forEach((it) => map.set(it.__key, it));
          return Array.from(map.values()).sort(
            (a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          );
        });

        setPage(isRefresh ? 1 : pageNumber + 1);
        setHasMore((artworkData?.length || 0) === PAGE_SIZE || (sharedData?.length || 0) === PAGE_SIZE);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // ✅ startup: posts first, then stories slightly after first paint
  useEffect(() => {
    let alive = true;

    (async () => {
      await fetchPosts(0, true);
      if (!alive) return;

      setTimeout(() => {
        if (alive) fetchStories();
      }, 250);
    })();

    return () => {
      alive = false;
    };
  }, [fetchPosts, fetchStories]);

  const handleRefresh = () => {
    setRefreshing(true);
    Promise.all([fetchPosts(0, true), fetchStories()])
      .catch(() => {})
      .finally(() => setRefreshing(false));
  };

  const handleLoadMore = () => {
    if (hasMore && !loading) fetchPosts(page, false);
  };

  // Incoming call listener (kept)
  useEffect(() => {
    let subscription: any;

    const setupListener = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      subscription = supabase
        .channel("incoming-calls")
        .on(
          "postgres_changes" as any,
          { event: "INSERT", schema: "public", table: "calls", filter: `receiver_id=eq.${user.id}` },
          (payload: any) => {
            router.push({ pathname: "/calls/incoming", params: { callId: payload.new.id } });
          }
        )
        .subscribe();
    };

    setupListener();

    return () => {
      if (subscription) supabase.removeChannel(subscription);
    };
  }, [router]);

  // -----------------------------
  // Sticky header list structure
  // -----------------------------
  const listData: ListRow[] = useMemo(() => {
    const rows: ListRow[] = [{ __type: "storiesHeader", __key: "storiesHeader" }];
    if (posts.length > 0) rows.push(...(posts as any));
    else rows.push({ __type: "empty", __key: "empty" });
    return rows;
  }, [posts]);

  const AnimatedFlashList = useMemo(() => Animated.createAnimatedComponent(FlashList as any), []);

  const renderRow = useCallback(
    ({ item }: { item: ListRow }) => {
      if (item.__type === "storiesHeader") {
        return (
          <StoriesHeader
            colors={colors}
            inactiveRing={inactiveRing}
            storyUsers={storyUsers}
            storiesLoading={storiesLoading}
            headerWrapStyle={headerWrapStyle}
            titleRowStyle={titleRowStyle}
            ringRowStyle={ringRowStyle}
            avatarScaleStyle={avatarScaleStyle}
            nameWrapStyle={nameWrapStyle}
            onOpenCreate={() => setCreateStoryOpen(true)}
            onOpenProfile={(id) => router.push(`/profile/${id}` as any)}
            onOpenStory={(userId, username) =>
              router.push({ pathname: "/story", params: { userId, username } } as any)
            }
            // ✅ keep this off for max startup speed; flip true if you want the pulsing glow back
            enableGlowPulse={false}
            fallbackAvatarSource={require("../assets/images/icon.png")}
          />
        );
      }

      if (item.__type === "empty") {
        if (loading) {
          return (
            <View style={{ paddingTop: 140, paddingBottom: 24, alignItems: "center" }}>
  <StoryRingSpinner size={42} />   
</View>  //change back if not work right
          );
        }

        return (
          <Text
            style={{
              color: colors.text,
              padding: 16,
              fontSize: 18,
              fontWeight: "bold",
              textAlign: "center",
            }}
          >
            You don't see any posts yet? Follow users by pressing on the World icon, then pressing the "For You" tab,
            then "follow" under each user to see their posts on your homefeed.
          </Text>
        );
      }

      if (item.__type === "shared") return <SharedArtCard sharedPostId={(item as any).id} />;

      return <ArtCard artwork={item} isVisible={visibleIds.includes(String((item as any).id))} />;
    },
    [
      avatarScaleStyle,
      colors,
      headerWrapStyle,
      inactiveRing,
      nameWrapStyle,
      ringRowStyle,
      router,
      storiesLoading,
      storyUsers,
      titleRowStyle,
      visibleIds,
      loading,
    ]
  );

  return (
    <AuthGuard>
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        
        <AnimatedFlashList
          data={listData}
          keyExtractor={(item: ListRow) => item.__key}
          stickyHeaderIndices={[0]}
          getItemType={(item: ListRow) => item.__type}
          renderItem={renderRow}
          estimatedItemSize={520}

          // ✅ preload ahead so videos mount BEFORE you reach them
          drawDistance={1000}
          windowSize={9}
          maxToRenderPerBatch={5}
          updateCellsBatchingPeriod={50}
          initialNumToRender={4}

          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onViewableItemsChanged}

          refreshControl={
  <RefreshControl
    refreshing={refreshing}
    onRefresh={handleRefresh}
    progressViewOffset={120}
  />
}
          
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.05}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={scrollHandler}
          bounces={false}
          overScrollMode="never"
          maintainVisibleContentPosition={{ minIndexForVisible: 1, autoscrollToTopThreshold: 100 }}
          ListFooterComponent={
            loading && posts.length > 0 ? (
              <View style={{ paddingVertical: 18 }}>
                <ActivityIndicator size="small" color={colors.text} />
              </View>
            ) : null
          }
        />

        <CreateStoryModal
          visible={createStoryOpen}
          onClose={() => {
            setCreateStoryOpen(false);
            fetchStories(); // ring lights up immediately
          }}
        />
      </View>
    </AuthGuard>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});