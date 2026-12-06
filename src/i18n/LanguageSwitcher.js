// src/i18n/LanguageSwitcher.js
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useLanguage } from './LanguageContext';

export default function LanguageSwitcher({ compact = false }) {
  const { language, setLanguage, languages } = useLanguage();

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact]}>
      {languages.map((item, index) => {
        const active = item.code === language;
        return (
          <React.Fragment key={item.code}>
            {index > 0 ? <Text style={styles.separator}>|</Text> : null}
            <TouchableOpacity
              onPress={() => setLanguage(item.code)}
              style={[styles.item, active && styles.itemActive]}
              hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
            >
              <Text style={[styles.label, active && styles.labelActive]}>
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
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  wrapCompact: { paddingHorizontal: 4, paddingVertical: 2 },
  item: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 },
  itemActive: { backgroundColor: '#1d4ed8' },
  label: { color: '#94a3b8', fontSize: 11, fontWeight: '800' },
  labelActive: { color: '#ffffff' },
  separator: { color: '#475569', fontSize: 11, fontWeight: '700' },
});
