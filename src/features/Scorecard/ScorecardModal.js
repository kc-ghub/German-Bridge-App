import React, { useMemo } from 'react';
import { StyleSheet, Text, View, Modal, ScrollView, TouchableOpacity } from 'react-native';
import { useTheme } from '../../theme/ThemeContext';

export default function ScorecardModal({ visible, onClose, gameState, players }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.scoreModalContent}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: theme.text }}>📜 Match Scorecard</Text>
            <TouchableOpacity onPress={onClose} style={{ padding: 6 }}>
              <Text style={{ color: theme.mutedText, fontSize: 20, fontWeight: '700' }}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={{ maxHeight: 380 }}>
            {(!gameState?.scoreHistory || gameState.scoreHistory.length === 0) ? (
              <Text style={[styles.textCenter, { color: theme.mutedText, fontStyle: 'italic', paddingVertical: 24 }]}>
                No completed rounds yet. Scores will be logged here after Round 1 concludes.
              </Text>
            ) : (
              <View>
                {/* Table Column Headers */}
                <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderColor: theme.surfaceBorder, paddingBottom: 6, marginBottom: 6 }}>
                  <Text style={{ flex: 1.1, color: theme.mutedText, fontSize: 11, fontWeight: '700' }}>Round</Text>
                  {[...(gameState?.players || [])]
                    .sort((a, b) => a.seat_number - b.seat_number)
                    .map(p => (
                      <Text key={p.user_id} style={[styles.textCenter, { flex: 1.4, color: theme.mutedText, fontSize: 11, fontWeight: '700' }]} numberOfLines={1}>
                        {p.nickname || 'Player'}
                      </Text>
                    ))}
                </View>

                {/* Cumulative Scores Row */}
                <View style={{ flexDirection: 'row', paddingBottom: 6, borderBottomWidth: 1, borderColor: theme.surfaceBorder, marginBottom: 6 }}>
                  <Text style={{ flex: 1.1, color: theme.text, fontSize: 11, fontWeight: '800' }}>TOTAL</Text>
                  {[...(gameState?.players || [])]
                    .sort((a, b) => a.seat_number - b.seat_number)
                    .map(p => (
                    <Text key={p.user_id} style={[styles.textCenter, { flex: 1.4, color: theme.accent, fontSize: 12, fontWeight: '800' }]}>
                        {gameState.cumulativeScores?.[p.user_id] || 0}
                    </Text>
                  ))}
                </View>

                {/* Round Rows */}
                {gameState.scoreHistory.map(record => (
                  <View key={record.roundNumber} style={{ flexDirection: 'row', paddingVertical: 5, borderBottomWidth: 1, borderColor: theme.divider, alignItems: 'center' }}>
                    <Text style={{ flex: 1.1, color: theme.text, fontSize: 11, fontWeight: '600' }}>
                      {record.roundNumber}
                    </Text>
                    {[...(gameState?.players || [])]
                      .sort((a, b) => a.seat_number - b.seat_number)
                      .map(p => {
                        const bid = record.bids?.[p.user_id] ?? 0;
                        const won = record.tricksWon?.[p.user_id] ?? 0;
                        const pts = record.roundScores?.[p.user_id] ?? 0;
                        const total = record.cumulativeScores?.[p.user_id] ?? 0;
                        const isSuccess = bid === won;

                        return (
                          <View key={p.user_id} style={{ flex: 1.4, alignItems: 'center' }}>
                            <Text style={{ fontSize: 10, color: theme.subtleText }}>
                              {bid}/{won} <Text style={{ color: isSuccess ? theme.hostBtn : theme.dangerText, fontWeight: '700' }}>{pts >= 0 ? `+${pts}` : pts}</Text>
                            </Text>
                            <Text style={{ fontSize: 11, color: theme.accent, fontWeight: '800' }}>
                              {total}
                            </Text>
                          </View>
                        );
                      })}
                  </View>
                ))}
              </View>
            )}
          </ScrollView>

          <TouchableOpacity 
            style={[styles.button, { marginTop: 14, backgroundColor: theme.secondaryBtn, borderWidth: 1.5, borderColor: theme.secondaryBorder, paddingVertical: 10 }]} 
            onPress={onClose}
          >
            <Text style={[styles.btnText, { color: theme.secondaryText }]}>Close Scorecard</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const createStyles = (theme) => StyleSheet.create({
  modalOverlay: { 
    flex: 1, 
    backgroundColor: theme.overlay, 
    justifyContent: 'center', 
    alignItems: 'center', 
    padding: 16 
  },
  scoreModalContent: { 
    backgroundColor: theme.card, 
    borderRadius: 18, 
    padding: 16, 
    width: '100%', 
    maxWidth: 580, 
    borderWidth: 2, 
    borderColor: theme.cardBorder 
  },
  textCenter: { 
    textAlign: 'center' 
  },
  button: {
    borderRadius: 8,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center'
  },
  btnText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 14
  }
});