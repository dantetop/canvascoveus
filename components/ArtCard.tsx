import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  View,
  Image,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  FlatList,
  Modal,
  TextInput,
  Linking,
  ActionSheetIOS,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { supabase } from "lib/supabase";
import { SUPABASE_EDGE_FUNCTIONS } from "supabase/functions/constants";
import ClickableUserInfo from "./ClickableUserInfo";
import CommentModal from "./CommentModal";
import { useTheme } from "@components/ThemeSettings";
import { User } from "@supabase/supabase-js";
import { ResizeMode, Video } from "expo-av";
import { useIsFocused } from "@react-navigation/native";
import ImageViewing from "react-native-image-viewing";
import * as WebBrowser from "expo-web-browser";
import { FlashList } from "@shopify/flash-list";

import * as MediaLibrary from "expo-media-library";
import * as FileSystem from "expo-file-system";
import { Image as ExpoImage } from "expo-image";

interface UserRow {
  id: string;
  username?: string | null;
  avatar_url?: string | null;
  is_private?: boolean | null;
}

interface ArtCardProps {
  id?: string;
  image?: string;
  title?: string;
  artist?: string;
  artistId?: string;
  artistAvatar?: string;
  likes?: number;
  description?: string;
  hideUserHeader?: boolean;
  onPress?: () => void;
  onShared?: () => void;
  sharedById?: string;
  sharedByName?: string;
  sharedAt?: string;
  artwork?: any;
  sharedByAvatarUrl?: string | null;
  isVisible?: boolean;
  isShared?: boolean;
  is_private?: boolean | null;
  user?: UserRow | null;
}

export default function ArtCard({
  id,
  image,
  title,
  artist,
  artistId,
  artistAvatar,
  likes,
  description,
  hideUserHeader,
  onPress,
  onShared,
  artwork,
  isVisible,
  isShared = false,
  sharedByName: sharedByProp,
}: ArtCardProps) {
  const router = useRouter();
  const { colors } = useTheme();
  const isFocused = useIsFocused();

  // derived fields
  const artworkId = id || artwork?.id;
  const imageUrl = image || artwork?.media_url;
  const artworkTitle = title || artwork?.title;
  const artistName = artist || artwork?.users?.username || "Unknown Artist";
  const artistAvatarUrl = artistAvatar || artwork?.users?.avatar_url || null;
  const artistUserId = artistId || artwork?.user_id;
  const likesCount = likes || artwork?.likes_count || 0;
  const artworkDescription = description || artwork?.description;
  const sharedByName =
    artwork?.type === "shared" ? artwork.sharedBy?.username || "Someone" : null;
  const sharedByNameFinal =
    sharedByProp || (artwork?.type === "shared" ? artwork.sharedBy?.username : null);

  const isVisibleSafe = isVisible ?? true;

  // states
  const [shareText, setShareText] = useState("");
  const [currentLikes, setCurrentLikes] = useState(likesCount);
  const [isLiked, setIsLiked] = useState(false);
  const [isLiking, setIsLiking] = useState(false);
  const [commentCount, setCommentCount] = useState(0);
  const [showCommentModal, setShowCommentModal] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [shareModalVisible, setShareModalVisible] = useState(false);
  const [recentContacts, setRecentContacts] = useState<any[]>([]);
  const [recentConversations, setRecentConversations] = useState<any[]>([]);
  const [artistProfile, setArtistProfile] = useState<UserRow | null>(null);

  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerIndex, setViewerIndex] = useState(0);

  const videoRefs = useRef<Record<number, Video | null>>({});
  const fullscreenVideoRef = useRef<Video | null>(null);

  const [isPlaying, setIsPlaying] = useState<Record<number, boolean>>({});
  const [muted, setMuted] = useState<Record<number, boolean>>({});
  const [playbackPosition, setPlaybackPosition] = useState<Record<number, number>>({});
  const [fullscreenIndex, setFullscreenIndex] = useState<number | null>(null);

  const [isSavingImage, setIsSavingImage] = useState(false);

  const visibilityIcon = artistProfile?.is_private ? "people" : "earth";
  const isVideo = imageUrl?.endsWith(".mp4") || false; // legacy single-media support
  const sharedByAvatarUrl = isShared ? artwork?.shared_by?.avatar_url : null;

const fullscreenStartPosRef = useRef<number>(0);
const fullscreenDidSeekRef = useRef<boolean>(false);

const syncInlinePositionFromFullscreen = async (index: number) => {
  const fs = fullscreenVideoRef.current;
  const inline = videoRefs.current[index];
  if (!fs || !inline) return;

  try {
    const st: any = await fs.getStatusAsync?.();
    if (!st?.isLoaded) return;

    const pos = st.positionMillis ?? 0;

    // put inline at the same position we left fullscreen
    try {
      await inline.setPositionAsync?.(pos);
    } catch {}

    setPlaybackPosition((prev) => ({ ...prev, [index]: pos }));
  } catch {}
};



  const mediaUrls = artwork?.media_urls?.length
    ? artwork.media_urls
    : artwork?.media_url
    ? [artwork.media_url]
    : [];

  const mediaTypes = artwork?.media_types?.length
    ? artwork.media_types
    : artwork?.media_url
    ? [artwork?.media_url?.endsWith(".mp4") ? "video" : "image"]
    : [];

  const GRID_MAX = 4;
  const GRID_GAP = 4;

  // If you have preview_urls in your DB, use it. Safe fallback to originals.
  const previewUrls: string[] =
    artwork?.preview_urls?.length ? artwork.preview_urls : mediaUrls;

  // ---------- Safe video helpers (prevents "player does not exist") ----------
  const isIgnorableVideoError = (err: any) => {
    const msg = String(err?.message || err || "").toLowerCase();
    return (
      msg.includes("player does not exist") ||
      msg.includes("not loaded") ||
      msg.includes("already unloaded") ||
      msg.includes("cannot complete operation")
    );
  };

  const safePause = async (ref: Video | null | undefined) => {
    if (!ref) return;
    try {
      const status = await ref.getStatusAsync();
      if (!status?.isLoaded) return;
      await ref.pauseAsync();
    } catch (err) {
      if (!isIgnorableVideoError(err)) console.warn("safePause error:", err);
    }
  };

  const safeUnload = async (ref: Video | null | undefined) => {
    if (!ref) return;
    try {
      const status = await ref.getStatusAsync();
      if (!status?.isLoaded) return;
      await ref.unloadAsync();
    } catch (err) {
      if (!isIgnorableVideoError(err)) console.warn("safeUnload error:", err);
    }
  };

  const safePauseAndUnload = async (ref: Video | null | undefined) => {
    await safePause(ref);
    await safeUnload(ref);
  };

  const pauseAllInlineVideos = async () => {
    const refs = Object.values(videoRefs.current || {});
    await Promise.all(refs.map((ref) => safePause(ref)));
  };

  const unloadAllInlineVideos = async () => {
    const refs = Object.values(videoRefs.current || {});
    await Promise.all(refs.map((ref) => safePauseAndUnload(ref)));
  };

  const pauseAndUnloadFullscreenVideo = async () => {
    await safePauseAndUnload(fullscreenVideoRef.current);
  };

  const toggleMute = (index: number) => {
    setMuted((prev) => ({ ...prev, [index]: !(prev[index] ?? false) }));
  };

  const openFullscreen = async (index: number) => {
  fullscreenDidSeekRef.current = false;

  // start position: prefer live inline status, fallback to stored state
  fullscreenStartPosRef.current = playbackPosition[index] ?? 0;

  const inline = videoRefs.current[index];
  try {
    if (inline) {
      const st: any = await inline.getStatusAsync?.();
      if (st?.isLoaded) {
        fullscreenStartPosRef.current = st.positionMillis ?? fullscreenStartPosRef.current;
      }
      await inline.pauseAsync?.();
    }
  } catch {}

  setFullscreenIndex(index);
};

  // only image urls for image viewer
  const imageViewerItems = useMemo(() => {
    const items: { uri: string }[] = [];
    const indexMap: number[] = []; // image index -> mediaUrls index
    mediaUrls.forEach((url: string, i: number) => {
      if (mediaTypes?.[i] !== "video") {
        items.push({ uri: url });
        indexMap.push(i);
      }
    });
    return { items, indexMap };
  }, [mediaUrls, mediaTypes]);

  const getImageViewerIndexFromMediaIndex = (mediaIndex: number) => {
    const idx = imageViewerItems.indexMap.findIndex((v) => v === mediaIndex);
    return idx < 0 ? 0 : idx;
  };

  /** Notifications */
  const sendNotification = async ({
    type,
    sender_id,
    recipient_id,
    message,
    artwork_id,
  }: {
    type: "like" | "follow" | "purchase";
    sender_id: string;
    recipient_id: string;
    message: string;
    artwork_id?: string;
  }) => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) return;

      const token = sessionData.session.access_token;

      const res = await fetch(
        "https://vbgeyjtjfxvajhscqazh.supabase.co/functions/v1/send_notification",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            type,
            sender_id,
            recipient_id,
            message,
            artwork_id,
          }),
        }
      );

      if (!res.ok) {
        console.error("Notification failed:", await res.text());
      }
    } catch (err) {
      console.error("Failed to send notification:", err);
    }
  };

  // artist profile visibility
  useEffect(() => {
    if (!artistUserId) return;

    supabase
      .from("users")
      .select("id, username, avatar_url, is_private")
      .eq("id", artistUserId)
      .single()
      .then(({ data }) => {
        if (data) setArtistProfile(data);
      });
  }, [artistUserId]);

  // If card scrolls out of view, pause/unload inline videos
  useEffect(() => {
    if (!isVisibleSafe) {
      pauseAllInlineVideos().then(() => unloadAllInlineVideos());
    }
  }, [isVisibleSafe]);

  // When screen loses focus, stop everything (inline + fullscreen)
  useEffect(() => {
    if (!isFocused) {
      pauseAllInlineVideos();
      unloadAllInlineVideos();
      pauseAndUnloadFullscreenVideo();
      setFullscreenIndex(null);
    }
  }, [isFocused]);

  // unmount cleanup
  useEffect(() => {
    return () => {
      unloadAllInlineVideos();
      pauseAndUnloadFullscreenVideo();
    };
  }, []);

  useEffect(() => {
    if (!shareModalVisible || !user) return;

    fetchRecentConversations();

    (async () => {
      const { data, error } = await supabase
        .from("users")
        .select("id, username, avatar_url")
        .neq("id", user.id)
        .limit(10)
        .order("last_active_at", { ascending: false });

      if (!error && data) setRecentContacts(data);
    })();
  }, [shareModalVisible, user]);

  useEffect(() => {
    const fetchUser = async () => {
      const { data, error } = await supabase.auth.getUser();
      if (!error && data?.user) setUser(data.user);
    };
    fetchUser();
  }, []);

  useEffect(() => {
    if (user && artworkId) {
      fetchLikeStatus();
      fetchBookmarkStatus();
      fetchCommentCount();
    }
  }, [user, artworkId]);

  useEffect(() => {
    if (!artworkId || !isVisibleSafe) return;

    const likesChannel = supabase
      .channel(`artwork-likes-${artworkId}`)
      .on(
        "postgres_changes" as any,
        { event: "*", schema: "public", table: "artwork_likes", filter: `artwork_id=eq.${artworkId}` },
        () => fetchLikeStatus()
      )
      .subscribe();

    const commentsChannel = supabase
      .channel(`artwork-comments-${artworkId}`)
      .on(
        "postgres_changes" as any,
        { event: "*", schema: "public", table: "comments", filter: `artwork_id=eq.${artworkId}` },
        () => fetchCommentCount()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(likesChannel);
      supabase.removeChannel(commentsChannel);
    };
  }, [artworkId, isVisibleSafe]);

  /** Fetch functions */
  const fetchLikeStatus = async () => {
    try {
      const { data, count } = await supabase
        .from("artwork_likes")
        .select("user_id", { count: "exact" })
        .eq("artwork_id", artworkId);

      setCurrentLikes(count || 0);
      const liked = data?.some((like) => like.user_id === user?.id);
      setIsLiked(!!liked);
    } catch (err) {
      console.error("Error fetching like status:", err);
    }
  };

  const fetchBookmarkStatus = async () => {
    if (!user || !artworkId) return;
    try {
      const { data: existing } = await supabase
        .from("bookmarks")
        .select("id")
        .eq("post_id", artworkId)
        .eq("user_id", user.id)
        .maybeSingle();

      setIsBookmarked(!!existing);
    } catch (error) {
      console.error("Error fetching bookmark status:", error);
    }
  };

  const fetchCommentCount = async () => {
    const { count, error } = await supabase
      .from("comments")
      .select("id", { count: "exact", head: true })
      .eq("artwork_id", artworkId);

    if (!error) setCommentCount(count || 0);
  };

  const fetchRecentConversations = async () => {
    if (!user) return;

    const { data, error } = await supabase
      .from("conversations")
      .select("id, last_message, participants(users(id, username, avatar_url))")
      .order("updated_at", { ascending: false })
      .limit(5);

    if (!error && data) setRecentConversations(data);
  };

  const formatTimestamp = (isoString?: string) => {
    if (!isoString) return "";
    const date = new Date(isoString);
    const now = new Date();

    const isToday =
      date.getDate() === now.getDate() &&
      date.getMonth() === now.getMonth() &&
      date.getFullYear() === now.getFullYear();

    const yesterday = new Date();
    yesterday.setDate(now.getDate() - 1);
    const isYesterday =
      date.getDate() === yesterday.getDate() &&
      date.getMonth() === yesterday.getMonth() &&
      date.getFullYear() === yesterday.getFullYear();

    const optionsTime: Intl.DateTimeFormatOptions = {
      hour: "numeric",
      minute: "numeric",
    };

    const optionsDate: Intl.DateTimeFormatOptions = {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "numeric",
    };

    if (isToday) return `Today ${date.toLocaleTimeString([], optionsTime)}`;
    if (isYesterday) return `Yesterday ${date.toLocaleTimeString([], optionsTime)}`;
    return date.toLocaleString([], optionsDate);
  };

  /** Actions */
  const handleLike = async () => {
    if (isLiking || !artworkId || !user) return;
    setIsLiking(true);

    const optimisticLike = !isLiked;
    setIsLiked(optimisticLike);
    setCurrentLikes((prev) => prev + (optimisticLike ? 1 : -1));

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) return;

      const response = await fetch(SUPABASE_EDGE_FUNCTIONS.likeFunction, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionData.session.access_token}`,
        },
        body: JSON.stringify({ artworkId }),
      });

      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message);

      setIsLiked(result.isLiked);
      setCurrentLikes(result.likeCount);

      if (user?.id !== artistUserId && result.isLiked) {
        await sendNotification({
          type: "like",
          sender_id: user.id,
          recipient_id: artistUserId,
          message: `${user.user_metadata?.username || "Someone"} liked your artwork`,
          artwork_id: artworkId,
        });
      }
    } catch (err) {
      console.error("LIKE ERROR:", err);
      setIsLiked((prev) => !prev);
      setCurrentLikes((prev) => prev + (optimisticLike ? -1 : 1));
    } finally {
      setIsLiking(false);
    }
  };

  const handleBookmark = async () => {
    if (!user || !artworkId) return;

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) return;

      const response = await fetch(SUPABASE_EDGE_FUNCTIONS.bookmarkFunction, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionData.session.access_token}`,
        },
        body: JSON.stringify({ post_id: artworkId }),
      });

      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error);

      setIsBookmarked(result.bookmarked);
    } catch (err) {
      console.error("Bookmark error:", err);
    }
  };

  const handleLinkPress = async (url: string) => {
    try {
      const finalUrl = url.startsWith("http") ? url : `https://${url}`;
      const supported = await Linking.canOpenURL(finalUrl);

      if (supported) {
        await Linking.openURL(finalUrl);
      } else {
        await WebBrowser.openBrowserAsync(finalUrl);
      }
    } catch (err: any) {
      console.error("Failed to open URL:", err);
      Alert.alert("Error", "Could not open link");
    }
  };

  const renderTextWithLinks = (text: string, textStyle?: any) => {
    if (!text) return null;
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const parts = text.split(urlRegex);

    return parts.map((part, index) => {
      const isUrl = /^https?:\/\/[^\s]+$/.test(part);
      return isUrl ? (
        <Text
          key={index}
          style={[{ color: "#4da6ff", textDecorationLine: "underline" }, textStyle]}
          onPress={() => handleLinkPress(part)}
        >
          {part}
        </Text>
      ) : (
        <Text key={index} style={textStyle}>
          {part}
        </Text>
      );
    });
  };

  // ---------- Download ----------
  const ensureMediaPermission = async () => {
    const perms = await MediaLibrary.requestPermissionsAsync();
    if (!perms.granted) {
      Alert.alert("Permission needed", "Please allow photo library access to save images.");
      return false;
    }
    return true;
  };

  const saveRemoteImageToGallery = async (uri: string) => {
    const ok = await ensureMediaPermission();
    if (!ok) return;

    try {
      setIsSavingImage(true);

      const ext = uri.split(".").pop()?.split("?")[0] || "jpg";
      const localPath = `${FileSystem.cacheDirectory}canvascove_${Date.now()}.${ext}`;

      const download = await FileSystem.downloadAsync(uri, localPath);
      await MediaLibrary.saveToLibraryAsync(download.uri);

      Alert.alert("Saved", "Image downloaded to your gallery.");
    } catch (e) {
      console.error("saveRemoteImageToGallery error:", e);
      Alert.alert("Error", "Could not download image.");
    } finally {
      setIsSavingImage(false);
    }
  };

  const openDownloadMenuForImage = (url: string) => {
    if (!url || isSavingImage) return;

    if (Platform.OS === "ios") {
      const options = ["Cancel", "Download"];
      const cancelButtonIndex = 0;

      ActionSheetIOS.showActionSheetWithOptions(
        { options, cancelButtonIndex },
        async (buttonIndex) => {
          if (buttonIndex === 1) await saveRemoteImageToGallery(url);
        }
      );
      return;
    }

    Alert.alert("Download Image", "Save this image to your gallery?", [
      { text: "Cancel", style: "cancel" },
      { text: "Download", onPress: () => saveRemoteImageToGallery(url) },
    ]);
  };

  const handleDeletePost = async () => {
    Alert.alert("Delete Post", "Are you sure you want to delete this post?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            const { error } = await supabase
              .from("artworks")
              .delete()
              .eq("id", artworkId)
              .eq("user_id", user?.id);

            if (error) throw error;
            Alert.alert("Deleted", "Post removed successfully");
            if (onPress) onPress();
          } catch (err) {
            console.error("Delete post error:", err);
            Alert.alert("Error", "Unexpected error");
          }
        },
      },
    ]);
  };

  const sharePostToUser = async (recipientId: string, comment?: string) => {
    if (!user || !artworkId) return;

    try {
      const { error: sharedError } = await supabase
        .from("shared_posts")
        .insert([
          {
            original_post_id: artworkId,
            shared_by: user.id,
            message: comment || null,
            shared_to_user: recipientId,
          },
        ])
        .select();

      if (sharedError) throw sharedError;

      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error("Missing auth session.");

      const fallbackText =
        comment?.trim() ||
        `📩 Shared a post${artwork?.users?.username ? ` from @${artwork.users.username}` : ""}`;

      const previewImage =
        mediaUrls?.[0] ?? artwork?.image_url ?? artwork?.media_url ?? null;

      const response = await fetch(SUPABASE_EDGE_FUNCTIONS.messagesFunction, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          recipient_id: recipientId,
          content: fallbackText,
          image_url: previewImage,
        }),
      });

      if (!response.ok) {
        let msg = "Failed to send shared message.";
        try {
          const err = await response.json();
          msg = err?.error || err?.message || msg;
        } catch {}
        throw new Error(msg);
      }

      Alert.alert("Shared!", `Post sent to user`);
      setShareModalVisible(false);
      setShareText("");
    } catch (err) {
      console.error("Error sharing to user:", err);
      Alert.alert("Error", "Failed to share post");
    }
  };

  const handleShareNow = async () => {
    if (!user || !artworkId) return;
    try {
      const { error } = await supabase.from("shared_posts").insert([
        {
          original_post_id: artworkId,
          shared_by: user.id,
          message: shareText || null,
        },
      ]);

      if (error) throw error;

      Alert.alert("Shared!", "Post was added to your feed.");
      setShareModalVisible(false);
      if (onShared) onShared();
    } catch (err) {
      console.error("Share error:", err);
      Alert.alert("Error", "Failed to share post");
    }
  };

  const handleShareToConversation = async (conversationId: string) => {
    Alert.alert("Shared!", `Post sent to conversation ${conversationId}`);
    setShareModalVisible(false);
  };

  if (!artworkId) return null;

  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.card, { backgroundColor: colors.card }]}>
        {!hideUserHeader && (
          <View style={styles.userHeader}>
            <ClickableUserInfo
              userId={artistUserId || ""}
              username={artistName}
              avatarUrl={artistAvatarUrl}
              size={50}
            />

            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Text style={styles.timestamp}>
                {formatTimestamp(artwork?.created_at)}{"  "}
                <Ionicons name={visibilityIcon as any} size={16} color="#888" />
              </Text>
            </View>
          </View>
        )}

        {user?.id === artistUserId && (
          <TouchableOpacity
            style={styles.editButton}
            onPress={() => router.push(`/edit_artwork/${artworkId}` as any)}
          >
            <Ionicons name="create-outline" size={25} color={colors.text} />
          </TouchableOpacity>
        )}

        <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
          {artworkTitle}
        </Text>

        {!!artworkDescription && (
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {renderTextWithLinks(artworkDescription, {
              color: colors.textSecondary,
              fontSize: 16,
              lineHeight: 20,
              marginLeft: 5,
              marginBottom: 2,
            })}
          </View>
        )}

        {mediaUrls.length > 0 && (
          <View style={{ height: 350, marginVertical: 8 }}>
            {(() => {
              const total = mediaUrls.length;

              // SINGLE MEDIA
              if (total === 1) {
                const url = mediaUrls[0];
                const tileIsVideo = mediaTypes?.[0] === "video";

                if (tileIsVideo) {
                  return (
                    <TouchableOpacity
                      activeOpacity={1}
                      onPress={() => openFullscreen(0)} // ✅ tap video -> fullscreen
                      style={{
                        width: "100%",
                        height: "100%",
                        borderRadius: 10,
                        overflow: "hidden",
                        backgroundColor: "#000",
                      }}
                    >
                      <Video
                        ref={(ref) => {
                          if (ref) videoRefs.current[0] = ref;
                          else delete videoRefs.current[0];
                        }}
                        source={{ uri: url }}
                        style={{ width: "100%", height: "100%" }}
                        resizeMode={ResizeMode.COVER}
                        // ✅ fullscreen modal is where controls live; keep inline clean + tap-to-expand reliable
                        useNativeControls={true}
                        isMuted={muted[0] ?? true}
                        shouldPlay={isVisibleSafe && fullscreenIndex === null}
                        isLooping
                        onPlaybackStatusUpdate={(status) => {
                          if (!status.isLoaded) return;
                          setIsPlaying((prev) => ({ ...prev, 0: status.isPlaying }));
                          setPlaybackPosition((prev) => ({ ...prev, 0: status.positionMillis ?? 0 }));
                        }}
                        onError={(err) => {
                          if (!isIgnorableVideoError(err)) console.warn("Inline video error:", err);
                        }}
                      />

                      {/* ✅ mute button */}
                      <TouchableOpacity
                        onPress={() => toggleMute(0)}
                        style={styles.videoMuteBtn}
                        activeOpacity={0.85}
                      >
                        <Ionicons
                          name={(muted[0] ?? false) ? "volume-mute" : "volume-high"}
                          size={20}
                          color="#fff"
                        />
                      </TouchableOpacity>

                      {/* ✅ subtle expand hint (tap still works anywhere) */}
                      <View style={styles.expandHint}>
                        <Ionicons name="expand-outline" size={18} color="#fff" />
                      </View>
                    </TouchableOpacity>
                  );
                }

                // image
                return (
                  <TouchableOpacity
                    style={{ width: "100%", height: "100%" }}
                    onPress={() => {
                      setViewerIndex(getImageViewerIndexFromMediaIndex(0));
                      setViewerVisible(true);
                    }}
                    onLongPress={() => openDownloadMenuForImage(url)}
                    delayLongPress={300}
                    activeOpacity={0.9}
                  >
                    <ExpoImage
                      source={{ uri: previewUrls[0] || url }}
                      style={{ width: "100%", height: "100%", borderRadius: 10 }}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      transition={0}
                      recyclingKey={`${artworkId}:single:${previewUrls[0] || url}`}
                    />
                  </TouchableOpacity>
                );
              }

              // MULTI MEDIA GRID
              const showCount = Math.min(total, GRID_MAX);
              const remaining = total - showCount;

              const Tile = ({
                mediaIndex,
                showBadge,
              }: {
                mediaIndex: number;
                showBadge?: boolean;
              }) => {
                const url = mediaUrls[mediaIndex];
                const isVid = mediaTypes?.[mediaIndex] === "video";
                const displayUri = previewUrls[mediaIndex] || url;

                if (isVid) {
                  return (
                    <TouchableOpacity
                      style={{
                        flex: 1,
                        borderRadius: 10,
                        overflow: "hidden",
                        backgroundColor: "#000",
                      }}
                      activeOpacity={0.9}
                      onPress={() => openFullscreen(mediaIndex)} // ✅ already touchable
                    >
                      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                        <Ionicons name="play" size={34} color="#fff" />
                      </View>

                      {showBadge && remaining > 0 ? (
                        <View
                          style={{
                            ...StyleSheet.absoluteFillObject,
                            backgroundColor: "rgba(0,0,0,0.35)",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Text style={{ color: "#fff", fontWeight: "900", fontSize: 18 }}>
                            +{remaining}
                          </Text>
                        </View>
                      ) : null}
                    </TouchableOpacity>
                  );
                }

                return (
                  <TouchableOpacity
                    style={{ flex: 1, borderRadius: 10, overflow: "hidden" }}
                    activeOpacity={0.9}
                    onPress={() => {
                      setViewerIndex(getImageViewerIndexFromMediaIndex(mediaIndex));
                      setViewerVisible(true);
                    }}
                    onLongPress={() => openDownloadMenuForImage(url)}
                    delayLongPress={300}
                  >
                    <ExpoImage
                      source={{ uri: displayUri }}
                      style={{ width: "100%", height: "100%" }}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      transition={0}
                      recyclingKey={`${artworkId}:tile:${mediaIndex}:${displayUri}`}
                    />

                    {showBadge && remaining > 0 ? (
                      <View
                        style={{
                          ...StyleSheet.absoluteFillObject,
                          backgroundColor: "rgba(0,0,0,0.35)",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Text style={{ color: "#fff", fontWeight: "900", fontSize: 18 }}>
                          +{remaining}
                        </Text>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                );
              };

              const has1 = showCount > 0;
              const has2 = showCount > 1;
              const has3 = showCount > 2;
              const has4 = showCount > 3;

              return (
                <View style={{ flex: 1 }}>
                  <View style={{ flex: 1, flexDirection: "row", gap: GRID_GAP }}>
                    {has1 ? <Tile mediaIndex={0} /> : <View style={{ flex: 1 }} />}
                    {has2 ? <Tile mediaIndex={1} /> : <View style={{ flex: 1 }} />}
                  </View>

                  <View style={{ height: GRID_GAP }} />

                  <View style={{ flex: 1, flexDirection: "row", gap: GRID_GAP }}>
                    {has3 ? <Tile mediaIndex={2} /> : <View style={{ flex: 1 }} />}
                    {has4 ? <Tile mediaIndex={3} showBadge /> : <View style={{ flex: 1 }} />}
                  </View>
                </View>
              );
            })()}
          </View>
        )}

        {/* Image viewer (images only) */}
        <ImageViewing
          images={imageViewerItems.items}
          imageIndex={viewerIndex}
          visible={viewerVisible}
          onRequestClose={() => setViewerVisible(false)}
          HeaderComponent={({ imageIndex }) => {
            const uri = imageViewerItems.items?.[imageIndex]?.uri;
            return (
              <View style={styles.viewerHeader}>
                <TouchableOpacity
                  onPress={() => setViewerVisible(false)}
                  style={styles.viewerHeaderBtn}
                  activeOpacity={0.85}
                >
                  <Ionicons name="close" size={26} color="#fff" />
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    if (uri) openDownloadMenuForImage(uri);
                  }}
                  style={styles.viewerHeaderBtn}
                  activeOpacity={0.85}
                >
                  <Ionicons name="download-outline" size={22} color="#fff" />
                </TouchableOpacity>
              </View>
            );
          }}
        />

        {/* ✅ Fullscreen video modal (your X + Mute live here now) */}
        <Modal
  visible={fullscreenIndex !== null}
  animationType="fade"
  presentationStyle="fullScreen"
  onRequestClose={async () => {
    const idx = fullscreenIndex;
    if (idx !== null) {
      await syncInlinePositionFromFullscreen(idx);
    }
    await pauseAndUnloadFullscreenVideo();
    setFullscreenIndex(null);
  }}
>
  <View style={{ flex: 1, backgroundColor: "black" }}>
    {fullscreenIndex !== null && (
      <Video
        ref={fullscreenVideoRef}
        source={{ uri: mediaUrls[fullscreenIndex] }}
        style={{ flex: 1 }}
        resizeMode={ResizeMode.CONTAIN}
        useNativeControls={true}
        shouldPlay
        isLooping
        isMuted={muted[fullscreenIndex] ?? false}
        // ✅ seek ONCE when loaded, then stop touching position
        onPlaybackStatusUpdate={(status: any) => {
          if (!status?.isLoaded) return;

          if (!fullscreenDidSeekRef.current) {
            fullscreenDidSeekRef.current = true;
            const startPos = fullscreenStartPosRef.current ?? 0;

            if (startPos > 0) {
              fullscreenVideoRef.current
                ?.setPositionAsync?.(startPos)
                .catch(() => {});
            }
          }
        }}
        onError={(err) => {
          if (!isIgnorableVideoError(err)) console.warn("Fullscreen video error:", err);
        }}
      />
    )}

    {/* ✅ Top controls (always visible) */}
    <View style={styles.fullscreenTopBar}>
      <TouchableOpacity
        onPress={async () => {
          const idx = fullscreenIndex;
          if (idx !== null) {
            await syncInlinePositionFromFullscreen(idx);
          }
          await pauseAndUnloadFullscreenVideo();
          setFullscreenIndex(null);

          // resume inline
          if (idx !== null) {
            try {
              await videoRefs.current[idx]?.playAsync?.();
            } catch {}
          }
        }}
        style={styles.fullscreenControlBtn}
        activeOpacity={0.85}
      >
        <Ionicons name="arrow-back" size={24} color="#fff" />
      </TouchableOpacity>

      <View style={{ flexDirection: "row", gap: 10 }}>
        <TouchableOpacity
          onPress={() => {
            if (fullscreenIndex !== null) toggleMute(fullscreenIndex);
          }}
          style={styles.fullscreenControlBtn}
          activeOpacity={0.85}
        >
          <Ionicons
            name={
              fullscreenIndex !== null && (muted[fullscreenIndex] ?? false)
                ? "volume-mute"
                : "volume-high"
            }
            size={22}
            color="#fff"
          />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={async () => {
            const idx = fullscreenIndex;
            if (idx !== null) {
              await syncInlinePositionFromFullscreen(idx);
            }
            await pauseAndUnloadFullscreenVideo();
            setFullscreenIndex(null);

            // resume inline
            if (idx !== null) {
              try {
                await videoRefs.current[idx]?.playAsync?.();
              } catch {}
            }
          }}
          style={styles.fullscreenControlBtn}
          activeOpacity={0.85}
        >
          <Ionicons name="close" size={24} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  </View>
</Modal>

        <View style={styles.content}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }} />

          {artwork?.users?.is_pro && (
            <View style={styles.proBadge}>
              <Text style={styles.proText}>PRO</Text>
            </View>
          )}

          <View style={styles.actionsRow}>
            <View style={styles.leftActions}>
              <TouchableOpacity
                style={[styles.actionButton, isLiked && styles.likedButton]}
                onPress={handleLike}
                disabled={isLiking}
              >
                <Ionicons
                  name={isLiked ? "heart" : "heart-outline"}
                  size={20}
                  color={isLiked ? "#fff" : colors.primary}
                />
                <Text style={[styles.actionText, isLiked && styles.likedText]}>
                  {currentLikes}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => setShowCommentModal(true)}
              >
                <Ionicons name="chatbubble-outline" size={20} color={colors.primary} />
                <Text style={styles.actionText}>{commentCount}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => setShareModalVisible(true)}
              >
                <Ionicons name="share-social-outline" size={20} color={colors.primary} />
              </TouchableOpacity>
            </View>

            <View style={styles.rightActions}>
              <TouchableOpacity style={styles.actionButton} onPress={handleBookmark}>
                <Ionicons
                  name={isBookmarked ? "bookmark" : "bookmark-outline"}
                  size={20}
                  color={colors.primary}
                />
              </TouchableOpacity>

              {user?.id === artistUserId && (
                <TouchableOpacity style={styles.actionButton} onPress={handleDeletePost}>
                  <Ionicons name="trash-outline" size={20} color="#FF6B6B" />
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>

        <Modal
          visible={shareModalVisible}
          animationType="fade"
          transparent
          onRequestClose={() => setShareModalVisible(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={[styles.shareModal, { backgroundColor: colors.card }]}>
              <Text style={[styles.shareTitle, { color: colors.text }]}>Share Post</Text>

              <TextInput
                placeholder="Add a comment..."
                value={shareText}
                onChangeText={setShareText}
                style={[styles.shareTextBox, { color: colors.text }]}
                multiline
              />

              <TouchableOpacity style={styles.shareNowButton} onPress={handleShareNow}>
                <Ionicons name="arrow-redo" size={20} color="#fff" />
                <Text style={styles.shareNowText}>Share Now</Text>
              </TouchableOpacity>

              <Text style={[styles.shareSubtitle, { color: colors.text }]}>
                Recent Conversations
              </Text>

              <FlashList
                data={recentConversations}
                horizontal
                estimatedItemSize={70}
                keyExtractor={(item) => String(item.id)}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.conversationBubble}
                    onPress={() => handleShareToConversation(String(item.id))}
                  >
                    <Image
                      source={{
                        uri:
                          item?.participants?.[0]?.users?.avatar_url ||
                          "https://via.placeholder.com/50",
                      }}
                      style={styles.conversationAvatar}
                    />
                    <Text
                      style={[styles.conversationName, { color: colors.text }]}
                      numberOfLines={1}
                    >
                      {item?.participants?.[0]?.users?.username ?? "Chat"}
                    </Text>
                  </TouchableOpacity>
                )}
                showsHorizontalScrollIndicator={false}
              />

              <Text style={[styles.messengerLabel, { color: colors.text }]}>
                Send in Messenger
              </Text>

              <FlatList
                data={recentContacts}
                horizontal
                keyExtractor={(item) => String(item.id)}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={{ alignItems: "center", marginRight: 12 }}
                    onPress={() => sharePostToUser(String(item.id), shareText)}
                  >
                    <Image
                      source={{
                        uri: item?.avatar_url || "https://via.placeholder.com/50",
                      }}
                      style={{ width: 50, height: 50, borderRadius: 25 }}
                    />
                    <Text style={{ fontSize: 12, marginTop: 4, color: colors.text }}>
                      {item?.username ?? "User"}
                    </Text>
                  </TouchableOpacity>
                )}
                showsHorizontalScrollIndicator={false}
              />

              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setShareModalVisible(false)}
              >
                <Text style={{ color: "#FF6B6B" }}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        <CommentModal
          artworkId={artworkId}
          visible={showCommentModal}
          onClose={() => setShowCommentModal(false)}
          onCommentPosted={fetchCommentCount}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 10, borderRadius: 20, overflow: "hidden" },
  userHeader: { padding: 0 },
  image: { width: "100%", height: 300 },

  content: { padding: 10, gap: 8 },
  title: {
    marginLeft: 5,
    marginTop: 0,
    marginBottom: 8,
    fontSize: 18,
    fontWeight: "bold",
  },
  artistName: { color: "#FF6B6B", fontSize: 14, fontWeight: "600" },
  description: { fontSize: 16, lineHeight: 20 },

  timestamp: {
    fontSize: 12,
    color: "#888",
    marginLeft: 80,
    marginTop: -30,
  },

  proBadge: {
    backgroundColor: "#FFD700",
    padding: 3,
    borderRadius: 6,
    alignSelf: "flex-start",
  },
  sharedByContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },
  sharedByAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    marginRight: 8,
  },
  sharedText: {
    fontSize: 14,
    fontStyle: "italic",
  },
  editButton: {
    position: "absolute",
    top: 10,
    right: 10,
    zIndex: 10,
  },
  proText: {
    fontWeight: "bold",
    color: "#000",
    fontSize: 12,
  },
  actionsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
    gap: 10,
  },
  leftActions: { flexDirection: "row", gap: 10 },
  rightActions: { flexDirection: "row", gap: 10 },

  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,107,107,0.2)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 15,
    gap: 4,
  },
  likedButton: { backgroundColor: "#FF6B6B" },
  actionText: { color: "#FF6B6B", fontSize: 12, fontWeight: "bold" },
  likedText: { color: "#fff" },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  shareModal: {
    padding: 20,
    borderTopLeftRadius: 15,
    borderTopRightRadius: 15,
  },
  shareTitle: { fontSize: 18, fontWeight: "bold", marginBottom: 10 },

  shareTextBox: {
    backgroundColor: "rgba(255,107,107,0.1)",
    borderRadius: 8,
    padding: 8,
    fontSize: 14,
    marginBottom: 12,
  },

  shareNowButton: {
    flexDirection: "row",
    backgroundColor: "#FF6B6B",
    padding: 12,
    borderRadius: 8,
    alignItems: "center",
    gap: 8,
  },
  shareNowText: { color: "#fff", fontSize: 16, fontWeight: "bold" },

  shareSubtitle: { fontSize: 14, marginVertical: 10 },

  conversationBubble: { alignItems: "center", marginRight: 12 },
  conversationAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginBottom: 4,
  },
  conversationName: { fontSize: 12, maxWidth: 60, textAlign: "center" },

  messengerLabel: {
    fontSize: 14,
    fontWeight: "600",
    marginTop: 12,
    marginBottom: 6,
  },

  closeButton: { marginTop: 15, alignItems: "center" },

  // viewer header
  viewerHeader: {
    position: "absolute",
    top: Platform.OS === "ios" ? 55 : 25,
    left: 0,
    right: 0,
    paddingHorizontal: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    zIndex: 9999,
  },
  viewerHeaderBtn: {
    backgroundColor: "rgba(0,0,0,0.55)",
    padding: 10,
    borderRadius: 999,
  },

  // fullscreen controls
  fullscreenTopBar: {
    position: "absolute",
    top: Platform.OS === "ios" ? 50 : 20,
    left: 14,
    right: 14,
    zIndex: 9999,
    elevation: 9999,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  fullscreenControlBtn: {
    backgroundColor: "rgba(0,0,0,0.55)",
    padding: 10,
    borderRadius: 999,
  },

  // inline mute
  videoMuteBtn: {
    position: "absolute",
    top: 10,
    right: 10,
    zIndex: 50,
    elevation: 50,
    backgroundColor: "rgba(0,0,0,0.45)",
    padding: 8,
    borderRadius: 999,
  },

  // subtle expand hint
  expandHint: {
    position: "absolute",
    bottom: 10,
    right: 10,
    zIndex: 50,
    elevation: 50,
    backgroundColor: "rgba(0,0,0,0.35)",
    padding: 8,
    borderRadius: 999,
  },
});