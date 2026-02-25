import React, { useEffect, useRef } from "react";
import { View, StyleSheet, Animated as RNAnimated } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@components/ThemeSettings";

export default function StoryRingSpinner({ size = 34 }: { size?: number }) {
  const { colors } = useTheme();
  const spin = useRef(new RNAnimated.Value(0)).current;

  useEffect(() => {
    const loop = RNAnimated.loop(
      RNAnimated.timing(spin, { toValue: 1, duration: 850, useNativeDriver: true })
    );
    loop.start();
    return () => loop.stop();
  }, [spin]);

  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const ringSize = size;
  const thickness = Math.max(3, Math.round(size * 0.12));
  const innerSize = ringSize - thickness * 2;

  return (
    <View style={{ width: ringSize, height: ringSize }}>
      <RNAnimated.View style={{ transform: [{ rotate }] }}>
        <LinearGradient
          colors={colors.storyRingGradient ?? ["#feda75", "#fa7e1e", "#d62976", "#962fbf", "#4f5bd5"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.ring,
            { width: ringSize, height: ringSize, borderRadius: ringSize / 2, padding: thickness },
          ]}
        >
          <View
            style={{
              width: innerSize,
              height: innerSize,
              borderRadius: innerSize / 2,
              backgroundColor: colors.background,
              opacity: 0.95,
            }}
          />
        </LinearGradient>
      </RNAnimated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { justifyContent: "center", alignItems: "center" },
});