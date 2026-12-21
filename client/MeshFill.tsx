import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, View } from "react-native";
import { PILL_GLOW, clear, meshColors, pastel } from "../shared/pace";

// Mesh gradient organico per i telefoni nativi (richiesta dell'utente, 5 dicembre 2026): stessi
// colori pastello del web. Niente Skia nei plugin: tre macchie a gradiente radiale che sfuma a
// trasparente (RN 0.86), che girano con armoniche intere, quindi il giro si chiude senza scatti.
const LOOP_MS = 9_000;
const STEPS = Array.from({ length: 25 }, (_, i) => i / 24);

// Centro e ampiezza in frazioni di larghezza e altezza.
const BLOBS = [
  { x: 0.2, y: 0.2, ampX: 0.3, ampY: 0.3, hx: 1, hy: 2, phase: 0 },
  { x: 0.75, y: 0.8, ampX: 0.25, ampY: 0.45, hx: 2, hy: 1, phase: 2.1 },
  { x: 0.45, y: 0.5, ampX: 0.4, ampY: 0.35, hx: 1, hy: 1, phase: 4.2 },
] as const;

function useLoop(): Animated.Value {
  const [time] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let animation: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce || cancelled) return;
      animation = Animated.loop(
        Animated.timing(time, {
          toValue: 1,
          duration: LOOP_MS,
          easing: Easing.linear,
          useNativeDriver: Platform.OS !== "web",
          isInteraction: false,
        }),
      );
      animation.start();
    });
    return () => {
      cancelled = true;
      animation?.stop();
    };
  }, [time]);
  return time;
}

function wave(time: Animated.Value, amp: number, harmonic: number, phase: number) {
  return time.interpolate({
    inputRange: STEPS,
    outputRange: STEPS.map((s) => amp * Math.sin(s * 2 * Math.PI * harmonic + phase)),
  });
}

export function MeshFill({ width, height, color }: { width: number; height: number; color: string }) {
  const time = useLoop();
  const colors = meshColors(color).map(pastel);
  const blob = height * 2;
  return (
    <View style={{ width, height, borderRadius: height / 2, overflow: "hidden", backgroundColor: PILL_GLOW ? colors[0] : color }}>
      {(PILL_GLOW ? BLOBS : []).map((spec, index) => {
        const tint = colors[(index + 1) % 3] as string;
        return (
          <Animated.View
            key={spec.phase}
            style={{
              position: "absolute",
              left: spec.x * width - blob / 2,
              top: spec.y * height - blob / 2,
              width: blob,
              height: blob,
              // Gradiente radiale che sfuma da solo fino al nulla: nessun bordo netto. Il blur di
              // CSS e il boxShadow non bastano su iPhone (screenshot dell'utente, 6 dicembre 2026).
              experimental_backgroundImage: `radial-gradient(circle closest-side, ${tint} 0%, ${clear(tint)} 100%)`,
              transform: [
                { translateX: wave(time, spec.ampX * width, spec.hx, spec.phase) },
                { translateY: wave(time, spec.ampY * height, spec.hy, spec.phase * 1.3) },
              ],
            }}
          />
        );
      })}
    </View>
  );
}
