import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable, StyleSheet, View,
  type LayoutChangeEvent, type StyleProp, type ViewStyle,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useSharedValue, useAnimatedStyle, runOnJS } from 'react-native-reanimated';
import Storage from 'expo-sqlite/kv-store';

// ─── Draggable floating action button ─────────────────────────────────────────
//
// A FAB that defaults to the bottom-right corner but can be dragged anywhere on
// screen (so it stops covering the last list row). The dragged position is an
// offset from the default anchor, persisted under ONE global key — every screen
// that uses this component shows its FAB in the same, user-chosen spot.
//
// Taps still work: the pan gesture only claims the touch after ~10 px of
// movement, so shorter touches fall through to the inner Pressable.

const FAB_SIZE = 56;
const ANCHOR_RIGHT = 24; // default distance from the right edge
const EDGE = 8;          // minimum gap kept to any screen edge while dragging
const STORAGE_KEY = 'ui_fab_offset';

async function loadOffset(): Promise<{ x: number; y: number } | null> {
  try {
    const raw = await Storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { x?: unknown; y?: unknown };
    return typeof v.x === 'number' && typeof v.y === 'number' ? { x: v.x, y: v.y } : null;
  } catch {
    return null;
  }
}

function saveOffset(x: number, y: number): void {
  void Storage.setItem(STORAGE_KEY, JSON.stringify({ x, y })).catch(() => {});
}

function clamp(v: number, lo: number, hi: number): number {
  'worklet';
  return Math.min(Math.max(v, lo), hi);
}

export default function DraggableFab({
  bottomOffset,
  onPress,
  disabled,
  style,
  children,
}: {
  bottomOffset: number;         // default distance from the container bottom
  onPress: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>; // visual style only (color, shadow) — size/position are owned here
  children: React.ReactNode;
}) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  // Translation range that keeps the whole button on screen.
  const bounds = useMemo(() => {
    if (!box) return null;
    return {
      minX: EDGE - (box.w - ANCHOR_RIGHT - FAB_SIZE),
      maxX: ANCHOR_RIGHT - EDGE,
      minY: EDGE - (box.h - bottomOffset - FAB_SIZE),
      maxY: bottomOffset - EDGE,
    };
  }, [box, bottomOffset]);

  // Restore the saved position once the container is measured, clamping in case
  // it was saved on a different screen size or orientation.
  useEffect(() => {
    if (!bounds) return;
    let cancelled = false;
    void loadOffset().then(saved => {
      if (cancelled || !saved) return;
      tx.value = clamp(saved.x, bounds.minX, bounds.maxX);
      ty.value = clamp(saved.y, bounds.minY, bounds.maxY);
    });
    return () => { cancelled = true; };
  }, [bounds, tx, ty]);

  const pan = useMemo(
    () => Gesture.Pan()
      .onStart(() => {
        startX.value = tx.value;
        startY.value = ty.value;
      })
      .onUpdate(e => {
        if (!bounds) return;
        tx.value = clamp(startX.value + e.translationX, bounds.minX, bounds.maxX);
        ty.value = clamp(startY.value + e.translationY, bounds.minY, bounds.maxY);
      })
      .onEnd(() => {
        runOnJS(saveOffset)(tx.value, ty.value);
      }),
    [bounds, tx, ty, startX, startY],
  );

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }],
  }));

  return (
    // box-none: the full-screen measuring layer must not swallow touches meant
    // for the list underneath — only the button itself is interactive.
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="box-none"
      onLayout={(e: LayoutChangeEvent) => {
        const { width, height } = e.nativeEvent.layout;
        setBox({ w: width, h: height });
      }}
    >
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.anchor, { bottom: bottomOffset }, animatedStyle]}>
          <Pressable style={[styles.button, style]} onPress={onPress} disabled={disabled}>
            {children}
          </Pressable>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: { position: 'absolute', right: ANCHOR_RIGHT },
  button: { width: FAB_SIZE, height: FAB_SIZE, borderRadius: FAB_SIZE / 2, justifyContent: 'center', alignItems: 'center' },
});
