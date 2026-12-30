import React, { useState, useMemo } from 'react';
import {
  StyleSheet,
  View,
  TouchableOpacity,
  Modal,
  ScrollView,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  Box,
  VStack,
  HStack,
  Heading,
  UIText,
  Card,
  UIButton,
  useUITheme,
} from './ui';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function formatIsoDate(dateObj) {
  if (!dateObj || Number.isNaN(dateObj.getTime())) return '';
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(str) {
  if (!str || typeof str !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str.trim());
  if (!m) return null;
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * Reusable Visual Calendar Date Picker Modal
 * - Replaces manual YYYY-MM-DD text entry in ShelterDetails & PetForm
 * - Supports day, month, year navigation + optional quick presets
 * - Enforces minDate & maxDate boundaries
 * - Outputs YYYY-MM-DD string expected by existing PetLink backend
 * - Full Light & Dark Mode support, zero emojis
 */
export default function DatePickerField({
  label,
  value,
  onChange,
  placeholder = 'Select date',
  minDate = null,
  maxDate = null,
  presets = [],
  disabled = false,
  style,
}) {
  const { tokens } = useUITheme();
  const [open, setOpen] = useState(false);

  const parsedValue = useMemo(() => parseIsoDate(value), [value]);
  const minDay = useMemo(() => {
    if (!minDate) return null;
    const d = typeof minDate === 'string' ? parseIsoDate(minDate) : minDate;
    return d ? startOfDay(d) : null;
  }, [minDate]);
  const maxDay = useMemo(() => {
    if (!maxDate) return null;
    const d = typeof maxDate === 'string' ? parseIsoDate(maxDate) : maxDate;
    return d ? startOfDay(d) : null;
  }, [maxDate]);

  const initialCursor = parsedValue || minDay || new Date();
  const [viewYear, setViewYear] = useState(initialCursor.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialCursor.getMonth());
  const [yearPickerMode, setYearPickerMode] = useState(false);

  const openPicker = () => {
    if (disabled) return;
    const base = parsedValue || minDay || new Date();
    setViewYear(base.getFullYear());
    setViewMonth(base.getMonth());
    setYearPickerMode(false);
    setOpen(true);
  };

  const isDisabledDay = (dateObj) => {
    const day = startOfDay(dateObj).getTime();
    if (minDay && day < minDay.getTime()) return true;
    if (maxDay && day > maxDay.getTime()) return true;
    return false;
  };

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push(new Date(viewYear, viewMonth, day));
    }
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }
    return cells;
  }, [viewYear, viewMonth]);

  const yearOptions = useMemo(() => {
    const minY = minDay ? minDay.getFullYear() : new Date().getFullYear() - 20;
    const maxY = maxDay ? maxDay.getFullYear() : new Date().getFullYear() + 10;
    const arr = [];
    for (let y = maxY; y >= minY; y -= 1) {
      arr.push(y);
    }
    return arr;
  }, [minDay, maxDay]);

  const shiftMonth = (delta) => {
    let nextM = viewMonth + delta;
    let nextY = viewYear;
    if (nextM < 0) {
      nextM = 11;
      nextY -= 1;
    } else if (nextM > 11) {
      nextM = 0;
      nextY += 1;
    }
    setViewMonth(nextM);
    setViewYear(nextY);
  };

  const selectDate = (d) => {
    if (!d || isDisabledDay(d)) return;
    if (onChange) onChange(formatIsoDate(d));
    setOpen(false);
  };

  const displayLabel = parsedValue
    ? parsedValue.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
    : placeholder;

  return (
    <View style={[{ gap: 5 }, style]}>
      {label ? (
        <UIText size="xs" bold tone="secondary">{label}</UIText>
      ) : null}

      <TouchableOpacity
        activeOpacity={0.8}
        disabled={disabled}
        onPress={openPicker}
        style={[
          styles.trigger,
          {
            backgroundColor: tokens.surfaceSubtle,
            borderColor: tokens.borderStrong,
            opacity: disabled ? 0.55 : 1,
          },
        ]}
      >
        <Feather name="calendar" size={15} color={parsedValue ? tokens.primary : tokens.textMuted} />
        <UIText
          size="sm"
          semibold={Boolean(parsedValue)}
          tone={parsedValue ? 'default' : 'muted'}
          numberOfLines={1}
          style={{ flex: 1 }}
        >
          {displayLabel}
        </UIText>
        <Feather name="chevron-down" size={15} color={tokens.textMuted} />
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={[styles.overlay, { backgroundColor: tokens.overlay }]}>
          <Card p="lg" style={{ width: '100%', maxWidth: 380 }}>
            <VStack space="md">
              {/* Top Header */}
              <HStack justify="space-between" align="center">
                <Heading size="md">{label || 'Select Date'}</Heading>
                <TouchableOpacity onPress={() => setOpen(false)}>
                  <Feather name="x" size={20} color={tokens.textMuted} />
                </TouchableOpacity>
              </HStack>

              {/* Optional Presets */}
              {presets.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {presets.map((preset) => {
                    const disabledPreset = isDisabledDay(preset.date);
                    return (
                      <TouchableOpacity
                        key={preset.label}
                        disabled={disabledPreset}
                        onPress={() => selectDate(preset.date)}
                        style={[
                          styles.presetPill,
                          {
                            backgroundColor: tokens.primarySoft,
                            borderColor: tokens.primaryBorder,
                            opacity: disabledPreset ? 0.4 : 1,
                          },
                        ]}
                      >
                        <UIText size="xs" bold tone="primary">{preset.label}</UIText>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}

              {/* Month / Year Navigation Bar */}
              <HStack justify="space-between" align="center">
                <TouchableOpacity
                  style={[styles.navArrow, { backgroundColor: tokens.surfaceSubtle }]}
                  onPress={() => shiftMonth(-1)}
                >
                  <Feather name="chevron-left" size={17} color={tokens.text} />
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setYearPickerMode((v) => !v)}
                  style={[styles.monthYearBtn, { backgroundColor: tokens.surfaceSubtle }]}
                >
                  <UIText size="sm" bold>
                    {MONTH_NAMES[viewMonth]} {viewYear}
                  </UIText>
                  <Feather name={yearPickerMode ? 'chevron-up' : 'chevron-down'} size={14} color={tokens.primary} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.navArrow, { backgroundColor: tokens.surfaceSubtle }]}
                  onPress={() => shiftMonth(1)}
                >
                  <Feather name="chevron-right" size={17} color={tokens.text} />
                </TouchableOpacity>
              </HStack>

              {yearPickerMode ? (
                <ScrollView style={{ maxHeight: 220 }} showsVerticalScrollIndicator={false}>
                  <View style={styles.yearGrid}>
                    {yearOptions.map((yr) => {
                      const active = yr === viewYear;
                      return (
                        <TouchableOpacity
                          key={yr}
                          onPress={() => {
                            setViewYear(yr);
                            setYearPickerMode(false);
                          }}
                          style={[
                            styles.yearCell,
                            {
                              backgroundColor: active ? tokens.primary : tokens.surfaceSubtle,
                            },
                          ]}
                        >
                          <UIText size="sm" bold tone={active ? 'inverse' : 'default'}>
                            {yr}
                          </UIText>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </ScrollView>
              ) : (
                <VStack space="xs">
                  {/* Weekday labels */}
                  <View style={styles.weekRow}>
                    {WEEKDAYS.map((wd) => (
                      <View key={wd} style={styles.dayCellWrap}>
                        <UIText size="2xs" bold tone="muted">{wd}</UIText>
                      </View>
                    ))}
                  </View>

                  {/* Days Matrix */}
                  <View style={styles.daysGrid}>
                    {calendarCells.map((cellDate, idx) => {
                      if (!cellDate) {
                        return <View key={`empty-${idx}`} style={styles.dayCellWrap} />;
                      }
                      const iso = formatIsoDate(cellDate);
                      const isSelected = value === iso;
                      const isToday = iso === formatIsoDate(new Date());
                      const isDisabled = isDisabledDay(cellDate);

                      return (
                        <View key={iso} style={styles.dayCellWrap}>
                          <TouchableOpacity
                            disabled={isDisabled}
                            onPress={() => selectDate(cellDate)}
                            style={[
                              styles.dayBtn,
                              isToday && !isSelected && { borderWidth: 1, borderColor: tokens.primary },
                              isSelected && { backgroundColor: tokens.primary },
                              isDisabled && { opacity: 0.28 },
                            ]}
                          >
                            <UIText
                              size="xs"
                              bold={isSelected || isToday}
                              tone={isSelected ? 'inverse' : isToday ? 'primary' : 'default'}
                            >
                              {cellDate.getDate()}
                            </UIText>
                          </TouchableOpacity>
                        </View>
                      );
                    })}
                  </View>
                </VStack>
              )}

              <HStack justify="space-between" align="center" style={{ marginTop: 4 }}>
                {value ? (
                  <UIButton
                    title="Clear"
                    size="sm"
                    action="ghost"
                    onPress={() => {
                      if (onChange) onChange('');
                      setOpen(false);
                    }}
                  />
                ) : (
                  <Box />
                )}
                <UIButton title="Close" size="sm" action="secondary" onPress={() => setOpen(false)} />
              </HStack>
            </VStack>
          </Card>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 42,
  },
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  presetPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  navArrow: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthYearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  weekRow: {
    flexDirection: 'row',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCellWrap: {
    width: '14.285%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3,
  },
  dayBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yearGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  yearCell: {
    width: '30%',
    flexGrow: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
});
