import API_URL from '../config';
import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  View,
  TouchableOpacity,
  ScrollView,
  Alert,
  Platform,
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
  UIButton,
  UIInput,
  UISwitchRow,
  SkeletonBox,
  ScreenHeader,
  StatusStateCard,
  useUITheme,
} from '../components/ui';

function ChipSelector({ label, options, value, onChange, disabled = false }) {
  const { tokens } = useUITheme();
  return (
    <VStack space="xs">
      <UIText size="xs" bold tone="secondary">{label}</UIText>
      <HStack space="xs" wrap>
        {options.map((opt) => {
          const val = typeof opt === 'string' ? opt : opt.value;
          const lbl = typeof opt === 'string' ? opt : opt.label;
          const active = value === val;
          return (
            <TouchableOpacity
              key={val}
              disabled={disabled}
              onPress={() => onChange(val)}
              style={[
                styles.chipBtn,
                {
                  backgroundColor: active ? tokens.primarySoft : tokens.surfaceSubtle,
                  borderColor: active ? tokens.primary : tokens.border,
                  opacity: disabled ? 0.6 : 1,
                },
              ]}
            >
              <UIText size="xs" bold tone={active ? 'primary' : 'secondary'}>{lbl}</UIText>
            </TouchableOpacity>
          );
        })}
      </HStack>
    </VStack>
  );
}

export default function PetForm({ user, petId, onCancel, onSaveSuccess }) {
  const { tokens } = useUITheme();
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Core Pet Fields
  const [name, setName] = useState('');
  const [species, setSpecies] = useState('Dog');
  const [breed, setBreed] = useState('');
  const [gender, setGender] = useState('Male');
  const [age, setAge] = useState('');
  const [weight, setWeight] = useState('');
  const [color, setColor] = useState('');
  const [size, setSize] = useState('Medium');
  const [image, setImage] = useState('');
  const [imageSettings, setImageSettings] = useState({ positionX: 50, positionY: 50, scale: 1 });

  // Health Fields
  const [isVaccinated, setIsVaccinated] = useState(false);
  const [vaccinationDate, setVaccinationDate] = useState('');
  const [nextVaccinationDate, setNextVaccinationDate] = useState('');
  const [medicalHistory, setMedicalHistory] = useState('');
  const [allergies, setAllergies] = useState('');
  const [diseases, setDiseases] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');

  // Personality & Care
  const [friendlyWithKids, setFriendlyWithKids] = useState(true);
  const [friendlyWithPets, setFriendlyWithPets] = useState(true);
  const [trainingLevel, setTrainingLevel] = useState('Basic');
  const [neuteredSpayed, setNeuteredSpayed] = useState(false);
  const [microchipNumber, setMicrochipNumber] = useState('');
  const [foodPreference, setFoodPreference] = useState('');
  const [behaviour, setBehaviour] = useState('');
  const [personality, setPersonality] = useState('');
  const [aboutPet, setAboutPet] = useState('');

  // Listing & Location
  const [adoptionStatus, setAdoptionStatus] = useState('Available');
  const [activeStatus, setActiveStatus] = useState('ACTIVE');
  const [price, setPrice] = useState('');
  const [negotiable, setNegotiable] = useState(false);
  const [country, setCountry] = useState(user?.country || 'Pakistan');
  const [province, setProvince] = useState(user?.province || 'Punjab');
  const [city, setCity] = useState(user?.city || 'Lahore');
  const [address, setAddress] = useState(user?.address || '');
  const [documents, setDocuments] = useState([]);

  const userId = user?._id || user?.id;
  const isLockedInShelter = activeStatus === 'IN_SHELTER';

  const authHeaders = useCallback(() => {
    const headers = { 'Content-Type': 'application/json' };
    if (userId) headers['x-requester-id'] = userId;
    if (user?.token) headers.Authorization = `Bearer ${user.token}`;
    return headers;
  }, [userId, user?.token]);

  const loadExistingPet = useCallback(async () => {
    if (!petId) return;
    setFetching(true);
    setFetchError('');
    try {
      const res = await fetch(`${API_URL}/api/pets/${petId}`, { headers: authHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !(data._id || data.id)) {
        throw new Error(data.message || 'Could not load pet profile for editing.');
      }
      setName(data.name || '');
      setSpecies(data.species || 'Dog');
      setBreed(data.breed || '');
      setGender(data.gender || 'Male');
      setAge(data.age || '');
      setWeight(data.weight || '');
      setColor(data.color || '');
      setSize(data.size || 'Medium');
      setImage(data.image || '');
      if (data.imageSettings) setImageSettings(data.imageSettings);
      setIsVaccinated(Boolean(data.isVaccinated));
      setVaccinationDate(data.vaccinationDate || '');
      setNextVaccinationDate(data.nextVaccinationDate || '');
      setMedicalHistory(data.medicalHistory || '');
      setAllergies(data.allergies || '');
      setDiseases(data.diseases || '');
      setBloodGroup(data.bloodGroup || '');
      setFriendlyWithKids(Boolean(data.friendlyWithKids));
      setFriendlyWithPets(Boolean(data.friendlyWithPets));
      setTrainingLevel(data.trainingLevel || 'Basic');
      setNeuteredSpayed(Boolean(data.neuteredSpayed));
      setMicrochipNumber(data.microchipNumber || '');
      setFoodPreference(data.foodPreference || '');
      setBehaviour(data.behaviour || '');
      setPersonality(data.personality || '');
      setAboutPet(data.aboutPet || '');
      setAdoptionStatus(data.adoptionStatus || 'Available');
      setActiveStatus(data.activeStatus ? String(data.activeStatus).toUpperCase() : 'ACTIVE');
      setPrice(data.price !== undefined && data.price !== null && Number(data.price) > 0 ? String(data.price) : '');
      setNegotiable(Boolean(data.negotiable));
      setCountry(data.country || 'Pakistan');
      setProvince(data.province || 'Punjab');
      setCity(data.city || 'Lahore');
      setAddress(data.address || '');
      setDocuments(Array.isArray(data.documents) ? data.documents : []);
    } catch (err) {
      setFetchError(err.message || 'Unable to load pet details.');
    } finally {
      setFetching(false);
    }
  }, [petId, authHeaders]);

  useEffect(() => {
    loadExistingPet();
  }, [loadExistingPet]);

  const handlePickMainImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Needed', 'Please allow photo library access to upload a pet photo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
    });
    if (!result.canceled) {
      try {
        setUploadingPhoto(true);
        const uploadedUrl = await uploadUriToCloudinary(result.assets[0].uri, 'petlink/pets');
        setImage(uploadedUrl);
      } catch {
        Alert.alert('Upload Failed', 'Could not upload pet photo.');
      } finally {
        setUploadingPhoto(false);
      }
    }
  };

  const handleAddDocument = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Needed', 'Please allow photo library access to attach health documents.');
      return;
    }
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.8,
      });
      if (!result.canceled && result.assets?.[0]?.uri) {
        setUploadingDoc(true);
        const uploadedUrl = await uploadUriToCloudinary(result.assets[0].uri, 'petlink/documents');
        if (!uploadedUrl) throw new Error('Document upload returned no URL.');
        setDocuments((prev) => [
          ...prev,
          { name: `doc_${Date.now()}.jpg`, fileType: 'image/jpeg', data: uploadedUrl },
        ]);
      }
    } catch {
      Alert.alert('Upload Failed', 'Could not upload health document. Please try again.');
    } finally {
      setUploadingDoc(false);
    }
  };

  const proceedSave = async () => {
    setLoading(true);
    const payload = {
      owner: userId,
      name: name.trim(),
      species,
      breed: breed.trim(),
      gender,
      age: age.trim(),
      weight: weight.trim(),
      color: color.trim(),
      size,
      isVaccinated,
      vaccinationDate: vaccinationDate.trim(),
      nextVaccinationDate: nextVaccinationDate.trim(),
      medicalHistory: medicalHistory.trim(),
      allergies: allergies.trim(),
      diseases: diseases.trim(),
      bloodGroup: bloodGroup.trim(),
      friendlyWithKids,
      friendlyWithPets,
      trainingLevel,
      neuteredSpayed,
      microchipNumber: microchipNumber.trim(),
      foodPreference: foodPreference.trim(),
      behaviour: behaviour.trim(),
      personality: personality.trim(),
      aboutPet: aboutPet.trim(),
      adoptionStatus,
      activeStatus,
      price: activeStatus === 'FOR_SALE' ? Math.max(0, Number(price) || 0) : 0,
      negotiable: activeStatus === 'FOR_SALE' ? Boolean(negotiable) : false,
      country: country.trim(),
      province: province.trim(),
      city: city.trim(),
      address: address.trim(),
      image,
      imageSettings,
      documents,
    };

    try {
      const url = petId ? `${API_URL}/api/pets/${petId}` : `${API_URL}/api/pets`;
      const res = await fetch(url, {
        method: petId ? 'PUT' : 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        Alert.alert('Saved', petId ? 'Companion profile updated.' : 'Companion profile created.');
        onSaveSuccess(data);
      } else {
        Alert.alert('Save Failed', data.message || 'Could not save companion details.');
      }
    } catch {
      Alert.alert('Network Error', 'Unable to connect to PetLink server.');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = () => {
    if (!name.trim() || !breed.trim() || !age.trim() || !weight.trim()) {
      Alert.alert('Required Fields', 'Please complete Pet Name, Breed, Age, and Weight.');
      return;
    }
    if (activeStatus === 'FOR_SALE' && (!price.trim() || Number(price) <= 0)) {
      Alert.alert('Listing Price Required', 'Please enter a valid price in PKR when listing a pet For Sale.');
      return;
    }
    if (Platform.OS === 'web') {
      proceedSave();
      return;
    }
    Alert.alert(
      petId ? 'Save Changes?' : 'Register Companion?',
      petId ? 'Save updated companion profile?' : 'Create this new pet profile?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Save', onPress: proceedSave },
      ]
    );
  };

  if (fetching) {
    return (
      <Box flex={1} bg="bg" p="lg">
        <VStack space="md">
          <SkeletonBox height={160} radius={16} />
          <SkeletonBox height={44} radius={12} />
          <SkeletonBox height={44} radius={12} />
          <SkeletonBox height={44} radius={12} />
        </VStack>
      </Box>
    );
  }

  if (fetchError) {
    return (
      <Box flex={1} bg="bg" p="lg" style={{ justifyContent: 'center' }}>
        <StatusStateCard
          icon="alert-circle"
          tone="danger"
          title="Could Not Load Profile"
          description={fetchError}
          secondaryLabel="Cancel"
          onSecondaryAction={onCancel}
          actionLabel="Retry"
          onAction={loadExistingPet}
        />
      </Box>
    );
  }

  return (
    <Box flex={1} bg="bg">
      <ScreenHeader
        title={petId ? 'Edit Companion' : 'Register Companion'}
        subtitle="Complete health, vaccination & care profile"
        onBack={onCancel}
      />

      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 36 }} showsVerticalScrollIndicator={false}>
        {/* Photo Upload Card */}
        <Card p="lg">
          <VStack space="sm">
            <Heading size="sm">Companion Photo</Heading>
            {image ? (
              <View style={{ borderRadius: 14, overflow: 'hidden' }}>
                <PetImage src={image} imageSettings={imageSettings} type="card" style={{ height: 175 }} />
              </View>
            ) : (
              <Box p="xl" rounded="md" bg="subtle" border style={{ alignItems: 'center' }}>
                <Feather name="camera" size={26} color={tokens.textMuted} />
                <UIText size="xs" tone="muted" style={{ marginTop: 6 }}>No photo selected yet</UIText>
              </Box>
            )}
            <UIButton
              title={image ? 'Change Pet Photo' : 'Upload Pet Photo'}
              action="outline"
              leftIcon="camera"
              loading={uploadingPhoto}
              onPress={handlePickMainImage}
              fullWidth
            />
          </VStack>
        </Card>

        {/* Identity Card */}
        <Card p="lg">
          <VStack space="md">
            <Heading size="sm">Basic Details</Heading>
            <UIInput label="Pet Name *" icon="heart" value={name} onChangeText={setName} placeholder="e.g. Snowy, Bruno" />
            <ChipSelector label="Species" options={['Dog', 'Cat', 'Bird', 'Rabbit', 'Other']} value={species} onChange={setSpecies} />
            <UIInput label="Breed *" value={breed} onChangeText={setBreed} placeholder="e.g. Persian, Golden Retriever" />
            <ChipSelector label="Gender" options={['Male', 'Female']} value={gender} onChange={setGender} />
            <HStack space="sm">
              <UIInput label="Age *" value={age} onChangeText={setAge} placeholder="e.g. 2 years" style={{ flex: 1 }} />
              <UIInput label="Weight *" value={weight} onChangeText={setWeight} placeholder="e.g. 4.5 kg" style={{ flex: 1 }} />
            </HStack>
            <HStack space="sm">
              <UIInput label="Color" value={color} onChangeText={setColor} placeholder="White" style={{ flex: 1 }} />
              <UIInput label="Microchip ID" value={microchipNumber} onChangeText={setMicrochipNumber} placeholder="Optional" style={{ flex: 1 }} />
            </HStack>
            <ChipSelector label="Size" options={['Small', 'Medium', 'Large']} value={size} onChange={setSize} />
          </VStack>
        </Card>

        {/* Health & Vaccination Card */}
        <Card p="lg">
          <VStack space="md">
            <Heading size="sm">Health &amp; Vaccination</Heading>
            <UISwitchRow
              icon="shield"
              iconBg={tokens.successSoft}
              iconColor={tokens.success}
              title="Vaccinated"
              description="Toggle on if core vaccinations are up to date"
              value={isVaccinated}
              onValueChange={setIsVaccinated}
            />
            {isVaccinated && (
              <HStack space="sm">
                <DatePickerField
                  label="Last Vaccine"
                  value={vaccinationDate}
                  onChange={setVaccinationDate}
                  maxDate={new Date()}
                  presets={[
                    { label: 'Today', date: new Date() },
                    { label: '1 Mo Ago', date: new Date(Date.now() - 30 * 86400000) },
                  ]}
                  style={{ flex: 1 }}
                />
                <DatePickerField
                  label="Next Due"
                  value={nextVaccinationDate}
                  onChange={setNextVaccinationDate}
                  minDate={new Date()}
                  presets={[
                    { label: '+3 Months', date: new Date(Date.now() + 90 * 86400000) },
                    { label: '+6 Months', date: new Date(Date.now() + 180 * 86400000) },
                    { label: '+1 Year', date: new Date(Date.now() + 365 * 86400000) },
                  ]}
                  style={{ flex: 1 }}
                />
              </HStack>
            )}
            <UIInput label="Allergies" value={allergies} onChangeText={setAllergies} placeholder="None or specify" />
            <HStack space="sm">
              <View style={{ flex: 1 }}>
                <UIInput label="Known Conditions" value={diseases} onChangeText={setDiseases} placeholder="None or specify" />
              </View>
              <View style={{ flex: 1 }}>
                <UIInput label="Blood Group" value={bloodGroup} onChangeText={setBloodGroup} placeholder="Optional" />
              </View>
            </HStack>
            <UIInput label="Medical History" value={medicalHistory} onChangeText={setMedicalHistory} placeholder="Past treatments or conditions" />
            <UIButton
              title={uploadingDoc ? 'Uploading Document...' : `Add Health Document (${documents.length})`}
              action="outline"
              leftIcon="file-plus"
              loading={uploadingDoc}
              onPress={handleAddDocument}
              fullWidth
            />
            {documents.length > 0 && (
              <HStack space="xs" wrap>
                {documents.map((doc, idx) => (
                  <TouchableOpacity
                    key={idx}
                    onPress={() => setDocuments((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Badge label={`Doc ${idx + 1} (Tap to remove)`} action="info" icon="paperclip" />
                  </TouchableOpacity>
                ))}
              </HStack>
            )}
          </VStack>
        </Card>

        {/* Care, Status & Location Card */}
        <Card p="lg">
          <VStack space="md">
            <Heading size="sm">Care, Status &amp; Location</Heading>
            <UISwitchRow icon="smile" title="Friendly with Kids" value={friendlyWithKids} onValueChange={setFriendlyWithKids} />
            <UISwitchRow icon="heart" title="Friendly with Other Pets" value={friendlyWithPets} onValueChange={setFriendlyWithPets} />
            <UISwitchRow icon="check-circle" title="Neutered / Spayed" value={neuteredSpayed} onValueChange={setNeuteredSpayed} />
            <ChipSelector
              label="Training Level"
              options={['None', 'Basic', 'Intermediate', 'Advanced']}
              value={trainingLevel}
              onChange={setTrainingLevel}
            />
            <HStack space="sm">
              <View style={{ flex: 1 }}>
                <UIInput label="Behaviour" value={behaviour} onChangeText={setBehaviour} placeholder="Calm, playful..." />
              </View>
              <View style={{ flex: 1 }}>
                <UIInput label="Personality" value={personality} onChangeText={setPersonality} placeholder="Affectionate..." />
              </View>
            </HStack>
            <UIInput label="Food Preference" value={foodPreference} onChangeText={setFoodPreference} placeholder="Kibble, boiled chicken..." />
            <UIInput label="About Pet" value={aboutPet} onChangeText={setAboutPet} placeholder="Personality and special care notes..." />

            {isLockedInShelter ? (
              <Box p="sm" rounded="md" style={{ backgroundColor: tokens.warningSoft, borderWidth: 1, borderColor: tokens.warningBorder }}>
                <UIText size="xs" bold tone="warning">
                  Status is locked to IN SHELTER until your active shelter stay completes.
                </UIText>
              </Box>
            ) : (
              <>
                <ChipSelector
                  label="Listing Status"
                  options={[
                    { value: 'ACTIVE', label: 'Personal Pet' },
                    { value: 'FOR_ADOPTION', label: 'For Adoption' },
                    { value: 'FOR_SALE', label: 'For Sale' },
                  ]}
                  value={activeStatus}
                  onChange={setActiveStatus}
                />

                {activeStatus === 'FOR_SALE' ? (
                  <VStack space="sm">
                    <UIInput
                      label="Asking Price (PKR) *"
                      icon="tag"
                      keyboardType="numeric"
                      value={price}
                      onChangeText={setPrice}
                      placeholder="e.g. 25000"
                    />
                    <UISwitchRow
                      icon="sliders"
                      title="Price Negotiable"
                      description="Allow interested buyers to discuss price"
                      value={negotiable}
                      onValueChange={setNegotiable}
                    />
                  </VStack>
                ) : null}
              </>
            )}

            <HStack space="sm">
              <UIInput label="City" value={city} onChangeText={setCity} placeholder="Lahore" style={{ flex: 1 }} />
              <UIInput label="Province" value={province} onChangeText={setProvince} placeholder="Punjab" style={{ flex: 1 }} />
            </HStack>
            <UIInput label="Address" icon="map-pin" value={address} onChangeText={setAddress} placeholder="Area / Street" />
          </VStack>
        </Card>

        <HStack space="sm">
          <UIButton title="Cancel" action="secondary" onPress={onCancel} style={{ flex: 1 }} disabled={loading} />
          <UIButton
            title={petId ? 'Save Profile' : 'Register Pet'}
            leftIcon="check"
            loading={loading}
            onPress={handleSave}
            style={{ flex: 1.5 }}
          />
        </HStack>
      </ScrollView>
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
  chipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1.5,
  },
});
