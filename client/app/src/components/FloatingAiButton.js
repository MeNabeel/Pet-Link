import React, { useRef, useEffect, useState } from 'react';
import {
  StyleSheet,
  View,
  Image,
  Animated,
  PanResponder,
  Dimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather } from '@expo/vector-icons';
import { useUITheme } from './ui';

const STORAGE_KEY = 'petlink_mobile_floating_ai_pos';
const BUTTON_SIZE = 56;
const MARGIN = 14;
const TOP_SAFE = 66;
const BOTTOM_SAFE = 84;
const DRAG_THRESHOLD = 8;

const clampPos = (x, y) => {
  const { width, height } = Dimensions.get('window');
  const maxX = Math.max(MARGIN, width - BUTTON_SIZE - MARGIN);
  const maxY = Math.max(TOP_SAFE, height - BUTTON_SIZE - BOTTOM_SAFE);
  return {
    x: Math.min(Math.max(MARGIN, x), maxX),
    y: Math.min(Math.max(TOP_SAFE, y), maxY),
  };
};

const getDefaultPos = () => {
  const { width, height } = Dimensions.get('window');
  return clampPos(width - BUTTON_SIZE - 18, height - BUTTON_SIZE - 96);
};

/**
 * Draggable circular floating PetLink AI Assistant button for React Native (Android & iOS).
 * Persists user's dragged position in AsyncStorage and keeps the widget safely inside screen bounds.
 */
export default function FloatingAiButton({ visible = true, onPress }) {
  const { tokens } = useUITheme();
  const initialPos = getDefaultPos();
  const pan = useRef(new Animated.ValueXY(initialPos)).current;
  const currentPosRef = useRef(initialPos);
  const onPressRef = useRef(onPress);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    onPressRef.current = onPress;
  }, [onPress]);

  // Restore saved position from AsyncStorage
  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!mounted || !raw) return;
        const parsed = JSON.parse(raw);
        if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
          const clamped = clampPos(parsed.x, parsed.y);
          currentPosRef.current = clamped;
          pan.setValue(clamped);
        }
      })
      .catch(() => {});

    const sub = Dimensions.addEventListener?.('change', () => {
      const clamped = clampPos(currentPosRef.current.x, currentPosRef.current.y);
      currentPosRef.current = clamped;
      pan.setValue(clamped);
    });

    return () => {
      mounted = false;
      sub?.remove?.();
    };
  }, [pan]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        pan.setOffset({ x: currentPosRef.current.x, y: currentPosRef.current.y });
        pan.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: (_evt, gestureState) => {
        if (Math.hypot(gestureState.dx, gestureState.dy) >= DRAG_THRESHOLD) {
          setDragging(true);
        }
        pan.setValue({ x: gestureState.dx, y: gestureState.dy });
      },
      onPanResponderRelease: (_evt, gestureState) => {
        pan.flattenOffset();
        setDragging(false);

        const movedDist = Math.hypot(gestureState.dx, gestureState.dy);
        if (movedDist < DRAG_THRESHOLD) {
          pan.setValue(currentPosRef.current);
          if (onPressRef.current) onPressRef.current();
          return;
        }

        const nextPos = clampPos(
          currentPosRef.current.x + gestureState.dx,
          currentPosRef.current.y + gestureState.dy
        );
        currentPosRef.current = nextPos;
        Animated.spring(pan, {
          toValue: nextPos,
          useNativeDriver: false,
          friction: 7,
          tension: 70,
        }).start();
        AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(nextPos)).catch(() => {});
      },
      onPanResponderTerminate: () => {
        pan.flattenOffset();
        setDragging(false);
        pan.setValue(currentPosRef.current);
      },
    })
  ).current;

  if (!visible) return null;

  return (
    <Animated.View
      {...panResponder.panHandlers}
      style={[
        styles.fab,
        {
          backgroundColor: tokens.surface,
          borderColor: dragging ? tokens.primary : tokens.primaryBorder || '#93C5FD',
          shadowColor: tokens.primary,
          transform: [
            ...pan.getTranslateTransform(),
            { scale: dragging ? 1.08 : 1 },
          ],
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel="Open PetLink AI Assistant"
    >
      <View style={styles.logoWrap}>
        <Image source={require('../../assets/logo/logo.jpeg')} style={styles.logoImg} />
      </View>
      <View style={[styles.aiBadge, { backgroundColor: tokens.primary, borderColor: tokens.surface }]}>
        <Feather name="cpu" size={11} color="#FFFFFF" />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
    elevation: 10,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
  },
  logoWrap: {
    width: 46,
    height: 46,
    borderRadius: 23,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImg: {
    width: 42,
    height: 42,
    borderRadius: 21,
    resizeMode: 'cover',
  },
  aiBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
