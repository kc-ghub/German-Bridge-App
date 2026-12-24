// src/features/FortyScores/components/BombCelebration.js
// Non-blocking center-table celebration badge when any player plays a 4-of-a-kind bomb.
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export default function BombCelebration({ vm, scale = 1 }) {
  const event = vm.bombEvent;
  const scaleAnim = useRef(new Animated.Value(0.5)).current;
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!event?.id) return undefined;

    scaleAnim.setValue(0.45);
    shakeAnim.setValue(0);
    opacityAnim.setValue(0);

    const anim = Animated.parallel([
      Animated.sequence([
        Animated.timing(scaleAnim, {
          toValue: 1.16,
          duration: 170,
          easing: Easing.out(Easing.back(1.6)),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: 120,
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
      Animated.sequence([
        Animated.timing(shakeAnim, { toValue: -7, duration: 50, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(shakeAnim, { toValue: 7, duration: 50, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(shakeAnim, { toValue: -5, duration: 45, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(shakeAnim, { toValue: 5, duration: 45, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(shakeAnim, { toValue: 0, duration: 40, useNativeDriver: USE_NATIVE_DRIVER }),
      ]),
      Animated.sequence([
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 120,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.delay(880),
        Animated.timing(opacityAnim, {
          toValue: 0,
          duration: 360,
          easing: Easing.in(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    ]);

    anim.start();
    return () => anim.stop();
  }, [event?.id, scaleAnim, shakeAnim, opacityAnim]);

  if (!event) return null;

  const s = (n) => Math.round(n * scale);
  const playerLabel = event.seat != null ? vm.playerName(event.seat) : '';

  return (
    <View style={styles.overlay} pointerEvents="none">
      <Animated.View
        style={[
          styles.badge,
          {
            opacity: opacityAnim,
            borderRadius: s(16),
            paddingHorizontal: s(18),
            paddingVertical: s(9),
            transform: [{ scale: scaleAnim }, { translateX: shakeAnim }],
          },
        ]}
      >
        <Text style={[styles.title, { fontSize: s(18) }]}>
          {vm.t('board.bombCelebration')}
        </Text>
        {playerLabel ? (
          <Text style={[styles.sub, { fontSize: s(11) }]}>
            {playerLabel} · {event.rank}×4
          </Text>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 45,
  },
  badge: {
    backgroundColor: 'rgba(153, 27, 27, 0.94)',
    borderWidth: 2,
    borderColor: '#FACC15',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 10,
  },
  title: {
    color: '#FEF08A',
    fontWeight: '900',
    letterSpacing: 1,
    textAlign: 'center',
  },
  sub: {
    color: '#FFFFFF',
    fontWeight: '800',
    marginTop: 2,
    textAlign: 'center',
  },
});
