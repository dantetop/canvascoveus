import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

export default function FloatingHearts({ trigger }: { trigger: number }) {
  const [hearts, setHearts] = useState<Animated.Value[]>([]);

  useEffect(() => {
    if (!trigger) return;

    const anim = new Animated.Value(0);
    setHearts(h => [...h, anim]);

    Animated.timing(anim, {
      toValue: 1,
      duration: 1800,
      useNativeDriver: true,
    }).start(() => {
      setHearts(h => h.filter(x => x !== anim));
    });
  }, [trigger]);

  return (
    <View pointerEvents="none" style={styles.container}>
      {hearts.map((anim, i) => (
        <Animated.Text
          key={i}
          style={[
            styles.heart,
            {
              opacity: anim,
              transform: [
                {
                  translateY: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -160],
                  }),
                },
              ],
            },
          ]}
        >
          ❤️
        </Animated.Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 120,
    right: 30,
  },
  heart: {
    fontSize: 26,
    position: 'absolute',
  },
});
