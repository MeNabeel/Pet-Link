import React, { useState } from 'react';
import { StyleSheet, View, Text, Image } from 'react-native';
import { useUITheme } from './ui';

const LIGHT_AVATAR_PALETTES = [
  { bg: '#DBEAFE', text: '#1D4ED8' },
  { bg: '#DCFCE7', text: '#15803D' },
  { bg: '#FEF3C7', text: '#B45309' },
  { bg: '#E0E7FF', text: '#4338CA' },
  { bg: '#FCE7F3', text: '#BE185D' },
  { bg: '#CCFBF1', text: '#0F766E' },
  { bg: '#EDE9FE', text: '#6D28D9' },
  { bg: '#FFEDD5', text: '#C2410C' },
];

const DARK_AVATAR_PALETTES = [
  { bg: 'rgba(59, 130, 246, 0.22)', text: '#93C5FD' },
  { bg: 'rgba(34, 197, 94, 0.2)', text: '#86EFAC' },
  { bg: 'rgba(245, 158, 11, 0.22)', text: '#FCD34D' },
  { bg: 'rgba(99, 102, 241, 0.24)', text: '#C7D2FE' },
  { bg: 'rgba(236, 72, 153, 0.22)', text: '#F9A8D4' },
  { bg: 'rgba(20, 184, 166, 0.22)', text: '#5EEAD4' },
  { bg: 'rgba(139, 92, 246, 0.24)', text: '#DDD6FE' },
  { bg: 'rgba(249, 115, 22, 0.22)', text: '#FDBA74' },
];

export function getInitials(name, fallback = 'U') {
  const cleaned = String(name || '').trim();
  if (!cleaned) return fallback;
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getPalette(seed, isDark) {
  const str = String(seed || 'PetLink');
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  const list = isDark ? DARK_AVATAR_PALETTES : LIGHT_AVATAR_PALETTES;
  return list[Math.abs(hash) % list.length];
}

export default function UserAvatar({ src, name, email, size = 44, style }) {
  const { tokens, isDark } = useUITheme();
  const [imgFailed, setImgFailed] = useState(false);
  const validSrc = typeof src === 'string' && src.trim().length > 0 && !src.includes('/logo/logo');

  if (validSrc && !imgFailed) {
    return (
      <Image
        source={{ uri: src }}
        style={[
          { width: size, height: size, borderRadius: size / 2, backgroundColor: tokens.surfaceSubtle },
          style,
        ]}
        onError={() => setImgFailed(true)}
      />
    );
  }

  const initials = getInitials(name || email, 'U');
  const palette = getPalette(name || email || 'User', isDark);

  return (
    <View
      style={[
        styles.fallback,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: palette.bg,
          borderColor: tokens.border,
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
