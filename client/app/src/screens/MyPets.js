import API_URL from '../config';
import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  View,
  TouchableOpacity,
  FlatList,
  Alert,
  RefreshControl,
} from 'react-native';
import { Feather, FontAwesome } from '@expo/vector-icons';
import PetImage from '../components/PetImage';
import {
  Box,
  VStack,
  HStack,
  Heading,
  UIText,
  Card,
  Badge,
  UIButton,
  SkeletonBox,
  StatusStateCard,
  useUITheme,
} from '../components/ui';

export default function MyPets({ user, onViewDetails, onAddPet, onEditPet }) {
  const { tokens } = useUITheme();
  const [pets, setPets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [activeMenuId, setActiveMenuId] = useState(null);

  const userId = user?._id || user?.id;

  const fetchPets = useCallback(async (isRefresh = false) => {
    if (!userId) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setFetchError('');
    try {
      const headers = { 'x-requester-id': String(userId) };
      if (user?.token) headers.Authorization = `Bearer ${user.token}`;
      const response = await fetch(`${API_URL}/api/pets/owner/${userId}`, { headers });
      const data = await response.json().catch(() => ([]));
      if (response.ok && Array.isArray(data)) {
        setPets(data);
      } else {
        setFetchError(data?.message || 'Could not load your companion profiles.');
      }
    } catch (err) {
      setFetchError('Unable to reach server. Check your internet connection.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId, user?.token]);

  useEffect(() => {
    fetchPets();
  }, [fetchPets]);

  const handleDeletePet = (pet) => {
    if (pet.activeStatus === 'IN_SHELTER') {
      Alert.alert(
        'Currently In Shelter',
        `${pet.name} is checked into a boarding shelter and cannot be removed until check-out.`
      );
      return;
    }

    Alert.alert(
      'Remove Companion',
      `Are you sure you want to delete ${pet.name}'s profile?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              const headers = {};
              if (userId) headers['x-requester-id'] = userId;
              if (user?.token) headers.Authorization = `Bearer ${user.token}`;
              const response = await fetch(`${API_URL}/api/pets/${pet._id || pet.id}`, {
                method: 'DELETE',
                headers,
              });
              if (response.ok) {
                setActiveMenuId(null);
                fetchPets();
              } else {
                const errData = await response.json().catch(() => ({}));
                Alert.alert('Cannot Delete', errData.message || 'Unable to delete pet right now.');
              }
            } catch (err) {
              console.log('Error deleting pet:', err);
            }
          },
        },
      ]
    );
  };

  const renderPetCard = ({ item }) => {
    const pid = item._id || item.id;
    const status = item.activeStatus || 'ACTIVE';
    const isShelter = status === 'IN_SHELTER';

    return (
      <TouchableOpacity activeOpacity={0.9} onPress={() => onViewDetails(pid)}>
        <Card p="none" style={{ overflow: 'hidden' }}>
          {/* Pet Photo */}
          <View style={[styles.petImgContainer, { backgroundColor: tokens.surfaceSubtle }]}>
            <PetImage src={item.image} imageSettings={item.imageSettings} type="card" />

            <View style={styles.badgeRow}>
              <Badge
                label={status.replace('_', ' ')}
                action={isShelter ? 'warning' : status === 'FOR_ADOPTION' ? 'success' : 'info'}
              />
            </View>

            <TouchableOpacity
              style={styles.moreBtn}
              onPress={() => setActiveMenuId(activeMenuId === pid ? null : pid)}
            >
              <Feather name="more-vertical" size={18} color="#FFFFFF" />
            </TouchableOpacity>

            {activeMenuId === pid && (
              <View style={[styles.menuDropdown, { backgroundColor: tokens.surface, borderColor: tokens.border }]}>
                <TouchableOpacity
                  style={[styles.menuItem, { borderBottomColor: tokens.border }]}
                  onPress={() => {
                    setActiveMenuId(null);
                    onEditPet(pid);
                  }}
                >
                  <Feather name="edit-2" size={13} color={tokens.text} />
                  <UIText size="xs" semibold>Edit Profile</UIText>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.menuItem, { borderBottomWidth: 0 }]}
                  onPress={() => handleDeletePet(item)}
                >
                  <Feather name="trash-2" size={13} color={tokens.danger} />
                  <UIText size="xs" semibold tone="danger">Delete</UIText>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Pet Body */}
          <Box p="lg">
            <VStack space="sm">
              <HStack justify="space-between" align="center">
                <View style={{ flex: 1 }}>
                  <Heading size="md">{item.name}</Heading>
                  <UIText size="xs" tone="muted">
                    {item.breed} • {item.species}
                  </UIText>
                </View>
                <Badge label={item.gender || 'Pet'} action="muted" />
              </HStack>

              <HStack space="xs" wrap>
                {item.age ? <Badge label={item.age} action="muted" icon="calendar" /> : null}
                {item.weight ? <Badge label={item.weight} action="muted" icon="activity" /> : null}
                {item.isVaccinated ? <Badge label="Vaccinated" action="success" icon="check-circle" /> : null}
              </HStack>
            </VStack>
          </Box>
        </Card>
      </TouchableOpacity>
    );
  };

  return (
    <Box flex={1} bg="bg">
      <Box px="lg" py="md" bg="surface" style={{ borderBottomWidth: 1, borderBottomColor: tokens.border }}>
        <HStack justify="space-between" align="center">
          <View style={{ flex: 1 }}>
            <Heading size="lg">My Companions</Heading>
            <UIText size="xs" tone="muted">
              Manage profiles, vaccines, and shelter status
            </UIText>
          </View>
          <UIButton title="Add Pet" size="sm" leftIcon="plus" onPress={onAddPet} />
        </HStack>
      </Box>

      {loading ? (
        <VStack space="md" style={{ padding: 16 }}>
          {[1, 2].map((k) => (
            <Card key={k} p="md">
              <SkeletonBox height={150} radius={12} />
              <SkeletonBox width="50%" height={16} style={{ marginTop: 12 }} />
              <SkeletonBox width="70%" height={12} style={{ marginTop: 6 }} />
            </Card>
          ))}
        </VStack>
      ) : fetchError && pets.length === 0 ? (
        <Box p="lg">
          <StatusStateCard
            icon="wifi-off"
            tone="danger"
            title="Could Not Load Pets"
            description={fetchError}
            actionLabel="Try Again"
            actionIcon="refresh-cw"
            onAction={() => fetchPets(false)}
          />
        </Box>
      ) : (
        <FlatList
          data={pets}
          keyExtractor={(item, idx) => String(item._id || item.id || idx)}
          renderItem={renderPetCard}
          contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => fetchPets(true)} tintColor={tokens.primary} />
          }
          ListEmptyComponent={
            <Card p="2xl" variant="outline" style={{ marginTop: 24 }}>
              <VStack space="md" align="center">
                <Box p="lg" rounded="full" bg={tokens.primarySoft}>
                  <FontAwesome name="paw" size={32} color={tokens.primary} />
                </Box>
                <Heading size="md" center>No Pet Profiles Yet</Heading>
                <UIText size="sm" tone="muted" center>
                  Add your first furry companion to track vaccines, medical records, and shelter bookings.
                </UIText>
                <UIButton title="Add Your First Pet" leftIcon="plus" onPress={onAddPet} />
              </VStack>
            </Card>
          }
        />
      )}
    </Box>
  );
}

const styles = StyleSheet.create({
  petImgContainer: {
    width: '100%',
    height: 175,
    position: 'relative',
  },
  badgeRow: {
    position: 'absolute',
    bottom: 10,
    left: 10,
  },
  moreBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuDropdown: {
    position: 'absolute',
    top: 48,
    right: 10,
    width: 144,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    zIndex: 20,
    elevation: 6,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
});
