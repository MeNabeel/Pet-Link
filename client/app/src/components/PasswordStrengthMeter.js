import React from 'react';
import { StyleSheet, View, Text } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { evaluatePasswordStrength } from '../utils/passwordPolicy';

export default function PasswordStrengthMeter({ password = '' }) {
  const { checks, level, label, color } = evaluatePasswordStrength(password);

  const rules = [
    { key: 'minLength', label: '8+ chars', ok: checks.minLength },
    { key: 'hasUpper', label: 'A-Z', ok: checks.hasUpper },
    { key: 'hasLower', label: 'a-z', ok: checks.hasLower },
    { key: 'hasNumber', label: '0-9', ok: checks.hasNumber },
    { key: 'hasSpecial', label: '!@#', ok: checks.hasSpecial },
  ];

  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <View style={styles.bars}>
          {[1, 2, 3, 4].map((seg) => (
            <View
              key={seg}
              style={[
                styles.barSeg,
                level >= seg && { backgroundColor: color },
              ]}
            />
          ))}
        </View>
        <Text style={[styles.label, { color }]}>{label}</Text>
      </View>

      <View style={styles.pillsRow}>
        {rules.map((r) => (
          <View key={r.key} style={[styles.pill, r.ok && styles.pillMet]}>
            {r.ok && <Feather name="check" size={10} color="#15803D" />}
            <Text style={[styles.pillText, r.ok && styles.pillTextMet]}>{r.label}</Text>
          </View>
        ))}
        {password.length > 0 && !checks.noSpaces && (
          <View style={[styles.pill, styles.pillErr]}>
            <Text style={[styles.pillText, styles.pillTextErr]}>No spaces</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 8,
    gap: 6,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bars: {
    flex: 1,
    flexDirection: 'row',
    gap: 4,
  },
  barSeg: {
    flex: 1,
    height: 4,
    borderRadius: 99,
    backgroundColor: '#E2E8F0',
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    minWidth: 74,
    textAlign: 'right',
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  pillMet: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
  },
  pillErr: {
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
  },
  pillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
  },
  pillTextMet: {
    color: '#15803D',
  },
  pillTextErr: {
    color: '#DC2626',
  },
});
