import API_URL from '../config';
import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  View,
  Image,
  TouchableOpacity,
  ScrollView,
  Modal,
  Alert,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import PetImage from '../components/PetImage';
import DatePickerField from '../components/DatePickerField';
import { uploadUriToCloudinary } from '../utils/uploadMedia';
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

function InfoRow({ label, value, isLast = false }) {
  const { tokens } = useUITheme();
  return (
    <View
      style={[
        styles.infoRow,
        !isLast && { borderBottomWidth: StyleSheet.hairlineWidth || 1, borderBottomColor: tokens.border },
      ]}
    >
      <UIText size="xs" tone="muted">{label}</UIText>
      <UIText size="xs" bold style={{ maxWidth: '62%', textAlign: 'right' }}>
        {value || 'N/A'}
      </UIText>
    </View>
  );
}

export default function PetDetails({ user, petId, onBack, onEdit, onDeleteSuccess }) {
  const { tokens } = useUITheme();
  const [pet, setPet] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeModal, setActiveModal] = useState(null); // 'health' | 'vaccine' | 'medical' | 'delete'
  const [behaviourExpanded, setBehaviourExpanded] = useState(false);
  const [locationExpanded, setLocationExpanded] = useState(false);
  const [savingRecord, setSavingRecord] = useState(false);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);

  // Vaccine Form
  const [vName, setVName] = useState('');
  const [vDose, setVDose] = useState('');
  const [vDate, setVDate] = useState('');
  const [vNextDate, setVNextDate] = useState('');
  const [vVet, setVVet] = useState('');
  const [vNotes, setVNotes] = useState('');

  // Medical Form
  const [mDisease, setMDisease] = useState('');
  const [mSymptoms, setMSymptoms] = useState('');
  const [mDiagnosis, setMDiagnosis] = useState('');
  const [mTreatment, setMTreatment] = useState('');
  const [mMedicine, setMMedicine] = useState('');
  const [mDoctor, setMDoctor] = useState('');
  const [mClinic, setMClinic] = useState('');
  const [mVisitDate, setMVisitDate] = useState('');
  const [mNextVisit, setMNextVisit] = useState('');
  const [mAttachment, setMAttachment] = useState('');

  const userId = user?._id || user?.id;

  const authHeaders = useCallback(() => {
    const headers = { 'Content-Type': 'application/json' };
    if (userId) headers['x-requester-id'] = userId;
    if (user?.token) headers.Authorization = `Bearer ${user.token}`;
    return headers;
  }, [userId, user?.token]);

  const fetchPetDetails = useCallback(async () => {
    if (!petId) return;
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_URL}/api/pets/${petId}`, { headers: authHeaders() });
      const data = await response.json();
      if (response.ok) {
        setPet(data);
      } else {
        setError(data.message || 'Companion profile not found.');
      }
    } catch (err) {
      setError('Unable to load pet details.');
    } finally {
      setLoading(false);
    }
  }, [petId, authHeaders]);

  useEffect(() => {
    fetchPetDetails();
  }, [fetchPetDetails]);

  const ownerId = pet && (pet.ownerId || (typeof pet.owner === 'string' ? pet.owner : pet.owner?._id || pet.owner?.id));
  const isOwner = Boolean(userId && ownerId && String(ownerId) === String(userId));
  const isInShelter = String(pet?.activeStatus || '').toUpperCase() === 'IN_SHELTER';

  const handleDelete = async () => {
    if (isInShelter) {
      Alert.alert('Protected Pet', 'This pet is currently checked into a shelter and cannot be deleted.');
      setActiveModal(null);
      return;
    }
    try {
      const response = await fetch(`${API_URL}/api/pets/${petId}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (response.ok) {
        setActiveModal(null);
        onDeleteSuccess();
      } else {
        const data = await response.json().catch(() => ({}));
        Alert.alert('Error', data.message || 'Failed to delete companion profile.');
      }
    } catch {
      Alert.alert('Error', 'Network error while deleting pet.');
    }
  };

  const handleAddVaccine = async () => {
    if (!vName.trim() || !vDate.trim()) {
      Alert.alert('Required', 'Vaccine Name and Date are required.');
      return;
    }
    setSavingRecord(true);
    try {
      const response = await fetch(`${API_URL}/api/pets/${petId}/vaccine`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          vaccineName: vName.trim(),
          dose: vDose.trim(),
          date: vDate.trim(),
          nextDueDate: vNextDate.trim(),
          veterinarian: vVet.trim(),
          notes: vNotes.trim(),
        }),
      });
      if (response.ok) {
        setVName(''); setVDose(''); setVDate(''); setVNextDate(''); setVVet(''); setVNotes('');
        setActiveModal('health');
        fetchPetDetails();
      } else {
        Alert.alert('Error', 'Failed to save vaccine record.');
      }
    } catch {
      Alert.alert('Error', 'Network error saving vaccine record.');
    } finally {
      setSavingRecord(false);
    }
  };

  const handleAddMedical = async () => {
    if (!mDisease.trim() || !mVisitDate.trim()) {
      Alert.alert('Required', 'Condition / Disease and Visit Date are required.');
      return;
    }
    setSavingRecord(true);
    try {
      const response = await fetch(`${API_URL}/api/pets/${petId}/medical-record`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          disease: mDisease.trim(),
          symptoms: mSymptoms.trim(),
          diagnosis: mDiagnosis.trim(),
          treatment: mTreatment.trim(),
          medicine: mMedicine.trim(),
          doctor: mDoctor.trim(),
          clinic: mClinic.trim(),
          visitDate: mVisitDate.trim(),
          nextVisitDate: mNextVisit.trim(),
          attachments: mAttachment ? [mAttachment] : [],
        }),
      });
      if (response.ok) {
        setMDisease(''); setMSymptoms(''); setMDiagnosis(''); setMTreatment('');
        setMMedicine(''); setMDoctor(''); setMClinic(''); setMVisitDate(''); setMNextVisit(''); setMAttachment('');
        setActiveModal('health');
        fetchPetDetails();
      } else {
        Alert.alert('Error', 'Failed to save medical history.');
      }
    } catch {
      Alert.alert('Error', 'Network error saving medical record.');
    } finally {
      setSavingRecord(false);
    }
  };

  const handlePickAttachment = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Needed', 'Please allow photo library access to attach a lab report.');
      return;
    }
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.8,
      });
      if (!result.canceled && result.assets?.[0]?.uri) {
        setUploadingAttachment(true);
        const uploadedUrl = await uploadUriToCloudinary(result.assets[0].uri, 'petlink/medical-records');
        if (!uploadedUrl) throw new Error('Upload failed');
        setMAttachment(uploadedUrl);
      }
    } catch {
      Alert.alert('Upload Failed', 'Could not upload report attachment. Please try again.');
    } finally {
      setUploadingAttachment(false);
    }
  };

  if (loading) {
    return (
      <Box flex={1} bg="bg" p="lg">
        <VStack space="md">
          <SkeletonBox height={220} radius={18} />
          <SkeletonBox width="60%" height={22} />
          <SkeletonBox height={140} radius={16} />
        </VStack>
      </Box>
    );
  }

  if (error || !pet) {
    return (
      <Box flex={1} bg="bg" p="lg" style={{ justifyContent: 'center' }}>
        <Card p="xl" variant="outline">
          <VStack space="md" align="center">
            <Feather name="alert-circle" size={28} color={tokens.danger} />
            <Heading size="md" center>{error || 'Companion profile not found.'}</Heading>
            <UIButton title="Go Back" action="secondary" onPress={onBack} />
          </VStack>
        </Card>
      </Box>
    );
  }

  const vaccines = Array.isArray(pet.vaccinations) ? pet.vaccinations : [];
  const medRecords = Array.isArray(pet.medicalRecords) ? pet.medicalRecords : [];

  return (
    <Box flex={1} bg="bg">
      {/* Header */}
      <Box px="lg" py="md" bg="surface" style={{ borderBottomWidth: 1, borderBottomColor: tokens.border }}>
        <HStack justify="space-between" align="center">
          <TouchableOpacity onPress={onBack}>
            <HStack space="xs" align="center">
              <Feather name="arrow-left" size={18} color={tokens.text} />
              <Heading size="sm">Companion Profile</Heading>
            </HStack>
          </TouchableOpacity>
          {isOwner && (
            <HStack space="xs">
              <TouchableOpacity
                onPress={() => onEdit(pet._id || pet.id)}
                style={[styles.iconPill, { backgroundColor: tokens.primarySoft }]}
              >
                <Feather name="edit-2" size={15} color={tokens.primary} />
              </TouchableOpacity>
              {!isInShelter && (
                <TouchableOpacity
                  onPress={() => setActiveModal('delete')}
                  style={[styles.iconPill, { backgroundColor: tokens.dangerSoft }]}
                >
                  <Feather name="trash-2" size={15} color={tokens.danger} />
                </TouchableOpacity>
              )}
            </HStack>
          )}
        </HStack>
      </Box>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 36 }} showsVerticalScrollIndicator={false}>
        {/* Hero Card */}
        <Card p="none" style={{ overflow: 'hidden' }}>
          <View style={styles.heroImgWrap}>
            <PetImage src={pet.image} imageSettings={pet.imageSettings} type="hero" />
            <View style={styles.heroBadgeOverlay}>
              <Badge
                label={String(pet.activeStatus || 'ACTIVE').replace('_', ' ')}
                action={isInShelter ? 'warning' : 'info'}
              />
              {pet.isVaccinated && <Badge label="Vaccinated" action="success" icon="check-circle" />}
            </View>
          </View>

          <Box p="lg">
            <VStack space="md">
              <View>
                <Heading size="xl">{pet.name}</Heading>
                <UIText size="sm" tone="muted">{pet.breed} • {pet.species}</UIText>
              </View>

              {isInShelter && (
                <Box
                  p="sm"
                  rounded="md"
                  style={{
                    backgroundColor: tokens.warningSoft,
                    borderWidth: 1,
                    borderColor: tokens.warningBorder,
                  }}
                >
                  <HStack space="xs" align="center">
                    <Feather name="home" size={14} color={tokens.warning} />
                    <UIText size="xs" bold tone="warning" style={{ flex: 1 }}>
                      Currently staying in a verified PetLink boarding shelter.
                    </UIText>
                  </HStack>
                </Box>
              )}

              <HStack space="sm">
                <UIButton
                  title="Health Vault"
                  size="sm"
                  leftIcon="heart"
                  onPress={() => setActiveModal('health')}
                  style={{ flex: 1 }}
                />
                {isOwner && (
                  <UIButton
                    title="Add Vaccine"
                    size="sm"
                    action="outline"
                    leftIcon="plus-circle"
                    onPress={() => setActiveModal('vaccine')}
                    style={{ flex: 1 }}
                  />
                )}
              </HStack>
            </VStack>
          </Box>
        </Card>

        {/* Basic Info */}
        <Card p="lg">
          <VStack space="xs">
            <Heading size="md" style={{ marginBottom: 4 }}>Basic Information</Heading>
            <InfoRow label="Age" value={pet.age} />
            <InfoRow label="Gender" value={pet.gender} />
            <InfoRow label="Weight" value={pet.weight} />
            <InfoRow label="Color" value={pet.color} />
            <InfoRow label="Size" value={pet.size} />
            <InfoRow label="Microchip ID" value={pet.microchipNumber} isLast />
          </VStack>
        </Card>

        {/* Collapsible Behaviour & Personality */}
        <Card p="lg">
          <TouchableOpacity onPress={() => setBehaviourExpanded((v) => !v)} activeOpacity={0.75}>
            <HStack justify="space-between" align="center">
              <HStack space="sm" align="center">
                <Feather name="heart" size={16} color={tokens.primary} />
                <Heading size="md">Behaviour &amp; Care</Heading>
              </HStack>
              <Feather name={behaviourExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={tokens.textMuted} />
            </HStack>
          </TouchableOpacity>

          {behaviourExpanded && (
            <VStack space="xs" style={{ marginTop: 12 }}>
              <UIText size="xs" tone="secondary" style={{ marginBottom: 6, lineHeight: 18 }}>
                {pet.aboutPet || 'No biography registered.'}
              </UIText>
              <InfoRow label="Friendly with Kids" value={pet.friendlyWithKids ? 'Yes' : 'No'} />
              <InfoRow label="Friendly with Pets" value={pet.friendlyWithPets ? 'Yes' : 'No'} />
              <InfoRow label="Training Level" value={pet.trainingLevel} />
              <InfoRow label="Food Preference" value={pet.foodPreference} />
              <InfoRow label="Neutered / Spayed" value={pet.neuteredSpayed ? 'Yes' : 'No'} isLast />
            </VStack>
          )}
        </Card>

        {/* Collapsible Location */}
        <Card p="lg">
          <TouchableOpacity onPress={() => setLocationExpanded((v) => !v)} activeOpacity={0.75}>
            <HStack justify="space-between" align="center">
              <HStack space="sm" align="center">
                <Feather name="map-pin" size={16} color={tokens.primary} />
                <Heading size="md">Location Details</Heading>
              </HStack>
              <Feather name={locationExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={tokens.textMuted} />
            </HStack>
          </TouchableOpacity>

          {locationExpanded && (
            <VStack space="xs" style={{ marginTop: 12 }}>
              <InfoRow label="City" value={pet.city} />
              <InfoRow label="Province" value={pet.province} />
              <InfoRow label="Address" value={pet.address} isLast />
            </VStack>
          )}
        </Card>
      </ScrollView>

      {/* Health Vault Modal (Vaccines & Medical History) */}
      <Modal visible={activeModal === 'health'} transparent animationType="slide" onRequestClose={() => setActiveModal(null)}>
        <View style={[styles.modalOverlay, { backgroundColor: tokens.overlay }]}>
          <Card p="xl" style={{ width: '100%', maxWidth: 460, maxHeight: '86%' }}>
            <HStack justify="space-between" align="center" style={{ marginBottom: 12 }}>
              <Heading size="lg">Health &amp; Vaccine Vault</Heading>
              <TouchableOpacity onPress={() => setActiveModal(null)}>
                <Feather name="x" size={20} color={tokens.textMuted} />
              </TouchableOpacity>
            </HStack>

            <ScrollView showsVerticalScrollIndicator={false}>
              <VStack space="md">
                <Card p="md" variant="filled">
                  <VStack space="xs">
                    <InfoRow label="Vaccinated" value={pet.isVaccinated ? 'Yes' : 'No'} />
                    <InfoRow label="Last Vaccine" value={pet.vaccinationDate} />
                    <InfoRow label="Next Booster" value={pet.nextVaccinationDate} />
                    <InfoRow label="Allergies" value={pet.allergies} />
                    <InfoRow label="Blood Group" value={pet.bloodGroup} isLast />
                  </VStack>
                </Card>

                <HStack justify="space-between" align="center">
                  <Heading size="sm">Vaccinations ({vaccines.length})</Heading>
                  {isOwner && (
                    <UIButton title="Add" size="sm" leftIcon="plus" onPress={() => setActiveModal('vaccine')} />
                  )}
                </HStack>
                {vaccines.length === 0 ? (
                  <UIText size="xs" tone="muted">No detailed vaccination entries added yet.</UIText>
                ) : (
                  vaccines.map((v, i) => (
                    <Box key={v._id || i} p="md" rounded="md" bg="subtle" border>
                      <Heading size="xs">{v.vaccineName}</Heading>
                      <UIText size="xs" tone="muted">
                        Date: {v.date}{v.nextDueDate ? ` • Next: ${v.nextDueDate}` : ''}
                      </UIText>
                      {v.veterinarian ? <UIText size="xs" tone="secondary">Vet: {v.veterinarian}</UIText> : null}
                    </Box>
                  ))
                )}

                <Divider />

                <HStack justify="space-between" align="center">
                  <Heading size="sm">Medical Visits ({medRecords.length})</Heading>
                  {isOwner && (
                    <UIButton title="Add" size="sm" action="outline" leftIcon="plus" onPress={() => setActiveModal('medical')} />
                  )}
                </HStack>
                {medRecords.length === 0 ? (
                  <UIText size="xs" tone="muted">No clinical visits recorded yet.</UIText>
                ) : (
                  medRecords.map((m, i) => (
                    <Box key={m._id || i} p="md" rounded="md" bg="subtle" border>
                      <Heading size="xs">{m.disease}</Heading>
                      <UIText size="xs" tone="muted">
                        Visit: {m.visitDate}{m.nextVisitDate ? ` • Follow-up: ${m.nextVisitDate}` : ''}
                      </UIText>
                      {m.doctor || m.clinic ? (
                        <UIText size="xs" tone="secondary">
                          {[m.doctor, m.clinic].filter(Boolean).join(' • ')}
                        </UIText>
                      ) : null}
                      {m.treatment ? <UIText size="xs" tone="secondary">Treatment: {m.treatment}</UIText> : null}
                      {m.medicine ? <UIText size="xs" tone="secondary">Medicine: {m.medicine}</UIText> : null}
                    </Box>
                  ))
                )}
              </VStack>
            </ScrollView>
          </Card>
        </View>
      </Modal>

      {/* Add Vaccine Modal */}
      <Modal visible={activeModal === 'vaccine'} transparent animationType="slide" onRequestClose={() => setActiveModal(null)}>
        <View style={[styles.modalOverlay, { backgroundColor: tokens.overlay }]}>
          <Card p="xl" style={{ width: '100%', maxWidth: 440, maxHeight: '85%' }}>
            <HStack justify="space-between" align="center" style={{ marginBottom: 12 }}>
              <Heading size="lg">Add Vaccination Record</Heading>
              <TouchableOpacity onPress={() => setActiveModal(null)}>
                <Feather name="x" size={20} color={tokens.textMuted} />
              </TouchableOpacity>
            </HStack>
            <ScrollView showsVerticalScrollIndicator={false}>
              <VStack space="sm">
                <UIInput label="Vaccine Name *" value={vName} onChangeText={setVName} placeholder="e.g. Rabies, DHPP" />
                <UIInput label="Dose" value={vDose} onChangeText={setVDose} placeholder="e.g. 1st Booster" />
                <DatePickerField
                  label="Date Given *"
                  value={vDate}
                  onChange={setVDate}
                  maxDate={new Date()}
                  placeholder="Select date administered"
                  presets={[{ label: 'Today', date: new Date() }]}
                />
                <DatePickerField
                  label="Next Due Date"
                  value={vNextDate}
                  onChange={setVNextDate}
                  minDate={new Date()}
                  placeholder="Select next booster date"
                  allowClear
                  presets={[
                    { label: '+3 Months', date: new Date(Date.now() + 90 * 86400000) },
                    { label: '+6 Months', date: new Date(Date.now() + 180 * 86400000) },
                    { label: '+1 Year', date: new Date(Date.now() + 365 * 86400000) },
                  ]}
                />
                <UIInput label="Veterinarian / Clinic" value={vVet} onChangeText={setVVet} placeholder="Dr. Name or Clinic" />
                <UIInput label="Notes" value={vNotes} onChangeText={setVNotes} placeholder="Optional clinical notes" />
                <UIButton title="Save Vaccination" loading={savingRecord} onPress={handleAddVaccine} fullWidth />
              </VStack>
            </ScrollView>
          </Card>
        </View>
      </Modal>

      {/* Add Medical Record Modal */}
      <Modal visible={activeModal === 'medical'} transparent animationType="slide" onRequestClose={() => setActiveModal(null)}>
        <View style={[styles.modalOverlay, { backgroundColor: tokens.overlay }]}>
          <Card p="xl" style={{ width: '100%', maxWidth: 440, maxHeight: '86%' }}>
            <HStack justify="space-between" align="center" style={{ marginBottom: 12 }}>
              <Heading size="lg">Add Medical Visit</Heading>
              <TouchableOpacity onPress={() => setActiveModal(null)}>
                <Feather name="x" size={20} color={tokens.textMuted} />
              </TouchableOpacity>
            </HStack>
            <ScrollView showsVerticalScrollIndicator={false}>
              <VStack space="sm">
                <UIInput label="Condition / Disease *" value={mDisease} onChangeText={setMDisease} placeholder="e.g. Routine Checkup" />
                <DatePickerField
                  label="Visit Date *"
                  value={mVisitDate}
                  onChange={setMVisitDate}
                  maxDate={new Date()}
                  placeholder="Select visit date"
                  presets={[{ label: 'Today', date: new Date() }]}
                />
                <DatePickerField
                  label="Next Follow-Up Visit"
                  value={mNextVisit}
                  onChange={setMNextVisit}
                  minDate={new Date()}
                  placeholder="Optional follow-up date"
                  allowClear
                  presets={[
                    { label: '+1 Week', date: new Date(Date.now() + 7 * 86400000) },
                    { label: '+1 Month', date: new Date(Date.now() + 30 * 86400000) },
                  ]}
                />
                <UIInput label="Symptoms" value={mSymptoms} onChangeText={setMSymptoms} placeholder="Observed symptoms" />
                <UIInput label="Diagnosis" value={mDiagnosis} onChangeText={setMDiagnosis} placeholder="Vet diagnosis" />
                <UIInput label="Treatment" value={mTreatment} onChangeText={setMTreatment} placeholder="Prescribed treatment" />
                <UIInput label="Prescribed Medicine" value={mMedicine} onChangeText={setMMedicine} placeholder="Medication name & dosage" />
                <UIInput label="Veterinarian / Doctor" value={mDoctor} onChangeText={setMDoctor} placeholder="Dr. Name" />
                <UIInput label="Clinic Name" value={mClinic} onChangeText={setMClinic} placeholder="Veterinary clinic" />
                <UIButton
                  title={
                    uploadingAttachment
                      ? 'Uploading Report...'
                      : mAttachment
                      ? 'Report Attached (Change)'
                      : 'Attach Lab Report Photo'
                  }
                  action="outline"
                  leftIcon="paperclip"
                  loading={uploadingAttachment}
                  onPress={handlePickAttachment}
                  fullWidth
                />
                {mAttachment ? <Image source={{ uri: mAttachment }} style={styles.attachPreview} /> : null}
                <UIButton title="Save Medical Record" loading={savingRecord} onPress={handleAddMedical} fullWidth />
              </VStack>
            </ScrollView>
          </Card>
        </View>
      </Modal>

      {/* Confirm Delete Modal */}
      <Modal visible={activeModal === 'delete'} transparent animationType="fade" onRequestClose={() => setActiveModal(null)}>
        <View style={[styles.modalOverlay, { backgroundColor: tokens.overlay }]}>
          <Card p="xl" style={{ width: '100%', maxWidth: 380 }}>
            <VStack space="md" align="center">
              <Box p="md" rounded="full" bg={tokens.dangerSoft}>
                <Feather name="trash-2" size={24} color={tokens.danger} />
              </Box>
              <Heading size="md" center>Delete {pet.name}?</Heading>
              <UIText size="sm" tone="muted" center>
                This permanently removes the pet profile and its health records.
              </UIText>
              <HStack space="sm" style={{ width: '100%' }}>
                <UIButton title="Cancel" action="secondary" onPress={() => setActiveModal(null)} style={{ flex: 1 }} />
                <UIButton title="Delete" action="dangerSolid" onPress={handleDelete} style={{ flex: 1 }} />
              </HStack>
            </VStack>
          </Card>
        </View>
      </Modal>
    </Box>
  );
}

const styles = StyleSheet.create({
  iconPill: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroImgWrap: {
    position: 'relative',
  },
  heroBadgeOverlay: {
    position: 'absolute',
    bottom: 10,
    left: 12,
    flexDirection: 'row',
    gap: 6,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
  },
  modalOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  attachPreview: {
    width: '100%',
    height: 120,
    borderRadius: 10,
  },
});
