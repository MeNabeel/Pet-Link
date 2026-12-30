import API_URL from '../config';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  StyleSheet,
  View,
  ScrollView,
  TouchableOpacity,
  Image,
  Modal,
  TextInput,
  Alert,
} from 'react-native';
import { Feather, FontAwesome } from '@expo/vector-icons';
import SafepayModal from '../components/SafepayModal';
import DatePickerField, { parseIsoDate, formatIsoDate } from '../components/DatePickerField';
import {
  Box,
  VStack,
  HStack,
  Heading,
  UIText,
  Card,
  Badge,
  Divider,
  UIButton,
  UIInput,
  UISwitchRow,
  SkeletonBox,
  useUITheme,
} from '../components/ui';

function getTodayLocalIso(offsetDays = 0) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  return formatIsoDate(d);
}

function calcNights(startStr, endStr) {
  const s = parseIsoDate(startStr);
  const e = parseIsoDate(endStr);
  if (!s || !e) return 0;
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 0;
}

export default function ShelterDetails({ user, shelterId, onBack, onBookingComplete }) {
  const { tokens } = useUITheme();
  const [shelter, setShelter] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [userPets, setUserPets] = useState([]);

  // Booking Modal State
  const [isBookModalVisible, setIsBookModalVisible] = useState(false);
  const [selectedPetId, setSelectedPetId] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [checkInDate, setCheckInDate] = useState(getTodayLocalIso(0));
  const [checkOutDate, setCheckOutDate] = useState(getTodayLocalIso(2));
  const [homePickup, setHomePickup] = useState(false);
  const [pickupAddress, setPickupAddress] = useState(
    [user?.address, user?.city].filter(Boolean).join(', ')
  );
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState('');

  // Post-booking receipt + optional immediate in-app Safepay payment
  const [createdBooking, setCreatedBooking] = useState(null);
  const [payingSafepay, setPayingSafepay] = useState(false);
  const [safepaySession, setSafepaySession] = useState(null);

  const userId = user?._id || user?.id;

  const authHeaders = useCallback(() => {
    const headers = { 'Content-Type': 'application/json' };
    if (userId) headers['x-requester-id'] = userId;
    if (user?.token) headers.Authorization = `Bearer ${user.token}`;
    return headers;
  }, [userId, user?.token]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [detailRes, petsRes, revRes] = await Promise.all([
        fetch(`${API_URL}/api/shelter/public/${shelterId}`),
        userId ? fetch(`${API_URL}/api/pets/owner/${userId}`, { headers: authHeaders() }) : Promise.resolve(null),
        fetch(`${API_URL}/api/shelter/reviews?shelterId=${encodeURIComponent(shelterId)}`).catch(() => null),
      ]);

      if (!detailRes.ok) {
        throw new Error('Shelter details could not be loaded.');
      }
      const shelterData = await detailRes.json();
      setShelter(shelterData);
      if (Array.isArray(shelterData?.services) && shelterData.services.length > 0) {
        setSelectedServiceId(shelterData.services[0].id || shelterData.services[0]._id || '');
      } else {
        setSelectedServiceId('');
      }

      if (petsRes && petsRes.ok) {
        const petsData = await petsRes.json();
        const list = Array.isArray(petsData) ? petsData : [];
        setUserPets(list);
        const firstEligible = list.find((p) => p.activeStatus !== 'IN_SHELTER');
        setSelectedPetId(firstEligible ? (firstEligible._id || firstEligible.id) : '');
      }

      if (revRes && revRes.ok) {
        const revData = await revRes.json();
        setReviews(Array.isArray(revData) ? revData : (revData?.reviews || []));
      } else if (Array.isArray(shelterData?.reviews)) {
        setReviews(shelterData.reviews);
      }
    } catch (err) {
      setError(err.message || 'Unable to load shelter information.');
    } finally {
      setLoading(false);
    }
  }, [shelterId, userId, authHeaders]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const nights = useMemo(() => calcNights(checkInDate, checkOutDate), [checkInDate, checkOutDate]);
  const servicesList = useMemo(
    () => (Array.isArray(shelter?.services) ? shelter.services : []),
    [shelter?.services]
  );
  const selectedService = useMemo(
    () => servicesList.find((s) => String(s.id || s._id) === String(selectedServiceId)) || null,
    [servicesList, selectedServiceId]
  );
  const supportsPickup = useMemo(() => {
    if (!shelter) return false;
    if (shelter.providesPickup === false || shelter.pickupAvailable === false) return false;
    return (
      shelter.providesPickup === true ||
      shelter.pickupAvailable === true ||
      Number(shelter.pickupFee || 0) > 0
    );
  }, [shelter]);

  const dailyRate = Number(selectedService?.price || shelter?.dailyRate || 0);
  const pickupFee = supportsPickup && homePickup ? Number(shelter?.pickupFee || 0) : 0;
  const computedTotal = nights > 0 ? nights * dailyRate + pickupFee : 0;

  const eligiblePets = useMemo(
    () => userPets.filter((p) => p.activeStatus !== 'IN_SHELTER'),
    [userPets]
  );

  const handleBookingRequest = async () => {
    setBookingError('');
    if (!selectedPetId) {
      setBookingError('Please select an eligible pet that is not currently in a shelter.');
      return;
    }
    const chosenPet = userPets.find((p) => (p._id || p.id) === selectedPetId);
    if (chosenPet?.activeStatus === 'IN_SHELTER') {
      setBookingError(`${chosenPet.name} is already checked into a shelter and cannot be double-booked.`);
      return;
    }
    if (nights < 1) {
      setBookingError('Check-out date must be at least 1 night after check-in date.');
      return;
    }
    if (supportsPickup && homePickup && !pickupAddress.trim()) {
      setBookingError('Please enter a pickup street address for Home Pickup.');
      return;
    }

    setSubmitting(true);
    try {
      const checkInObj = parseIsoDate(checkInDate) || new Date(checkInDate);
      const checkOutObj = parseIsoDate(checkOutDate) || new Date(checkOutDate);
      const payload = {
        shelterId: shelter.id || shelter._id,
        serviceId: selectedServiceId || null,
        petId: selectedPetId,
        checkInDate: checkInObj.toISOString(),
        checkOutDate: checkOutObj.toISOString(),
        duration: nights,
        pickupOption: supportsPickup && homePickup ? 'Home Pickup' : 'No Pickup',
        pickupAddress: supportsPickup && homePickup ? pickupAddress.trim() : '',
        pickupFee,
        specialInstructions: specialInstructions.trim(),
        totalAmount: computedTotal,
      };

      const res = await fetch(`${API_URL}/api/shelter/public/bookings`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || 'Booking request failed. Check dates and shelter capacity.');
      }

      const bookingObj = data.booking || data;
      setIsBookModalVisible(false);
      setSpecialInstructions('');
      setCreatedBooking({
        id: bookingObj.id || bookingObj._id,
        petName: chosenPet?.name || 'Your Pet',
        shelterName: shelter.name,
        nights,
        totalAmount: computedTotal,
        pickupOption: payload.pickupOption,
        status: bookingObj.status || 'Pending',
      });
      fetchAll();
    } catch (err) {
      setBookingError(err.message || 'Could not submit booking request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayNowSafepay = async () => {
    if (!createdBooking?.id) return;
    setPayingSafepay(true);
    try {
      const res = await fetch(`${API_URL}/api/shelter/user/bookings/${createdBooking.id}/pay-safepay`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          returnUrl: `${API_URL}/api/checkout/mobile-return`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      const payUrl = data.checkoutUrl || data.url;
      const trackerToken = data.tracker || data.sessionId || '';
      if (!res.ok || !payUrl || !trackerToken) {
        throw new Error(data.message || 'Safepay could not be initialized for this booking.');
      }
      setSafepaySession({
        bookingId: createdBooking.id,
        url: payUrl,
        tracker: trackerToken,
        amount: createdBooking.totalAmount,
      });
    } catch (err) {
      Alert.alert('Payment Error', err.message || 'Unable to start Safepay checkout.');
    } finally {
      setPayingSafepay(false);
    }
  };

  if (loading) {
    return (
      <Box flex={1} bg="bg" p="lg">
        <VStack space="md">
          <SkeletonBox height={200} radius={18} />
          <SkeletonBox width="65%" height={22} />
          <SkeletonBox width="85%" height={14} />
          <SkeletonBox height={96} radius={16} />
        </VStack>
      </Box>
    );
  }

  if (error || !shelter) {
    return (
      <Box flex={1} bg="bg" p="lg" style={{ justifyContent: 'center' }}>
        <Card p="xl" variant="outline">
          <VStack space="md" align="center">
            <Feather name="alert-circle" size={28} color={tokens.danger} />
            <Heading size="md" center>Shelter Unavailable</Heading>
            <UIText size="sm" tone="muted" center>{error || 'Could not load shelter details.'}</UIText>
            <HStack space="sm">
              <UIButton title="Go Back" action="secondary" onPress={onBack} />
              <UIButton title="Retry" onPress={fetchAll} />
            </HStack>
          </VStack>
        </Card>
      </Box>
    );
  }

  const spacesAvailable = Math.max(0, Number(shelter.capacity || 0) - Number(shelter.occupiedSpaces || 0));
  const avgRating = Number(shelter.averageRating || shelter.rating || 0);
  const reviewCount = Number(shelter.reviewCount || reviews.length || 0);
  const facilities = Array.isArray(shelter.facilities) ? shelter.facilities : [];

  return (
    <Box flex={1} bg="bg">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }}>
        {/* Cover Banner */}
        <View style={styles.bannerWrap}>
          <Image
            source={{
              uri:
                shelter.logo ||
                'https://images.unsplash.com/photo-1587300003388-59208cc962cb?auto=format&fit=crop&q=80&w=700',
            }}
            style={styles.bannerImg}
          />
          <View style={styles.bannerScrim} />
          <TouchableOpacity style={styles.backFloatBtn} onPress={onBack}>
            <Feather name="arrow-left" size={18} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={styles.bannerBottomRow}>
            <Badge
              label={spacesAvailable > 0 ? `${spacesAvailable} / ${shelter.capacity} Spaces Open` : 'Fully Booked'}
              action={spacesAvailable > 0 ? 'success' : 'error'}
            />
            {reviewCount > 0 && (
              <Badge label={`${avgRating.toFixed(1)} (${reviewCount})`} action="warning" icon="star" />
            )}
          </View>
        </View>

        <VStack space="md" style={{ padding: 16 }}>
          {/* Identity & Pricing Card */}
          <Card p="lg">
            <VStack space="sm">
              <HStack justify="space-between" align="flex-start" space="sm">
                <View style={{ flex: 1 }}>
                  <Heading size="xl">{shelter.name}</Heading>
                  <HStack space="xs" align="center" style={{ marginTop: 4 }}>
                    <Feather name="map-pin" size={13} color={tokens.textMuted} />
                    <UIText size="xs" tone="muted" style={{ flex: 1 }}>
                      {shelter.address}, {shelter.city}
                    </UIText>
                  </HStack>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Heading size="lg" tone="primary">PKR {dailyRate.toLocaleString()}</Heading>
                  <UIText size="2xs" tone="muted">per night</UIText>
                </View>
              </HStack>

              {supportsPickup && (
                <HStack space="xs" align="center" style={{ marginTop: 2 }}>
                  <Badge
                    label={
                      Number(shelter.pickupFee || 0) > 0
                        ? `Home Pickup (+PKR ${Number(shelter.pickupFee).toLocaleString()})`
                        : 'Home Pickup Available'
                    }
                    action="success"
                    icon="truck"
                  />
                </HStack>
              )}

              <Divider my="xs" />

              <UIText size="sm" tone="secondary" style={{ lineHeight: 20 }}>
                {shelter.description || 'Verified PetLink boarding shelter providing supervised daily meals, clean kennels, and care updates.'}
              </UIText>
            </VStack>
          </Card>

          {/* Facilities Card */}
          {facilities.length > 0 && (
            <Card p="lg">
              <VStack space="sm">
                <Heading size="md">Facilities &amp; Care</Heading>
                <HStack space="xs" wrap>
                  {facilities.map((fac) => (
                    <Badge key={String(fac)} label={String(fac)} action="muted" icon="check" />
                  ))}
                </HStack>
              </VStack>
            </Card>
          )}

          {/* Genuine Verified Reviews */}
          <Card p="lg">
            <VStack space="md">
              <HStack justify="space-between" align="center">
                <Heading size="md">Verified Guest Reviews</Heading>
                <UIText size="xs" bold tone="primary">
                  {reviewCount > 0 ? `${avgRating.toFixed(1)} avg • ${reviewCount}` : 'No reviews yet'}
                </UIText>
              </HStack>

              {reviews.length === 0 ? (
                <UIText size="xs" tone="muted">
                  Only pet parents who complete a verified stay can submit reviews here.
                </UIText>
              ) : (
                <VStack space="sm">
                  {reviews.slice(0, 6).map((rev, idx) => (
                    <Box key={rev.id || idx} p="md" rounded="md" bg="subtle" border>
                      <VStack space="xs">
                        <HStack justify="space-between" align="center">
                          <UIText size="xs" bold>{rev.userName || rev.reviewerName || 'Verified Pet Parent'}</UIText>
                          <HStack space="xs" align="center">
                            <FontAwesome name="star" size={12} color="#F59E0B" />
                            <UIText size="xs" bold>{Number(rev.rating || 5).toFixed(1)}</UIText>
                          </HStack>
                        </HStack>
                        {rev.comment ? (
                          <UIText size="xs" tone="secondary">{rev.comment}</UIText>
                        ) : null}
                      </VStack>
                    </Box>
                  ))}
                </VStack>
              )}
            </VStack>
          </Card>
        </VStack>
      </ScrollView>

      {/* Sticky Booking CTA Footer */}
      <Box
        px="lg"
        py="md"
        bg="surface"
        style={[styles.stickyFooter, { borderTopColor: tokens.border }]}
      >
        <HStack justify="space-between" align="center" space="md">
          <View>
            <UIText size="2xs" tone="muted">STARTING RATE</UIText>
            <Heading size="md" tone="primary">PKR {dailyRate.toLocaleString()} / night</Heading>
          </View>
          <UIButton
            title={spacesAvailable > 0 ? 'Request Lodging' : 'Fully Booked'}
            leftIcon="calendar"
            disabled={spacesAvailable === 0}
            onPress={() => {
              setBookingError('');
              setIsBookModalVisible(true);
            }}
          />
        </HStack>
      </Box>

      {/* Request Lodging Modal (One-Pet IN_SHELTER Restriction + Live Rate Calculation) */}
      <Modal
        visible={isBookModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsBookModalVisible(false)}
      >
        <View style={[styles.modalOverlay, { backgroundColor: tokens.overlay }]}>
          <Card p="xl" style={{ width: '100%', maxWidth: 460, maxHeight: '88%' }}>
            <HStack justify="space-between" align="center" style={{ marginBottom: 12 }}>
              <Heading size="lg">Request Lodging</Heading>
              <TouchableOpacity onPress={() => setIsBookModalVisible(false)}>
                <Feather name="x" size={20} color={tokens.textMuted} />
              </TouchableOpacity>
            </HStack>

            <ScrollView showsVerticalScrollIndicator={false}>
              <VStack space="md">
                {bookingError ? (
                  <Box
                    p="sm"
                    rounded="md"
                    style={{
                      backgroundColor: tokens.dangerSoft,
                      borderWidth: 1,
                      borderColor: tokens.dangerBorder,
                    }}
                  >
                    <UIText size="xs" semibold tone="danger">{bookingError}</UIText>
                  </Box>
                ) : null}

                {/* Pet Selector with IN_SHELTER Enforcement */}
                <VStack space="xs">
                  <UIText size="xs" bold tone="secondary">SELECT PET (ONE SHELTER AT A TIME)</UIText>
                  {userPets.length === 0 ? (
                    <Box p="md" rounded="md" bg="subtle" border>
                      <UIText size="xs" tone="muted">
                        You haven’t added a pet profile yet. Add your pet under the My Pets tab first.
                      </UIText>
                    </Box>
                  ) : (
                    <VStack space="xs">
                      {userPets.map((p) => {
                        const pid = p._id || p.id;
                        const locked = p.activeStatus === 'IN_SHELTER';
                        const active = selectedPetId === pid && !locked;
                        return (
                          <TouchableOpacity
                            key={pid}
                            disabled={locked}
                            onPress={() => setSelectedPetId(pid)}
                            style={[
                              styles.petSelectRow,
                              {
                                backgroundColor: locked
                                  ? tokens.surfaceSubtle
                                  : active
                                  ? tokens.primarySoft
                                  : tokens.surface,
                                borderColor: active ? tokens.primary : tokens.border,
                                opacity: locked ? 0.6 : 1,
                              },
                            ]}
                          >
                            <View style={{ flex: 1 }}>
                              <UIText size="sm" bold>{p.name}</UIText>
                              <UIText size="xs" tone="muted">{p.breed} • {p.species}</UIText>
                            </View>
                            {locked ? (
                              <Badge label="Already In Shelter" action="warning" icon="lock" />
                            ) : active ? (
                              <Feather name="check-circle" size={18} color={tokens.primary} />
                            ) : (
                              <Feather name="circle" size={18} color={tokens.borderStrong} />
                            )}
                          </TouchableOpacity>
                        );
                      })}
                    </VStack>
                  )}
                </VStack>

                {/* Shelter Boarding Package Selector (when packages exist) */}
                {servicesList.length > 0 && (
                  <VStack space="xs">
                    <UIText size="xs" bold tone="secondary">SELECT BOARDING PACKAGE</UIText>
                    <VStack space="xs">
                      {servicesList.map((svc) => {
                        const sid = String(svc.id || svc._id);
                        const active = String(selectedServiceId) === sid;
                        return (
                          <TouchableOpacity
                            key={sid}
                            onPress={() => setSelectedServiceId(sid)}
                            style={[
                              styles.petSelectRow,
                              {
                                backgroundColor: active ? tokens.primarySoft : tokens.surface,
                                borderColor: active ? tokens.primary : tokens.border,
                              },
                            ]}
                          >
                            <View style={{ flex: 1 }}>
                              <UIText size="sm" bold>{svc.name}</UIText>
                              {svc.description ? (
                                <UIText size="2xs" tone="muted" numberOfLines={1}>{svc.description}</UIText>
                              ) : null}
                            </View>
                            <UIText size="xs" bold tone="primary">
                              PKR {Number(svc.price || shelter.dailyRate || 0).toLocaleString()}/night
                            </UIText>
                          </TouchableOpacity>
                        );
                      })}
                    </VStack>
                  </VStack>
                )}

                {/* Visual Calendar Date Pickers (with minDate enforcement & quick presets) */}
                <HStack space="sm">
                  <DatePickerField
                    label="Check-In Date"
                    value={checkInDate}
                    minDate={new Date()}
                    onChange={(nextIn) => {
                      setCheckInDate(nextIn);
                      const inD = parseIsoDate(nextIn);
                      const outD = parseIsoDate(checkOutDate);
                      if (inD && (!outD || outD.getTime() <= inD.getTime())) {
                        const autoOut = new Date(inD);
                        autoOut.setDate(autoOut.getDate() + 1);
                        setCheckOutDate(formatIsoDate(autoOut));
                      }
                    }}
                    presets={[
                      { label: 'Today', date: new Date() },
                      { label: 'Tomorrow', date: new Date(Date.now() + 86400000) },
                      { label: '+3 Days', date: new Date(Date.now() + 3 * 86400000) },
                    ]}
                    style={{ flex: 1 }}
                  />
                  <DatePickerField
                    label="Check-Out Date"
                    value={checkOutDate}
                    minDate={
                      parseIsoDate(checkInDate)
                        ? new Date(parseIsoDate(checkInDate).getTime() + 86400000)
                        : new Date(Date.now() + 86400000)
                    }
                    onChange={setCheckOutDate}
                    presets={[
                      { label: '+1 Night', date: new Date((parseIsoDate(checkInDate)?.getTime() || Date.now()) + 86400000) },
                      { label: '+3 Nights', date: new Date((parseIsoDate(checkInDate)?.getTime() || Date.now()) + 3 * 86400000) },
                      { label: '+7 Nights', date: new Date((parseIsoDate(checkInDate)?.getTime() || Date.now()) + 7 * 86400000) },
                    ]}
                    style={{ flex: 1 }}
                  />
                </HStack>

                {/* Home Pickup Toggle (only shown when shelter supports pickup) */}
                {supportsPickup ? (
                  <VStack space="sm">
                    <Box px="sm" rounded="md" bg="subtle" border>
                      <UISwitchRow
                        icon="truck"
                        title="Request Home Pickup"
                        description={
                          Number(shelter.pickupFee || 0) > 0
                            ? `Shelter transit (+PKR ${Number(shelter.pickupFee).toLocaleString()})`
                            : 'Shelter picks up & delivers your pet with live road checkpoints'
                        }
                        value={homePickup}
                        onValueChange={setHomePickup}
                      />
                    </Box>
                    {homePickup ? (
                      <UIInput
                        label="Pickup Address *"
                        icon="map-pin"
                        value={pickupAddress}
                        onChangeText={setPickupAddress}
                        placeholder="House #, Street, Sector, City"
                      />
                    ) : null}
                  </VStack>
                ) : null}

                {/* Special Instructions */}
                <View>
                  <UIText size="xs" bold tone="secondary" style={{ marginBottom: 4 }}>Care &amp; Diet Instructions</UIText>
                  <TextInput
                    style={[
                      styles.notesInput,
                      { backgroundColor: tokens.surfaceSubtle, borderColor: tokens.borderStrong, color: tokens.text },
                    ]}
                    value={specialInstructions}
                    onChangeText={setSpecialInstructions}
                    placeholder="Feeding schedule, allergies, medications..."
                    placeholderTextColor={tokens.textMuted}
                    multiline
                  />
                </View>

                {/* Live Cost Breakdown */}
                <Card p="md" variant="filled">
                  <VStack space="xs">
                    <HStack justify="space-between">
                      <UIText size="xs" tone="muted">
                        Stay ({nights} night{nights === 1 ? '' : 's'} × PKR {dailyRate.toLocaleString()})
                      </UIText>
                      <UIText size="xs" bold>PKR {(nights * dailyRate).toLocaleString()}</UIText>
                    </HStack>
                    {homePickup && (
                      <HStack justify="space-between">
                        <UIText size="xs" tone="muted">Home Pickup Fee</UIText>
                        <UIText size="xs" bold>
                          {pickupFee > 0 ? `PKR ${pickupFee.toLocaleString()}` : 'Included'}
                        </UIText>
                      </HStack>
                    )}
                    <Divider my="xs" />
                    <HStack justify="space-between" align="center">
                      <UIText size="sm" bold>Total Estimated</UIText>
                      <Heading size="md" tone="primary">PKR {computedTotal.toLocaleString()}</Heading>
                    </HStack>
                  </VStack>
                </Card>

                <UIButton
                  title="Confirm Boarding Request"
                  leftIcon="check-circle"
                  loading={submitting}
                  disabled={eligiblePets.length === 0 || nights < 1}
                  onPress={handleBookingRequest}
                  fullWidth
                />
              </VStack>
            </ScrollView>
          </Card>
        </View>
      </Modal>

      {/* Post-Booking Confirmation & Immediate Safepay Payment Modal */}
      <Modal
        visible={Boolean(createdBooking)}
        transparent
        animationType="fade"
        onRequestClose={() => setCreatedBooking(null)}
      >
        {createdBooking && (
          <View style={[styles.modalOverlay, { backgroundColor: tokens.overlay }]}>
            <Card p="xl" style={{ width: '100%', maxWidth: 430 }}>
              <VStack space="md">
                <VStack space="xs" align="center">
                  <Box p="md" rounded="full" bg={tokens.successSoft}>
                    <Feather name="check-circle" size={30} color={tokens.success} />
                  </Box>
                  <Heading size="xl" center>Booking Requested!</Heading>
                  <UIText size="xs" tone="muted" center>
                    {createdBooking.petName} is now reserved at {createdBooking.shelterName}.
                  </UIText>
                </VStack>

                <Card p="md" variant="filled">
                  <VStack space="xs">
                    <HStack justify="space-between">
                      <UIText size="xs" tone="muted">Stay Duration</UIText>
                      <UIText size="xs" bold>{createdBooking.nights} night{createdBooking.nights === 1 ? '' : 's'}</UIText>
                    </HStack>
                    <HStack justify="space-between">
                      <UIText size="xs" tone="muted">Pickup Option</UIText>
                      <UIText size="xs" bold>{createdBooking.pickupOption}</UIText>
                    </HStack>
                    <HStack justify="space-between">
                      <UIText size="xs" tone="muted">Total Amount</UIText>
                      <UIText size="sm" bold tone="primary">
                        PKR {createdBooking.totalAmount.toLocaleString()}
                      </UIText>
                    </HStack>
                  </VStack>
                </Card>

                <UIButton
                  title="Pay Online via Safepay"
                  leftIcon="credit-card"
                  loading={payingSafepay}
                  onPress={handlePayNowSafepay}
                  fullWidth
                />
                <UIButton
                  title="View in My Sheltered Pets"
                  action="outline"
                  leftIcon="home"
                  onPress={() => {
                    setCreatedBooking(null);
                    if (onBookingComplete) onBookingComplete();
                    else onBack();
                  }}
                  fullWidth
                />
              </VStack>
            </Card>
          </View>
        )}
      </Modal>

      {/* In-App Safepay WebView for Immediate Shelter Payment */}
      <SafepayModal
        visible={Boolean(safepaySession)}
        checkoutUrl={safepaySession?.url}
        tracker={safepaySession?.tracker}
        orderId={safepaySession?.bookingId}
        amount={safepaySession?.amount}
        title={`Pay ${shelter.name}`}
        verifyUrl={
          safepaySession?.tracker
            ? `${API_URL}/api/shelter/user/bookings/verify-payment/${encodeURIComponent(safepaySession.tracker)}`
            : ''
        }
        verifyUrlBuilder={(trk) =>
          `${API_URL}/api/shelter/user/bookings/verify-payment/${encodeURIComponent(trk)}`
        }
        returnBaseUrl={`${API_URL}/api/checkout/mobile-return`}
        authHeaders={authHeaders()}
        onVerifiedSuccess={() => {
          setSafepaySession(null);
          setCreatedBooking(null);
          Alert.alert('Payment Confirmed', 'Your shelter stay payment has been verified via Safepay.');
          if (onBookingComplete) onBookingComplete();
        }}
        onCancel={() => setSafepaySession(null)}
        onFailure={() => {}}
      />
    </Box>
  );
}

const styles = StyleSheet.create({
  bannerWrap: {
    width: '100%',
    height: 210,
    position: 'relative',
    backgroundColor: '#0F172A',
  },
  bannerImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  bannerScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
  },
  backFloatBtn: {
    position: 'absolute',
    top: 14,
    left: 14,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerBottomRow: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stickyFooter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
  },
  modalOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  petSelectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  dateInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 13.5,
  },
  notesInput: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    minHeight: 68,
    textAlignVertical: 'top',
    fontSize: 13.5,
  },
});
