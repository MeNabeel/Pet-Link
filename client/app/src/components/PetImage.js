import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Image, Text, ActivityIndicator } from 'react-native';
import { useUITheme } from './ui';

export default function PetImage({ src, imageSettings, type = 'card', style = {} }) {
  const { tokens } = useUITheme();
  const [orientation, setOrientation] = useState('landscape');
  const [loading, setLoading] = useState(false);

  const isDataUri = typeof src === 'string' && src.startsWith('data:');

  useEffect(() => {
    if (!src || isDataUri) {
      setOrientation('landscape');
      setLoading(false);
      return;
    }
    setLoading(true);
    Image.getSize(
      src,
      (width, height) => {
        const ratio = width / height;
        if (ratio > 1.1) setOrientation('landscape');
        else if (ratio < 0.9) setOrientation('portrait');
        else setOrientation('square');
        setLoading(false);
      },
      () => {
        setOrientation('landscape');
        setLoading(false);
      }
    );
  }, [src, isDataUri]);

  const targetHeight = type === 'hero' ? 240 : 180;

  if (!src) {
    return (
      <View style={[styles.fallbackContainer, { height: targetHeight, backgroundColor: tokens.surfaceSubtle }, style]}>
        <Text style={[styles.fallbackText, { color: tokens.textMuted }]}>No Companion Photo</Text>
      </View>
    );
  }

  const isPortrait = orientation === 'portrait';
  const posX = imageSettings?.positionX ?? 50;
  const posY = imageSettings?.positionY ?? 50;

  return (
    <View style={[styles.container, { height: targetHeight, backgroundColor: tokens.surfaceSubtle }, style]}>
      {loading && (
        <View style={styles.loader}>
          <ActivityIndicator size="small" color={tokens.textMuted} />
        </View>
      )}

      {isPortrait || isDataUri ? (
        <Image
          source={{ uri: src }}
          style={{ width: '100%', height: '100%' }}
          resizeMode="cover"
        />
      ) : (
        <View style={{ width: '100%', height: '100%', overflow: 'hidden', position: 'relative' }}>
          <Image
            source={{ uri: src }}
            style={{
              position: 'absolute',
              width: '100%',
              height: '100%',
              transform: [
                { scale: 1.18 },
                { translateX: (posX - 50) * -0.7 },
                { translateY: (posY - 50) * -0.7 },
              ],
            }}
            resizeMode="cover"
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#1E293B',
  },
  loader: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.12)',
    zIndex: 1,
  },
  fallbackContainer: {
    width: '100%',
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
});
