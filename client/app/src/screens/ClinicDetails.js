import API_URL from '../config';
import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  View,
  ScrollView,
  TouchableOpacity,
  Image,
  Modal,
  Alert,
  Linking,
} from 'react-native';
import { Feather, FontAwesome } from '@expo/vector-icons';
import DatePickerField from '../components/DatePickerField';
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
  SkeletonBox,
  useUITheme,
} from '../components/ui';

export default function ClinicDetails({ user, clinicId, onBack }) {
  const { tokens } = useUITheme();
  const [clinic, setClinic] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [userPets, setUserPets] = useState([]);

  // Appointment Booking Modal states
  const [isBookModalVisible, setIsBookModalVisible] = useState(false);
  const [selectedPetId, setSelectedPetId] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [appointmentDate, setAppointmentDate] = useState('');
  const [appointmentTime, setAppointmentTime] = useState('10:00 AM');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const userId = user?._id || user?.id;
  const resolvedClinicId =
    typeof clinicId === 'object' && clinicId !== null
      ? String(clinicId.clinicId || clinicId.googlePlaceId || clinicId.placeId || clinicId.id || clinicId._id || '')
      : String(clinicId || '');

  const fetchDetails = useCallback(async () => {
    if (!resolvedClinicId) {
      setError('Invalid clinic identifier.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const headers = {};
      if (userId) headers['x-requester-id'] = String(userId);
      if (user?.token) headers.Authorization = `Bearer ${user.token}`;

      const [clinicRes, petsRes] = await Promise.all([
        fetch(`${API_URL}/api/clinics/${encodeURIComponent(resolvedClinicId)}`, { headers }),
        userId ? fetch(`${API_URL}/api/pets/owner/${userId}`, { headers }).catch(() => null) : Promise.resolve(null),
      ]);

      if (!clinicRes.ok) {
        throw new Error('Could not load clinic details.');
      }
      const data = await clinicRes.json();
      setClinic(data);
      setSelectedServiceId(data.services?.length > 0 ? data.services[0].id : '');
      setSelectedDoctorId(data.doctors?.length > 0 ? data.doctors[0].id : '');

      if (petsRes && petsRes.ok) {
        const pData = await petsRes.json();
        const list = Array.isArray(pData) ? pData : [];
        setUserPets(list);
        if (list.length > 0) setSelectedPetId(list[0]._id || list[0].id);
      }
    } catch (err) {
      setError(err.message || 'Unable to load clinic profile.');
    } finally {
      setLoading(false);
    }
  }, [resolvedClinicId, userId, user?.token]);

  useEffect(() => {
    fetchDetails();
  }, [fetchDetails]);

  const handleBookingRequest = async () => {
    if (!selectedPetId || !appointmentDate || !appointmentTime) {
      Alert.alert('Required Fields', 'Please select your pet, appointment date, and time slot.');
      return;
    }
    if (!clinic?.clinicId && !clinic?.id) {
      Alert.alert('Unavailable', 'Online booking is only available for PetLink connected clinics.');
      return;
    }
    setSubmitting(true);
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (userId) headers['x-requester-id'] = String(userId);
      if (user?.token) headers.Authorization = `Bearer ${user.token}`;

      const res = await fetch(`${API_URL}/api/clinics/appointments`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          clinicId: clinic.clinicId || clinic.id,
          serviceId: selectedServiceId || null,
          doctorId: selectedDoctorId || null,
          petId: selectedPetId,
          appointmentDate,
          appointmentTime,
          notes: notes.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Could not request appointment.');
      Alert.alert('Appointment Requested', 'Your veterinary appointment request has been submitted.');
      setIsBookModalVisible(false);
      setNotes('');
    } catch (err) {
      Alert.alert('Booking Failed', err.message || 'Unable to submit appointment request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDirections = () => {
    if (!clinic) return;
    const query = encodeURIComponent(`${clinic.name} ${clinic.formattedAddress || ''}`);
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`).catch(() => {});
  };

  const handleGoogleReviews = () => {
    if (!clinic) return;
    const query = encodeURIComponent(`${clinic.name} veterinary clinic reviews`);
    Linking.openURL(`https://www.google.com/search?q=${query}`).catch(() => {});
  };

  const handlePhone = () => {
    if (!clinic?.phone) return;
    Linking.openURL(`tel:${clinic.phone}`).catch(() => Alert.alert('Error', 'Could not initiate phone call.'));
  };

  const handleWebsite = () => {
    if (!clinic?.website) return;
    Linking.openURL(clinic.website).catch(() => Alert.alert('Error', 'Could not open website URL.'));
  };

  if (loading) {
    return (
      <Box flex={1} bg="bg" p="lg">
        <VStack space="md">
          <SkeletonBox height={180} radius={16} />
          <SkeletonBox width="70%" height={22} />
          <SkeletonBox height={110} radius={16} />
        </VStack>
      </Box>
    );
  }

  if (error || !clinic) {
    return (
      <Box flex={1} bg="bg" p="lg" style={{ justifyContent: 'center' }}>
        <Card p="xl" variant="outline">
          <VStack space="md" align="center">
            <Feather name="alert-circle" size={28} color={tokens.danger} />
            <Heading size="md" center>{error || 'Clinic not found'}</Heading>
            <HStack space="sm">
              <UIButton title="Go Back" action="secondary" onPress={onBack} />
              <UIButton title="Retry" onPress={fetchDetails} />
            </HStack>
          </VStack>
        </Card>
      </Box>
    );
  }

  const timeSlots = ['09:00 AM', '10:00 AM', '12:00 PM', '03:00 PM', '05:00 PM', '07:00 PM'];
  const hoursList =
    Array.isArray(clinic.weekdayDescriptions) && clinic.weekdayDescriptions.length > 0
      ? clinic.weekdayDescriptions
      : ['Monday - Saturday: 09:00 AM - 09:00 PM'];

  return (
    <Box flex={1} bg="bg">
      {/* Header */}
      <Box px="lg" py="md" bg="surface" style={{ borderBottomWidth: 1, borderBottomColor: tokens.border }}>
        <HStack space="md" align="center">
          <TouchableOpacity
            onPress={onBack}
            style={[styles.backBtn, { backgroundColor: tokens.surfaceSubtle }]}
          >
            <Feather name="arrow-left" size={18} color={tokens.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Heading size="md" numberOfLines={1}>{clinic.name}</Heading>
            <UIText size="xs" tone="muted" numberOfLines={1}>
              {clinic.connected ? 'PetLink Connected Clinic' : 'Veterinary Directory'}
            </UIText>
          </View>
          <Badge label={clinic.connected ? 'Verified' : 'Directory'} action={clinic.connected ? 'success' : 'muted'} />
        </HStack>
      </Box>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 96 }} showsVerticalScrollIndicator={false}>
        {/* Identity & Contact Actions Card */}
        <Card p="lg">
          <VStack space="md">
            <View>
              <Heading size="xl">{clinic.name}</Heading>
              <HStack space="xs" align="center" style={{ marginTop: 4 }}>
                <Feather name="map-pin" size={13} color={tokens.textMuted} />
                <UIText size="xs" tone="muted" style={{ flex: 1 }}>
                  {clinic.formattedAddress || clinic.address || 'Pakistan'}
                </UIText>
              </HStack>
            </View>

            {clinic.rating ? (
              <HStack space="xs" align="center">
                <FontAwesome name="star" size={14} color="#F59E0B" />
                <UIText size="sm" bold>{clinic.rating}</UIText>
                <UIText size="xs" tone="muted">({clinic.reviewCount || 0} reviews)</UIText>
              </HStack>
            ) : null}

            <HStack space="sm" wrap>
              <UIButton title="Directions" size="sm" leftIcon="navigation" onPress={handleDirections} style={{ flex: 1 }} />
              <UIButton title="Reviews" size="sm" action="outline" rightIcon="external-link" onPress={handleGoogleReviews} style={{ flex: 1 }} />
            </HStack>

            {(clinic.phone || clinic.website) && (
              <HStack space="sm">
                {clinic.phone && (
                  <UIButton title="Call Clinic" size="sm" action="secondary" leftIcon="phone" onPress={handlePhone} style={{ flex: 1 }} />
                )}
                {clinic.website && (
                  <UIButton title="Website" size="sm" action="secondary" leftIcon="globe" onPress={handleWebsite} style={{ flex: 1 }} />
                )}
              </HStack>
            )}
          </VStack>
        </Card>

        {/* About Card */}
        <Card p="lg">
          <VStack space="xs">
            <Heading size="md">About Clinic</Heading>
            <UIText size="sm" tone="secondary" style={{ lineHeight: 20 }}>
              {clinic.description || `Veterinary clinic located at ${clinic.formattedAddress || 'your area'}.`}
            </UIText>
          </VStack>
        </Card>

        {/* Doctors (Connected Clinics) */}
        {clinic.connected && Array.isArray(clinic.doctors) && clinic.doctors.length > 0 && (
          <Card p="lg">
            <VStack space="sm">
              <Heading size="md">Veterinary Doctors</Heading>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                {clinic.doctors.map((d) => (
                  <Box key={d.id} p="md" rounded="md" bg="subtle" border style={{ width: 150, alignItems: 'center' }}>
                    {d.image ? (
                      <Image source={{ uri: d.image }} style={styles.docImg} />
                    ) : (
                      <Box rounded="full" bg={tokens.primarySoft} style={styles.docFallback}>
                        <Feather name="user" size={20} color={tokens.primary} />
                      </Box>
                    )}
                    <UIText size="xs" bold center numberOfLines={1} style={{ marginTop: 6 }}>{d.name}</UIText>
                    <UIText size="2xs" tone="muted" center numberOfLines={1}>{d.specialization}</UIText>
                  </Box>
                ))}
              </ScrollView>
            </VStack>
          </Card>
        )}

        {/* Services (Connected Clinics) */}
        {clinic.connected && Array.isArray(clinic.services) && clinic.services.length > 0 && (
          <Card p="lg">
            <VStack space="sm">
              <Heading size="md">Services &amp; Fees</Heading>
              {clinic.services.map((s, idx) => (
                <View key={s.id || idx}>
                  <HStack justify="space-between" align="center" style={{ paddingVertical: 6 }}>
                    <View style={{ flex: 1 }}>
                      <UIText size="sm" bold>{s.name}</UIText>
                      {s.duration ? <UIText size="2xs" tone="muted">{s.duration} mins</UIText> : null}
                    </View>
                    <UIText size="sm" bold tone="primary">PKR {Number(s.price || 0).toLocaleString()}</UIText>
                  </HStack>
                  {idx < clinic.services.length - 1 ? <Divider /> : null}
                </View>
              ))}
            </VStack>
          </Card>
        )}

        {/* Opening Hours */}
        <Card p="lg">
          <VStack space="xs">
            <Heading size="md" style={{ marginBottom: 4 }}>Opening Hours</Heading>
            {hoursList.map((desc, idx) => (
              <HStack key={idx} space="xs" align="center" style={{ paddingVertical: 3 }}>
                <Feather name="clock" size={13} color={tokens.primary} />
                <UIText size="xs" tone="secondary">{desc}</UIText>
              </HStack>
            ))}
          </VStack>
        </Card>
      </ScrollView>

      {/* Footer CTA for Connected Clinics */}
      {clinic.connected && (
        <Box px="lg" py="md" bg="surface" style={[styles.footer, { borderTopColor: tokens.border }]}>
          <UIButton title="Book Appointment" leftIcon="calendar" onPress={() => setIsBookModalVisible(true)} fullWidth />
        </Box>
      )}

      {/* Appointment Booking Modal */}
      <Modal visible={isBookModalVisible} transparent animationType="slide" onRequestClose={() => setIsBookModalVisible(false)}>
        <View style={[styles.modalOverlay, { backgroundColor: tokens.overlay }]}>
          <Card p="xl" style={{ width: '100%', maxWidth: 450, maxHeight: '86%' }}>
            <HStack justify="space-between" align="center" style={{ marginBottom: 12 }}>
              <Heading size="lg">Request Appointment</Heading>
              <TouchableOpacity onPress={() => setIsBookModalVisible(false)}>
                <Feather name="x" size={20} color={tokens.textMuted} />
              </TouchableOpacity>
            </HStack>
            <ScrollView showsVerticalScrollIndicator={false}>
              <VStack space="md">
                <VStack space="xs">
                  <UIText size="xs" bold tone="secondary">SELECT PET</UIText>
                  {userPets.length === 0 ? (
                    <Box p="md" rounded="md" bg="subtle" border>
                      <UIText size="xs" tone="muted">
                        No pet profiles found. Add a pet under the My Pets tab first to book an appointment.
                      </UIText>
                    </Box>
                  ) : (
                    <HStack space="xs" wrap>
                      {userPets.map((p) => {
                        const pid = p._id || p.id;
                        const active = selectedPetId === pid;
                        return (
                          <TouchableOpacity
                            key={pid}
                            onPress={() => setSelectedPetId(pid)}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: active ? tokens.primarySoft : tokens.surfaceSubtle,
                                borderColor: active ? tokens.primary : tokens.border,
                              },
                            ]}
                          >
                            <UIText size="xs" bold tone={active ? 'primary' : 'secondary'}>{p.name}</UIText>
                          </TouchableOpacity>
                        );
                      })}
                    </HStack>
                  )}
                </VStack>

                {/* Service Selection (Optional if clinic has no listed services) */}
                {Array.isArray(clinic.services) && clinic.services.length > 0 ? (
                  <VStack space="xs">
                    <UIText size="xs" bold tone="secondary">SELECT SERVICE</UIText>
                    <HStack space="xs" wrap>
                      {clinic.services.map((svc) => {
                        const sid = svc.id || svc._id;
                        const active = selectedServiceId === sid;
                        return (
                          <TouchableOpacity
                            key={sid}
                            onPress={() => setSelectedServiceId(sid)}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: active ? tokens.primarySoft : tokens.surfaceSubtle,
                                borderColor: active ? tokens.primary : tokens.border,
                              },
                            ]}
                          >
                            <UIText size="xs" bold tone={active ? 'primary' : 'secondary'}>
                              {svc.name}{svc.price ? ` (PKR ${Number(svc.price).toLocaleString()})` : ''}
                            </UIText>
                          </TouchableOpacity>
                        );
                      })}
                    </HStack>
                  </VStack>
                ) : (
                  <UIText size="2xs" tone="muted">
                    General Consultation (no specific services listed by this clinic yet).
                  </UIText>
                )}

                {/* Doctor Selection (Optional) */}
                {Array.isArray(clinic.doctors) && clinic.doctors.length > 0 ? (
                  <VStack space="xs">
                    <UIText size="xs" bold tone="secondary">PREFERRED VETERINARIAN (OPTIONAL)</UIText>
                    <HStack space="xs" wrap>
                      <TouchableOpacity
                        onPress={() => setSelectedDoctorId('')}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: !selectedDoctorId ? tokens.primarySoft : tokens.surfaceSubtle,
                            borderColor: !selectedDoctorId ? tokens.primary : tokens.border,
                          },
                        ]}
                      >
                        <UIText size="xs" bold tone={!selectedDoctorId ? 'primary' : 'secondary'}>
                          Any Available
                        </UIText>
                      </TouchableOpacity>
                      {clinic.doctors.map((doc) => {
                        const did = doc.id || doc._id;
                        const active = selectedDoctorId === did;
                        return (
                          <TouchableOpacity
                            key={did}
                            onPress={() => setSelectedDoctorId(did)}
                            style={[
                              styles.chip,
                              {
                                backgroundColor: active ? tokens.primarySoft : tokens.surfaceSubtle,
                                borderColor: active ? tokens.primary : tokens.border,
                              },
                            ]}
                          >
                            <UIText size="xs" bold tone={active ? 'primary' : 'secondary'}>
                              {doc.name}
                            </UIText>
                          </TouchableOpacity>
                        );
                      })}
                    </HStack>
                  </VStack>
                ) : null}

                <DatePickerField
                  label="Appointment Date"
                  value={appointmentDate}
                  onChange={setAppointmentDate}
                  minDate={new Date()}
                  placeholder="Select visit date"
                />

                <VStack space="xs">
                  <UIText size="xs" bold tone="secondary">TIME SLOT</UIText>
                  <HStack space="xs" wrap>
                    {timeSlots.map((slot) => {
                      const active = appointmentTime === slot;
                      return (
                        <TouchableOpacity
                          key={slot}
                          onPress={() => setAppointmentTime(slot)}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? tokens.primarySoft : tokens.surfaceSubtle,
                              borderColor: active ? tokens.primary : tokens.border,
                            },
                          ]}
                        >
                          <UIText size="xs" bold tone={active ? 'primary' : 'secondary'}>{slot}</UIText>
                        </TouchableOpacity>
                      );
                    })}
                  </HStack>
                </VStack>

                <UIInput label="Notes (Optional)" value={notes} onChangeText={setNotes} placeholder="Symptoms or checkup reason..." />

                <UIButton
                  title="Submit Appointment"
                  loading={submitting}
                  disabled={userPets.length === 0}
                  onPress={handleBookingRequest}
                  fullWidth
                />
              </VStack>
            </ScrollView>
          </Card>
        </View>
      </Modal>
    </Box>
  );
}

const styles = StyleSheet.create({
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docImg: {
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  docFallback: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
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
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1.5,
  },
});
