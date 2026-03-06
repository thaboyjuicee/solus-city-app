import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

export default function RainOverlay() {
  const translateY = useSharedValue(-700);

  useEffect(() => {
    translateY.value = withRepeat(withTiming(700, { duration: 900 }), -1);
  }, [translateY]);

  const rainStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View pointerEvents="none" style={[styles.rain, rainStyle]}>
      {Array.from({ length: 90 }).map((_, i) => (
        <View
          key={String(i)}
          style={[
            styles.drop,
            {
              left: `${(i * 1.13) % 100}%`,
              top: `${(i * 11) % 100}%`,
              opacity: i % 2 === 0 ? 0.66 : 0.35,
              transform: [{ rotate: "12deg" }],
            },
          ]}
        />
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  rain: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.28,
  },
  drop: {
    position: "absolute",
    width: 1,
    height: 24,
    backgroundColor: "#9fd6ff",
  },
});
