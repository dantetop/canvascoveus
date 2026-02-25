import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  TextInput,
  Platform,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import type { ViewToken } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';


import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';

import { supabase } from 'lib/supabase';
import AuthGuard from '@components/AuthGuard';
import { useTheme } from '@components/ThemeSettings';
import LiveThumbnail from '@components/LiveThumbnail';
import ProfileCard from '@components/ProfileCard';

const TABS = ['People', 'FYP', 'Coves', 'Live'] as const;
type TabKey = (typeof TABS)[number];
type PagedTab = Exclude<TabKey, 'Live'>;

const PAGE_SIZE = 12;
const FYP_PAGE_SIZE = 9; // lighter paging for 3-col grid (3 rows)
const PREVIEW_SEGMENT_MS = 3500;

// PERFORMANCE: don’t track a giant list of visible IDs
const FYP_VISIBLE_CAP = 9;

const makeTabRecord = <T,>(value: T): Record<TabKey, T> => ({
  People: value,
  FYP: value,
  Coves: value,
  Live: value,
});

const makePagedRecord = <T,>(value: T): Record<PagedTab, T> => ({
  People: value,
  FYP: value,
  Coves: value,
});

const isPagedTab = (tab: TabKey): tab is PagedTab => tab !== 'Live';

const dedupeById = (items: any[]) => {
  const seen = new Set<string>();
  const out: any[] = [];

  for (const item of items) {
    const id = item?.id != null ? String(item.id) : null;
    if (!id) continue;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(item);
  }

  return out;
};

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

const pickRandomExcept = (arr: string[], except?: string | null) => {
  if (!arr.length) return null;
  if (arr.length === 1) return arr[0];

  for (let i = 0; i < 6; i++) {
    const candidate = arr[Math.floor(Math.random() * arr.length)];
    if (candidate !== except) return candidate;
  }
  return arr[0];
};

// Flatten one artwork row into one or more video tiles (new CreateModal schema + legacy support)
const flattenArtworkToVideoTiles = (artwork: any) => {
  const tiles: any[] = [];

  const mediaUrls = Array.isArray(artwork?.media_urls) ? artwork.media_urls : [];
  const previewUrls = Array.isArray(artwork?.preview_urls) ? artwork.preview_urls : [];
  const mediaTypes = Array.isArray(artwork?.media_types) ? artwork.media_types : [];

  if (mediaUrls.length > 0) {
    mediaUrls.forEach((url: string, index: number) => {
      if (!url) return;

      const mediaType = mediaTypes[index];
      const isVideo = mediaType === 'video' || (!mediaType && looksLikeVideoUrl(url));
      if (!isVideo) return;

      tiles.push({
        id: `${artwork.id}-video-${index}`,
        artwork_id: artwork.id,
        user_id: artwork.user_id,
        created_at: artwork.created_at,
        title: artwork.title,
        description: artwork.description,
        video_url: url,
        preview_url: previewUrls[index] || artwork.preview_url || artwork.thumbnail_url || null,
        users: artwork.users,
      });
    });
  }

  if (tiles.length === 0) {
    const legacyVideoUrl =
      artwork?.video_url ||
      (artwork?.media_type === 'video' ? artwork?.media_url : null) ||
      (looksLikeVideoUrl(artwork?.media_url) ? artwork?.media_url : null);

    if (legacyVideoUrl) {
      tiles.push({
        id: `${artwork.id}-video-0`,
        artwork_id: artwork.id,
        user_id: artwork.user_id,
        created_at: artwork.created_at,
        title: artwork.title,
        description: artwork.description,
        video_url: legacyVideoUrl,
        preview_url: artwork?.preview_url || artwork?.thumbnail_url || null,
        users: artwork.users,
      });
    }
  }

  return tiles;
};

type PreviewMode = 'still' | 'active';

const FypSmartPreview = React.memo(function FypSmartPreview({
  uri,
  mode,
}: {
  uri: string;
  mode: PreviewMode;
}) {
  const timerRef = useRef<any>(null);
  const didStillSeekRef = useRef(false);
  const runIdRef = useRef(0);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const player = useVideoPlayer(uri, (p) => {
    // baseline config (like your expo-av props)
    p.loop = false;
    p.muted = true;
    p.play(); // we pause immediately in effects; this helps ensure it loads quickly
  });

  // Track duration (seconds). player.duration is read-only, but may be 0 until loaded.
const { duration } = useEvent(player as any, 'sourceLoad' as any, { duration: player.duration });
  const pickRandomStart = useCallback(() => {
    const durSec = typeof duration === 'number' ? duration : player.duration;
    if (!durSec || durSec <= 0) return 0;

    const segSec = PREVIEW_SEGMENT_MS / 1000;
    if (durSec <= segSec + 0.25) return 0;

    const maxStart = Math.max(0, durSec - segSec);
    return Math.random() * maxStart;
  }, [duration, player.duration]);

  const seekRandomAndPause = useCallback(() => {
    try {
      const start = pickRandomStart();
      player.pause();
      player.currentTime = start; // seconds
      player.pause();
    } catch {}
  }, [pickRandomStart, player]);

  const playRandomSegment = useCallback(() => {
    try {
      const start = pickRandomStart();
      player.pause();
      player.currentTime = start; // seconds
      player.play();
    } catch {}
  }, [pickRandomStart, player]);

  // When mode changes, start/stop looping behavior
  useEffect(() => {
    didStillSeekRef.current = false;

    const myRun = ++runIdRef.current;
    clearTimer();

    if (mode === 'still') {
      // ensure paused; we’ll seek once when loaded
      try {
        player.loop = false;
        player.muted = true;
        player.pause();
      } catch {}
      return () => {};
    }

    // mode === 'active'
    const loop = () => {
      if (runIdRef.current !== myRun) return;

      try {
        player.loop = false; // we loop via random segments, not player loop
        player.muted = true;
      } catch {}

      playRandomSegment();

      clearTimer();
      timerRef.current = setTimeout(() => {
        loop();
      }, PREVIEW_SEGMENT_MS);
    };

    loop();

    return () => {
      clearTimer();
      try {
        player.pause();
      } catch {}
    };
  }, [mode, uri, clearTimer, player, playRandomSegment]);

  // STILL mode: once loaded, seek to a random frame once
  useEffect(() => {
    if (mode !== 'still') return;
    if (didStillSeekRef.current) return;

    // “loaded enough” heuristic: duration known OR player has a source duration
    const durSec = typeof duration === 'number' ? duration : player.duration;
    if (!durSec || durSec <= 0) return;

    didStillSeekRef.current = true;
    seekRandomAndPause();
  }, [mode, duration, player.duration, seekRandomAndPause]);

  // On unmount, stop playback & timers (useVideoPlayer disposes automatically)
  useEffect(() => {
    return () => {
      clearTimer();
      try {
        player.pause();
      } catch {}
    };
  }, [clearTimer, player]);

  return (
     <VideoView
    player={player}
    style={StyleSheet.absoluteFillObject}
    contentFit="cover"
    nativeControls={false}
    allowsFullscreen={false}
    allowsPictureInPicture={false}
    surfaceType={Platform.OS === 'android' ? 'textureView' : 'surfaceView'} // ✅ add this
  />
);
});

export default function Explore() {
  const { colors } = useTheme();
  const router = useRouter();

  const [selectedTab, setSelectedTab] = useState<TabKey>('People');
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [bootstrapped, setBootstrapped] = useState(false);

  // FYP preview control
  const [fypVisibleIds, setFypVisibleIds] = useState<string[]>([]);
  const fypVisibleIdsRef = useRef<string[]>([]);
  const [activePreviewIds, setActivePreviewIds] = useState<string[]>([]);
  const activePreviewIdsRef = useRef<string[]>([]);

  // Cached data per tab so tab switches feel instant.
  const cacheRef = useRef<Record<TabKey, any[]>>(makeTabRecord<any[]>([]));
  const initializedRef = useRef<Record<TabKey, boolean>>(makeTabRecord(false));
  const pageRef = useRef<Record<PagedTab, number>>(makePagedRecord(-1));
  const hasMoreRef = useRef<Record<PagedTab, boolean>>(makePagedRecord(true));
  const fetchSeqRef = useRef<Record<TabKey, number>>(makeTabRecord(0));
  const fetchingRef = useRef<Record<TabKey, boolean>>(makeTabRecord(false));
  const selectedCategoriesRef = useRef<string[]>([]);

  const selectedTabRef = useRef<TabKey>('People');
  const searchQueryRef = useRef('');

  useEffect(() => {
    selectedTabRef.current = selectedTab;
  }, [selectedTab]);

  useEffect(() => {
    searchQueryRef.current = searchQuery;
  }, [searchQuery]);

  const numColumns = useMemo(() => {
    if (selectedTab === 'FYP') return 3;
    return 1;
  }, [selectedTab]);

  const estimatedItemSize = useMemo(() => {
    if (selectedTab === 'Live') return 120;
    if (selectedTab === 'People') return 130;
    if (selectedTab === 'Coves') return 180;
    if (selectedTab === 'FYP') return 170;
    return 320;
  }, [selectedTab]);

  // Stricter viewability so you don’t “still-load” half-visible tiles
  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 70,
    minimumViewTime: 180,
  }).current;

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    if (selectedTabRef.current !== 'FYP') return;

    const nextIds = viewableItems
      .map((v) => (v.item as any)?.id)
      .filter(Boolean)
      .map(String);

    const seen = new Set<string>();
    const unique: string[] = [];
    for (const id of nextIds) {
      if (seen.has(id)) continue;
      seen.add(id);
      unique.push(id);
      if (unique.length >= FYP_VISIBLE_CAP) break;
    }

    const prev = fypVisibleIdsRef.current;
    const same = prev.length === unique.length && prev.every((id, i) => id === unique[i]);

    if (!same) {
      fypVisibleIdsRef.current = unique;
      setFypVisibleIds(unique);
    }
  }).current;

  // Randomly choose which visible tile is actively previewing, rotate every 3.5s
  useEffect(() => {
    if (selectedTab !== 'FYP') {
      activePreviewIdsRef.current = [];
      setActivePreviewIds([]);
      return;
    }

    const pickNow = () => {
      const visible = fypVisibleIdsRef.current;
      if (!visible.length) {
        activePreviewIdsRef.current = [];
        setActivePreviewIds([]);
        return;
      }

      const current = activePreviewIdsRef.current[0] ?? null;
      const next = pickRandomExcept(visible, current);

      const nextArr = next ? [next] : [];
      activePreviewIdsRef.current = nextArr;
      setActivePreviewIds(nextArr);
    };

    pickNow();
    const t = setInterval(pickNow, PREVIEW_SEGMENT_MS);

    return () => clearInterval(t);
  }, [selectedTab, fypVisibleIds.join('|')]);

  const syncVisibleStateFromCache = useCallback((tab: TabKey) => {
    setData(Array.isArray(cacheRef.current[tab]) ? cacheRef.current[tab] : []);
  }, []);

  const loadUserContext = useCallback(async () => {
    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();

    if (userErr) {
      console.error('auth.getUser error:', userErr.message);
    }

    setCurrentUserId(user?.id ?? null);

    if (!user?.id) {
      selectedCategoriesRef.current = [];
      return;
    }

    const { data: profile, error: profileErr } = await supabase
      .from('users')
      .select('categories')
      .eq('id', user.id)
      .single();

    if (profileErr) {
      console.error('User categories fetch error:', profileErr.message);
      selectedCategoriesRef.current = [];
      return;
    }

    selectedCategoriesRef.current = Array.isArray(profile?.categories) ? profile.categories : [];
  }, []);

  const fetchTabData = useCallback(
    async (
      tab: TabKey,
      opts?: {
        reset?: boolean;
        silent?: boolean;
      }
    ) => {
      const reset = !!opts?.reset;
      const silent = !!opts?.silent;

      if (!reset && fetchingRef.current[tab]) return;
      if (isPagedTab(tab) && !reset && !hasMoreRef.current[tab]) return;

      fetchingRef.current[tab] = true;
      const seq = ++fetchSeqRef.current[tab];

      const isCurrentTab = selectedTabRef.current === tab;

      if (isCurrentTab && reset && !silent) {
        if (!initializedRef.current[tab] || (cacheRef.current[tab] || []).length === 0) {
          setLoading(true);
        }
      }

      try {
        const categories = selectedCategoriesRef.current;
        let result: any[] = [];
        let error: any = null;

        if (tab === 'People') {
          const nextPage = reset ? 0 : pageRef.current.People + 1;
          const from = nextPage * PAGE_SIZE;
          const to = from + PAGE_SIZE - 1;

          let query = supabase
            .from('users')
            .select('id, username, avatar_url, bio, is_pro, categories, created_at')
            .order('created_at', { ascending: false })
            .range(from, to);

          if (categories.length > 0) {
            query = query.overlaps('categories', categories);
          }

          const res = await query;
          result = res.data || [];
          error = res.error;

          if (!error && seq === fetchSeqRef.current[tab]) {
            const merged = reset
              ? dedupeById(result)
              : dedupeById([...(cacheRef.current[tab] || []), ...result]);

            cacheRef.current[tab] = merged;
            initializedRef.current[tab] = true;
            pageRef.current.People = nextPage;
            hasMoreRef.current.People = result.length === PAGE_SIZE;
          }
        } else if (tab === 'FYP') {
          const nextPage = reset ? 0 : pageRef.current.FYP + 1;
          const from = nextPage * FYP_PAGE_SIZE;
          const to = from + FYP_PAGE_SIZE - 1;

          let query = supabase
            .from('artworks')
            .select(
              `
              *,
              users(username, avatar_url)
            `
            )
            .order('created_at', { ascending: false })
            .range(from, to);

          if (categories.length > 0) {
            query = query.in('category', categories);
          }

          const res = await query;
          const artworkRows = res.data || [];
          error = res.error;

          if (!error) {
            result = artworkRows.flatMap((row: any) => flattenArtworkToVideoTiles(row));
          }

          if (!error && seq === fetchSeqRef.current[tab]) {
            const merged = reset
              ? dedupeById(result)
              : dedupeById([...(cacheRef.current[tab] || []), ...result]);

            cacheRef.current[tab] = merged;
            initializedRef.current[tab] = true;
            pageRef.current.FYP = nextPage;
            hasMoreRef.current.FYP = artworkRows.length === FYP_PAGE_SIZE;
          }
        } else if (tab === 'Coves') {
          const nextPage = reset ? 0 : pageRef.current.Coves + 1;
          const from = nextPage * PAGE_SIZE;
          const to = from + PAGE_SIZE - 1;

          const res = await supabase
            .from('coves')
            .select(
              `
              id,
              name,
              description,
              cover_photo_url,
              owner_id,
              created_at,
              users!coves_owner_id_fkey (
                id,
                username,
                avatar_url
              )
            `
            )
            .order('created_at', { ascending: false })
            .range(from, to);

          result = res.data || [];
          error = res.error;

          if (!error && seq === fetchSeqRef.current[tab]) {
            const merged = reset
              ? dedupeById(result)
              : dedupeById([...(cacheRef.current[tab] || []), ...result]);

            cacheRef.current[tab] = merged;
            initializedRef.current[tab] = true;
            pageRef.current.Coves = nextPage;
            hasMoreRef.current.Coves = result.length === PAGE_SIZE;
          }
        } else if (tab === 'Live') {
          let query = supabase
            .from('live_rooms')
            .select(
              `
              id,
              room_name,
              title,
              host_id,
              host_uid,
              is_paid,
              duration_minutes,
              started_at,
              ended_at,
              is_active,
              users:host_id(username, avatar_url)
            `
            )
            .is('ended_at', null)
            .eq('is_active', true)
            .neq('room_name', 'temp')
            .not('host_uid', 'is', null)
            .order('started_at', { ascending: false });

          const liveSearch = searchQueryRef.current.trim();
          if (liveSearch) {
            query = query.or(`room_name.ilike.%${liveSearch}%,title.ilike.%${liveSearch}%`);
          }

          const res = await query;
          result = res.data || [];
          error = res.error;

          if (!error && seq === fetchSeqRef.current[tab]) {
            cacheRef.current[tab] = dedupeById(result);
            initializedRef.current[tab] = true;
          }
        }

        if (error) {
          console.error(`Explore fetch error (${tab}):`, error.message);
          initializedRef.current[tab] = true;

          if (seq === fetchSeqRef.current[tab] && selectedTabRef.current === tab) {
            setData(cacheRef.current[tab] || []);
          }
          return;
        }

        if (seq !== fetchSeqRef.current[tab]) return;

        if (selectedTabRef.current === tab) {
          setData(cacheRef.current[tab] || []);
        }
      } catch (err) {
        console.error(`Unexpected fetch failure (${tab}):`, err);
        if (selectedTabRef.current === tab) {
          setData(cacheRef.current[tab] || []);
        }
      } finally {
        if (seq === fetchSeqRef.current[tab]) {
          fetchingRef.current[tab] = false;
        }
        if (selectedTabRef.current === tab) {
          setLoading(false);
        }
      }
    },
    [loadUserContext]
  );

  useEffect(() => {
    let active = true;

    (async () => {
      await loadUserContext();
      if (!active) return;
      setBootstrapped(true);
    })();

    return () => {
      active = false;
    };
  }, [loadUserContext]);

  useEffect(() => {
    if (!bootstrapped) return;

    syncVisibleStateFromCache(selectedTab);

    if (selectedTab === 'Live') {
      setLoading(!initializedRef.current.Live);
      return;
    }

    if (!initializedRef.current[selectedTab]) {
      fetchTabData(selectedTab, { reset: true });
    } else {
      setLoading(false);
    }
  }, [bootstrapped, selectedTab, fetchTabData, syncVisibleStateFromCache]);

  useEffect(() => {
    if (!bootstrapped || selectedTab !== 'Live') return;

    const t = setTimeout(() => {
      fetchTabData('Live', { reset: true });
    }, 250);

    return () => clearTimeout(t);
  }, [bootstrapped, selectedTab, searchQuery, fetchTabData]);

  useEffect(() => {
    const channel = supabase
      .channel('explore-live-rooms-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'live_rooms' }, () => {
        if (selectedTabRef.current === 'Live') {
          fetchTabData('Live', { reset: true, silent: true });
        } else {
          initializedRef.current.Live = false;
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchTabData]);

  const handleRefresh = useCallback(async () => {
    if (!bootstrapped) return;

    setRefreshing(true);
    try {
      await loadUserContext();

      if (selectedTab === 'Live') {
        await fetchTabData('Live', { reset: true, silent: true });
      } else {
        await fetchTabData(selectedTab, { reset: true, silent: true });
      }
    } finally {
      setRefreshing(false);
    }
  }, [bootstrapped, selectedTab, loadUserContext, fetchTabData]);

  const handleLoadMore = useCallback(async () => {
    if (!bootstrapped) return;
    if (!isPagedTab(selectedTab)) return;
    if (refreshing || loadingMore) return;
    if (fetchingRef.current[selectedTab]) return;
    if (!hasMoreRef.current[selectedTab]) return;

    setLoadingMore(true);
    try {
      await fetchTabData(selectedTab, { reset: false, silent: true });
    } finally {
      setLoadingMore(false);
    }
  }, [bootstrapped, selectedTab, refreshing, loadingMore, fetchTabData]);

  const renderTabs = () => (
    <View style={[styles.tabsRowFixed, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
      {TABS.map((tab) => {
        const isSelected = selectedTab === tab;

        return (
          <TouchableOpacity
            key={tab}
            style={[
              styles.tabButton,
              {
                backgroundColor: isSelected ? colors.primary : colors.background,
                borderColor: isSelected ? colors.primary : colors.border,
              },
            ]}
            onPress={() => setSelectedTab(tab)}
            activeOpacity={0.85}
          >
            <Text
              style={{
                color: colors.text,
                fontWeight: isSelected ? '700' : '500',
                fontSize: 13,
              }}
            >
              {tab}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  const renderItem = ({ item }: { item: any }) => {
    if (!item || typeof item !== 'object') return null;

    if (selectedTab === 'People') {
      if (!currentUserId) return null;
      return (
        <View style={{ marginBottom: 10 }}>
          <ProfileCard user={item} currentUserId={currentUserId} />
        </View>
      );
    }

    if (selectedTab === 'Coves') {
      return (
        <TouchableOpacity
          onPress={() => router.push(`/cove/${item.id}`)}
          style={[
            styles.coveCard,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
          ]}
          activeOpacity={0.9}
        >
          {item.cover_photo_url ? (
            <Image source={{ uri: item.cover_photo_url }} style={styles.coveImage} resizeMode="cover" />
          ) : null}

          <Text style={[styles.coveTitle, { color: colors.text }]} numberOfLines={1}>
            {item.name}
          </Text>

          <Text style={[styles.coveOwner, { color: colors.textSecondary }]} numberOfLines={1}>
            by {item.users?.username || 'Unknown'}
          </Text>

          {!!item.description && (
            <Text style={[styles.coveDesc, { color: colors.textSecondary }]} numberOfLines={2}>
              {item.description}
            </Text>
          )}
        </TouchableOpacity>
      );
    }

    if (selectedTab === 'Live') {
      return (
        <TouchableOpacity
          onPress={() => router.push(`/classroom/${item.room_name}`)}
          style={[styles.liveRow, { backgroundColor: colors.card, borderColor: colors.border }]}
          activeOpacity={0.9}
        >
          <LiveThumbnail
            roomName={item.room_name}
            hostUid={item.host_uid}
            avatar={item.users?.avatar_url}
            style={{ width: 100, height: 100, borderRadius: 12 }}
          />

          <View style={styles.liveMeta}>
            <Text style={[styles.liveHost, { color: colors.text }]} numberOfLines={1}>
              {item.users?.username || 'Unknown'}
            </Text>

            <Text style={[styles.liveTitle, { color: colors.textSecondary }]} numberOfLines={1}>
              {item.title || 'Untitled Stream'}
            </Text>

            <Text style={[styles.liveSub, { color: colors.textSecondary }]}>
              {item.is_paid ? 'Paid' : 'Free'} • {item.duration_minutes ?? 0} min
            </Text>
          </View>
        </TouchableOpacity>
      );
    }

    // FYP = video-only 3-column grid
    const id = String(item.id);
    const isVisible = fypVisibleIds.includes(id);
    const isActivePreview = activePreviewIds.includes(id);

    const mode: PreviewMode | null = isActivePreview ? 'active' : isVisible ? 'still' : null;

    return (
      <TouchableOpacity
        activeOpacity={0.9}
        style={styles.fypTileWrap}
        onPress={() => router.push(`/artwork/${item.artwork_id}`)}
      >
        <View style={[styles.fypTile, { backgroundColor: colors.card }]}>
          {item.video_url && mode ? (
            <View style={[styles.fypTileImage, { backgroundColor: colors.border }]} pointerEvents="none">
              {/* Poster behind while video loads (if you have it) */}
              {item.preview_url ? (
                <Image
                  source={{ uri: item.preview_url }}
                  style={StyleSheet.absoluteFillObject}
                  resizeMode="cover"
                />
              ) : null}

              <FypSmartPreview uri={item.video_url} mode={mode} />
            </View>
          ) : item.preview_url ? (
            <Image source={{ uri: item.preview_url }} style={styles.fypTileImage} resizeMode="cover" />
          ) : (
            <View style={[styles.fypTileImage, styles.fypTileFallback, { backgroundColor: colors.border }]}>
              <Ionicons name="videocam" size={18} color={colors.textSecondary} />
            </View>
          )}

          <View style={styles.fypShade} />

          <View style={styles.fypTopMeta}>
            {item.users?.avatar_url ? (
              <Image source={{ uri: item.users.avatar_url }} style={styles.fypAvatar} />
            ) : (
              <Ionicons name="person-circle-outline" size={16} color="#fff" />
            )}
            <Text style={styles.fypUsername} numberOfLines={1}>
              {item.users?.username || 'user'}
            </Text>
          </View>

          <View style={styles.fypPlayBadge}>
            <Ionicons name={isActivePreview ? 'play' : 'play-outline'} size={12} color="#fff" />
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const keyExtractor = (item: any) => {
    if (selectedTab === 'People') return `user-${item.id}`;
    if (selectedTab === 'Coves') return `cove-${item.id}`;
    if (selectedTab === 'Live') return `live-${item.id}-${item.started_at ?? ''}`;
    return `fyp-video-${item.id}`;
  };

  const listEmptyText =
    selectedTab === 'People'
      ? 'No people found.'
      : selectedTab === 'Coves'
      ? 'No coves yet.'
      : selectedTab === 'Live'
      ? 'No live streams found.'
      : 'No videos yet.';

  if (!bootstrapped && loading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const initialNumToRender = selectedTab === 'FYP' ? 9 : 6;
  const maxToRenderPerBatch = selectedTab === 'FYP' ? 9 : 8;
  const windowSize = selectedTab === 'FYP' ? 5 : 8;

  return (
    <AuthGuard>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        {renderTabs()}

        {selectedTab === 'Live' && (
          <TextInput
            placeholder="Search livestreams..."
            placeholderTextColor={colors.textSecondary}
            value={searchQuery}
            onChangeText={setSearchQuery}
            style={[
              styles.liveSearchInput,
              {
                backgroundColor: colors.background,
                color: colors.text,
                borderColor: colors.border,
              },
            ]}
          />
        )}

        {loading && (data?.length || 0) === 0 && !refreshing ? (
          <View style={[styles.container, { backgroundColor: colors.background }]}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <FlashList
            key={`explore-${selectedTab}-${numColumns}`}
            data={Array.isArray(data) ? data : []}
            extraData={selectedTab === 'FYP' ? `${activePreviewIds.join('|')}|${fypVisibleIds.join('|')}` : undefined}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            estimatedItemSize={estimatedItemSize}
            viewabilityConfig={viewabilityConfig}
            onViewableItemsChanged={onViewableItemsChanged}
            numColumns={numColumns}
            columnWrapperStyle={
              numColumns > 1
                ? selectedTab === 'FYP'
                  ? styles.fypRow
                  : {
                      justifyContent: 'space-between',
                      marginBottom: 12,
                    }
                : undefined
            }
            refreshing={refreshing}
            onRefresh={handleRefresh}
            onEndReached={isPagedTab(selectedTab) ? handleLoadMore : undefined}
            onEndReachedThreshold={0.25}
            initialNumToRender={initialNumToRender}
            maxToRenderPerBatch={maxToRenderPerBatch}
            windowSize={windowSize}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              paddingBottom: 80,
              paddingHorizontal: selectedTab === 'FYP' ? 2 : 8,
              paddingTop: selectedTab === 'FYP' ? 2 : 6,
              flexGrow: 1,
            }}
            ListEmptyComponent={
              <Text style={{ color: colors.textSecondary, textAlign: 'center', padding: 16 }}>
                {listEmptyText}
              </Text>
            }
            ListFooterComponent={
              loadingMore ? (
                <View style={{ paddingVertical: 12 }}>
                  <ActivityIndicator color={colors.primary} />
                </View>
              ) : null
            }
          />
        )}
      </View>
    </AuthGuard>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
  },

  tabsRowFixed: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 6,
    paddingTop: 4,
    borderBottomWidth: 1,
  },

  tabButton: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
  },

  liveSearchInput: {
    marginHorizontal: 10,
    marginTop: 8,
    marginBottom: 4,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },

  coveCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },

  coveImage: {
    width: '100%',
    height: 120,
    borderRadius: 10,
    marginBottom: 8,
  },

  coveTitle: {
    fontSize: 16,
    fontWeight: '700',
  },

  coveOwner: {
    fontSize: 13,
    marginTop: 2,
  },

  coveDesc: {
    fontSize: 13,
    marginTop: 6,
    lineHeight: 18,
  },

  liveRow: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 12,
    padding: 8,
  },

  liveMeta: {
    flex: 1,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },

  liveHost: {
    fontSize: 15,
    fontWeight: '700',
  },

  liveTitle: {
    fontSize: 13,
    marginTop: 3,
  },

  liveSub: {
    fontSize: 12,
    marginTop: 4,
  },

  // FYP video grid styles
  fypRow: {
    marginBottom: 2,
  },

  fypTileWrap: {
  flex: 1, // ✅ add
  paddingHorizontal: 1,
  paddingBottom: 2,
},

  fypTile: {
    borderRadius: 8,
    overflow: 'hidden',
    aspectRatio: 0.75,
    position: 'relative',
  },

  fypTileImage: {
  width: '100%',
  height: '100%',
  overflow: 'hidden', // ✅ add
},

  fypTileFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  fypShade: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.18)',
  },

  fypTopMeta: {
    position: 'absolute',
    top: 5,
    left: 5,
    right: 5,
    flexDirection: 'row',
    alignItems: 'center',
  },

  fypAvatar: {
    width: 16,
    height: 16,
    borderRadius: 8,
    marginRight: 4,
    borderWidth: 0.5,
    borderColor: 'rgba(255,255,255,0.7)',
  },

  fypUsername: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
    flex: 1,
    textShadowColor: 'rgba(0,0,0,0.55)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },

  fypPlayBadge: {
    position: 'absolute',
    bottom: 5,
    right: 5,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 999,
    paddingHorizontal: 5,
    paddingVertical: 3,
  },
});