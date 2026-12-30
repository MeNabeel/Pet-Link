import React from 'react';
import { StyleSheet, View, Text } from 'react-native';
import { evaluatePasswordStrength } from '../utils/passwordPolicy';
import { useUITheme } from './ui';

/**
 * Clean minimal password strength indicator:
 * - Hidden completely when password is empty
 * - Displays colored capsule bars + Bad / Good / Strong label as the user types
 */
export default function PasswordStrengthMeter({ password = '' }) {
  const { tokens } = useUITheme();
  if (!password || password.length === 0) {
    return null;
  }

  const { level } = evaluatePasswordStrength(password);

  // Map 1..4 into crisp 3-tier labels: Bad / Good / Strong
  let displayLabel = 'Bad';
  let displayColor = tokens.danger;
  let filledCapsules = 1;

  if (level >= 4) {
    displayLabel = 'Strong';
    displayColor = tokens.success;
    filledCapsules = 3;
  } else if (level >= 2) {
    displayLabel = 'Good';
    displayColor = level === 3 ? tokens.primary : tokens.warning;
    filledCapsules = 2;
  } else {
    displayLabel = 'Bad';
    displayColor = tokens.danger;
    filledCapsules = 1;
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.bars}>
        {[1, 2, 3].map((seg) => (
          <View
            key={seg}
            style={[
              styles.capsuleBar,
              { backgroundColor: filledCapsules >= seg ? displayColor : tokens.borderStrong },
            ]}
          />
        ))}
      </View>
      <Text style={[styles.label, { color: displayColor }]}>{displayLabel}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bars: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  capsuleBar: {
    flex: 1,
    height: 6,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
  },
  label: {
    fontSize: 12,
    fontWeight: '800',
    minWidth: 46,
    textAlign: 'right',
  },
});
