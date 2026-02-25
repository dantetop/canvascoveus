// components/GiftOverlay.tsx
import React, {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { View, Text, StyleSheet, Animated, Easing, Image } from "react-native";
import { Video, ResizeMode } from 'expo-av';




export type GiftEvent = {
  id: string;             // unique id for this event
  giftId: string;         // e.g. "rose"
  giftName: string;       // e.g. "Rose"
  senderId?: string;
  senderName?: string;
  emoji?: string;          // ✅ ADD THIS
  imageUrl?: string;      // optional
  amount?: number;        // optional (x1, x5)
  createdAt?: string;
};

export type GiftOverlayRef = {
  showGift: (evt: GiftEvent) => void;
};

type ActiveGift = GiftEvent & { _key: string };

export const GiftOverlay = forwardRef<GiftOverlayRef, {}>(function GiftOverlay(
  _props,
  ref
) {
  const [active, setActive] = useState<ActiveGift | null>(null);
  const queueRef = useRef<GiftEvent[]>([]);
  const runningRef = useRef(false);

  // Anim values
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(30)).current;
  const scale = useRef(new Animated.Value(0.9)).current;

  const resetAnim = () => {
    opacity.setValue(0);
    translateY.setValue(30);
    scale.setValue(0.9);
  };

  const runNext = () => {
    const next = queueRef.current.shift();
    if (!next) {
      runningRef.current = false;
      setActive(null);
      return;
    }

    runningRef.current = true;
    resetAnim();

    setActive({ ...next, _key: `${next.id}-${Date.now()}` });

    Animated.sequence([
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(1200),
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: -20,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]).start(() => {
      runNext();
    });
  };

  useImperativeHandle(ref, () => ({
    showGift: (evt: GiftEvent) => {
      queueRef.current.push(evt);
      if (!runningRef.current) runNext();
    },
  }));

  if (!active) return null;

  return (
    <View pointerEvents="none" style={styles.root}>
      <Animated.View
        key={active._key}
        style={[
          styles.toast,
          {
            opacity,
            transform: [{ translateY }, { scale }],
          },
        ]}
      >
        {active.imageUrl ? (
          <Image source={{ uri: active.imageUrl }} style={styles.icon} />
        ) : (
          <View style={[styles.icon, styles.iconFallback]}>
  <Text style={{ fontSize: 22 }}>{active.emoji ?? "🎁"}</Text>
</View>

        )}

        <View style={{ flex: 1 }}>
          <Text style={styles.title}>
            {active.senderName ? `${active.senderName} sent` : "Gift"}
          </Text>
          <Text style={styles.subtitle}>
            {active.giftName}
            {active.amount && active.amount > 1 ? ` ×${active.amount}` : ""}
          </Text>
        </View>
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
 root: {
  ...StyleSheet.absoluteFillObject, // ✅ full screen
  zIndex: 3000000,
  elevation: 3000000,
  pointerEvents: "none",
  alignItems: "center",
  justifyContent: "flex-start",
  paddingTop: 70, // similar to your old "top: 60"
},

  toast: {
    width: "92%",
    maxWidth: 520,
    borderRadius: 16,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(20,20,20,0.78)",
  },
  icon: { width: 44, height: 44, borderRadius: 12, marginRight: 12 },
  iconFallback: {
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  title: { color: "#fff", fontWeight: "800", fontSize: 14 },
  subtitle: { color: "rgba(255,255,255,0.9)", marginTop: 2, fontSize: 13 },
});
