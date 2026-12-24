const { Pool } = require('pg');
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

// In-Memory Search Caching Strategy (6-hour expiration)
const searchCache = new Map();
const CACHE_EXPIRY_MS = 6 * 60 * 60 * 1000; // 6 Hours

const DEFAULT_CLINIC_PHOTO = 'https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&q=80&w=600';
const DEFAULT_CLINIC_HERO = 'https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&q=80&w=800';

// TomTom official numeric category ID for Veterinarian
const TOMTOM_VET_CATEGORY_ID = '9375';

const getCacheKey = (provider, lat, lng, radius, query = '', emergency = '', rating = '') => {
  const roundedLat = lat ? parseFloat(lat).toFixed(3) : '0';
  const roundedLng = lng ? parseFloat(lng).toFixed(3) : '0';
  return `${provider}_${roundedLat}_${roundedLng}_${radius}_${query.trim().toLowerCase()}_${emergency}_${rating}`;
};

const getCachedSearch = (key) => {
  const entry = searchCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_EXPIRY_MS) {
    searchCache.delete(key);
    return null;
  }
  return entry.data;
};

const cacheSearch = (key, data) => {
  searchCache.set(key, {
    timestamp: Date.now(),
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

// Helper: Map TomTom Search API v2 results and link with Supabase connected clinics
const mapTomTomPlacesAndCheckConnections = async (tomtomResults, userLat, userLng) => {
  const mapped = [];

  for (const item of tomtomResults) {
    const placeId = item.id;
    if (!placeId) continue;

    const name = item.poi?.name || item.address?.freeformAddress || 'Veterinary Clinic';
    const formattedAddress = item.address?.freeformAddress || 'Address not available';
    const lat = item.position?.lat ?? null;
    const lng = item.position?.lon ?? null;

    let isConnected = false;
    let connectedClinicId = null;
    let startingFee = null;
    let providesEmergency = /24\/7|emergency/i.test(name);
    let rating = null;
    let reviewCount = 0;
    let photoUrl = DEFAULT_CLINIC_PHOTO;

    try {
      const { rows: connectedClinics } = await pool.query(
        `SELECT id, logo, "coverImage", rating, "reviewCount", "startingFee", "providesEmergency"
         FROM clinics
         WHERE ("googlePlaceId" = $1 OR LOWER(name) = LOWER($2)) AND status = 'Active'
         LIMIT 1`,
        [placeId, name]
      );
      if (connectedClinics && connectedClinics.length > 0) {
        const conn = connectedClinics[0];
        isConnected = true;
        connectedClinicId = conn.id;
        startingFee = conn.startingFee;
        providesEmergency = conn.providesEmergency || providesEmergency;
        rating = conn.rating || null;
        reviewCount = conn.reviewCount || 0;
        if (conn.coverImage || conn.logo) {
          photoUrl = conn.coverImage || conn.logo;
        }
      }
    } catch (err) {
      console.warn('Clinics query warning in mapTomTomPlacesAndCheckConnections:', err.message);
    }

    // Distance in KM (TomTom returns item.dist in meters when lat/lon supplied)
    let calculatedDistance = null;
    if (typeof item.dist === 'number' && !isNaN(item.dist)) {
      calculatedDistance = item.dist / 1000;
    } else if (userLat && userLng && lat !== null && lng !== null) {
      try {
        const { rows: distRows } = await pool.query(
          'SELECT calculate_distance($1, $2, $3, $4) AS distance',
          [parseFloat(userLat), parseFloat(userLng), parseFloat(lat), parseFloat(lng)]
        );
        calculatedDistance = distRows[0]?.distance ?? null;
      } catch (err) {
        console.warn('Distance calculation warning:', err.message);
      }
    }

    const hours = formatTomTomOpeningHours(item.poi?.openingHours);

    mapped.push({
      googlePlaceId: placeId, // Kept for backward compatibility across web & mobile clients
      placeId,
      provider: 'tomtom',
      name,
      formattedAddress,
      latitude: lat,
      longitude: lng,
      rating,
      reviewCount,
      phone: item.poi?.phone || null,
      website: normalizeWebsiteUrl(item.poi?.url),
      photo: photoUrl,
      openNow: hours.openNow,
      weekdayDescriptions: hours.weekdayDescriptions,
      connected: isConnected,
      clinicId: connectedClinicId,
      startingFee,
      providesEmergency,
      distance: calculatedDistance
    });
  }

  return mapped;
};

// Helper: Fetch connected Supabase clinics matching city/radius to ensure partner clinics are always discoverable
const getConnectedSupabaseClinics = async (userLat, userLng, city, maxDistanceKm) => {
  try {
    let queryText = `
      SELECT id, name, logo, "coverImage", description, phone, email, address, city, province,
             latitude, longitude, rating, "reviewCount", "startingFee", "providesEmergency",
             "isAlwaysOpen", "googlePlaceId"
      FROM clinics
      WHERE status = 'Active' AND name NOT LIKE 'GooglePlace_%'
    `;
    const params = [];

    if (city) {
      params.push(`%${city}%`);
      queryText += ` AND (city ILIKE $${params.length} OR address ILIKE $${params.length})`;
    }

    const { rows } = await pool.query(queryText, params);
    const results = [];

    for (const c of rows) {
      let distance = null;
      if (userLat && userLng && c.latitude !== null && c.longitude !== null) {
        const { rows: distRows } = await pool.query(
          'SELECT calculate_distance($1, $2, $3, $4) AS distance',
          [parseFloat(userLat), parseFloat(userLng), parseFloat(c.latitude), parseFloat(c.longitude)]
        );
        distance = distRows[0]?.distance ?? null;
        if (maxDistanceKm && distance !== null && distance > maxDistanceKm && !city) {
          continue;
        }
      }

      results.push({
        googlePlaceId: c.googlePlaceId || c.id,
        placeId: c.googlePlaceId || c.id,
        provider: 'petlink',
        name: c.name,
        formattedAddress: `${c.address}${c.city ? `, ${c.city}` : ''}${c.province ? `, ${c.province}` : ''}`,
        latitude: c.latitude,
        longitude: c.longitude,
        rating: c.rating || 4.8,
        reviewCount: c.reviewCount || 0,
        phone: c.phone || null,
        website: null,
        photo: c.coverImage || c.logo || DEFAULT_CLINIC_PHOTO,
        openNow: c.isAlwaysOpen ? true : null,
        weekdayDescriptions: c.isAlwaysOpen ? ['Open 24 Hours (Mon - Sun)'] : [],
        connected: true,
        clinicId: c.id,
        startingFee: c.startingFee || 0,
        providesEmergency: Boolean(c.providesEmergency),
        distance
      });
    }

    return results;
  } catch (err) {
    console.warn('Error fetching connected Supabase clinics:', err.message);
    return [];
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
  const res = await fetch(url);
  if (res.ok) {
    return { ok: true, data: await res.json() };
  }

  const errText = await res.text();
  console.error(`${label} error (${res.status}):`, errText);

  // If openingHours caused a 400 Bad Request, retry without openingHours
  if (res.status === 400 && url.includes('openingHours=')) {
    const fallbackUrl = url.replace(/[&?]openingHours=[^&]*/g, '').replace(/\?&/, '?');
    const retryRes = await fetch(fallbackUrl);
    if (retryRes.ok) {
      return { ok: true, data: await retryRes.json() };
    }
    const retryErr = await retryRes.text();
    console.error(`${label} retry error (${retryRes.status}):`, retryErr);
    return { ok: false, status: retryRes.status, error: retryErr };
  }

  return { ok: false, status: res.status, error: errText };
};

// @desc    Geospatial nearby clinic search using TomTom Search API (primary) or Google Places API (fallback)
// @route   GET /api/clinics/nearby
// @access  Public
exports.getNearbyClinics = async (req, res) => {
  try {
    const { lat, lng, city, providesEmergency, rating, distanceLimit } = req.query;
    const distanceKm = distanceLimit ? parseInt(distanceLimit, 10) : 25;
    const radius = distanceKm * 1000; // in meters (default 25km)

    const tomtomKey = (process.env.TOMTOM_API_KEY || '').trim();
    const googleKey = (process.env.GOOGLE_PLACES_API_KEY || '').trim();
    const activeProvider = tomtomKey ? 'tomtom' : (googleKey ? 'google' : 'simulation');

    const cacheKey = getCacheKey(
      activeProvider,
      lat,
      lng,
      radius,
      city || '',
      providesEmergency || '',
      rating || ''
    );
    const cachedData = getCachedSearch(cacheKey);

    if (cachedData) {
      return res.status(200).json(cachedData);
    }

    let finalClinics = [];

    if (activeProvider === 'tomtom') {
      const collectedMap = new Map();
      let tomtomFailure = null;

      if (lat && lng && !city) {
        // 1. Primary TomTom Nearby Search using Veterinarian category (9375)
        const nearbyUrl = `https://api.tomtom.com/search/2/nearbySearch/.json?key=${encodeURIComponent(tomtomKey)}&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&radius=${radius}&categorySet=${TOMTOM_VET_CATEGORY_ID}&limit=20&openingHours=nextSevenDays`;
        const nearbyResult = await fetchTomTomJson(nearbyUrl, 'TomTom Nearby Search API');
        if (nearbyResult.ok) {
          (nearbyResult.data.results || []).forEach((item) => {
            if (item.id) collectedMap.set(item.id, item);
          });
        } else {
          tomtomFailure = nearbyResult;
        }

        // 2. Supplement with POI keyword search if category search returned sparse results
        if (collectedMap.size < 6) {
          const poiUrl = `https://api.tomtom.com/search/2/poiSearch/${encodeURIComponent('veterinary clinic')}.json?key=${encodeURIComponent(tomtomKey)}&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&radius=${radius}&limit=20&openingHours=nextSevenDays`;
          const poiResult = await fetchTomTomJson(poiUrl, 'TomTom Supplement POI Search API');
          if (poiResult.ok) {
            tomtomFailure = null;
            (poiResult.data.results || []).forEach((item) => {
              if (item.id && !collectedMap.has(item.id)) {
                collectedMap.set(item.id, item);
              }
            });
          } else if (!tomtomFailure) {
            tomtomFailure = poiResult;
          }
        }
      } else {
        // City / text query search via TomTom POI Search restricted to Pakistan
        const textQuery = city ? `veterinary clinic ${city}` : 'veterinary clinic Pakistan';
        let poiUrl = `https://api.tomtom.com/search/2/poiSearch/${encodeURIComponent(textQuery)}.json?key=${encodeURIComponent(tomtomKey)}&countrySet=PK&limit=20&openingHours=nextSevenDays`;
        if (lat && lng) {
          poiUrl += `&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`;
        }
        const poiResult = await fetchTomTomJson(poiUrl, 'TomTom POI Search API');
        if (poiResult.ok) {
          (poiResult.data.results || []).forEach((item) => {
            if (item.id) collectedMap.set(item.id, item);
          });
        } else {
          tomtomFailure = poiResult;
        }
      }

      const tomtomMapped = await mapTomTomPlacesAndCheckConnections(
        Array.from(collectedMap.values()),
        lat,
        lng
      );

      // Merge PetLink-connected clinics from Supabase so bookable partner clinics are always included
      const connectedSupabase = await getConnectedSupabaseClinics(lat, lng, city, distanceKm);
      const seenNames = new Set(tomtomMapped.map((c) => c.name.toLowerCase()));
      const seenIds = new Set(tomtomMapped.map((c) => c.googlePlaceId));

      finalClinics = [...tomtomMapped];
      for (const conn of connectedSupabase) {
        if (!seenIds.has(conn.googlePlaceId) && !seenNames.has(conn.name.toLowerCase())) {
          finalClinics.push(conn);
        }
      }

      if (tomtomFailure && finalClinics.length === 0) {
        return res.status(502).json({
          message: 'TomTom Clinic Search API failure.',
          upstreamStatus: tomtomFailure.status
        });
      }
      if (tomtomFailure) {
        res.setHeader('x-tomtom-fallback', String(tomtomFailure.status || 'error'));
      }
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

    // Sort: PetLink-connected & closest first when coords exist, otherwise connected & highest rated
    if (lat && lng) {
      finalClinics.sort((a, b) => (a.distance ?? 9999) - (b.distance ?? 9999));
    } else {
      finalClinics.sort((a, b) => {
        if (a.connected !== b.connected) return a.connected ? -1 : 1;
        return (b.rating || 0) - (a.rating || 0);
      });
    }

    cacheSearch(cacheKey, finalClinics);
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

    // 2. Fetch live place details from TomTom if TOMTOM_API_KEY is configured (and ID isn't a local-only UUID or ChIJ Google ID)
    const isUuid = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(id);
    const isGooglePlaceId = id.startsWith('ChIJ');

    if (tomtomKey && !isUuid && !isGooglePlaceId) {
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
