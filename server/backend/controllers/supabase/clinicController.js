const { Pool } = require('pg');
const { URLSearchParams } = require('url');
const dotenv = require('dotenv');
const fetch = require('node-fetch');

dotenv.config();

// Reuse shared pool from init.js to avoid connection leaks
let pool;
try {
  const initModule = require('../../database/supabase/init');
  pool = initModule.pool;
} catch {
  // Fallback pool instantiation
}

if (!pool) {
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  const isSupabaseOrProd = process.env.NODE_ENV === 'production' || (connectionString && (connectionString.includes('supabase') || connectionString.includes('pooler.supabase.com')));
  pool = new Pool({
    connectionString,
    ssl: isSupabaseOrProd ? { rejectUnauthorized: false } : false
  });
}

// In-Memory Search & Detail Caching Strategy (6-hour expiration)
const searchCache = new Map();
const clinicByIdCache = new Map();
const CACHE_EXPIRY_MS = 6 * 60 * 60 * 1000; // 6 Hours

const DEFAULT_CLINIC_PHOTO = 'https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&q=80&w=600';
const DEFAULT_CLINIC_HERO = 'https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&q=80&w=800';

// Curated clinic cover images rotated deterministically for external directory listings
const CLINIC_PHOTO_POOL = [
  'https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&q=80&w=600',
  'https://images.unsplash.com/photo-1629909613654-28e377c37b09?auto=format&fit=crop&q=80&w=600',
  'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&q=80&w=600',
  'https://images.unsplash.com/photo-1583337130417-3346a1be7dee?auto=format&fit=crop&q=80&w=600',
  'https://images.unsplash.com/photo-1628009368231-7bb7cfcb0def?auto=format&fit=crop&q=80&w=600',
  'https://images.unsplash.com/photo-1548767797-d8c844163c4c?auto=format&fit=crop&q=80&w=600'
];

const getClinicPhotoForId = (seed = '') => {
  const str = String(seed);
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return CLINIC_PHOTO_POOL[Math.abs(hash) % CLINIC_PHOTO_POOL.length];
};

// TomTom official numeric category ID for Veterinarian
const TOMTOM_VET_CATEGORY_ID = '9375';

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];

// Built-in coordinates for major Pakistani cities & popular residential societies
const CITY_COORDINATES = {
  lahore: { lat: 31.5204, lng: 74.3587, label: 'Lahore, Pakistan', city: 'lahore' },
  karachi: { lat: 24.8607, lng: 67.0011, label: 'Karachi, Pakistan', city: 'karachi' },
  islamabad: { lat: 33.6844, lng: 73.0479, label: 'Islamabad, Pakistan', city: 'islamabad' },
  rawalpindi: { lat: 33.5651, lng: 73.0169, label: 'Rawalpindi, Pakistan', city: 'rawalpindi' },
  faisalabad: { lat: 31.4504, lng: 73.1350, label: 'Faisalabad, Pakistan', city: 'faisalabad' },
  multan: { lat: 30.1575, lng: 71.5249, label: 'Multan, Pakistan', city: 'multan' },
  peshawar: { lat: 34.0151, lng: 71.5249, label: 'Peshawar, Pakistan', city: 'peshawar' },
  quetta: { lat: 30.1798, lng: 66.9750, label: 'Quetta, Pakistan', city: 'quetta' },
  gujranwala: { lat: 32.1877, lng: 74.1945, label: 'Gujranwala, Pakistan', city: 'gujranwala' },
  sialkot: { lat: 32.4945, lng: 74.5229, label: 'Sialkot, Pakistan', city: 'sialkot' }
};

// Popular Pakistani areas/societies for instant, unambiguous geocoding (prevents wrong-city/wrong-country matches)
const AREA_COORDINATES = {
  'bahria town lahore': { lat: 31.3676, lng: 74.1818, label: 'Bahria Town, Lahore, Pakistan', city: 'lahore' },
  'bahria lahore': { lat: 31.3676, lng: 74.1818, label: 'Bahria Town, Lahore, Pakistan', city: 'lahore' },
  'bahria orchard lahore': { lat: 31.3189, lng: 74.2211, label: 'Bahria Orchard, Lahore, Pakistan', city: 'lahore' },
  'bahria orchard': { lat: 31.3189, lng: 74.2211, label: 'Bahria Orchard, Lahore, Pakistan', city: 'lahore' },
  'bahria town rawalpindi': { lat: 33.5226, lng: 73.0951, label: 'Bahria Town, Rawalpindi, Pakistan', city: 'rawalpindi' },
  'bahria rawalpindi': { lat: 33.5226, lng: 73.0951, label: 'Bahria Town, Rawalpindi, Pakistan', city: 'rawalpindi' },
  'bahria town islamabad': { lat: 33.5226, lng: 73.0951, label: 'Bahria Town, Islamabad/Rawalpindi, Pakistan', city: 'islamabad' },
  'bahria enclave': { lat: 33.6889, lng: 73.2089, label: 'Bahria Enclave, Islamabad, Pakistan', city: 'islamabad' },
  'bahria enclave islamabad': { lat: 33.6889, lng: 73.2089, label: 'Bahria Enclave, Islamabad, Pakistan', city: 'islamabad' },
  'bahria town karachi': { lat: 25.0085, lng: 67.3266, label: 'Bahria Town, Karachi, Pakistan', city: 'karachi' },
  'bahria karachi': { lat: 25.0085, lng: 67.3266, label: 'Bahria Town, Karachi, Pakistan', city: 'karachi' },
  'johar town': { lat: 31.4697, lng: 74.2728, label: 'Johar Town, Lahore, Pakistan', city: 'lahore' },
  'johar town lahore': { lat: 31.4697, lng: 74.2728, label: 'Johar Town, Lahore, Pakistan', city: 'lahore' },
  'dha lahore': { lat: 31.4720, lng: 74.4071, label: 'DHA, Lahore, Pakistan', city: 'lahore' },
  'dha phase 5 lahore': { lat: 31.4614, lng: 74.4090, label: 'DHA Phase 5, Lahore, Pakistan', city: 'lahore' },
  'dha phase 6 lahore': { lat: 31.4673, lng: 74.4426, label: 'DHA Phase 6, Lahore, Pakistan', city: 'lahore' },
  'gulberg lahore': { lat: 31.5105, lng: 74.3490, label: 'Gulberg, Lahore, Pakistan', city: 'lahore' },
  'model town lahore': { lat: 31.4839, lng: 74.3257, label: 'Model Town, Lahore, Pakistan', city: 'lahore' },
  'wapda town lahore': { lat: 31.4321, lng: 74.2654, label: 'Wapda Town, Lahore, Pakistan', city: 'lahore' },
  'valencia lahore': { lat: 31.4044, lng: 74.2602, label: 'Valencia Town, Lahore, Pakistan', city: 'lahore' },
  'lake city lahore': { lat: 31.3568, lng: 74.2367, label: 'Lake City, Lahore, Pakistan', city: 'lahore' },
  'dha karachi': { lat: 24.8055, lng: 67.0643, label: 'DHA, Karachi, Pakistan', city: 'karachi' },
  'clifton karachi': { lat: 24.8138, lng: 67.0300, label: 'Clifton, Karachi, Pakistan', city: 'karachi' },
  'gulshan e iqbal karachi': { lat: 24.9200, lng: 67.0942, label: 'Gulshan-e-Iqbal, Karachi, Pakistan', city: 'karachi' },
  'f-7 islamabad': { lat: 33.7215, lng: 73.0564, label: 'F-7, Islamabad, Pakistan', city: 'islamabad' },
  'f-8 islamabad': { lat: 33.7115, lng: 73.0389, label: 'F-8, Islamabad, Pakistan', city: 'islamabad' },
  'f-10 islamabad': { lat: 33.6941, lng: 73.0110, label: 'F-10, Islamabad, Pakistan', city: 'islamabad' }
};

// Strict Pakistan geographic bounding box + foreign border/country exclusion
const isPointInPakistan = (lat, lng) => {
  const a = parseFloat(lat);
  const o = parseFloat(lng);
  if (isNaN(a) || isNaN(o)) return false;
  if (a < 23.5 || a > 37.2 || o < 60.8 || o > 77.9) return false;
  // Exclude Amritsar / Indian Punjab pocket immediately east of Lahore-Wagah border (lng > 74.58 around Lahore lat)
  if (a >= 30.8 && a <= 32.1 && o > 74.58) return false;
  return true;
};

const FOREIGN_LOCATION_REGEX = /\b(india|amritsar|tarn taran|firozpur|gurdaspur|pathankot|jalandhar|ludhiana|chandigarh|haryana|rajasthan|gujarat|egypt|bahariya|iran|afghanistan|kabul|kandahar|china|xinjiang|united arab emirates|dubai|oman)\b/i;

const isClinicInPakistan = (clinic, countryCode = '', rawCountry = '') => {
  if (!clinic) return false;
  if (countryCode && String(countryCode).toUpperCase() !== 'PK') return false;
  if (rawCountry && !/pakistan/i.test(String(rawCountry))) return false;
  if (clinic.latitude !== null && clinic.latitude !== undefined && clinic.longitude !== null && clinic.longitude !== undefined) {
    if (!isPointInPakistan(clinic.latitude, clinic.longitude)) return false;
  }
  const combinedText = `${clinic.name || ''} ${clinic.formattedAddress || ''}`;
  if (FOREIGN_LOCATION_REGEX.test(combinedText)) return false;
  return true;
};

// Detect which major Pakistani city a coordinate or text belongs to
const detectNearestMajorCity = (lat, lng) => {
  if (lat === null || lat === undefined || lng === null || lng === undefined) return '';
  let best = '';
  let bestDist = Infinity;
  for (const [cityKey, info] of Object.entries(CITY_COORDINATES)) {
    const d = haversineKm(lat, lng, info.lat, info.lng);
    if (d !== null && d < bestDist) {
      bestDist = d;
      best = cityKey;
    }
  }
  return bestDist <= 65 ? best : '';
};

const matchesRequestedCity = (clinic, requestedCityKey) => {
  if (!requestedCityKey) return true;
  const req = requestedCityKey.toLowerCase();
  const addr = String(clinic.formattedAddress || '').toLowerCase();
  // Rawalpindi and Islamabad are twin cities (allow cross-border twin city if within radius)
  const twinCities = req === 'islamabad' ? ['islamabad', 'rawalpindi'] : (req === 'rawalpindi' ? ['rawalpindi', 'islamabad'] : [req]);
  for (const otherCity of Object.keys(CITY_COORDINATES)) {
    if (twinCities.includes(otherCity)) continue;
    const regex = new RegExp(`\\b${otherCity}\\b`, 'i');
    if (regex.test(addr) && !twinCities.some((tc) => new RegExp(`\\b${tc}\\b`, 'i').test(addr))) {
      return false;
    }
  }
  return true;
};

// Pure-JS Haversine distance (km) to avoid N+1 database calls
const haversineKm = (lat1, lon1, lat2, lon2) => {
  if (
    lat1 === null || lat1 === undefined || lon1 === null || lon1 === undefined ||
    lat2 === null || lat2 === undefined || lon2 === null || lon2 === undefined
  ) {
    return null;
  }
  const a1 = parseFloat(lat1);
  const o1 = parseFloat(lon1);
  const a2 = parseFloat(lat2);
  const o2 = parseFloat(lon2);
  if (isNaN(a1) || isNaN(o1) || isNaN(a2) || isNaN(o2)) return null;

  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(a2 - a1);
  const dLon = toRad(o2 - o1);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(a1)) * Math.cos(toRad(a2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
};

const normalizeNameKey = (name) =>
  String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, ' ')
    .trim();

const cacheClinicDetails = (clinic) => {
  if (!clinic || !clinic.googlePlaceId) return;
  clinicByIdCache.set(clinic.googlePlaceId, {
    timestamp: Date.now(),
    data: clinic
  });
};

const getCachedClinicById = (id) => {
  const entry = clinicByIdCache.get(id);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_EXPIRY_MS) {
    clinicByIdCache.delete(id);
    return null;
  }
  return entry.data;
};

const getCacheKey = (provider, lat, lng, radius, query = '', emergency = '', rating = '') => {
  const roundedLat = lat ? parseFloat(lat).toFixed(3) : '0';
  const roundedLng = lng ? parseFloat(lng).toFixed(3) : '0';
  return `${provider}_${roundedLat}_${roundedLng}_${radius}_${query.trim().toLowerCase()}_${emergency}_${rating}`;
};

const getCachedSearch = (key) => {
  const entry = searchCache.get(key);
  if (!entry) return null;
  const ttl = entry.ttlMs || CACHE_EXPIRY_MS;
  if (Date.now() - entry.timestamp > ttl) {
    searchCache.delete(key);
    return null;
  }
  return entry.data;
};

const cacheSearch = (key, data, ttlMs = CACHE_EXPIRY_MS) => {
  searchCache.set(key, {
    timestamp: Date.now(),
    ttlMs,
    data
  });
};

// Helper: Normalize website URLs (TomTom sometimes omits protocol)
const normalizeWebsiteUrl = (url) => {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
};

// Helper: Format TomTom openingHours timeRanges into readable weekday strings
const formatTomTomOpeningHours = (openingHours) => {
  if (!openingHours || !Array.isArray(openingHours.timeRanges) || openingHours.timeRanges.length === 0) {
    return { openNow: null, weekdayDescriptions: [] };
  }

  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const pad2 = (n) => String(n ?? 0).padStart(2, '0');
  const formatTime12 = (hour, minute) => {
    const h = Number(hour) || 0;
    const m = Number(minute) || 0;
    const suffix = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${pad2(m)} ${suffix}`;
  };

  const now = new Date();
  let openNow = false;
  const seenDays = new Map();

  for (const range of openingHours.timeRanges) {
    const start = range.startTime;
    const end = range.endTime;
    if (!start || !end || !start.date) continue;

    const startDate = new Date(`${start.date}T${pad2(start.hour)}:${pad2(start.minute)}:00`);
    const endDate = new Date(`${(end.date || start.date)}T${pad2(end.hour)}:${pad2(end.minute)}:00`);

    if (!isNaN(startDate.getTime()) && !isNaN(endDate.getTime())) {
      if (now >= startDate && now <= endDate) {
        openNow = true;
      }
      const dayLabel = dayNames[startDate.getDay()];
      if (!seenDays.has(dayLabel)) {
        const is24h = start.hour === 0 && start.minute === 0 && end.hour === 23 && end.minute >= 59;
        seenDays.set(
          dayLabel,
          is24h
            ? `${dayLabel}: Open 24 Hours`
            : `${dayLabel}: ${formatTime12(start.hour, start.minute)} – ${formatTime12(end.hour, end.minute)}`
        );
      }
    }
  }

  return {
    openNow,
    weekdayDescriptions: Array.from(seenDays.values())
  };
};

// Helper: Dispatch system notification
const createNotification = async (userId, title, message, type = 'General') => {
  try {
    await pool.query(`
      INSERT INTO notifications ("userId", title, message, type)
      VALUES ($1, $2, $3, $4);
    `, [userId, title, message, type]);
  } catch (err) {
    console.error('Error creating notification:', err.message);
  }
};

// Helper: Map Google Places response items and link with Supabase connected state (Legacy fallback)
const mapGooglePlacesAndCheckConnections = async (googlePlaces, userLat, userLng) => {
  const mapped = [];

  for (const place of googlePlaces) {
    const placeId = place.id;
    if (!placeId) continue;

    let isConnected = false;
    let connectedClinicId = null;
    let startingFee = null;
    let providesEmergency = false;

    try {
      const { rows: connectedClinics } = await pool.query(
        'SELECT id, "startingFee", "providesEmergency" FROM clinics WHERE "googlePlaceId" = $1 AND status = \'Active\'',
        [placeId]
      );
      if (connectedClinics && connectedClinics.length > 0) {
        isConnected = true;
        connectedClinicId = connectedClinics[0].id;
        startingFee = connectedClinics[0].startingFee;
        providesEmergency = connectedClinics[0].providesEmergency || false;
      }
    } catch (err) {
      console.warn('Clinics query warning in mapGooglePlacesAndCheckConnections:', err.message);
    }

    let calculatedDistance = null;
    if (userLat && userLng && place.location?.latitude && place.location?.longitude) {
      try {
        const { rows: distRows } = await pool.query(
          'SELECT calculate_distance($1, $2, $3, $4) AS distance',
          [parseFloat(userLat), parseFloat(userLng), parseFloat(place.location.latitude), parseFloat(place.location.longitude)]
        );
        calculatedDistance = distRows[0]?.distance || null;
      } catch (err) {
        console.warn('Distance calculation warning:', err.message);
      }
    }

    let photoUrl = DEFAULT_CLINIC_PHOTO;
    if (place.photos && place.photos.length > 0 && process.env.GOOGLE_PLACES_API_KEY) {
      photoUrl = `https://places.googleapis.com/v1/${place.photos[0].name}/media?key=${process.env.GOOGLE_PLACES_API_KEY}&maxHeightPx=400`;
    }

    mapped.push({
      googlePlaceId: placeId,
      placeId,
      provider: 'google',
      name: place.displayName?.text || 'Veterinary Clinic',
      formattedAddress: place.formattedAddress || 'Address not available',
      latitude: place.location?.latitude || null,
      longitude: place.location?.longitude || null,
      rating: place.rating || null,
      reviewCount: place.userRatingCount || 0,
      phone: place.nationalPhoneNumber || null,
      website: place.websiteUri || null,
      photo: photoUrl,
      openNow: place.regularOpeningHours?.openNow ?? null,
      weekdayDescriptions: place.regularOpeningHours?.weekdayDescriptions || [],
      connected: isConnected,
      clinicId: connectedClinicId,
      startingFee,
      providesEmergency,
      distance: calculatedDistance
    });
  }

  return mapped;
};

// Fallback/Simulated results when neither TOMTOM_API_KEY nor GOOGLE_PLACES_API_KEY is configured
const getSimulatedPlaces = () => {
  return [
    {
      id: 'ChIJ53w4fF353zgRkC0lK6YFz5k',
      displayName: { text: 'DHA Animal Hospital & Emergency Care' },
      formattedAddress: 'Sector XX, DHA Phase 3, Lahore, Pakistan',
      location: { latitude: 31.4697, longitude: 74.4084 },
      rating: 4.9,
      userRatingCount: 42,
      nationalPhoneNumber: '03001234567',
      websiteUri: 'https://dhavet.petlink.com',
      regularOpeningHours: {
        openNow: true,
        weekdayDescriptions: ['Monday: 24 Hours', 'Tuesday: 24 Hours', 'Wednesday: 24 Hours', 'Thursday: 24 Hours', 'Friday: 24 Hours', 'Saturday: 24 Hours', 'Sunday: 24 Hours']
      }
    },
    {
      id: 'ChIJ_yGpg60FGTkRZk99oO6xNRE',
      displayName: { text: 'Gulberg Pet Wellness Clinic' },
      formattedAddress: 'Block K, Gulberg 2, Lahore, Pakistan',
      location: { latitude: 31.5204, longitude: 74.3587 },
      rating: 4.7,
      userRatingCount: 28,
      nationalPhoneNumber: '03217654321',
      websiteUri: 'https://gulbergvet.petlink.com',
      regularOpeningHours: {
        openNow: true,
        weekdayDescriptions: ['Monday: 9:00 AM – 9:00 PM', 'Tuesday: 9:00 AM – 9:00 PM', 'Wednesday: 9:00 AM – 9:00 PM', 'Thursday: 9:00 AM – 9:00 PM', 'Friday: 9:00 AM – 9:00 PM', 'Saturday: 9:00 AM – 9:00 PM', 'Sunday: Closed']
      }
    },
    {
      id: 'ChIJm7_Bv9g9sTkRl_iN1p961-A',
      displayName: { text: 'Clifton Veterinary Hospital & Surgery Center' },
      formattedAddress: 'Block 5, Clifton, Karachi, Pakistan',
      location: { latitude: 24.8138, longitude: 67.0336 },
      rating: 4.8,
      userRatingCount: 35,
      nationalPhoneNumber: '03338765432',
      websiteUri: 'https://cliftonvet.petlink.com',
      regularOpeningHours: {
        openNow: false,
        weekdayDescriptions: ['Monday: 9:00 AM – 8:00 PM', 'Tuesday: 9:00 AM – 8:00 PM', 'Wednesday: 9:00 AM – 8:00 PM', 'Thursday: 9:00 AM – 8:00 PM', 'Friday: 9:00 AM – 8:00 PM', 'Saturday: 9:00 AM – 8:00 PM', 'Sunday: Closed']
      }
    },
    {
      id: 'ChIJV4qPZ-d3tTkRs8D8T72xXwE',
      displayName: { text: 'Islamabad Animal Wellness Center' },
      formattedAddress: 'Street 12, F-7/2, Islamabad, Pakistan',
      location: { latitude: 33.7215, longitude: 73.0564 },
      rating: 4.6,
      userRatingCount: 19,
      nationalPhoneNumber: '03154567890',
      websiteUri: 'https://islamabadvets.petlink.com',
      regularOpeningHours: {
        openNow: true,
        weekdayDescriptions: ['Monday: 9:00 AM – 9:00 PM', 'Tuesday: 9:00 AM – 9:00 PM', 'Wednesday: 9:00 AM – 9:00 PM', 'Thursday: 9:00 AM – 9:00 PM', 'Friday: 9:00 AM – 9:00 PM', 'Saturday: 9:00 AM – 5:00 PM', 'Sunday: Closed']
      }
    }
  ];
};

// Helper: Call TomTom Search API v2 safely (retries without openingHours if a region rejects it)
const fetchTomTomJson = async (url, label = 'TomTom Search API') => {
  try {
    const res = await fetch(url, { timeout: 10000 });
    if (res.ok) {
      return { ok: true, data: await res.json() };
    }

    const errText = await res.text();
    console.error(`${label} error (${res.status}):`, errText);

    if (res.status === 400 && url.includes('openingHours=')) {
      const fallbackUrl = url.replace(/[&?]openingHours=[^&]*/g, '').replace(/\?&/, '?');
      const retryRes = await fetch(fallbackUrl, { timeout: 10000 });
      if (retryRes.ok) {
        return { ok: true, data: await retryRes.json() };
      }
      const retryErr = await retryRes.text();
      console.error(`${label} retry error (${retryRes.status}):`, retryErr);
      return { ok: false, status: retryRes.status, error: retryErr };
    }

    return { ok: false, status: res.status, error: errText };
  } catch (err) {
    console.error(`${label} network error:`, err.message);
    return { ok: false, status: 0, error: err.message };
  }
};

// Helper: Resolve Pakistani city OR exact location/area/society to { lat, lng, label, city }
// Strictly locked to Pakistan (Geoapify -> TomTom -> Nominatim) and biased toward user's selected city or GPS
const resolveCityCoordinates = async (query, tomtomKey, bias = {}, geoapifyKey = '') => {
  if (!query) return null;
  const trimmed = String(query).trim();
  const normalized = trimmed.toLowerCase().replace(/[,.\-]+/g, ' ').replace(/\s+/g, ' ').trim();

  if (CITY_COORDINATES[normalized]) {
    return CITY_COORDINATES[normalized];
  }
  if (AREA_COORDINATES[normalized]) {
    return AREA_COORDINATES[normalized];
  }

  // Handle ambiguous society names like "bahria" or "bahria town" or "dha" using city/GPS bias!
  const biasCity = (bias.city || detectNearestMajorCity(bias.lat, bias.lng) || 'lahore').toLowerCase();
  const withBiasCity = `${normalized} ${biasCity}`;
  if (AREA_COORDINATES[withBiasCity]) {
    return AREA_COORDINATES[withBiasCity];
  }
  if (/^bahria(\s+town)?$/i.test(normalized)) {
    const bahriaKey = `bahria town ${biasCity}`;
    if (AREA_COORDINATES[bahriaKey]) {
      return AREA_COORDINATES[bahriaKey];
    }
    return AREA_COORDINATES['bahria town lahore'];
  }

  // Append bias city if query doesn't mention any Pakistani city yet
  const mentionsCity = Object.keys(CITY_COORDINATES).some((c) => normalized.includes(c));
  const searchQuery = !mentionsCity && biasCity ? `${trimmed}, ${biasCity}, Pakistan` : `${trimmed}, Pakistan`;

  const hasValidBiasGps =
    bias.lat !== null && bias.lat !== undefined && bias.lng !== null && bias.lng !== undefined && isPointInPakistan(bias.lat, bias.lng);

  // 0. Geoapify Geocoding API (Primary when GEOAPIFY_API_KEY is configured — Pakistan-locked)
  if (geoapifyKey) {
    try {
      const biasParam = hasValidBiasGps ? `&bias=proximity:${encodeURIComponent(bias.lng)},${encodeURIComponent(bias.lat)}` : '';
      const geoUrl = `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(searchQuery)}&filter=countrycode:pk&limit=3&format=json&apiKey=${encodeURIComponent(geoapifyKey)}${biasParam}`;
      const geoRes = await fetch(geoUrl, { timeout: 8000 });
      if (geoRes.ok) {
        const geoJson = await geoRes.json();
        const valid = (geoJson.results || []).find(
          (r) =>
            typeof r.lat === 'number' &&
            typeof r.lon === 'number' &&
            isPointInPakistan(r.lat, r.lon) &&
            (!r.country_code || String(r.country_code).toLowerCase() === 'pk')
        );
        if (valid) {
          const resolvedCity = String(valid.city || valid.county || detectNearestMajorCity(valid.lat, valid.lon) || biasCity).toLowerCase();
          return {
            lat: valid.lat,
            lng: valid.lon,
            label: valid.formatted || trimmed,
            city: resolvedCity
          };
        }
      }
    } catch (geoErr) {
      console.warn('Geoapify Geocode warning:', geoErr.message);
    }
  }

  const latBiasParam = hasValidBiasGps
    ? `&lat=${encodeURIComponent(bias.lat)}&lon=${encodeURIComponent(bias.lng)}`
    : '';

  if (tomtomKey) {
    // 1. TomTom Fuzzy Search (Pakistan-locked) — best for housing societies (Bahria Town, DHA, Wapda Town, etc.)
    const fuzzyUrl = `https://api.tomtom.com/search/2/search/${encodeURIComponent(searchQuery)}.json?key=${encodeURIComponent(tomtomKey)}&countrySet=PK&idxSet=Geo,PAD,Addr&limit=3${latBiasParam}`;
    const fuzzyRes = await fetchTomTomJson(fuzzyUrl, 'TomTom Fuzzy Location API');
    if (fuzzyRes.ok && Array.isArray(fuzzyRes.data.results)) {
      const valid = fuzzyRes.data.results.find(
        (r) =>
          r.position &&
          isPointInPakistan(r.position.lat, r.position.lon) &&
          (!r.address?.countryCode || r.address.countryCode.toUpperCase() === 'PK')
      );
      if (valid) {
        const resolvedCity = (valid.address?.municipality || detectNearestMajorCity(valid.position.lat, valid.position.lon) || biasCity).toLowerCase();
        return {
          lat: valid.position.lat,
          lng: valid.position.lon,
          label: valid.address?.freeformAddress || trimmed,
          city: resolvedCity
        };
      }
    }

    // 2. TomTom Geocode API (Pakistan-locked)
    const geoUrl = `https://api.tomtom.com/search/2/geocode/${encodeURIComponent(searchQuery)}.json?key=${encodeURIComponent(tomtomKey)}&countrySet=PK&limit=3${latBiasParam}`;
    const geoRes = await fetchTomTomJson(geoUrl, 'TomTom Geocode API');
    if (geoRes.ok && Array.isArray(geoRes.data.results)) {
      const valid = geoRes.data.results.find(
        (r) =>
          r.position &&
          isPointInPakistan(r.position.lat, r.position.lon) &&
          (!r.address?.countryCode || r.address.countryCode.toUpperCase() === 'PK')
      );
      if (valid) {
        const resolvedCity = (valid.address?.municipality || detectNearestMajorCity(valid.position.lat, valid.position.lon) || biasCity).toLowerCase();
        return {
          lat: valid.position.lat,
          lng: valid.position.lon,
          label: valid.address?.freeformAddress || trimmed,
          city: resolvedCity
        };
      }
    }
  }

  // 3. OpenStreetMap Nominatim fallback (strictly locked to Pakistan: countrycodes=pk)
  try {
    const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=3&countrycodes=pk&accept-language=en&q=${encodeURIComponent(searchQuery)}`;
    const nomRes = await fetch(nomUrl, {
      timeout: 7000,
      headers: { 'User-Agent': 'PetLink-VetFinder/1.0 (https://pet-link-ashen.vercel.app)' }
    });
    if (nomRes.ok) {
      const nomData = await nomRes.json();
      if (Array.isArray(nomData)) {
        const valid = nomData.find((item) => isPointInPakistan(item.lat, item.lon));
        if (valid) {
          const latNum = parseFloat(valid.lat);
          const lonNum = parseFloat(valid.lon);
          return {
            lat: latNum,
            lng: lonNum,
            label: valid.display_name || trimmed,
            city: detectNearestMajorCity(latNum, lonNum) || biasCity
          };
        }
      }
    }
  } catch (nomErr) {
    console.warn('Nominatim geocode fallback warning:', nomErr.message);
  }
  return null;
};

// Helper: Build readable address from OpenStreetMap tags
const formatOsmAddress = (tags = {}, fallbackCity = '') => {
  if (tags['addr:full']) return tags['addr:full'];
  const parts = [
    tags['addr:housenumber'],
    tags['addr:street'],
    tags['addr:neighbourhood'] || tags['addr:suburb'] || tags['addr:district'],
    tags['addr:city'] || fallbackCity,
    tags['addr:country'] || (fallbackCity ? 'Pakistan' : '')
  ].filter(Boolean);
  if (parts.length > 0) {
    return Array.from(new Set(parts)).join(', ');
  }
  return fallbackCity ? `${fallbackCity}, Pakistan` : 'Address available on map';
};

// Helper: Fetch real-world nearby veterinary clinics from OpenStreetMap Overpass API (indexed tag query only for speed)
const fetchOsmNearbyVets = async (centerLat, centerLng, radiusMeters, fallbackCity = '') => {
  if (centerLat === null || centerLat === undefined || centerLng === null || centerLng === undefined) {
    return [];
  }
  const safeRadius = Math.min(Math.max(Number(radiusMeters) || 25000, 3000), 35000);
  // Fast indexed query covering both amenity=veterinary and healthcare=veterinary
  const query = `[out:json][timeout:8];(nwr["amenity"="veterinary"](around:${safeRadius},${centerLat},${centerLng});nwr["healthcare"="veterinary"](around:${safeRadius},${centerLat},${centerLng}););out center 40;`;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        timeout: 8000,
        headers: {
          'User-Agent': 'PetLinkApp/1.0 (https://pet-link-ashen.vercel.app)',
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams({ data: query }).toString()
      });

      if (!res.ok) {
        console.warn(`Overpass (${endpoint}) status ${res.status}`);
        continue;
      }

      const body = await res.json();
      const elements = Array.isArray(body.elements) ? body.elements : [];
      return elements
        .map((el) => {
          const tags = el.tags || {};
          const name = (tags.name || tags['name:en'] || '').trim();
          const lat = el.lat ?? el.center?.lat ?? null;
          const lng = el.lon ?? el.center?.lon ?? null;
          if (!name || lat === null || lng === null) return null;

          const placeId = `osm_${el.type}_${el.id}`;
          const openingHoursRaw = tags.opening_hours || '';
          const is24h = /24\/7/i.test(openingHoursRaw) || /24\/7|emergency/i.test(name);

          const candidate = {
            googlePlaceId: placeId,
            placeId,
            provider: 'osm',
            name,
            formattedAddress: formatOsmAddress(tags, fallbackCity),
            latitude: lat,
            longitude: lng,
            rating: null,
            reviewCount: 0,
            phone: tags.phone || tags['contact:phone'] || tags['phone:mobile'] || null,
            website: normalizeWebsiteUrl(tags.website || tags['contact:website'] || tags['contact:facebook']),
            photo: getClinicPhotoForId(placeId),
            openNow: is24h ? true : null,
            weekdayDescriptions: openingHoursRaw ? [`Hours: ${openingHoursRaw}`] : [],
            connected: false,
            clinicId: null,
            startingFee: null,
            providesEmergency: is24h,
            distance: null
          };
          return isClinicInPakistan(candidate, '', tags['addr:country'] || '') ? candidate : null;
        })
        .filter(Boolean);
    } catch (err) {
      console.warn(`Overpass (${endpoint}) error:`, err.message);
    }
  }

  return [];
};

// Helper: Fetch live veterinary clinics via OpenStreetMap Nominatim (bounded viewbox, English labels)
const fetchNominatimNearbyVets = async (centerLat, centerLng, radiusKm = 25, fallbackCity = '') => {
  if (centerLat === null || centerLat === undefined || centerLng === null || centerLng === undefined) {
    return [];
  }
  const latDeg = Math.min(Math.max(radiusKm / 111, 0.08), 0.45);
  const lngDeg = latDeg / Math.max(Math.cos((centerLat * Math.PI) / 180), 0.3);
  const viewbox = `${(centerLng - lngDeg).toFixed(4)},${(centerLat + latDeg).toFixed(4)},${(centerLng + lngDeg).toFixed(4)},${(centerLat - latDeg).toFixed(4)}`;

  const queries = ['veterinary', 'pet clinic', 'animal hospital'];
  const collected = [];

  const responses = await Promise.all(
    queries.map(async (q) => {
      try {
        const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&countrycodes=pk&addressdetails=1&extratags=1&accept-language=en&viewbox=${viewbox}&bounded=1&limit=20`;
        const res = await fetch(url, {
          timeout: 8000,
          headers: {
            'User-Agent': 'PetLinkApp/1.0 (https://pet-link-ashen.vercel.app)'
          }
        });
        if (!res.ok) return [];
        const rows = await res.json();
        return Array.isArray(rows) ? rows : [];
      } catch (err) {
        console.warn(`Nominatim (${q}) error:`, err.message);
        return [];
      }
    })
  );

  for (const list of responses) {
    for (const item of list) {
      const name = (item.name || '').trim();
      const lat = parseFloat(item.lat);
      const lng = parseFloat(item.lon);
      if (!name || isNaN(lat) || isNaN(lng)) continue;

      // Filter out non-veterinary places (e.g. generic roads or unrelated shops)
      const isVetTagged = item.type === 'veterinary' || item.class === 'amenity';
      const isVetNamed = /vet|pet|animal|paws|canine|feline/i.test(name);
      if (!isVetTagged && !isVetNamed) continue;

      const osmType = item.osm_type === 'way' ? 'way' : (item.osm_type === 'relation' ? 'relation' : 'node');
      const placeId = item.osm_id ? `osm_${osmType}_${item.osm_id}` : `nom_${item.place_id}`;
      const extra = item.extratags || {};
      const addrObj = item.address || {};
      const cleanAddressParts = [
        addrObj.road || addrObj.suburb || addrObj.neighbourhood,
        addrObj.city || addrObj.town || addrObj.state_district || fallbackCity,
        addrObj.country || 'Pakistan'
      ].filter(Boolean);
      const formattedAddress = cleanAddressParts.length > 0
        ? Array.from(new Set(cleanAddressParts)).join(', ')
        : (item.display_name || `${fallbackCity || 'Local Area'}, Pakistan`);
      const openingHoursRaw = extra.opening_hours || '';
      const is24h = /24\/7/i.test(openingHoursRaw) || /24\/7|emergency/i.test(name);

      const candidate = {
        googlePlaceId: placeId,
        placeId,
        provider: 'nominatim',
        name,
        formattedAddress,
        latitude: lat,
        longitude: lng,
        rating: null,
        reviewCount: 0,
        phone: extra.phone || extra['contact:phone'] || extra['phone:mobile'] || null,
        website: normalizeWebsiteUrl(extra.website || extra['contact:website'] || extra['contact:facebook']),
        photo: getClinicPhotoForId(placeId),
        openNow: is24h ? true : null,
        weekdayDescriptions: openingHoursRaw ? [`Hours: ${openingHoursRaw}`] : [],
        connected: false,
        clinicId: null,
        startingFee: null,
        providesEmergency: is24h,
        distance: null
      };
      if (isClinicInPakistan(candidate, addrObj.country_code || '', addrObj.country || '')) {
        collected.push(candidate);
      }
    }
  }

  return collected;
};

// Helper: Fetch live veterinary clinics via Photon (Komoot OSM Search — ultra-fast cloud-friendly bbox search)
const fetchPhotonNearbyVets = async (centerLat, centerLng, radiusKm = 25, fallbackCity = '') => {
  if (centerLat === null || centerLat === undefined || centerLng === null || centerLng === undefined) {
    return [];
  }
  const latDeg = Math.min(Math.max(radiusKm / 111, 0.08), 0.45);
  const lngDeg = latDeg / Math.max(Math.cos((centerLat * Math.PI) / 180), 0.3);
  const bbox = `${(centerLng - lngDeg).toFixed(4)},${(centerLat - latDeg).toFixed(4)},${(centerLng + lngDeg).toFixed(4)},${(centerLat + latDeg).toFixed(4)}`;

  const queries = ['veterinary', 'pet clinic', 'pet hospital', 'animal hospital'];
  const collected = [];

  const responses = await Promise.all(
    queries.map(async (q) => {
      try {
        const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&bbox=${bbox}&limit=20`;
        const res = await fetch(url, {
          timeout: 7000,
          headers: {
            'User-Agent': 'PetLinkApp/1.0 (https://pet-link-ashen.vercel.app)'
          }
        });
        if (!res.ok) return [];
        const body = await res.json();
        return Array.isArray(body.features) ? body.features : [];
      } catch (err) {
        console.warn(`Photon (${q}) error:`, err.message);
        return [];
      }
    })
  );

  for (const features of responses) {
    for (const f of features) {
      const props = f.properties || {};
      const coords = f.geometry?.coordinates;
      const name = (props.name || '').trim();
      if (!name || !Array.isArray(coords) || coords.length < 2) continue;

      const lng = parseFloat(coords[0]);
      const lat = parseFloat(coords[1]);
      if (isNaN(lat) || isNaN(lng)) continue;

      const isVetTagged = props.osm_value === 'veterinary';
      const isVetNamed = /vet|pet|animal|paws|canine|feline/i.test(name);
      if (!isVetTagged && !isVetNamed) continue;

      const osmType = props.osm_type === 'W' ? 'way' : (props.osm_type === 'R' ? 'relation' : 'node');
      const placeId = props.osm_id ? `osm_${osmType}_${props.osm_id}` : `photon_${normalizeNameKey(name).replace(/\s+/g, '_')}`;
      const addrParts = [
        props.housenumber,
        props.street,
        props.district || props.locality,
        props.city || fallbackCity,
        props.country || 'Pakistan'
      ].filter(Boolean);
      const formattedAddress = addrParts.length > 0
        ? Array.from(new Set(addrParts)).join(', ')
        : `${fallbackCity || 'Local Area'}, Pakistan`;
      const is24h = /24\/7|emergency/i.test(name);

      const candidate = {
        googlePlaceId: placeId,
        placeId,
        provider: 'photon',
        name,
        formattedAddress,
        latitude: lat,
        longitude: lng,
        rating: null,
        reviewCount: 0,
        phone: null,
        website: null,
        photo: getClinicPhotoForId(placeId),
        openNow: is24h ? true : null,
        weekdayDescriptions: [],
        connected: false,
        clinicId: null,
        startingFee: null,
        providesEmergency: is24h,
        distance: null
      };
      if (isClinicInPakistan(candidate, props.countrycode || '', props.country || '')) {
        collected.push(candidate);
      }
    }
  }

  return collected;
};

// Helper: Fetch live veterinary clinics via Geoapify Places API (free 3,000 req/day, clean PK addresses)
const fetchGeoapifyNearbyVets = async (centerLat, centerLng, radiusMeters, geoapifyKey, fallbackCity = '') => {
  if (!geoapifyKey || centerLat === null || centerLat === undefined || centerLng === null || centerLng === undefined) {
    return [];
  }

  const safeRadius = Math.min(Math.max(Number(radiusMeters) || 25000, 3000), 40000);
  const collected = [];

  try {
    const url = `https://api.geoapify.com/v2/places?categories=pet.veterinary&filter=circle:${encodeURIComponent(centerLng)},${encodeURIComponent(centerLat)},${safeRadius}&bias=proximity:${encodeURIComponent(centerLng)},${encodeURIComponent(centerLat)}&limit=30&apiKey=${encodeURIComponent(geoapifyKey)}`;
    const res = await fetch(url, { timeout: 9000 });
    if (!res.ok) {
      console.warn(`Geoapify Places HTTP ${res.status}`);
      return [];
    }

    const body = await res.json();
    const features = Array.isArray(body.features) ? body.features : [];

    for (const f of features) {
      const props = f.properties || {};
      const coords = f.geometry?.coordinates;
      const lat = typeof props.lat === 'number' ? props.lat : (Array.isArray(coords) ? parseFloat(coords[1]) : null);
      const lng = typeof props.lon === 'number' ? props.lon : (Array.isArray(coords) ? parseFloat(coords[0]) : null);
      const name = String(props.name || props.address_line1 || '').trim();
      if (!name || lat === null || lng === null || isNaN(lat) || isNaN(lng)) continue;

      const rawId = props.place_id || `${normalizeNameKey(name)}_${lat.toFixed(4)}_${lng.toFixed(4)}`;
      const placeId = `geo_${String(rawId).slice(0, 64)}`;
      const rawExtra = props.datasource?.raw || {};
      const openingHoursRaw = String(props.opening_hours || rawExtra.opening_hours || '').trim();
      const is24h = /24\/7/i.test(openingHoursRaw) || /24\/7|emergency/i.test(name);

      const formattedParts = [
        props.address_line2,
        props.suburb || props.district,
        props.city || fallbackCity,
        props.country || 'Pakistan'
      ].filter(Boolean);
      const formattedAddress =
        (props.formatted && String(props.formatted).trim()) ||
        (formattedParts.length > 0 ? Array.from(new Set(formattedParts)).join(', ') : `${fallbackCity || 'Pakistan'}`);

      const phone =
        props.contact?.phone ||
        rawExtra.phone ||
        rawExtra['contact:phone'] ||
        rawExtra['phone:mobile'] ||
        null;

      const website = normalizeWebsiteUrl(
        props.website ||
        rawExtra.website ||
        rawExtra['contact:website'] ||
        rawExtra['contact:facebook']
      );

      const candidate = {
        googlePlaceId: placeId,
        placeId,
        provider: 'geoapify',
        name,
        formattedAddress,
        latitude: lat,
        longitude: lng,
        rating: null,
        reviewCount: 0,
        phone,
        website,
        photo: getClinicPhotoForId(placeId),
        openNow: is24h ? true : null,
        weekdayDescriptions: openingHoursRaw ? [`Hours: ${openingHoursRaw}`] : [],
        connected: false,
        clinicId: null,
        startingFee: null,
        providesEmergency: is24h,
        distance: null
      };

      if (isClinicInPakistan(candidate, props.country_code || '', props.country || '')) {
        collected.push(candidate);
      }
    }
  } catch (err) {
    console.warn('Geoapify Places error:', err.message);
  }

  return collected;
};

// Helper: Fetch a single OpenStreetMap element by osm_node_<id>, osm_way_<id>, or osm_relation_<id>
const fetchOsmClinicById = async (placeId) => {
  const match = /^osm_(node|way|relation)_(\d+)$/.exec(placeId);
  if (!match) return null;
  const [, elType, elId] = match;
  const osmPrefix = elType === 'way' ? 'W' : (elType === 'relation' ? 'R' : 'N');

  // 1. Try fast Nominatim lookup first (cloud-friendly, English address + extratags)
  try {
    const nomUrl = `https://nominatim.openstreetmap.org/lookup?osm_ids=${osmPrefix}${elId}&format=json&addressdetails=1&extratags=1&accept-language=en`;
    const nomRes = await fetch(nomUrl, {
      timeout: 8000,
      headers: { 'User-Agent': 'PetLinkApp/1.0 (https://pet-link-ashen.vercel.app)' }
    });
    if (nomRes.ok) {
      const rows = await nomRes.json();
      if (Array.isArray(rows) && rows.length > 0) {
        const item = rows[0];
        const extra = item.extratags || {};
        const name = (item.name || 'Veterinary Clinic').trim();
        const openingHoursRaw = extra.opening_hours || '';
        const is24h = /24\/7/i.test(openingHoursRaw) || /24\/7|emergency/i.test(name);
        return {
          googlePlaceId: placeId,
          placeId,
          provider: 'osm',
          name,
          formattedAddress: item.display_name || 'Address available on map',
          latitude: parseFloat(item.lat),
          longitude: parseFloat(item.lon),
          rating: null,
          reviewCount: 0,
          phone: extra.phone || extra['contact:phone'] || extra['phone:mobile'] || null,
          website: normalizeWebsiteUrl(extra.website || extra['contact:website'] || extra['contact:facebook']),
          photo: getClinicPhotoForId(placeId),
          openNow: is24h ? true : null,
          weekdayDescriptions: openingHoursRaw ? [`Hours: ${openingHoursRaw}`] : [],
          connected: false,
          clinicId: null,
          services: [],
          doctors: [],
          reviews: []
        };
      }
    }
  } catch (err) {
    console.warn('Nominatim detail lookup error:', err.message);
  }

  // 2. Fallback to Overpass direct element query
  const query = `[out:json][timeout:8];${elType}(${elId});out center;`;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        timeout: 8000,
        headers: {
          'User-Agent': 'PetLinkApp/1.0 (https://pet-link-ashen.vercel.app)',
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams({ data: query }).toString()
      });
      if (!res.ok) continue;
      const body = await res.json();
      const el = Array.isArray(body.elements) && body.elements.length > 0 ? body.elements[0] : null;
      if (!el) continue;
      const tags = el.tags || {};
      const name = (tags.name || tags['name:en'] || 'Veterinary Clinic').trim();
      const lat = el.lat ?? el.center?.lat ?? null;
      const lng = el.lon ?? el.center?.lon ?? null;
      const openingHoursRaw = tags.opening_hours || '';
      const is24h = /24\/7/i.test(openingHoursRaw) || /24\/7|emergency/i.test(name);

      return {
        googlePlaceId: placeId,
        placeId,
        provider: 'osm',
        name,
        formattedAddress: formatOsmAddress(tags),
        latitude: lat,
        longitude: lng,
        rating: null,
        reviewCount: 0,
        phone: tags.phone || tags['contact:phone'] || tags['phone:mobile'] || null,
        website: normalizeWebsiteUrl(tags.website || tags['contact:website'] || tags['contact:facebook']),
        photo: getClinicPhotoForId(placeId),
        openNow: is24h ? true : null,
        weekdayDescriptions: openingHoursRaw ? [`Hours: ${openingHoursRaw}`] : [],
        connected: false,
        clinicId: null,
        services: [],
        doctors: [],
        reviews: []
      };
    } catch (err) {
      console.warn(`Overpass detail (${endpoint}) error:`, err.message);
    }
  }
  return null;
};

// @desc    Geospatial nearby clinic search using TomTom Search API + OpenStreetMap Overpass + PetLink Partners
// @route   GET /api/clinics/nearby
// @access  Public
exports.getNearbyClinics = async (req, res) => {
  try {
    const { lat, lng, city, location, providesEmergency, rating, distanceLimit } = req.query;
    const distanceKm = distanceLimit ? parseInt(distanceLimit, 10) : 25;
    const radius = distanceKm * 1000; // in meters (default 25km)
    const exactLocation = String(location || '').trim();
    const cityText = String(city || '').trim();
    // Combine exact area + city if user specified both (e.g. "Johar Town" + "Lahore")
    const effectiveLocationQuery = exactLocation
      ? (cityText && !exactLocation.toLowerCase().includes(cityText.toLowerCase()) ? `${exactLocation}, ${cityText}` : exactLocation)
      : cityText;

    const geoapifyKey = (process.env.GEOAPIFY_API_KEY || '').trim();
    const tomtomKey = (process.env.TOMTOM_API_KEY || '').trim();
    const googleKey = (process.env.GOOGLE_PLACES_API_KEY || '').trim();
    const activeProvider = geoapifyKey
      ? 'hybrid_geoapify'
      : (tomtomKey ? 'hybrid_tomtom_osm' : (googleKey ? 'google' : 'osm_only'));

    const cacheKey = getCacheKey(
      `${activeProvider}_pk_v3`,
      effectiveLocationQuery ? (cityText ? '0' : (lat || '0')) : lat,
      effectiveLocationQuery ? (cityText ? '0' : (lng || '0')) : lng,
      radius,
      effectiveLocationQuery,
      providesEmergency || '',
      rating || ''
    );
    const cachedData = getCachedSearch(cacheKey);

    if (cachedData) {
      return res.status(200).json(cachedData);
    }

    let finalClinics = [];
    let resolvedCenterLat = null;
    let resolvedCenterLng = null;
    let targetCityKey = cityText.toLowerCase();

    if (activeProvider === 'hybrid_geoapify' || activeProvider === 'hybrid_tomtom_osm' || activeProvider === 'osm_only') {
      // Determine search center: exact location / city takes priority over GPS coordinates
      let centerLat = null;
      let centerLng = null;
      // NEVER stamp the user's typed neighborhood (e.g. "Bahria") onto clinics whose real address lacks a city tag.
      // Only use the real city name (e.g. "Lahore") as a safe fallback city label!
      const toTitleCase = (s) => String(s || '').replace(/\b\w/g, (ch) => ch.toUpperCase());
      let fallbackCityLabel = cityText ? toTitleCase(cityText) : '';
      const userLatNum = lat ? parseFloat(lat) : null;
      const userLngNum = lng ? parseFloat(lng) : null;

      if (effectiveLocationQuery) {
        const resolved = await resolveCityCoordinates(
          effectiveLocationQuery,
          tomtomKey,
          { lat: userLatNum, lng: userLngNum, city: cityText },
          geoapifyKey
        );
        if (resolved) {
          centerLat = resolved.lat;
          centerLng = resolved.lng;
          if (!targetCityKey && resolved.city) {
            targetCityKey = resolved.city;
          }
          if (!fallbackCityLabel && resolved.city) {
            fallbackCityLabel = toTitleCase(resolved.city);
          }
        }
      } else if (userLatNum !== null && userLngNum !== null && isPointInPakistan(userLatNum, userLngNum)) {
        centerLat = userLatNum;
        centerLng = userLngNum;
        targetCityKey = detectNearestMajorCity(centerLat, centerLng);
        if (!fallbackCityLabel && targetCityKey) {
          fallbackCityLabel = toTitleCase(targetCityKey);
        }
      } else {
        // Default to Lahore if neither valid PK GPS nor city/location is supplied
        centerLat = CITY_COORDINATES.lahore.lat;
        centerLng = CITY_COORDINATES.lahore.lng;
        fallbackCityLabel = 'Lahore';
        targetCityKey = 'lahore';
      }

      resolvedCenterLat = centerLat;
      resolvedCenterLng = centerLng;

      // Reference coords for distance badge:
      // If user entered an exact location/area, measure distance directly from THAT location!
      const useUserGpsForDistance =
        !exactLocation &&
        userLatNum !== null &&
        userLngNum !== null &&
        isPointInPakistan(userLatNum, userLngNum) &&
        (!cityText || (centerLat !== null && (haversineKm(userLatNum, userLngNum, centerLat, centerLng) ?? 999) < 50));
      const distRefLat = useUserGpsForDistance ? userLatNum : centerLat;
      const distRefLng = useUserGpsForDistance ? userLngNum : centerLng;

      // 1. Run OpenStreetMap Overpass + TomTom Search + Supabase partner clinics in parallel
      const tomtomPromise = (async () => {
        if (!tomtomKey) return [];
        const collectedMap = new Map();

        // Always lock TomTom searches to Pakistan (countrySet=PK) so border cities (e.g. Lahore) never pull India results
        if (centerLat !== null && centerLng !== null) {
          const nearbyUrl = `https://api.tomtom.com/search/2/nearbySearch/.json?key=${encodeURIComponent(tomtomKey)}&countrySet=PK&lat=${encodeURIComponent(centerLat)}&lon=${encodeURIComponent(centerLng)}&radius=${radius}&categorySet=${TOMTOM_VET_CATEGORY_ID}&limit=20&openingHours=nextSevenDays`;
          const nearbyResult = await fetchTomTomJson(nearbyUrl, 'TomTom Nearby Search API');
          if (nearbyResult.ok) {
            (nearbyResult.data.results || []).forEach((item) => {
              if (item.id) collectedMap.set(item.id, item);
            });
          }

          // Supplement with Pakistan-locked veterinary & pet clinic POI queries centered on the exact area
          const supplementQueries = exactLocation
            ? [`veterinary clinic ${exactLocation}`, `pet clinic ${exactLocation}`, 'veterinary clinic', 'pet clinic']
            : ['veterinary clinic', 'pet clinic'];

          const supplementResults = await Promise.all(
            supplementQueries.map((q) => {
              const poiUrl = `https://api.tomtom.com/search/2/poiSearch/${encodeURIComponent(q)}.json?key=${encodeURIComponent(tomtomKey)}&countrySet=PK&lat=${encodeURIComponent(centerLat)}&lon=${encodeURIComponent(centerLng)}&radius=${radius}&limit=20&openingHours=nextSevenDays`;
              return fetchTomTomJson(poiUrl, `TomTom POI (${q})`);
            })
          );

          for (const resObj of supplementResults) {
            if (resObj.ok) {
              (resObj.data.results || []).forEach((item) => {
                if (item.id && !collectedMap.has(item.id)) {
                  collectedMap.set(item.id, item);
                }
              });
            }
          }
        } else if (effectiveLocationQuery) {
          const textQuery = `veterinary clinic ${effectiveLocationQuery}`;
          const poiUrl = `https://api.tomtom.com/search/2/poiSearch/${encodeURIComponent(textQuery)}.json?key=${encodeURIComponent(tomtomKey)}&countrySet=PK&limit=20&openingHours=nextSevenDays`;
          const poiResult = await fetchTomTomJson(poiUrl, 'TomTom POI Search API');
          if (poiResult.ok) {
            (poiResult.data.results || []).forEach((item) => {
              if (item.id) collectedMap.set(item.id, item);
            });
          }
        }

        // Map TomTom items, enforce Pakistan-only, vet relevance, and exact radius limit
        const maxAllowedKm = Math.max(distanceKm, 5);
        return Array.from(collectedMap.values())
          .map((item) => {
            const itemLat = item.position?.lat ?? null;
            const itemLng = item.position?.lon ?? null;
            const countryCode = item.address?.countryCode || '';
            const countryName = item.address?.country || '';
            if (centerLat !== null && centerLng !== null && itemLat !== null && itemLng !== null) {
              const distFromCenter = haversineKm(centerLat, centerLng, itemLat, itemLng);
              if (distFromCenter !== null && distFromCenter > maxAllowedKm) {
                return null;
              }
            }
            const name = item.poi?.name || item.address?.freeformAddress || 'Veterinary Clinic';
            const cats = (item.poi?.categories || []).join(' ').toLowerCase();
            const isVetCat = cats.includes('veterinar') || cats.includes('animal');
            const isVetName = /vet|pet\s*(clinic|hospital|care|doctor|health|center|centre|med|vet)|animal\s*(hospital|clinic|care|health)|canine|feline/i.test(name);
            if (!isVetCat && !isVetName) {
              return null;
            }
            const hours = formatTomTomOpeningHours(item.poi?.openingHours);
            const candidate = {
              googlePlaceId: item.id,
              placeId: item.id,
              provider: 'tomtom',
              name,
              formattedAddress: item.address?.freeformAddress || 'Address not available',
              latitude: itemLat,
              longitude: itemLng,
              rating: null,
              reviewCount: 0,
              phone: item.poi?.phone || null,
              website: normalizeWebsiteUrl(item.poi?.url),
              photo: DEFAULT_CLINIC_PHOTO,
              openNow: hours.openNow,
              weekdayDescriptions: hours.weekdayDescriptions,
              connected: false,
              clinicId: null,
              startingFee: null,
              providesEmergency: /24\/7|emergency/i.test(name),
              distance: haversineKm(distRefLat, distRefLng, itemLat, itemLng)
            };
            if (!isClinicInPakistan(candidate, countryCode, countryName)) return null;
            return candidate;
          })
          .filter(Boolean);
      })();

      const geoapifyPromise = fetchGeoapifyNearbyVets(centerLat, centerLng, radius, geoapifyKey, fallbackCityLabel);
      const osmPromise = fetchOsmNearbyVets(centerLat, centerLng, radius, fallbackCityLabel);
      const nominatimPromise = fetchNominatimNearbyVets(centerLat, centerLng, distanceKm, fallbackCityLabel);
      const photonPromise = fetchPhotonNearbyVets(centerLat, centerLng, distanceKm, fallbackCityLabel);

      const supabasePromise = (async () => {
        try {
          const { rows } = await pool.query(`
            SELECT id, name, logo, "coverImage", description, phone, email, address, city, province,
                   latitude, longitude, rating, "reviewCount", "startingFee", "providesEmergency",
                   "isAlwaysOpen", "googlePlaceId"
            FROM clinics
            WHERE status = 'Active' AND name NOT LIKE 'GooglePlace_%'
          `);
          return rows;
        } catch (err) {
          console.warn('Error fetching connected Supabase clinics:', err.message);
          return [];
        }
      })();

      const [geoapifyClinics, tomtomClinics, osmClinics, nominatimClinics, photonClinics, allConnectedRows] = await Promise.all([
        geoapifyPromise,
        tomtomPromise,
        osmPromise,
        nominatimPromise,
        photonPromise,
        supabasePromise
      ]);

      res.setHeader(
        'x-live-sources',
        `petlink:${allConnectedRows.length},geoapify:${geoapifyClinics.length},overpass:${osmClinics.length},nominatim:${nominatimClinics.length},photon:${photonClinics.length},tomtom:${tomtomClinics.length}`
      );

      // Build fast lookup maps for PetLink-connected Supabase clinics
      const connectedByPlaceId = new Map();
      const connectedByName = new Map();
      for (const row of allConnectedRows) {
        if (row.googlePlaceId) connectedByPlaceId.set(row.googlePlaceId, row);
        connectedByName.set(normalizeNameKey(row.name), row);
      }

      // Helper to enrich an external clinic with Supabase connection metadata if matched
      const enrichClinic = (clinic) => {
        const match =
          connectedByPlaceId.get(clinic.googlePlaceId) ||
          connectedByName.get(normalizeNameKey(clinic.name));
        const dist = clinic.distance ?? haversineKm(distRefLat, distRefLng, clinic.latitude, clinic.longitude);
        if (!match) {
          return { ...clinic, distance: dist };
        }
        return {
          ...clinic,
          connected: true,
          clinicId: match.id,
          startingFee: match.startingFee || 0,
          providesEmergency: Boolean(match.providesEmergency) || clinic.providesEmergency,
          rating: match.rating || clinic.rating,
          reviewCount: match.reviewCount || clinic.reviewCount,
          photo: match.coverImage || match.logo || clinic.photo,
          phone: match.phone || clinic.phone,
          distance: dist
        };
      };

      // Deduplicate & merge: Connected Supabase clinics + TomTom + OpenStreetMap
      const merged = [];
      const seenKeys = [];

      const isDuplicate = (candidate) => {
        const nameKey = normalizeNameKey(candidate.name);
        return seenKeys.some((existing) => {
          if (existing.id && candidate.googlePlaceId && existing.id === candidate.googlePlaceId) return true;
          if (nameKey && existing.nameKey === nameKey) {
            if (existing.lat !== null && candidate.latitude !== null) {
              const d = haversineKm(existing.lat, existing.lng, candidate.latitude, candidate.longitude);
              if (d === null || d < 0.5) return true;
            } else {
              return true;
            }
          }
          return false;
        });
      };

      const addUnique = (clinic) => {
        if (isDuplicate(clinic)) return;
        seenKeys.push({
          id: clinic.googlePlaceId,
          nameKey: normalizeNameKey(clinic.name),
          lat: clinic.latitude,
          lng: clinic.longitude
        });
        cacheClinicDetails(clinic);
        merged.push(clinic);
      };

      // Add PetLink-connected clinics matching the requested city/location and radius first
      for (const row of allConnectedRows) {
        const matchesCity =
          !targetCityKey ||
          (row.city && row.city.toLowerCase().includes(targetCityKey)) ||
          (row.address && row.address.toLowerCase().includes(targetCityKey));
        if (!matchesCity) continue;

        const distFromCenter = haversineKm(centerLat, centerLng, row.latitude, row.longitude);
        if (centerLat !== null && centerLng !== null && distFromCenter !== null && distFromCenter > Math.max(distanceKm, 5)) {
          continue;
        }

        addUnique({
          googlePlaceId: row.googlePlaceId || row.id,
          placeId: row.googlePlaceId || row.id,
          provider: 'petlink',
          name: row.name,
          formattedAddress: `${row.address}${row.city ? `, ${row.city}` : ''}${row.province ? `, ${row.province}` : ''}`,
          latitude: row.latitude,
          longitude: row.longitude,
          rating: row.rating || 4.8,
          reviewCount: row.reviewCount || 0,
          phone: row.phone || null,
          website: null,
          photo: row.coverImage || row.logo || DEFAULT_CLINIC_PHOTO,
          openNow: row.isAlwaysOpen ? true : null,
          weekdayDescriptions: row.isAlwaysOpen ? ['Open 24 Hours (Mon - Sun)'] : [],
          connected: true,
          clinicId: row.id,
          startingFee: row.startingFee || 0,
          providesEmergency: Boolean(row.providesEmergency),
          distance: haversineKm(distRefLat, distRefLng, row.latitude, row.longitude)
        });
      }

      // Add Geoapify live clinics first (cleanest structured Pakistan addresses & coordinates)
      for (const c of geoapifyClinics) {
        addUnique(enrichClinic(c));
      }

      // Add TomTom live clinics
      for (const c of tomtomClinics) {
        addUnique(enrichClinic({ ...c, photo: getClinicPhotoForId(c.googlePlaceId) }));
      }

      // Add OpenStreetMap Overpass live clinics
      for (const c of osmClinics) {
        addUnique(enrichClinic(c));
      }

      // Add Nominatim live clinics (with English addresses + phone numbers)
      for (const c of nominatimClinics) {
        addUnique(enrichClinic(c));
      }

      // Add Photon live clinics (ultra-fast cloud-friendly fallback)
      for (const c of photonClinics) {
        addUnique(enrichClinic(c));
      }

      // Strict final guard across ALL sources (TomTom + OSM + Nominatim + Photon + PetLink):
      // 1) Must be inside Pakistan (blocks India/Amritsar & out-of-country leaks)
      // 2) Must be within the user's selected distanceLimit radius from search center
      // 3) Must not explicitly belong to another city when a city/area is targeted
      const strictMaxKm = Math.max(distanceKm, 5);
      finalClinics = merged.filter((c) => {
        if (!isClinicInPakistan(c)) return false;
        if (targetCityKey && !matchesRequestedCity(c, targetCityKey)) return false;
        if (centerLat !== null && centerLng !== null && c.latitude !== null && c.longitude !== null) {
          const dCenter = haversineKm(centerLat, centerLng, c.latitude, c.longitude);
          if (dCenter !== null && dCenter > strictMaxKm) return false;
        }
        return true;
      });
    } else if (activeProvider === 'google') {
      let googlePlaces = [];

      if (lat && lng) {
        const response = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': googleKey,
            'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.nationalPhoneNumber,places.websiteUri,places.regularOpeningHours,places.photos'
          },
          body: JSON.stringify({
            includedTypes: ['veterinary_care'],
            maxResultCount: 20,
            locationRestriction: {
              circle: {
                center: {
                  latitude: parseFloat(lat),
                  longitude: parseFloat(lng)
                },
                radius: parseFloat(radius)
              }
            }
          })
        });

        if (response.ok) {
          const body = await response.json();
          googlePlaces = body.places || [];
        } else {
          const errorBody = await response.text();
          console.error('Google Places Nearby API error:', errorBody);
          return res.status(502).json({ message: 'Google Places Nearby API search failure.' });
        }
      } else {
        const textQuery = city ? `veterinary care clinics in ${city}` : 'veterinary clinics near me';
        const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': googleKey,
            'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.nationalPhoneNumber,places.websiteUri,places.regularOpeningHours,places.photos'
          },
          body: JSON.stringify({
            textQuery,
            includedType: 'veterinary_care',
            maxResultCount: 20
          })
        });

        if (response.ok) {
          const body = await response.json();
          googlePlaces = body.places || [];
        } else {
          const errorBody = await response.text();
          console.error('Google Places Text API error:', errorBody);
          return res.status(502).json({ message: 'Google Places Text API search failure.' });
        }
      }

      finalClinics = await mapGooglePlacesAndCheckConnections(googlePlaces, lat, lng);
    } else {
      console.log('TOMTOM_API_KEY and GOOGLE_PLACES_API_KEY missing. Returning demo clinics...');
      let filteredSimulated = getSimulatedPlaces();
      if (city) {
        filteredSimulated = filteredSimulated.filter((c) =>
          c.formattedAddress.toLowerCase().includes(city.toLowerCase())
        );
      }
      finalClinics = await mapGooglePlacesAndCheckConnections(filteredSimulated, lat, lng);
      res.setHeader('x-places-api-key-missing', 'true');
    }

    // Apply emergency filter
    if (providesEmergency === 'true') {
      finalClinics = finalClinics.filter(
        (c) => c.providesEmergency || /24\/7|emergency/i.test(c.name || '')
      );
    }

    // Apply rating filter
    if (rating) {
      const minRating = parseFloat(rating);
      finalClinics = finalClinics.filter((c) => (c.rating || 0) >= minRating);
    }

    // Sort: closest first whenever search coordinates exist, otherwise connected & highest rated
    if ((lat && lng) || (resolvedCenterLat !== null && resolvedCenterLng !== null)) {
      finalClinics.sort((a, b) => (a.distance ?? 9999) - (b.distance ?? 9999));
    } else {
      finalClinics.sort((a, b) => {
        if (a.connected !== b.connected) return a.connected ? -1 : 1;
        return (b.rating || 0) - (a.rating || 0);
      });
    }

    // Cache for 6 hours only when live external clinics were discovered; otherwise short 45s cache
    const hasLiveExternal = finalClinics.some((c) => c.provider !== 'petlink');
    cacheSearch(cacheKey, finalClinics, hasLiveExternal ? CACHE_EXPIRY_MS : 45 * 1000);
    res.status(200).json(finalClinics);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching nearby clinics', error: error.message });
  }
};

// @desc    Get Place Details by TomTom Entity ID, Google Place ID, or Supabase Clinic UUID
// @route   GET /api/clinics/:id
// @access  Public
exports.getClinicDetails = async (req, res) => {
  try {
    const { id } = req.params;
    const tomtomKey = (process.env.TOMTOM_API_KEY || '').trim();
    const googleKey = (process.env.GOOGLE_PLACES_API_KEY || '').trim();

    let clinicProfile = null;

    // 1. Check if this ID already corresponds to a local PetLink-connected clinic in Supabase
    let connectedRow = null;
    try {
      const { rows } = await pool.query(
        `SELECT * FROM clinics WHERE ("googlePlaceId" = $1 OR id::text = $1) AND status = 'Active' LIMIT 1`,
        [id]
      );
      if (rows.length > 0 && !rows[0].name.startsWith('GooglePlace_')) {
        connectedRow = rows[0];
      }
    } catch (dbErr) {
      console.warn('Local clinic lookup warning:', dbErr.message);
    }

    // 2. Fetch live place details (OSM/Nominatim/Photon cache & lookup, TomTom, or Google Places)
    const isUuid = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(id);
    const isGooglePlaceId = id.startsWith('ChIJ');
    const isOsmOrDirectoryId = /^(osm_(node|way|relation)_\d+|nom_\d+|photon_.+)$/.test(id);

    if (isOsmOrDirectoryId) {
      const cachedOsm = getCachedClinicById(id);
      if (cachedOsm) {
        clinicProfile = {
          ...cachedOsm,
          photo: cachedOsm.photo || DEFAULT_CLINIC_HERO,
          services: [],
          doctors: [],
          reviews: []
        };
      } else {
        clinicProfile = await fetchOsmClinicById(id);
      }
    } else if (tomtomKey && !isUuid && !isGooglePlaceId) {
      try {
        const ttUrl = `https://api.tomtom.com/search/2/place.json?entityId=${encodeURIComponent(id)}&key=${encodeURIComponent(tomtomKey)}&openingHours=nextSevenDays`;
        const ttResult = await fetchTomTomJson(ttUrl, 'TomTom Place Details API');
        if (ttResult.ok) {
          const ttData = ttResult.data;
          const item = Array.isArray(ttData.results) && ttData.results.length > 0 ? ttData.results[0] : null;
          if (item) {
            const hours = formatTomTomOpeningHours(item.poi?.openingHours);
            clinicProfile = {
              googlePlaceId: item.id || id,
              placeId: item.id || id,
              provider: 'tomtom',
              name: item.poi?.name || 'Veterinary Clinic',
              formattedAddress: item.address?.freeformAddress || 'Address not available',
              latitude: item.position?.lat ?? null,
              longitude: item.position?.lon ?? null,
              rating: null,
              reviewCount: 0,
              phone: item.poi?.phone || null,
              website: normalizeWebsiteUrl(item.poi?.url),
              photo: DEFAULT_CLINIC_HERO,
              openNow: hours.openNow,
              weekdayDescriptions: hours.weekdayDescriptions,
              connected: false,
              clinicId: null,
              services: [],
              doctors: [],
              reviews: []
            };
          }
        }
      } catch (ttErr) {
        console.error('TomTom Place Details API error:', ttErr.message);
      }
    } else if (googleKey && !isUuid && !clinicProfile) {
      const response = await fetch(`https://places.googleapis.com/v1/places/${id}?key=${googleKey}`, {
        headers: {
          'X-Goog-FieldMask': 'id,displayName,formattedAddress,location,rating,userRatingCount,nationalPhoneNumber,websiteUri,regularOpeningHours,photos'
        }
      });

      if (response.ok) {
        const placeData = await response.json();
        let photoUrl = DEFAULT_CLINIC_HERO;
        if (placeData.photos && placeData.photos.length > 0) {
          photoUrl = `https://places.googleapis.com/v1/${placeData.photos[0].name}/media?key=${googleKey}&maxHeightPx=600`;
        }
        clinicProfile = {
          googlePlaceId: placeData.id,
          placeId: placeData.id,
          provider: 'google',
          name: placeData.displayName?.text || 'Veterinary Clinic',
          formattedAddress: placeData.formattedAddress || 'Address not available',
          latitude: placeData.location?.latitude || null,
          longitude: placeData.location?.longitude || null,
          rating: placeData.rating || null,
          reviewCount: placeData.userRatingCount || 0,
          phone: placeData.nationalPhoneNumber || null,
          website: placeData.websiteUri || null,
          photo: photoUrl,
          openNow: placeData.regularOpeningHours?.openNow ?? null,
          weekdayDescriptions: placeData.regularOpeningHours?.weekdayDescriptions || [],
          connected: false,
          clinicId: null,
          services: [],
          doctors: [],
          reviews: []
        };
      }
    }

    // 3. Fallback to connected Supabase clinic record or simulation demo clinic
    if (!clinicProfile && connectedRow) {
      clinicProfile = {
        googlePlaceId: connectedRow.googlePlaceId || connectedRow.id,
        placeId: connectedRow.googlePlaceId || connectedRow.id,
        provider: 'petlink',
        name: connectedRow.name,
        formattedAddress: `${connectedRow.address}${connectedRow.city ? `, ${connectedRow.city}` : ''}${connectedRow.province ? `, ${connectedRow.province}` : ''}`,
        latitude: connectedRow.latitude,
        longitude: connectedRow.longitude,
        rating: connectedRow.rating || 4.8,
        reviewCount: connectedRow.reviewCount || 0,
        phone: connectedRow.phone || null,
        website: null,
        photo: connectedRow.coverImage || connectedRow.logo || DEFAULT_CLINIC_HERO,
        openNow: connectedRow.isAlwaysOpen ? true : null,
        weekdayDescriptions: connectedRow.isAlwaysOpen ? ['Open 24 Hours (Mon - Sun)'] : [],
        connected: true,
        clinicId: connectedRow.id,
        services: [],
        doctors: [],
        reviews: []
      };
    }

    if (!clinicProfile) {
      const simulated = getSimulatedPlaces().find((c) => c.id === id);
      if (simulated) {
        clinicProfile = {
          googlePlaceId: simulated.id,
          placeId: simulated.id,
          provider: 'simulation',
          name: simulated.displayName?.text || 'Veterinary Clinic',
          formattedAddress: simulated.formattedAddress || 'Address not available',
          latitude: simulated.location?.latitude || null,
          longitude: simulated.location?.longitude || null,
          rating: simulated.rating || null,
          reviewCount: simulated.userRatingCount || 0,
          phone: simulated.nationalPhoneNumber || null,
          website: simulated.websiteUri || null,
          photo: DEFAULT_CLINIC_HERO,
          openNow: simulated.regularOpeningHours?.openNow ?? null,
          weekdayDescriptions: simulated.regularOpeningHours?.weekdayDescriptions || [],
          connected: false,
          clinicId: null,
          services: [],
          doctors: [],
          reviews: []
        };
      }
    }

    if (!clinicProfile) {
      return res.status(404).json({ message: 'Clinic details not found.' });
    }

    // 4. Enrich with PetLink-connected Supabase services, doctors, and reviews if matched
    if (!connectedRow) {
      const { rows: matched } = await pool.query(
        `SELECT * FROM clinics WHERE ("googlePlaceId" = $1 OR LOWER(name) = LOWER($2)) AND status = 'Active' LIMIT 1`,
        [clinicProfile.googlePlaceId, clinicProfile.name]
      );
      if (matched.length > 0 && !matched[0].name.startsWith('GooglePlace_')) {
        connectedRow = matched[0];
      }
    }

    if (connectedRow) {
      clinicProfile.connected = true;
      clinicProfile.clinicId = connectedRow.id;
      clinicProfile.logo = connectedRow.logo || '';
      clinicProfile.description = connectedRow.description || '';
      clinicProfile.startingFee = connectedRow.startingFee || 0;
      clinicProfile.providesEmergency = connectedRow.providesEmergency || false;
      if (connectedRow.rating) clinicProfile.rating = connectedRow.rating;
      if (connectedRow.reviewCount) clinicProfile.reviewCount = connectedRow.reviewCount;
      if (connectedRow.coverImage) clinicProfile.photo = connectedRow.coverImage;

      const { rows: services } = await pool.query(
        'SELECT * FROM clinic_services WHERE "clinicId" = $1 AND status = \'Active\'',
        [connectedRow.id]
      );
      clinicProfile.services = services;

      const { rows: doctors } = await pool.query(
        'SELECT * FROM clinic_doctors WHERE "clinicId" = $1 AND status = \'Active\'',
        [connectedRow.id]
      );
      clinicProfile.doctors = doctors;

      const { rows: reviews } = await pool.query(`
        SELECT r.*, u.name as "userName", u."profilePic" as "userAvatar"
        FROM clinic_reviews r
        JOIN users u ON r."userId"::text = u.id::text
        WHERE r."clinicId" = $1
        ORDER BY r."createdAt" DESC
      `, [connectedRow.id]);
      clinicProfile.reviews = reviews;
    }

    res.status(200).json(clinicProfile);
  } catch (error) {
    res.status(500).json({ message: 'Error retrieving clinic details', error: error.message });
  }
};

// @desc    Book / Request an appointment
// @route   POST /api/clinics/appointments
// @access  Private
exports.bookAppointment = async (req, res) => {
  try {
    const requesterId = req.headers['x-requester-id'];
    const { clinicId, serviceId, doctorId, petId, appointmentDate, appointmentTime, notes } = req.body;

    if (!requesterId || !clinicId || !petId || !appointmentDate || !appointmentTime) {
      return res.status(400).json({ message: 'Required fields are missing' });
    }

    // Verify pet belongs to user
    const { rows: pets } = await pool.query('SELECT * FROM pets WHERE id = $1 AND "ownerId" = $2', [petId, requesterId]);
    if (pets.length === 0) {
      return res.status(403).json({ message: 'Forbidden: Selected pet does not belong to user' });
    }

    // Check if slot is already booked for this doctor
    if (doctorId) {
      const { rows: exists } = await pool.query(`
        SELECT id FROM clinic_appointments
        WHERE "doctorId" = $1 AND "appointmentDate" = $2 AND "appointmentTime" = $3 AND status IN ('Confirmed', 'Pending')
      `, [doctorId, appointmentDate, appointmentTime]);

      if (exists.length > 0) {
        return res.status(400).json({ message: 'The selected veterinarian is already booked at this time slot' });
      }
    }

    // Insert appointment
    const { rows: appt } = await pool.query(`
      INSERT INTO clinic_appointments ("clinicId", "serviceId", "doctorId", "petId", "userId", "appointmentDate", "appointmentTime", notes, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Pending')
      RETURNING *;
    `, [clinicId, serviceId || null, doctorId || null, petId, requesterId, appointmentDate, appointmentTime, notes || '']);

    const appointment = appt[0];

    const { rows: clinic } = await pool.query('SELECT name FROM clinics WHERE id = $1', [clinicId]);
    const clinicName = clinic[0]?.name || 'the clinic';

    await createNotification(
      requesterId,
      'Appointment Requested',
      `Your booking request for ${pets[0].name} at ${clinicName} on ${appointmentDate} at ${appointmentTime} has been submitted.`,
      'Appointment'
    );

    res.status(201).json(appointment);
  } catch (error) {
    res.status(500).json({ message: 'Error scheduling appointment', error: error.message });
  }
};

// @desc    Get user appointments
// @route   GET /api/clinics/appointments/user
// @access  Private
exports.getUserAppointments = async (req, res) => {
  try {
    let requesterId = req.headers['x-requester-id'] || req.headers['x-user-id'] || req.user?.id;
    if (!requesterId && req.headers['authorization']) {
      try {
        const token = req.headers['authorization'].split(' ')[1];
        const jwt = require('jsonwebtoken');
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'petlink_super_secret_key_2026');
        if (decoded && decoded.id) requesterId = decoded.id;
      } catch {}
    }

    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized: Authentication required' });
    }

    try {
      const { rows: appointments } = await pool.query(`
        SELECT 
          a.*,
          c.name as "clinicName", c.address as "clinicAddress", c.city as "clinicCity",
          p.name as "petName", p.image as "petImage", p.breed as "petBreed",
          s.name as "serviceName", s.price as "servicePrice",
          d.name as "doctorName", d.specialization as "doctorSpecialization"
        FROM clinic_appointments a
        JOIN clinics c ON a."clinicId" = c.id
        JOIN pets p ON a."petId" = p.id
        LEFT JOIN clinic_services s ON a."serviceId" = s.id
        LEFT JOIN clinic_doctors d ON a."doctorId" = d.id
        WHERE a."userId"::text = $1::text
        ORDER BY a."appointmentDate" DESC, a."appointmentTime" DESC
      `, [requesterId]);

      return res.status(200).json(appointments || []);
    } catch (queryErr) {
      console.warn('Appointments query warning:', queryErr.message);
      return res.status(200).json([]);
    }
  } catch (error) {
    res.status(500).json({ message: 'Error retrieving appointments', error: error.message });
  }
};

// @desc    Update appointment status (Admin / Provider / User Cancel)
// @route   PUT /api/clinics/appointments/:id/status
// @access  Private
exports.updateAppointmentStatus = async (req, res) => {
  try {
    const requesterId = req.headers['x-requester-id'];
    const { id } = req.params;
    const { status } = req.body;

    const { rows: appts } = await pool.query('SELECT * FROM clinic_appointments WHERE id = $1', [id]);
    if (appts.length === 0) {
      return res.status(404).json({ message: 'Appointment not found' });
    }

    const appointment = appts[0];

    if (status === 'Cancelled' && String(appointment.userId) !== String(requesterId)) {
      return res.status(403).json({ message: 'Unauthorized status operation' });
    }

    const { rows: updated } = await pool.query(`
      UPDATE clinic_appointments
      SET status = $1, "updatedAt" = NOW()
      WHERE id = $2
      RETURNING *;
    `, [status, id]);

    const updatedAppointment = updated[0];

    const { rows: clinic } = await pool.query('SELECT name FROM clinics WHERE id = $1', [appointment.clinicId]);
    const clinicName = clinic[0]?.name || 'the clinic';

    await createNotification(
      appointment.userId,
      `Appointment ${status}`,
      `Your appointment at ${clinicName} on ${appointment.appointmentDate} has been ${status.toLowerCase()}.`,
      'Appointment'
    );

    res.status(200).json(updatedAppointment);
  } catch (error) {
    res.status(500).json({ message: 'Error changing appointment status', error: error.message });
  }
};

// @desc    Leave a review for a completed appointment
// @route   POST /api/clinics/reviews
// @access  Private
exports.createClinicReview = async (req, res) => {
  try {
    const requesterId = req.headers['x-requester-id'];
    const { clinicId, appointmentId, rating, comment } = req.body;

    if (!requesterId || !clinicId || !appointmentId || !rating) {
      return res.status(400).json({ message: 'Required fields are missing' });
    }

    const { rows: appts } = await pool.query(`
      SELECT id FROM clinic_appointments 
      WHERE id = $1 AND "userId"::text = $2::text AND status = 'Completed'
    `, [appointmentId, requesterId]);

    if (appts.length === 0) {
      return res.status(400).json({ message: 'Reviews can only be created for completed appointments' });
    }

    const { rows: review } = await pool.query(`
      INSERT INTO clinic_reviews ("clinicId", "appointmentId", "userId", rating, comment)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *;
    `, [clinicId, appointmentId, requesterId, parseInt(rating, 10), comment || '']);

    await pool.query(`
      UPDATE clinics
      SET rating = (SELECT ROUND(AVG(rating)::numeric, 1) FROM clinic_reviews WHERE "clinicId" = $1),
          "reviewCount" = (SELECT COUNT(*) FROM clinic_reviews WHERE "clinicId" = $1)
      WHERE id = $1;
    `, [clinicId]);

    res.status(201).json(review[0]);
  } catch (error) {
    res.status(500).json({ message: 'Error creating clinic review', error: error.message });
  }
};

// @desc    Toggle wishlist save clinic
// @route   POST /api/clinics/wishlist
// @access  Private
exports.toggleClinicWishlist = async (req, res) => {
  try {
    const requesterId = req.headers['x-requester-id'];
    const { googlePlaceId } = req.body;

    if (!requesterId || !googlePlaceId) {
      return res.status(400).json({ message: 'Missing user or clinic identifiers' });
    }

    const { rows: localClinics } = await pool.query('SELECT id FROM clinics WHERE "googlePlaceId" = $1', [googlePlaceId]);
    let targetClinicId = null;

    if (localClinics.length > 0) {
      targetClinicId = localClinics[0].id;
    } else {
      const { rows: newClinic } = await pool.query(`
        INSERT INTO clinics (name, "googlePlaceId", status)
        VALUES ($1, $2, 'Active')
        RETURNING id;
      `, [`GooglePlace_${googlePlaceId}`, googlePlaceId]);
      targetClinicId = newClinic[0].id;
    }

    const { rows: exists } = await pool.query('SELECT id FROM clinic_wishlist WHERE "userId"::text = $1::text AND "clinicId" = $2', [requesterId, targetClinicId]);

    if (exists.length > 0) {
      await pool.query('DELETE FROM clinic_wishlist WHERE id = $1', [exists[0].id]);
      return res.status(200).json({ wishlisted: false, message: 'Removed clinic from wishlist' });
    } else {
      await pool.query('INSERT INTO clinic_wishlist ("userId", "clinicId") VALUES ($1, $2)', [requesterId, targetClinicId]);
      return res.status(200).json({ wishlisted: true, message: 'Clinic saved to wishlist' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Error toggling clinic wishlist', error: error.message });
  }
};

// @desc    Get saved clinics wishlist
// @route   GET /api/clinics/wishlist
// @access  Private
exports.getClinicWishlist = async (req, res) => {
  try {
    const requesterId = req.headers['x-requester-id'];
    if (!requesterId) {
      return res.status(400).json({ message: 'Missing x-requester-id header' });
    }

    try {
      const { rows: clinics } = await pool.query(`
        SELECT c.*
        FROM clinic_wishlist w
        JOIN clinics c ON w."clinicId" = c.id
        WHERE w."userId"::text = $1::text AND c.status = 'Active'
      `, [requesterId]);

      const mapped = clinics.map((c) => ({
        googlePlaceId: c.googlePlaceId,
        placeId: c.googlePlaceId,
        name: c.name.startsWith('GooglePlace_') ? 'Saved Clinic' : c.name,
        formattedAddress: c.address || 'Saved Clinic Profile',
        latitude: c.latitude,
        longitude: c.longitude,
        rating: c.rating,
        reviewCount: c.reviewCount,
        phone: c.phone,
        website: c.email,
        photo: c.logo || DEFAULT_CLINIC_PHOTO,
        connected: !c.name.startsWith('GooglePlace_'),
        clinicId: c.name.startsWith('GooglePlace_') ? null : c.id
      }));

      return res.status(200).json(mapped);
    } catch (queryErr) {
      console.warn('Clinic wishlist query warning:', queryErr.message);
      return res.status(200).json([]);
    }
  } catch (error) {
    res.status(500).json({ message: 'Error retrieving saved clinics', error: error.message });
  }
};

// @desc    Get user notifications
// @route   GET /api/clinics/notifications
// @access  Private
exports.getNotifications = async (req, res) => {
  try {
    let requesterId = req.headers['x-requester-id'] || req.headers['x-user-id'] || req.user?.id;
    if (!requesterId && req.headers['authorization']) {
      try {
        const token = req.headers['authorization'].split(' ')[1];
        const jwt = require('jsonwebtoken');
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'petlink_super_secret_key_2026');
        if (decoded && decoded.id) requesterId = decoded.id;
      } catch {}
    }

    if (!requesterId) {
      return res.status(401).json({ success: false, message: 'Unauthorized: Authentication required' });
    }

    try {
      const { rows: notifications } = await pool.query(`
        SELECT * FROM notifications
        WHERE "userId"::text = $1::text
        ORDER BY "createdAt" DESC
        LIMIT 30;
      `, [requesterId]);

      return res.status(200).json({ success: true, notifications: notifications || [] });
    } catch (queryErr) {
      console.warn('Notifications query warning:', queryErr.message);
      return res.status(200).json({ success: true, notifications: [] });
    }
  } catch (error) {
    res.status(500).json({ message: 'Error loading notifications', error: error.message });
  }
};

// @desc    Get appointment chat messages
// @route   GET /api/clinics/messages/:appointmentId
// @access  Private
exports.getMessages = async (req, res) => {
  try {
    const { appointmentId } = req.params;
    const { rows: messages } = await pool.query(`
      SELECT * FROM clinic_messages
      WHERE "appointmentId" = $1
      ORDER BY "createdAt" ASC
    `, [appointmentId]);

    res.status(200).json(messages);
  } catch (error) {
    res.status(500).json({ message: 'Error loading chat messages', error: error.message });
  }
};

// @desc    Send chat message regarding appointment
// @route   POST /api/clinics/messages
// @access  Private
exports.sendMessage = async (req, res) => {
  try {
    const requesterId = req.headers['x-requester-id'];
    const { appointmentId, receiverId, message } = req.body;

    if (!requesterId || !appointmentId || !receiverId || !message) {
      return res.status(400).json({ message: 'Required fields are missing' });
    }

    const { rows: msg } = await pool.query(`
      INSERT INTO clinic_messages ("appointmentId", "senderId", "receiverId", message)
      VALUES ($1, $2, $3, $4)
      RETURNING *;
    `, [appointmentId, requesterId, receiverId, message]);

    res.status(201).json(msg[0]);
  } catch (error) {
    res.status(500).json({ message: 'Error dispatching message', error: error.message });
  }
};
