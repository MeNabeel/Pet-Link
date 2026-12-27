import React, { useState, useEffect } from 'react';

const AVATAR_PALETTES = [
  { bg: '#DBEAFE', color: '#1D4ED8', border: '#BFDBFE' }, // PetLink Blue
  { bg: '#CCFBF1', color: '#0F766E', border: '#99F6E4' }, // Teal
  { bg: '#FEF3C7', color: '#B45309', border: '#FDE68A' }, // Warm Amber
  { bg: '#DCFCE7', color: '#15803D', border: '#BBF7D0' }, // Emerald
  { bg: '#E0E7FF', color: '#3730A3', border: '#C7D2FE' }, // Indigo
  { bg: '#FCE7F3', color: '#BE185D', border: '#FBCFE8' }, // Rose
  { bg: '#E2E8F0', color: '#334155', border: '#CBD5E1' }  // Slate
];

const getInitials = (name) => {
  const cleaned = String(name || '').trim();
  if (!cleaned) return 'U';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
};

const getPaletteForName = (name) => {
  const str = String(name || 'User');
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) % 997;
  }
  return AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length];
};

/**
 * Reusable UserAvatar: renders the user's photo when available, or cleanly falls back
 * to a deterministic colored initials badge (never falls back to the PetLink logo).
 */
export default function UserAvatar({
  src,
  name = '',
  alt,
  className = '',
  style = {},
  fontSize
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const normalizedSrc = typeof src === 'string' ? src.trim() : '';
  const hasRealPhoto = Boolean(
    normalizedSrc &&
    !imgFailed &&
    !normalizedSrc.endsWith('/logo/logo.jpeg') &&
    !normalizedSrc.endsWith('/logo/logo.png')
  );

  if (hasRealPhoto) {
    return (
      <img
        src={normalizedSrc}
        alt={alt || name || 'User'}
        className={className}
        style={style}
        onError={() => setImgFailed(true)}
      />
    );
  }

  const initials = getInitials(name);
  const palette = getPaletteForName(name);

  return (
    <span
      className={className}
      role="img"
      aria-label={alt || name || 'User avatar'}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: palette.bg,
        color: palette.color,
        borderColor: palette.border,
        fontWeight: 800,
        letterSpacing: '0.02em',
        userSelect: 'none',
        flexShrink: 0,
        lineHeight: 1,
        fontSize: fontSize || '12.5px',
        ...style
      }}
    >
      {initials}
    </span>
  );
}
