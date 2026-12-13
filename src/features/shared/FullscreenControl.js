// src/features/shared/FullscreenControl.js
import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  isCurrentlyFullscreen,
  isFullscreenSupported,
  isIOSDevice,
  isStandalonePWA,
  subscribeFullscreenChange,
  toggleFullscreen,
} from '../../utils/fullscreen';
import { useLanguage } from '../../i18n/LanguageContext';
import { useTheme } from '../../theme/ThemeContext';

const IOS_TIP_STORAGE_KEY = 'ios_pwa_tip_dismissed';

export function FullscreenButton({ compact = false }) {
  const { t } = useLanguage();
  const { theme } = useTheme();
  const [isFullscreen, setIsFullscreen] = useState(() => isCurrentlyFullscreen());

  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    return subscribeFullscreenChange((active) => setIsFullscreen(active));
  }, []);

  if (Platform.OS !== 'web') return null;
  if (isStandalonePWA() || !isFullscreenSupported()) return null;

  return (
    <TouchableOpacity
      onPress={toggleFullscreen}
      accessibilityLabel={t(isFullscreen ? 'fullscreen.exit' : 'fullscreen.enter')}
      style={[
        styles.btn,
        compact && styles.btnCompact,
        { backgroundColor: theme.hudButton, borderColor: theme.hudButtonBorder },
      ]}
      hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
    >
      <Text style={[styles.btnText, { color: theme.hudButtonText }]}>
        {isFullscreen ? '🗗' : '⛶'}
      </Text>
    </TouchableOpacity>
  );
}

export function IOSInstallTipBanner() {
  const { t } = useLanguage();
  const { theme } = useTheme();
  const [visible, setVisible] = useState(() => {
    if (Platform.OS !== 'web') return false;
    if (!isIOSDevice() || isStandalonePWA()) return false;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(IOS_TIP_STORAGE_KEY) !== '1';
      }
    } catch {
      // Ignore storage errors
    }
    return true;
  });

  if (!visible) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(IOS_TIP_STORAGE_KEY, '1');
      }
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <View style={[styles.tipWrap, { backgroundColor: theme.infoBg, borderColor: theme.infoBorder }]}>
      <Text style={[styles.tipText, { color: theme.infoText }]}>{t('fullscreen.iosTip')}</Text>
      <TouchableOpacity onPress={dismiss} style={styles.tipDismiss} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
        <Text style={[styles.tipDismissText, { color: theme.infoText }]}>✕</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  btn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnCompact: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 999,
  },
  btnText: { fontSize: 13, fontWeight: '800' },
  tipWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 12,
    marginBottom: 10,
    width: '100%',
    maxWidth: 420,
  },
  tipText: { flex: 1, fontSize: 11.5, fontWeight: '600', lineHeight: 16 },
  tipDismiss: { paddingHorizontal: 4, paddingVertical: 2 },
  tipDismissText: { fontSize: 13, fontWeight: '800' },
});
