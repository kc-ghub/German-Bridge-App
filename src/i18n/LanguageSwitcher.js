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
    backgroundColor: '#ffffff',
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#38bdf8',
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  wrapCompact: { paddingHorizontal: 4, paddingVertical: 2 },
  item: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 },
  itemActive: { backgroundColor: '#0284c7' },
  label: { color: '#0369a1', fontSize: 11, fontWeight: '800' },
  labelActive: { color: '#ffffff' },
  separator: { color: '#bae6fd', fontSize: 11, fontWeight: '700' },
});
