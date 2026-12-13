// src/i18n/LanguageSwitcher.js
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useLanguage } from './LanguageContext';
import { useTheme } from '../theme/ThemeContext';

export default function LanguageSwitcher({ compact = false }) {
  const { language, setLanguage, languages } = useLanguage();
  const { theme } = useTheme();

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact, { backgroundColor: theme.surface, borderColor: theme.cardBorder }]}>
      {languages.map((item, index) => {
        const active = item.code === language;
        return (
          <React.Fragment key={item.code}>
            {index > 0 ? <Text style={[styles.separator, { color: theme.divider }]}>|</Text> : null}
            <TouchableOpacity
              onPress={() => setLanguage(item.code)}
              style={[styles.item, active && { backgroundColor: theme.tabActive }]}
              hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
            >
              <Text style={[styles.label, { color: theme.mutedText }, active && styles.labelActive]}>
                {item.label}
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
    backgroundColor: '#091e32',
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#38bdf8',
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  wrapCompact: { paddingHorizontal: 4, paddingVertical: 2 },
  item: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 },
  itemActive: { backgroundColor: '#0284c7' },
  label: { color: '#7dd3fc', fontSize: 11, fontWeight: '800' },
  labelActive: { color: '#ffffff' },
  separator: { color: '#0c4a6e', fontSize: 11, fontWeight: '700' },
});
