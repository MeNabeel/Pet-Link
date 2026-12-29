import React, { useState } from 'react';
import { StyleSheet, View, Text, Image } from 'react-native';

const AVATAR_PALETTES = [
  { bg: '#DBEAFE', text: '#1D4ED8' },
  { bg: '#DCFCE7', text: '#15803D' },
  { bg: '#FEF3C7', text: '#B45309' },
  { bg: '#E0E7FF', text: '#4338CA' },
  { bg: '#FCE7F3', text: '#BE185D' },
  { bg: '#CCFBF1', text: '#0F766E' },
  { bg: '#EDE9FE', text: '#6D28D9' },
  { bg: '#FFEDD5', text: '#C2410C' },
];

export function getInitials(name, fallback = 'U') {
  const cleaned = String(name || '').trim();
  if (!cleaned) return fallback;
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getPalette(seed) {
  const str = String(seed || 'PetLink');
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length];
}

export default function UserAvatar({ src, name, email, size = 44, style }) {
  const [imgFailed, setImgFailed] = useState(false);
  const validSrc = typeof src === 'string' && src.trim().length > 0 && !src.includes('/logo/logo');

  if (validSrc && !imgFailed) {
    return (
      <Image
        source={{ uri: src }}
        style={[
          { width: size, height: size, borderRadius: size / 2, backgroundColor: '#E2E8F0' },
          style,
        ]}
        onError={() => setImgFailed(true)}
      />
    );
  }

  const initials = getInitials(name || email, 'U');
  const palette = getPalette(name || email || 'User');

  return (
    <View
      style={[
        styles.fallback,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: palette.bg,
        },
        style,
      ]}
    >
      <Text style={[styles.initials, { color: palette.text, fontSize: Math.max(12, Math.round(size * 0.38)) }]}>
        {initials}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.06)',
  },
  initials: {
    fontWeight: '800',
    letterSpacing: 0.4,
  },
});
