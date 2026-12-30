import React, { createContext, useContext, useState, useMemo, useEffect, useCallback } from 'react';
import { useColorScheme } from 'react-native';
import { loadThemeMode, saveThemeMode } from '../../utils/storage';

export const LIGHT_TOKENS = {
  bg: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceSubtle: '#F1F5F9',
  surfaceMuted: '#EFF6FF',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  text: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#64748B',
  primary: '#0066CC',
  primaryDark: '#004B99',
  primarySoft: '#EFF6FF',
  primaryBorder: '#BFDBFE',
  heroBg: '#0056B3',
  heroAccent: '#0A2540',
  success: '#16A34A',
  successSoft: '#DCFCE7',
  successBorder: '#86EFAC',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
  warningBorder: '#FCD34D',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  dangerBorder: '#FCA5A5',
  purple: '#7C3AED',
  purpleSoft: '#F3E8FF',
  white: '#FFFFFF',
  shadow: '#0F172A',
  overlay: 'rgba(15, 23, 42, 0.55)',
};

export const DARK_TOKENS = {
  bg: '#0B1220',
  surface: '#111A2E',
  surfaceSubtle: '#18243D',
  surfaceMuted: '#17284A',
  border: '#24324E',
  borderStrong: '#33466B',
  text: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  primary: '#3B82F6',
  primaryDark: '#2563EB',
  primarySoft: 'rgba(59, 130, 246, 0.16)',
  primaryBorder: 'rgba(96, 165, 250, 0.35)',
  heroBg: '#0F2A57',
  heroAccent: '#091936',
  success: '#4ADE80',
  successSoft: 'rgba(34, 197, 94, 0.16)',
  successBorder: 'rgba(74, 222, 128, 0.32)',
  warning: '#FBBF24',
  warningSoft: 'rgba(245, 158, 11, 0.16)',
  warningBorder: 'rgba(251, 191, 36, 0.32)',
  danger: '#F87171',
  dangerSoft: 'rgba(239, 68, 68, 0.16)',
  dangerBorder: 'rgba(248, 113, 113, 0.32)',
  purple: '#A78BFA',
  purpleSoft: 'rgba(139, 92, 246, 0.18)',
  white: '#FFFFFF',
  shadow: '#000000',
  overlay: 'rgba(2, 6, 23, 0.72)',
};

const UIThemeContext = createContext({
  colorMode: 'light',
  isDark: false,
  themeReady: false,
  tokens: LIGHT_TOKENS,
  toggleColorMode: () => {},
  setColorMode: () => {},
});

export function UIThemeProvider({ children, initialMode }) {
  const systemScheme = useColorScheme();
  const [colorMode, setColorModeState] = useState(
    initialMode || (systemScheme === 'dark' ? 'dark' : 'light')
  );
  const [themeReady, setThemeReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    loadThemeMode()
      .then((saved) => {
        if (mounted && saved) {
          setColorModeState(saved);
        }
      })
      .finally(() => {
        if (mounted) setThemeReady(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const setColorMode = useCallback((nextMode) => {
    if (nextMode !== 'light' && nextMode !== 'dark') return;
    setColorModeState(nextMode);
    saveThemeMode(nextMode);
  }, []);

  const toggleColorMode = useCallback(() => {
    setColorModeState((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      saveThemeMode(next);
      return next;
    });
  }, []);

  const value = useMemo(() => {
    const isDark = colorMode === 'dark';
    return {
      colorMode,
      isDark,
      themeReady,
      tokens: isDark ? DARK_TOKENS : LIGHT_TOKENS,
      setColorMode,
      toggleColorMode,
    };
  }, [colorMode, themeReady, setColorMode, toggleColorMode]);

  return <UIThemeContext.Provider value={value}>{children}</UIThemeContext.Provider>;
}

export function useUITheme() {
  return useContext(UIThemeContext);
}
