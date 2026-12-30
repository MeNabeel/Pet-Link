import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { VStack, HStack, UIText, Badge, useUITheme } from './ui';

export const ROAD_PICKUP_STAGES = [
  { key: 'Scheduled', label: 'Scheduled', icon: 'calendar' },
  { key: 'Dispatched', label: 'Dispatched', icon: 'send' },
  { key: 'On the Road', label: 'On the Road', icon: 'truck' },
  { key: 'Picked Up', label: 'Picked Up', icon: 'package' },
  { key: 'Arrived', label: 'Arrived', icon: 'home' },
];

export function resolvePickupStageIndex(pickupStatus) {
  const s = String(pickupStatus || '').toLowerCase();
  if (s.includes('arrived') || s.includes('returned') || s.includes('drop-off') || s.includes('completed')) return 4;
  if (s.includes('picked up')) return 3;
  if (s.includes('road') || s.includes('transit') || s.includes('en route') || s.includes('way')) return 2;
  if (s.includes('dispatch') || s.includes('assigned')) return 1;
  return 0;
}

/**
 * Reusable 5-stage Road Pickup Timeline stepper (zero emojis, real backend statuses only).
 */
export default function RoadPickupTimeline({
  pickupStatus,
  bookingStatus,
  driverName,
  vehicleInfo,
  locationNote,
  eta,
}) {
  const { tokens } = useUITheme();
  const activeIdx = resolvePickupStageIndex(pickupStatus, bookingStatus);

  return (
    <VStack space="sm">
      <HStack justify="space-between" align="center">
        <UIText size="xs" bold tone="primary" style={{ letterSpacing: 0.6 }}>
          ROAD PICKUP TRACKER
        </UIText>
        <Badge
          label={pickupStatus || ROAD_PICKUP_STAGES[activeIdx].label}
          action={activeIdx === 4 ? 'success' : 'info'}
          icon="truck"
        />
      </HStack>

      {/* 5-Step Horizontal Visual Stepper */}
      <View style={styles.stepperRow}>
        {ROAD_PICKUP_STAGES.map((stage, idx) => {
          const isCompleted = idx < activeIdx;
          const isCurrent = idx === activeIdx;
          const isActive = idx <= activeIdx;
          return (
            <View key={stage.key} style={styles.stepItem}>
              <View style={styles.nodeTrackRow}>
                {idx > 0 && (
                  <View
                    style={[
                      styles.line,
                      { backgroundColor: idx <= activeIdx ? tokens.primary : tokens.border },
                    ]}
                  />
                )}
                <View
                  style={[
                    styles.node,
                    {
                      backgroundColor: isCompleted
                        ? tokens.success
                        : isCurrent
                        ? tokens.primary
                        : tokens.surfaceSubtle,
                      borderColor: isActive
                        ? isCompleted
                          ? tokens.success
                          : tokens.primary
                        : tokens.borderStrong,
                    },
                  ]}
                >
                  <Feather
                    name={isCompleted ? 'check' : stage.icon}
                    size={12}
                    color={isActive ? '#FFFFFF' : tokens.textMuted}
                  />
                </View>
                {idx < ROAD_PICKUP_STAGES.length - 1 && (
                  <View
                    style={[
                      styles.line,
                      { backgroundColor: idx < activeIdx ? tokens.primary : tokens.border },
                    ]}
                  />
                )}
              </View>
              <UIText
                size="2xs"
                bold={isCurrent}
                tone={isCurrent ? 'primary' : isCompleted ? 'success' : 'muted'}
                center
                numberOfLines={2}
                style={{ marginTop: 5 }}
              >
                {stage.label}
              </UIText>
            </View>
          );
        })}
      </View>

      {/* Real backend driver / checkpoint details if provided */}
      {(driverName || vehicleInfo || locationNote || eta) ? (
        <View
          style={[
            styles.metaBox,
            { backgroundColor: tokens.surfaceSubtle, borderColor: tokens.border },
          ]}
        >
          <VStack space="xs">
            {driverName ? (
              <HStack space="xs" align="center">
                <Feather name="user" size={12} color={tokens.primary} />
                <UIText size="xs" semibold>
                  Driver: {driverName}{vehicleInfo ? ` (${vehicleInfo})` : ''}
                </UIText>
              </HStack>
            ) : null}
            {locationNote ? (
              <HStack space="xs" align="center">
                <Feather name="map-pin" size={12} color={tokens.warning} />
                <UIText size="xs" tone="secondary" style={{ flex: 1 }}>
                  {locationNote}
                </UIText>
              </HStack>
            ) : null}
            {eta ? (
              <HStack space="xs" align="center">
                <Feather name="clock" size={12} color={tokens.success} />
                <UIText size="xs" tone="success" bold>ETA: {eta}</UIText>
              </HStack>
            ) : null}
          </VStack>
        </View>
      ) : null}
    </VStack>
  );
}

const styles = StyleSheet.create({
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  stepItem: {
    flex: 1,
    alignItems: 'center',
  },
  nodeTrackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    justifyContent: 'center',
  },
  node: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  line: {
    flex: 1,
    height: 2,
  },
  metaBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
});
