// src/theme/ThemeContext.js
import React, {
  createContext, useCallback, useContext, useMemo, useState,
} from 'react';
import { Platform } from 'react-native';

export const DEFAULT_THEME = 'sunshine';
export const THEME_STORAGE_KEY = 'app_color_theme';

export const THEME_DEFINITIONS = {
  classic: {
    key: 'classic',
    icon: '🌙',
    backdrop: '#111827',
    card: '#1e293b',
    cardBorder: '#374151',
    surface: '#0f172a',
    surfaceBorder: '#334155',
    hudButton: '#1e293b',
    hudButtonBorder: '#334155',
    hudButtonText: '#e2e8f0',
    inputBg: '#0f172a',
    inputBorder: '#334155',
    inputText: '#ffffff',
    placeholder: '#6b7280',
    text: '#ffffff',
    mutedText: '#9ca3af',
    subtleText: '#cbd5e1',
    accent: '#60a5fa',
    accentStrong: '#38bdf8',
    primaryBtn: '#2563eb',
    primaryBorder: '#60a5fa',
    hostBtn: '#10b981',
    hostBorder: '#34d399',
    secondaryBtn: '#0f172a',
    secondaryBorder: '#334155',
    secondaryText: '#60a5fa',
    heroBg: '#0f172a',
    heroBorder: '#334155',
    heroTitle: '#ffffff',
    heroSub: '#cbd5e1',
    heroLink: '#60a5fa',
    tabTrack: '#111827',
    tabTrackBorder: '#1f2937',
    tabActive: '#2563eb',
    tabInactiveText: '#94a3b8',
    chipBg: '#0f172a',
    chipBorder: '#4b5563',
    chipActiveBg: '#2563eb',
    chipActiveBorder: '#60a5fa',
    chipText: '#ffffff',
    railBg: '#451a03',
    railBorder: '#78350f',
    feltBg: '#0b4d34',
    feltBorder: '#10b981',
    centerBg: 'rgba(15, 23, 42, 0.55)',
    podActiveBg: '#132238',
    podActiveBorder: '#38bdf8',
    podPausedBg: '#3b2a12',
    podPausedBorder: '#f59e0b',
    dangerBg: '#7f1d1d',
    dangerBorder: '#ef4444',
    dangerText: '#fecaca',
    successBg: '#052e16',
    successBorder: '#10b981',
    successText: '#a7f3d0',
    infoBg: '#1e3a8a',
    infoBorder: '#60a5fa',
    infoText: '#93c5fd',
    warnText: '#fbbf24',
    warnPillText: '#fde68a',
    overlay: 'rgba(0, 0, 0, 0.72)',
    divider: '#334155',
    landscapeRailBg: '#3B2110',
    landscapeRailBorder: '#6D462B',
    landscapeFeltBg: '#0B4D34',
    landscapeFeltBorder: '#10B981',
    landscapeHudBg: 'rgba(15, 23, 42, 0.72)',
    landscapeHudBorder: 'rgba(148, 163, 184, 0.35)',
    landscapeHudText: '#F8FAFC',
    landscapePodBg: 'rgba(15, 23, 42, 0.75)',
  },
  twilight: {
    key: 'twilight',
    icon: '🌤️',
    backdrop: '#0c4a6e',
    card: '#0f2942',
    cardBorder: '#38bdf8',
    surface: '#091e32',
    surfaceBorder: '#0284c7',
    hudButton: '#0c2d48',
    hudButtonBorder: '#38bdf8',
    hudButtonText: '#bae6fd',
    inputBg: '#091e32',
    inputBorder: '#0284c7',
    inputText: '#f0f9ff',
    placeholder: '#64748b',
    text: '#f0f9ff',
    mutedText: '#7dd3fc',
    subtleText: '#bae6fd',
    accent: '#38bdf8',
    accentStrong: '#7dd3fc',
    primaryBtn: '#f97316',
    primaryBorder: '#ea580c',
    hostBtn: '#16a34a',
    hostBorder: '#22c55e',
    secondaryBtn: '#091e32',
    secondaryBorder: '#38bdf8',
    secondaryText: '#7dd3fc',
    heroBg: '#29170b',
    heroBorder: '#fb923c',
    heroTitle: '#ffffff',
    heroSub: '#fed7aa',
    heroLink: '#fb923c',
    tabTrack: '#091e32',
    tabTrackBorder: '#0284c7',
    tabActive: '#0284c7',
    tabInactiveText: '#7dd3fc',
    chipBg: '#091e32',
    chipBorder: '#0284c7',
    chipActiveBg: '#f97316',
    chipActiveBorder: '#ea580c',
    chipText: '#f0f9ff',
    railBg: '#d97706',
    railBorder: '#f59e0b',
    feltBg: '#14532d',
    feltBorder: '#22c55e',
    centerBg: 'rgba(9, 30, 50, 0.68)',
    podActiveBg: '#431407',
    podActiveBorder: '#fb923c',
    podPausedBg: '#422006',
    podPausedBorder: '#f59e0b',
    dangerBg: '#450a0a',
    dangerBorder: '#ef4444',
    dangerText: '#fecaca',
    successBg: '#052e16',
    successBorder: '#22c55e',
    successText: '#bbf7d0',
    infoBg: '#091e32',
    infoBorder: '#38bdf8',
    infoText: '#bae6fd',
    warnText: '#fbbf24',
    warnPillText: '#fde68a',
    overlay: 'rgba(7, 25, 46, 0.72)',
    divider: '#0c4a6e',
    landscapeRailBg: '#422412',
    landscapeRailBorder: '#D97706',
    landscapeFeltBg: '#0F4C2E',
    landscapeFeltBorder: '#22C55E',
    landscapeHudBg: 'rgba(9, 30, 50, 0.72)',
    landscapeHudBorder: 'rgba(56, 189, 248, 0.45)',
    landscapeHudText: '#F0F9FF',
    landscapePodBg: 'rgba(9, 30, 50, 0.78)',
  },
  sunshine: {
    key: 'sunshine',
    icon: '☀️',
    backdrop: '#bae6fd',
    card: '#ffffff',
    cardBorder: '#38bdf8',
    surface: '#f0f9ff',
    surfaceBorder: '#bae6fd',
    hudButton: '#ffffff',
    hudButtonBorder: '#7dd3fc',
    hudButtonText: '#0369a1',
    inputBg: '#f0f9ff',
    inputBorder: '#bae6fd',
    inputText: '#0f172a',
    placeholder: '#94a3b8',
    text: '#0f172a',
    mutedText: '#0369a1',
    subtleText: '#334155',
    accent: '#0284c7',
    accentStrong: '#0284c7',
    primaryBtn: '#f97316',
    primaryBorder: '#c2410c',
    hostBtn: '#22c55e',
    hostBorder: '#15803d',
    secondaryBtn: '#f0f9ff',
    secondaryBorder: '#0284c7',
    secondaryText: '#0369a1',
    heroBg: '#fff7ed',
    heroBorder: '#fb923c',
    heroTitle: '#0f172a',
    heroSub: '#334155',
    heroLink: '#c2410c',
    tabTrack: '#e0f2fe',
    tabTrackBorder: '#bae6fd',
    tabActive: '#0284c7',
    tabInactiveText: '#0369a1',
    chipBg: '#f0f9ff',
    chipBorder: '#bae6fd',
    chipActiveBg: '#fef08a',
    chipActiveBorder: '#f59e0b',
    chipText: '#0f172a',
    railBg: '#fbbf24',
    railBorder: '#f59e0b',
    feltBg: '#dcfce7',
    feltBorder: '#22c55e',
    centerBg: 'rgba(255, 255, 255, 0.88)',
    podActiveBg: '#fff7ed',
    podActiveBorder: '#f97316',
    podPausedBg: '#fef3c7',
    podPausedBorder: '#f59e0b',
    dangerBg: '#fef2f2',
    dangerBorder: '#fca5a5',
    dangerText: '#b91c1c',
    successBg: '#f0fdf4',
    successBorder: '#86efac',
    successText: '#15803d',
    infoBg: '#f0f9ff',
    infoBorder: '#7dd3fc',
    infoText: '#0369a1',
    warnText: '#d97706',
    warnPillText: '#b45309',
    overlay: 'rgba(15, 23, 42, 0.55)',
    divider: '#e0f2fe',
    landscapeRailBg: '#4A2E1B',
    landscapeRailBorder: '#6D462B',
    landscapeFeltBg: '#14532D',
    landscapeFeltBorder: '#227543',
    landscapeHudBg: 'rgba(15, 23, 42, 0.58)',
    landscapeHudBorder: 'rgba(255, 255, 255, 0.24)',
    landscapeHudText: '#F8FAFC',
    landscapePodBg: 'rgba(15, 23, 42, 0.65)',
  },
};

export const THEME_KEYS = Object.keys(THEME_DEFINITIONS);

const ThemeContext = createContext(null);

export function isSupportedTheme(key) {
  return Boolean(THEME_DEFINITIONS[key]);
}

export function readStoredTheme() {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_THEME;
  }
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isSupportedTheme(stored) ? stored : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function persistTheme(key) {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, key);
  } catch {
    // Ignore storage quota/private mode errors
  }
}

export function ThemeProvider({ children }) {
  const [themeKey, setThemeKeyState] = useState(readStoredTheme);

  const setThemeKey = useCallback((key) => {
    if (!isSupportedTheme(key)) return;
    setThemeKeyState(key);
    persistTheme(key);
  }, []);

  const value = useMemo(() => ({
    themeKey,
    theme: THEME_DEFINITIONS[themeKey] || THEME_DEFINITIONS[DEFAULT_THEME],
    setThemeKey,
    themes: THEME_KEYS,
  }), [themeKey, setThemeKey]);

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used inside <ThemeProvider>');
  return context;
}
