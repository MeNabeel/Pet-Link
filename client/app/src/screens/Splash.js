import React from 'react';
import { StyleSheet, View, Image } from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  Box,
  VStack,
  HStack,
  Heading,
  UIText,
  UIButton,
  useUITheme,
} from '../components/ui';

export default function Splash({ onProceed }) {
  const { tokens } = useUITheme();

  const pillars = [
    { icon: 'shield', label: 'Digital Vaccine & Health Vault' },
    { icon: 'home', label: 'Verified Boarding & Live Care Logs' },
    { icon: 'map-pin', label: 'Nearby GPS Vets & Pet Store' },
  ];

  return (
    <Box flex={1} style={[styles.container, { backgroundColor: tokens.heroBg }]}>
      <View style={styles.orbTop} />
      <View style={styles.orbBottom} />

      {/* Center Brand Identity */}
      <VStack space="lg" align="center" style={styles.centerContent}>
        <View style={styles.logoFrame}>
          <Image
            source={require('../../assets/logo/logo.jpeg')}
            style={styles.logo}
            resizeMode="cover"
          />
        </View>

        <VStack space="xs" align="center">
          <Heading size="2xl" tone="inverse" style={styles.brandTitle}>
            PetLink
          </Heading>
          <UIText size="md" center style={styles.tagline}>
            Your Pet’s Complete Digital Companion
          </UIText>
        </VStack>

        <VStack space="sm" style={styles.pillarsList}>
          {pillars.map((item) => (
            <HStack key={item.label} space="sm" align="center" style={styles.pillarPill}>
              <Feather name={item.icon} size={15} color="#93C5FD" />
              <UIText size="xs" semibold tone="inverse">{item.label}</UIText>
            </HStack>
          ))}
        </VStack>
      </VStack>

      {/* Bottom CTA */}
      <VStack space="md" align="center" style={styles.footer}>
        <UIButton
          title="Get Started"
          size="lg"
          rightIcon="arrow-right"
          onPress={onProceed}
          fullWidth
          style={styles.ctaBtn}
        />
        <UIText size="2xs" style={styles.groupTag}>
          Group ID: S26SE025 | UCP
        </UIText>
      </VStack>
    </Box>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 48,
    paddingBottom: 34,
    position: 'relative',
    overflow: 'hidden',
  },
  orbTop: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    right: -90,
    top: -90,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  orbBottom: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    left: -95,
    bottom: -75,
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
  },
  centerContent: {
    flex: 1,
    justifyContent: 'center',
    width: '100%',
    maxWidth: 360,
    zIndex: 2,
  },
  logoFrame: {
    width: 124,
    height: 124,
    borderRadius: 34,
    backgroundColor: '#FFFFFF',
    padding: 8,
    borderWidth: 4,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.22,
    shadowRadius: 20,
    elevation: 8,
  },
  logo: {
    width: '100%',
    height: '100%',
    borderRadius: 24,
  },
  brandTitle: {
    fontSize: 36,
    lineHeight: 42,
    letterSpacing: -0.8,
  },
  tagline: {
    color: 'rgba(219, 234, 254, 0.92)',
    maxWidth: 270,
  },
  pillarsList: {
    width: '100%',
    marginTop: 8,
  },
  pillarPill: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  footer: {
    width: '100%',
    maxWidth: 360,
    zIndex: 2,
  },
  ctaBtn: {
    backgroundColor: '#0A2540',
    borderColor: 'rgba(255, 255, 255, 0.24)',
    borderRadius: 16,
  },
  groupTag: {
    color: 'rgba(219, 234, 254, 0.72)',
    letterSpacing: 0.6,
  },
});
