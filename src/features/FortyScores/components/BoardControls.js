// src/features/FortyScores/components/BoardControls.js
import React, { useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { BOARD_CONTROL_MAP } from '../boardControls';
import LanguageSwitcher from '../../../i18n/LanguageSwitcher';
import { FullscreenButton } from '../../shared/FullscreenControl';
import { useTheme } from '../../../theme/ThemeContext';

const resolveValue = (value, vm) => (typeof value === 'function' ? value(vm) : value);

export default function BoardControls({
  ids,
  vm,
  actions,
  tone = 'portrait',
  scale = 1,
}) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme, tone, scale), [theme, tone, scale]);

  return (ids || []).map((id) => {
    const control = BOARD_CONTROL_MAP[id];
    if (!control) return null;
    if (control.visible && !control.visible(vm)) return null;

    if (control.component === 'LanguageSwitcher') {
      return <LanguageSwitcher key={id} compact />;
    }
    if (control.component === 'FullscreenButton') {
      return <FullscreenButton key={id} compact />;
    }

    const icon = resolveValue(control.icon, vm);
    const labelKey = resolveValue(control.labelKey, vm);
    const label = labelKey ? vm.t(labelKey) : '';
    const isDisabled = Boolean(control.disabled?.(vm));
    const isActive = Boolean(control.active?.(vm));
    const isHighlight = Boolean(control.highlight);
    const isExit = id === 'exit';
    const isExitBottom = tone === 'portrait' && isExit;

    // Avoid duplicating an emoji if the translation string already starts with one (e.g. '💾 Save').
    const text = label
      ? (icon && !label.startsWith(icon) ? `${icon} ${label}` : label)
      : (icon || '');

    return (
      <TouchableOpacity
        key={id}
        style={[
          isExitBottom ? styles.exitPill : styles.button,
          isExit && tone === 'landscape' && styles.buttonExit,
          isActive && styles.buttonActive,
          isHighlight && tone === 'landscape' && styles.buttonHighlight,
          isDisabled && styles.disabled,
        ]}
        disabled={isDisabled}
        onPress={() => control.onPress?.(actions, vm)}
      >
        <Text
          style={[
            isExitBottom ? styles.exitPillText : styles.buttonText,
            isExit && tone === 'landscape' && styles.buttonExitText,
            isHighlight && tone === 'landscape' && styles.buttonHighlightText,
          ]}
        >
          {text}
        </Text>
      </TouchableOpacity>
    );
  });
}

const createStyles = (theme, tone, scale = 1) => {
  const isLandscape = tone === 'landscape';
  const s = (n) => Math.round(n * scale);
  return StyleSheet.create({
    button: {
      backgroundColor: isLandscape ? theme.landscapeHudBg : theme.hudButton,
      borderWidth: 1,
      borderColor: isLandscape ? theme.landscapeHudBorder : theme.hudButtonBorder,
      borderRadius: s(8),
      paddingHorizontal: s(isLandscape ? 6 : 9),
      paddingVertical: s(isLandscape ? 4 : 5),
    },
    buttonExit: {
      backgroundColor: '#7F1D1D',
      borderColor: '#EF4444',
    },
    buttonExitText: {
      color: '#FECACA',
    },
    buttonActive: {
      backgroundColor: isLandscape ? '#B45309' : theme.podPausedBg,
      borderColor: '#F59E0B',
    },
    buttonHighlight: {
      backgroundColor: theme.accent,
      borderColor: theme.accentStrong,
    },
    buttonText: {
      color: isLandscape ? theme.landscapeHudText : theme.hudButtonText,
      fontSize: Math.round((isLandscape ? 10.5 : 11) * scale),
      fontWeight: '700',
    },
    buttonHighlightText: {
      color: '#FFFFFF',
      fontWeight: '800',
    },
    exitPill: {
      borderWidth: 1,
      borderColor: theme.dangerBorder,
      backgroundColor: theme.dangerBg,
      borderRadius: 999,
      paddingVertical: s(7),
      paddingHorizontal: s(16),
    },
    exitPillText: {
      color: theme.dangerText,
      fontSize: s(11),
      fontWeight: '800',
    },
    disabled: {
      opacity: 0.45,
    },
  });
};
