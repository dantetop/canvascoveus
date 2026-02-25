import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '@components/ThemeSettings';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';


export default function AILaunch() {
  const router = useRouter();
  const { colors } = useTheme();

  const fade = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.5)).current;


  useFocusEffect(
  useCallback(() => {
    // Reset values every time screen focuses
    fade.setValue(0);
    logoScale.setValue(0.5);

    const animation = Animated.sequence([
      Animated.parallel([
        Animated.timing(fade, {
          toValue: 1,
          duration: 500,
          useNativeDriver: true,
        }),
        Animated.spring(logoScale, {
          toValue: 1.3,
          friction: 5,
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(500),
      Animated.timing(logoScale, {
        toValue: 0.7,
        duration: 400,
        useNativeDriver: true,
      }),
    ]);

    animation.start(() => {
      router.replace('/ai-assistant');
    });

    // Cleanup in case user leaves mid-animation
    return () => {
      animation.stop();
    };
  }, [])
);
  

  return (
    <Animated.View
      style={[
        styles.container,
        {
          backgroundColor: colors.background, // ✅ themed background
          opacity: fade,
        },
      ]}
    >
      <Animated.Image
        source={require('../assets/images/canvas-ai.png')}
        style={[
          styles.logo,
          { transform: [{ scale: logoScale }] },
        ]}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logo: {
    width: 160,
    height: 160,
    borderRadius: 80,
    overflow: 'hidden',
  },
});
