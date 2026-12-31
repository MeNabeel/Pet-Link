import React from 'react';
import { StyleSheet, View, ScrollView, TouchableOpacity, Image } from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  Box,
  VStack,
  HStack,
  Heading,
  UIText,
  Card,
  Badge,
  UIButton,
  useUITheme,
} from '../components/ui';

export default function ServicesChooser({ onNavigate }) {
  const { tokens } = useUITheme();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: tokens.bg }}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <VStack space="lg">
        {/* Clean Editorial Header */}
        <VStack space="xs">
          <UIText size="xs" bold tone="primary" style={{ letterSpacing: 0.9 }}>
            PETLINK SERVICES
          </UIText>
          <Heading size="2xl">Care Made Simple</Heading>
          <UIText size="sm" tone="muted">
            Locate nearby veterinary clinics or book verified pet boarding shelters.
          </UIText>
        </VStack>

        {/* Service 1: Veterinary Clinics */}
        <TouchableOpacity activeOpacity={0.92} onPress={() => onNavigate('findClinics')}>
          <Card p="none" style={{ overflow: 'hidden' }}>
            <View style={styles.photoWrap}>
              <Image
                source={{
                  uri: 'https://images.unsplash.com/photo-1628009368231-7bb7cfcb0def?auto=format&fit=crop&w=900&q=80',
                }}
                style={styles.photo}
              />
              <View style={styles.scrim} />
              <View style={styles.topRowOverlay}>
                <Badge label="Live GPS" action="error" icon="map-pin" />
              </View>
              <View style={styles.bottomTitleOverlay}>
                <Heading size="xl" tone="inverse">Veterinary Clinics</Heading>
                <UIText size="xs" style={{ color: 'rgba(241, 245, 249, 0.92)', marginTop: 2 }}>
                  Verified clinics, distance, directions &amp; Google Reviews
                </UIText>
              </View>
            </View>

            <Box p="lg">
              <HStack justify="space-between" align="center" space="sm">
                <HStack space="sm" align="center" style={{ flex: 1 }}>
                  <Box
                    rounded="md"
                    style={{
                      width: 38,
                      height: 38,
                      backgroundColor: tokens.dangerSoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Feather name="activity" size={18} color={tokens.danger} />
                  </Box>
                  <View style={{ flex: 1 }}>
                    <UIText size="sm" bold>Find Vets Around You</UIText>
                    <UIText size="xs" tone="muted">Instant maps &amp; clinic hours</UIText>
                  </View>
                </HStack>
                <View style={[styles.arrowCircle, { backgroundColor: tokens.primary }]}>
                  <Feather name="arrow-right" size={16} color="#FFFFFF" />
                </View>
              </HStack>
            </Box>
          </Card>
        </TouchableOpacity>

        {/* Service 2: Boarding Shelters */}
        <TouchableOpacity activeOpacity={0.92} onPress={() => onNavigate('findShelters')}>
          <Card p="none" style={{ overflow: 'hidden' }}>
            <View style={styles.photoWrap}>
              <Image
                source={{
                  uri: 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?auto=format&fit=crop&w=900&q=80',
                }}
                style={styles.photo}
              />
              <View style={styles.scrim} />
              <View style={styles.topRowOverlay}>
                <Badge label="Verified Hosts" action="success" icon="shield" />
              </View>
              <View style={styles.bottomTitleOverlay}>
                <Heading size="xl" tone="inverse">Boarding Shelters</Heading>
                <UIText size="xs" style={{ color: 'rgba(241, 245, 249, 0.92)', marginTop: 2 }}>
                  Daily meal logs, kennel photos &amp; road pickup tracker
                </UIText>
              </View>
            </View>

            <Box p="lg">
              <VStack space="md">
                <HStack justify="space-between" align="center" space="sm">
                  <HStack space="sm" align="center" style={{ flex: 1 }}>
                    <Box
                      rounded="md"
                      style={{
                        width: 38,
                        height: 38,
                        backgroundColor: tokens.successSoft,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Feather name="home" size={18} color={tokens.success} />
                    </Box>
                    <View style={{ flex: 1 }}>
                      <UIText size="sm" bold>Explore Boarding Shelters</UIText>
                      <UIText size="xs" tone="muted">Book stays &amp; track live care</UIText>
                    </View>
                  </HStack>
                  <View style={[styles.arrowCircle, { backgroundColor: tokens.primary }]}>
                    <Feather name="arrow-right" size={16} color="#FFFFFF" />
                  </View>
                </HStack>

                <UIButton
                  title="Track My Sheltered Pets"
                  size="sm"
                  action="outline"
                  leftIcon="clipboard"
                  onPress={() => onNavigate('findShelters', 'my_pets')}
                  fullWidth
                />
              </VStack>
            </Box>
          </Card>
        </TouchableOpacity>

        {/* Service 3: PetLink AI Assistant (RAG) */}
        <TouchableOpacity activeOpacity={0.92} onPress={() => onNavigate('aiAssistant')}>
          <Card p="lg">
            <HStack justify="space-between" align="center" space="sm">
              <HStack space="sm" align="center" style={{ flex: 1 }}>
                <Box
                  rounded="md"
                  style={{
                    width: 42,
                    height: 42,
                    backgroundColor: tokens.primarySoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Feather name="cpu" size={20} color={tokens.primary} />
                </Box>
                <View style={{ flex: 1 }}>
                  <HStack space="xs" align="center">
                    <UIText size="md" bold>PetLink AI Assistant</UIText>
                    <Badge label="Gemini RAG" action="info" />
                  </HStack>
                  <UIText size="xs" tone="muted" style={{ marginTop: 2 }}>
                    Ask about shelters, store items, vaccines &amp; pet care
                  </UIText>
                </View>
              </HStack>
              <View style={[styles.arrowCircle, { backgroundColor: tokens.primary }]}>
                <Feather name="arrow-right" size={16} color="#FFFFFF" />
              </View>
            </HStack>
          </Card>
        </TouchableOpacity>
      </VStack>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: 16,
    paddingBottom: 28,
  },
  photoWrap: {
    width: '100%',
    height: 158,
    position: 'relative',
    backgroundColor: '#0F172A',
  },
  photo: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.44)',
  },
  topRowOverlay: {
    position: 'absolute',
    top: 12,
    left: 12,
  },
  bottomTitleOverlay: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 12,
  },
  arrowCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
