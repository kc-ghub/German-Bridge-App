// src/theme/ThemeSwitcher.js
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTheme, THEME_DEFINITIONS } from './ThemeContext';
import { useLanguage } from '../i18n/LanguageContext';

export default function ThemeSwitcher({ compact = false }) {
  const { themeKey, theme, setThemeKey, themes } = useTheme();
  const { t } = useLanguage();

  return (
    <View style={[
      styles.wrap,
      compact && styles.wrapCompact,
      { backgroundColor: theme.surface, borderColor: theme.cardBorder },
    ]}>
      {themes.map((key, index) => {
        const active = key === themeKey;
        const def = THEME_DEFINITIONS[key];
        return (
          <React.Fragment key={key}>
            {index > 0 ? <Text style={[styles.separator, { color: theme.divider }]}>|</Text> : null}
            <TouchableOpacity
              onPress={() => setThemeKey(key)}
              style={[styles.item, active && { backgroundColor: theme.tabActive }]}
              hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
            >
              <Text style={[
                styles.label,
                { color: theme.mutedText },
                active && styles.labelActive,
              ]}>
                {compact ? def.icon : `${def.icon} ${t(`theme.${key}`)}`}
              </Text>
            </TouchableOpacity>
          </React.Fragment>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1.5,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  wrapCompact: { paddingHorizontal: 4, paddingVertical: 2 },
  item: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 },
  label: { fontSize: 11, fontWeight: '800' },
  labelActive: { color: '#ffffff' },
  separator: { fontSize: 11, fontWeight: '700' },
});
