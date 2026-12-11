import React from 'react';
import {
  Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { useLanguage } from '../../i18n/LanguageContext';

const SECTIONS = [
  ['guide.host', '🎯'],
  ['guide.join', '🔑'],
  ['guide.teams', '👥'],
  ['guide.save', '💾'],
  ['guide.rulesHint', '📖'],
];

export default function GameGuideModal({ visible, onClose }) {
  const { t } = useLanguage();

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

const styles = StyleSheet.create({
  overlay: {
    flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center',
    alignItems: 'center', padding: 20,
  },
  card: {
    backgroundColor: '#ffffff', borderRadius: 18, padding: 18, width: '100%',
    maxWidth: 420, borderWidth: 2, borderColor: '#38bdf8',
  },
  title: { color: '#0f172a', fontSize: 17, fontWeight: '800', marginBottom: 10, textAlign: 'center' },
  scroll: { maxHeight: 360 },
  section: { flexDirection: 'row', gap: 8, marginBottom: 12, alignItems: 'flex-start' },
  sectionIcon: { fontSize: 16 },
  sectionText: { flex: 1, color: '#334155', fontSize: 12, lineHeight: 18 },
  close: {
    backgroundColor: '#f0f9ff', borderWidth: 1.5, borderColor: '#0284c7', borderRadius: 10, paddingVertical: 10,
    alignItems: 'center', marginTop: 8,
  },
  closeText: { color: '#0369a1', fontSize: 13, fontWeight: '800' },
});
