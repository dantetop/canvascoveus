import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Pressable,
  Dimensions,
  Image,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "lib/supabase";
import { useVideoPlayer, VideoView } from "expo-video";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const HOURS_24_MS = 24 * 60 * 60 * 1000;

type StoryRow = {
  id: string;
  user_id: string;
  created_at: string;
  media_url: string | null;
  media_urls: string[] | null;
  image_urls: string[] | null;
  preview_url: string | null;
  media_type: string | null;
  thumbnail_url: string | null;
};

const pickUrl = (s: StoryRow): string | null =>
  s.media_url ||
  (Array.isArray(s.media_urls) && s.media_urls.length ? s.media_urls[0] : null) ||
  (Array.isArray(s.image_urls) && s.image_urls.length ? s.image_urls[0] : null) ||
  s.preview_url ||
  null;

const inferKind = (url: string | null, mediaType: string | null): "video" | "image" | "none" => {
  if (!url) return "none";
  const mt = (mediaType || "").toLowerCase();
  if (mt.includes("video")) return "video";
  if (mt.includes("image")) return "image";

  const clean = url.split("?")[0].toLowerCase();
  if (/\.(mp4|mov|m4v|webm|mkv)$/i.test(clean)) return "video";
  if (/\.(jpg|jpeg|png|gif|webp|heic)$/i.test(clean)) return "image";

  // fallback: if unknown, treat as video (your previous behavior)
  return "video";
};

export default function StoryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();

  const userId = (params.userId as string) || "";
  const username = (params.username as string) || "Story";

  const [loading, setLoading] = useState(true);
  const [stories, setStories] = useState<StoryRow[]>([]);
  const [idx, setIdx] = useState(0);

  // timers for image/no-media auto-advance
  const autoNextTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearAutoNext = () => {
    if (autoNextTimerRef.current) clearTimeout(autoNextTimerRef.current);
    autoNextTimerRef.current = null;
  };

  const player = useVideoPlayer(null as any, (p) => {
    p.loop = false;
  });

  const current = useMemo(() => stories[idx] || null, [stories, idx]);
  const url = useMemo(() => (current ? pickUrl(current) : null), [current]);
  const kind = useMemo(() => inferKind(url, current?.media_type ?? null), [url, current?.media_type]);

  const stopPlayer = useCallback(() => {
    try {
      (player as any)?.pause?.();
      (player as any)?.stop?.();
      try {
        (player as any).currentTime = 0;
      } catch {}
    } catch {}
  }, [player]);

  const goBack = useCallback(() => {
    clearAutoNext();
    stopPlayer();
    router.back();
  }, [router, stopPlayer]);

  const next = useCallback(() => {
    clearAutoNext();
    stopPlayer(); // stop before switching
    const n = idx + 1;
    if (n >= stories.length) goBack();
    else setIdx(n);
  }, [idx, stories.length, goBack, stopPlayer]);

  const prev = useCallback(() => {
    clearAutoNext();
    stopPlayer();
    setIdx((p) => Math.max(0, p - 1));
  }, [stopPlayer]);

  // Load stories
  useEffect(() => {
    (async () => {
      if (!userId) return;
      setLoading(true);
      try {
        const cutoffIso = new Date(Date.now() - HOURS_24_MS).toISOString();

       const { data, error } = await supabase
  .from("stories")
  .select("id,user_id,created_at,media_url,media_urls,image_urls,preview_url,media_type,thumbnail_url")
  .eq("user_id", userId)
  .gte("created_at", cutoffIso)
  .order("created_at", { ascending: true });

if (error) throw error;

        setStories((data || []) as any);
        setIdx(0);
      } catch (e: any) {
        console.error("story load error:", e?.message || e);
        setStories([]);
        setIdx(0);
      } finally {
        setLoading(false);
      }
    })();
  }, [userId]);

  // Play / display current story
  useEffect(() => {
    clearAutoNext();

    // If there's no current item, nothing to do.
    if (!current) {
      stopPlayer();
      return;
    }

    // Video: load + play
    if (kind === "video" && url) {
      requestAnimationFrame(() => {
        try {
          player.replace(url);
          player.currentTime = 0;
          player.play();
        } catch (e) {
          console.error("player error:", e);
        }
      });
      return;
    }

    // Not video => make sure video is stopped
    stopPlayer();

    // Image or no-media: auto-advance so it never “freezes”
    // (still allows tap-through instantly)
    const delayMs = kind === "image" ? 5000 : 1200;
    autoNextTimerRef.current = setTimeout(() => {
      next();
    }, delayMs);

    return () => {
      clearAutoNext();
    };
  }, [current?.id, kind, url, player, next, stopPlayer]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearAutoNext();
      stopPlayer();
    };
  }, [stopPlayer]);

  const topOverlayPadTop = insets.top;
  const TOP_BAR_H = 56;
  const PROGRESS_BLOCK_H = 28; // padding + tracks (estimate; used only to keep tap zones off the header)
  const tapZonesTop = topOverlayPadTop + TOP_BAR_H + PROGRESS_BLOCK_H;

  return (
    <View style={styles.container}>
      {/* MEDIA LAYER */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#fff" />
        </View>
      ) : !current ? (
        <View style={styles.center}>
          <Text style={styles.msg}>No active story</Text>
        </View>
      ) : kind === "image" && url ? (
        <Image source={{ uri: url }} style={styles.media} resizeMode="contain" />
      ) : kind === "video" && url ? (
        <VideoView
          player={player}
          style={styles.media}
          nativeControls={false}
          contentFit="contain"
          surfaceType="textureView"
        />
      ) : (
        <View style={styles.center}>
          <Text style={styles.msg}>Story has no media</Text>
          <Text style={[styles.msg, { opacity: 0.7, marginTop: 6 }]}>Advancing…</Text>
        </View>
      )}

      {/* TOP OVERLAY (safe area) */}
      <View style={[styles.topOverlay, { paddingTop: topOverlayPadTop }]} pointerEvents="box-none">
        <View style={styles.topBar} pointerEvents="box-none">
          <TouchableOpacity onPress={goBack} style={{ padding: 8 }}>
            <Ionicons name="chevron-back" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.title} numberOfLines={1}>
            {username}
          </Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.progressRow} pointerEvents="none">
          {stories.map((_, i) => (
            <View key={i} style={[styles.progressTrack, { opacity: i <= idx ? 1 : 0.35 }]} />
          ))}
        </View>
      </View>

      {/* TAP ZONES (start BELOW header so back button always works) */}
      {!loading && current && (
        <View style={[styles.tapZonesWrap, { top: tapZonesTop }]} pointerEvents="box-none">
          <Pressable style={styles.tapLeft} onPress={prev} />
          <Pressable style={styles.tapRight} onPress={next} />
        </View>
      )}
    </View>
  );
}

const { width: W, height: H } = Dimensions.get("window");

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },

  media: { position: "absolute", left: 0, top: 0, width: W, height: H },

  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  msg: { color: "#fff", fontWeight: "800" },

  topOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    zIndex: 20,
  },

  topBar: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 6,
  },
  title: { color: "#fff", fontSize: 14, fontWeight: "900", maxWidth: "75%" },

  progressRow: { flexDirection: "row", gap: 6, paddingHorizontal: 12, paddingBottom: 10 },
  progressTrack: { flex: 1, height: 3, borderRadius: 10, backgroundColor: "#fff" },

  tapZonesWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
  },
  tapLeft: { position: "absolute", left: 0, top: 0, width: "35%", height: "100%" },
  tapRight: { position: "absolute", right: 0, top: 0, width: "65%", height: "100%" },
});