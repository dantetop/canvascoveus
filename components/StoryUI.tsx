import React, { useCallback, useEffect, useMemo, useRef } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  StyleSheet,
  Animated as RNAnimated,
  ImageSourcePropType,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Animated from "react-native-reanimated";

export type StoryUser = {
  id: string;
  username: string | null;
  avatar_url: string | null;
  hasActiveReel: boolean;
  latestReelAt?: string | null;
  storyId?: string | null;
  isMe?: boolean;
};

const STORY_GLOW_COLOR = "#4CC9F0";

type Props = {
  colors: any;
  inactiveRing: string;
  storyUsers: StoryUser[];
  storiesLoading: boolean;

  onOpenStory: (userId: string, username: string) => void;
  onOpenProfile: (userId: string) => void;
  onOpenCreate: () => void;

  // reanimated styles passed from index (stable refs)
  headerWrapStyle: any;
  titleRowStyle: any;
  ringRowStyle: any;
  avatarScaleStyle: any;
  nameWrapStyle: any;

  // perf toggles
  enableGlowPulse?: boolean;
  fallbackAvatarSource?: ImageSourcePropType;
};

const StoryRing = React.memo(function StoryRing({
  active,
  inactiveColor,
  innerBgColor,
  children,
  enableGlowPulse = true,
}: {
  active: boolean;
  inactiveColor: string;
  innerBgColor: string;
  children: React.ReactNode;
  enableGlowPulse?: boolean;
}) {
  const pulse = useRef(new RNAnimated.Value(0)).current;

  useEffect(() => {
    if (!active || !enableGlowPulse) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }

    const anim = RNAnimated.loop(
      RNAnimated.sequence([
        RNAnimated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        RNAnimated.timing(pulse, { toValue: 0, duration: 900, useNativeDriver: true }),
      ])
    );

    anim.start();
    return () => anim.stop();
  }, [active, pulse, enableGlowPulse]);

  const glowScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1.0, 1.14] });
  const glowOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.18, 0.55] });

  return (
    <View style={s.ringWrap}>
      {active ? (
        <>
          {enableGlowPulse ? (
            <RNAnimated.View
              pointerEvents="none"
              style={[
                s.glow,
                {
                  opacity: glowOpacity,
                  transform: [{ scale: glowScale }],
                  shadowColor: STORY_GLOW_COLOR,
                },
              ]}
            />
          ) : null}

          <LinearGradient
            colors={["#feda75", "#fa7e1e", "#d62976", "#962fbf", "#4f5bd5"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={s.gradientRing}
          >
            <View style={[s.innerRing, { backgroundColor: innerBgColor }]}>{children}</View>
          </LinearGradient>
        </>
      ) : (
        <View style={[s.ring, { borderColor: inactiveColor }]}>{children}</View>
      )}
    </View>
  );
});

export default React.memo(function StoriesHeader({
  colors,
  inactiveRing,
  storyUsers,
  storiesLoading,
  onOpenStory,
  onOpenProfile,
  onOpenCreate,
  headerWrapStyle,
  titleRowStyle,
  ringRowStyle,
  avatarScaleStyle,
  nameWrapStyle,
  enableGlowPulse = false, // ✅ default OFF for perf (you can flip to true)
  fallbackAvatarSource,
}: Props) {
  const keyExtractor = useCallback(
    (item: StoryUser) => `${item.id}:${item.storyId || "none"}`,
    []
  );

  const renderItem = useCallback(
    ({ item }: { item: StoryUser }) => {
      const hasAvatar = !!item.avatar_url;

      const onPress = () => {
        if (item.isMe) {
          if (item.hasActiveReel) onOpenStory(item.id, item.username || "Story");
          return;
        }
        if (item.hasActiveReel) {
          onOpenStory(item.id, item.username || "Story");
          return;
        }
        onOpenProfile(item.id);
      };

      return (
        <TouchableOpacity activeOpacity={0.85} onPress={onPress} style={s.storyItem}>
          <View style={s.avatarSlot}>
            <Animated.View
              style={[avatarScaleStyle, s.ringOverlayWrap]}
              renderToHardwareTextureAndroid
              shouldRasterizeIOS
            >
              <StoryRing
                active={!!item.hasActiveReel}
                inactiveColor={inactiveRing}
                innerBgColor={colors.background}
                enableGlowPulse={enableGlowPulse}
              >
                <Image
                  source={
                    hasAvatar
                      ? { uri: item.avatar_url as string }
                      : fallbackAvatarSource || { uri: "https://placehold.co/54x54" }
                  }
                  style={s.storyAvatar}
                />
              </StoryRing>

              {item.isMe ? (
                <TouchableOpacity
                  activeOpacity={0.9}
                  onPress={(e: any) => {
                    e?.stopPropagation?.();
                    onOpenCreate();
                  }}
                  style={[s.plusBadge, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <Ionicons name="add" size={16} color={STORY_GLOW_COLOR} />
                </TouchableOpacity>
              ) : null}
            </Animated.View>
          </View>

          <Animated.View style={[s.nameWrap, nameWrapStyle]}>
            <Text numberOfLines={1} style={[s.storyName, { color: colors.text }]}>
              {item.isMe ? "Your Reel" : item.username || "User"}
            </Text>
          </Animated.View>
        </TouchableOpacity>
      );
    },
    [
      avatarScaleStyle,
      colors,
      inactiveRing,
      nameWrapStyle,
      onOpenCreate,
      onOpenProfile,
      onOpenStory,
      enableGlowPulse,
      fallbackAvatarSource,
    ]
  );

  return (
    <Animated.View style={[s.storiesWrap, { backgroundColor: colors.background }, headerWrapStyle]}>
      <Animated.View style={[s.storiesTitleRow, titleRowStyle]}>
        <Text style={[s.storiesTitle, { color: colors.text }]}>Reels</Text>
        {storiesLoading ? <ActivityIndicator size="small" color={colors.text} /> : null}
      </Animated.View>

      <Animated.View style={ringRowStyle}>
        <FlatList
          data={storyUsers}
          keyExtractor={keyExtractor}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.storiesList}
          renderItem={renderItem}
          removeClippedSubviews
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={3}
        />
      </Animated.View>
    </Animated.View>
  );
});

const s = StyleSheet.create({
  storiesWrap: { borderBottomWidth: 0, overflow: "hidden" },
  storiesTitleRow: {
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  storiesTitle: { fontSize: 16, fontWeight: "800" },
  storiesList: { paddingHorizontal: 10 },

  storyItem: { width: 78, alignItems: "center", marginRight: 10 },
  avatarSlot: { height: 64, justifyContent: "center", alignItems: "center" },
  nameWrap: { overflow: "hidden", alignItems: "center" },

  ringWrap: { width: 64, height: 64, justifyContent: "center", alignItems: "center" },
  glow: {
    position: "absolute",
    width: 66,
    height: 66,
    borderRadius: 40,
    shadowOpacity: 0.6,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 0 },
  },
  ringOverlayWrap: {
    position: "relative",
    width: 64,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    overflow: "visible",
  },
  plusBadge: {
    position: "absolute",
    right: 1,
    bottom: 1,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 50,
    elevation: 50,
  },

  ring: {
    width: 62,
    height: 62,
    borderRadius: 40,
    borderWidth: 3,
    justifyContent: "center",
    alignItems: "center",
  },
  gradientRing: {
    width: 62,
    height: 62,
    borderRadius: 40,
    padding: 3,
    justifyContent: "center",
    alignItems: "center",
  },
  innerRing: {
    width: "100%",
    height: "100%",
    borderRadius: 40,
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
  },

  storyAvatar: { width: 54, height: 54, borderRadius: 30 },
  storyName: { fontSize: 12, fontWeight: "700", width: 74, textAlign: "center" },
});