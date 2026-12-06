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
    flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center',
    alignItems: 'center', padding: 20,
  },
  card: {
    backgroundColor: '#1e293b', borderRadius: 14, padding: 18, width: '100%',
    maxWidth: 420, borderWidth: 1, borderColor: '#374151',
  },
  title: { color: '#ffffff', fontSize: 17, fontWeight: '800', marginBottom: 10, textAlign: 'center' },
  scroll: { maxHeight: 360 },
  section: { flexDirection: 'row', gap: 8, marginBottom: 12, alignItems: 'flex-start' },
  sectionIcon: { fontSize: 16 },
  sectionText: { flex: 1, color: '#cbd5e1', fontSize: 12, lineHeight: 18 },
  close: {
    backgroundColor: '#334155', borderRadius: 8, paddingVertical: 10,
    alignItems: 'center', marginTop: 8,
  },
  closeText: { color: '#ffffff', fontSize: 13, fontWeight: '800' },
});
