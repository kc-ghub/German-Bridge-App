import React, { useMemo } from 'react';
import {
  Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { useLanguage } from '../../i18n/LanguageContext';
import { useTheme } from '../../theme/ThemeContext';

const SECTIONS = [
  ['guide.host', '🎯'],
  ['guide.join', '🔑'],
  ['guide.teams', '👥'],
  ['guide.save', '💾'],
  ['guide.rulesHint', '📖'],
];

export default function GameGuideModal({ visible, onClose }) {
  const { t } = useLanguage();
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{t('guide.title')}</Text>
          <ScrollView style={styles.scroll}>
            {SECTIONS.map(([key, icon]) => (
              <View key={key} style={styles.section}>
                <Text style={styles.sectionIcon}>{icon}</Text>
                <Text style={styles.sectionText}>{t(key)}</Text>
              </View>
            ))}
          </ScrollView>
          <TouchableOpacity style={styles.close} onPress={onClose}>
            <Text style={styles.closeText}>{t('app.close')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme) => StyleSheet.create({
  overlay: {
    flex: 1, backgroundColor: theme.overlay, justifyContent: 'center',
    alignItems: 'center', padding: 20,
  },
  card: {
    backgroundColor: theme.card, borderRadius: 18, padding: 18, width: '100%',
    maxWidth: 420, borderWidth: 2, borderColor: theme.cardBorder,
  },
  title: { color: theme.text, fontSize: 17, fontWeight: '800', marginBottom: 10, textAlign: 'center' },
  scroll: { maxHeight: 360 },
  section: { flexDirection: 'row', gap: 8, marginBottom: 12, alignItems: 'flex-start' },
  sectionIcon: { fontSize: 16 },
  sectionText: { flex: 1, color: theme.subtleText, fontSize: 12, lineHeight: 18 },
  close: {
    backgroundColor: theme.secondaryBtn, borderWidth: 1.5, borderColor: theme.secondaryBorder, borderRadius: 10, paddingVertical: 10,
    alignItems: 'center', marginTop: 8,
  },
  closeText: { color: theme.secondaryText, fontSize: 13, fontWeight: '800' },
});
