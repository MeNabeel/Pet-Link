const { Pool } = require('pg');
const dotenv = require('dotenv');
const jwt = require('jsonwebtoken');
const fetch = require('node-fetch');
const { URLSearchParams } = require('url');
const { createNotificationInternal } = require('./notificationController');
const { ensureCloudinaryUrl, ensureCloudinaryUrlArray } = require('../../utils/cloudinary');

const cleanEnvVal = (v) => String(v || '').trim().replace(/^['"]+|['"]+$/g, '').trim();

const getSafepayConfig = () => {
  const apiKey = cleanEnvVal(process.env.SAFEPAY_API_KEY);
  const secretKey = cleanEnvVal(process.env.SAFEPAY_SECRET_KEY);
  const env = cleanEnvVal(process.env.SAFEPAY_ENV || 'sandbox').toLowerCase() === 'production'
    ? 'production'
    : 'sandbox';
  const apiBase = env === 'production'
    ? 'https://api.getsafepay.com'
    : 'https://sandbox.api.getsafepay.com';
  const checkoutBase = env === 'production'
    ? 'https://getsafepay.com/embedded/'
    : 'https://sandbox.api.getsafepay.com/embedded/';
  return { apiKey, secretKey, env, apiBase, checkoutBase };
};

const getStripe = () => {
  const secretKey = cleanEnvVal(process.env.STRIPE_SECRET_KEY);
  if (!secretKey) return null;
  const Stripe = require('stripe');
  return new Stripe(secretKey);
};

const resolveOnlineProvider = () => {
  const envPref = cleanEnvVal(process.env.PAYMENT_PROVIDER).toLowerCase();
  const hasStripe = Boolean(cleanEnvVal(process.env.STRIPE_SECRET_KEY));
  if (envPref === 'safepay') return 'safepay';
  if (envPref === 'stripe') return 'stripe';
  if (hasStripe) return 'stripe';
  return 'safepay';
};

const appendUrlParams = (rawUrl, paramsObj) => {
  const base = rawUrl || 'https://pet-link-ashen.vercel.app/';
  const parts = Object.entries(paramsObj)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) =>
      String(v) === '{CHECKOUT_SESSION_ID}'
        ? `${encodeURIComponent(k)}={CHECKOUT_SESSION_ID}`
        : `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`
    );
  const qs = parts.join('&');
  if (!qs) return base;
  return base.includes('?') ? `${base}&${qs}` : `${base}?${qs}`;
};

dotenv.config();

// Initialize PostgreSQL pool
let pool;
try {
  const initModule = require('../../database/supabase/init');
  pool = initModule.pool;
} catch (e) {
  // Fallback pool
}
if (!pool) {
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  const isSupabaseOrProd = process.env.NODE_ENV === 'production' || (connectionString && (connectionString.includes('supabase') || connectionString.includes('pooler.supabase.com')));
  pool = new Pool({
    connectionString,
    ssl: isSupabaseOrProd ? { rejectUnauthorized: false } : false
  });
}

// Ensure all shelter-related database tables exist
let tablesChecked = false;
const ensureShelterTables = async () => {
  if (tablesChecked) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        phone VARCHAR(50) DEFAULT '',
        address TEXT DEFAULT '',
        role VARCHAR(50) DEFAULT 'user',
        password VARCHAR(255) NOT NULL,
        username VARCHAR(100) DEFAULT '',
        "recoveryEmail" VARCHAR(255) DEFAULT '',
        gender VARCHAR(20) DEFAULT 'male',
        dob VARCHAR(50) DEFAULT '',
        city VARCHAR(100) DEFAULT '',
        province VARCHAR(100) DEFAULT '',
        country VARCHAR(100) DEFAULT 'Pakistan',
        bio TEXT DEFAULT '',
        "profilePic" TEXT DEFAULT '',
        "coverPhoto" TEXT DEFAULT '',
        status VARCHAR(50) DEFAULT 'Active',
        "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS shelter_profiles (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "userId" TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL UNIQUE,
        logo TEXT DEFAULT '',
        description TEXT DEFAULT '',
        phone VARCHAR(50) DEFAULT '',
        email VARCHAR(100) DEFAULT '',
        address TEXT DEFAULT '',
        country VARCHAR(100) DEFAULT 'Pakistan',
        province VARCHAR(100) DEFAULT '',
        city VARCHAR(100) DEFAULT '',
        area VARCHAR(100) DEFAULT '',
        "postalCode" VARCHAR(20) DEFAULT '',
        latitude DOUBLE PRECISION,
        longitude DOUBLE PRECISION,
        "shelterTypes" TEXT[] DEFAULT '{}',
        "acceptedSpecies" TEXT[] DEFAULT '{}',
        "acceptedBreeds" TEXT[] DEFAULT '{}',
        capacity INTEGER DEFAULT 0,
        "occupiedSpaces" INTEGER DEFAULT 0,
        facilities TEXT[] DEFAULT '{}',
        "providesPickup" BOOLEAN DEFAULT FALSE,
        "pickupServiceType" VARCHAR(50) DEFAULT 'None',
        "pickupRadius" DOUBLE PRECISION DEFAULT 0,
        "pickupFee" DOUBLE PRECISION DEFAULT 0,
        "pickupFeeType" VARCHAR(20) DEFAULT 'Free',
        "pickupFeePerKm" DOUBLE PRECISION DEFAULT 0,
        "pickupAreas" TEXT[] DEFAULT '{}',
        "dailyRate" DOUBLE PRECISION DEFAULT 0,
        "weeklyRate" DOUBLE PRECISION DEFAULT 0,
        "monthlyRate" DOUBLE PRECISION DEFAULT 0,
        "dayCareRate" DOUBLE PRECISION DEFAULT 0,
        "overnightRate" DOUBLE PRECISION DEFAULT 0,
        "dropOffFee" DOUBLE PRECISION DEFAULT 0,
        "openingTime" VARCHAR(20) DEFAULT '',
        "closingTime" VARCHAR(20) DEFAULT '',
        "daysOpen" TEXT[] DEFAULT '{}',
        "isAlwaysOpen" BOOLEAN DEFAULT FALSE,
        "checkInTime" VARCHAR(20) DEFAULT '',
        "checkOutTime" VARCHAR(20) DEFAULT '',
        "pickupHours" VARCHAR(100) DEFAULT '',
        "dropOffHours" VARCHAR(100) DEFAULT '',
        rules TEXT[] DEFAULT '{}',
        status VARCHAR(50) DEFAULT 'Active',
        "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS shelter_services (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "shelterId" UUID NOT NULL REFERENCES shelter_profiles(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        description TEXT DEFAULT '',
        images TEXT[] DEFAULT '{}',
        "acceptedPetTypes" TEXT[] DEFAULT '{}',
        "maxCapacity" INTEGER DEFAULT 0,
        "dailyRate" DOUBLE PRECISION DEFAULT 0,
        facilities TEXT[] DEFAULT '{}',
        address TEXT DEFAULT '',
        city VARCHAR(100) DEFAULT '',
        province VARCHAR(100) DEFAULT '',
        availability VARCHAR(50) DEFAULT 'Available',
        status VARCHAR(50) DEFAULT 'Active',
        "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS shelter_bookings (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "shelterId" UUID NOT NULL REFERENCES shelter_profiles(id) ON DELETE CASCADE,
        "serviceId" UUID REFERENCES shelter_services(id) ON DELETE SET NULL,
        "petId" TEXT NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
        "ownerId" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        "checkInDate" TIMESTAMP WITH TIME ZONE NOT NULL,
        "checkOutDate" TIMESTAMP WITH TIME ZONE NOT NULL,
        duration INTEGER NOT NULL,
        "pickupOption" VARCHAR(50) DEFAULT 'No Pickup',
        "pickupAddress" TEXT DEFAULT '',
        "pickupStatus" VARCHAR(50) DEFAULT 'Requested',
        "specialInstructions" TEXT DEFAULT '',
        "totalAmount" DOUBLE PRECISION DEFAULT 0,
        "pickupFee" DOUBLE PRECISION DEFAULT 0,
        status VARCHAR(50) DEFAULT 'Pending',
        "rejectionReason" TEXT DEFAULT '',
        "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS shelter_messages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "bookingId" UUID NOT NULL REFERENCES shelter_bookings(id) ON DELETE CASCADE,
        "senderId" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        "receiverId" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        message TEXT NOT NULL,
        "isRead" BOOLEAN DEFAULT FALSE,
        "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS shelter_reviews (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "shelterId" UUID NOT NULL REFERENCES shelter_profiles(id) ON DELETE CASCADE,
        "bookingId" UUID NOT NULL UNIQUE REFERENCES shelter_bookings(id) ON DELETE CASCADE,
        "userId" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        rating INTEGER NOT NULL,
        comment TEXT DEFAULT '',
        response TEXT DEFAULT '',
        "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS shelter_wishlist (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "userId" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        "shelterId" UUID NOT NULL REFERENCES shelter_profiles(id) ON DELETE CASCADE,
        "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        UNIQUE("userId", "shelterId")
      );
    `);

    await pool.query(`
      ALTER TABLE shelter_bookings
        ADD COLUMN IF NOT EXISTS "pickupDriverName" VARCHAR(150) DEFAULT '',
        ADD COLUMN IF NOT EXISTS "pickupDriverPhone" VARCHAR(50) DEFAULT '',
        ADD COLUMN IF NOT EXISTS "pickupVehicle" VARCHAR(120) DEFAULT '',
        ADD COLUMN IF NOT EXISTS "pickupLocationNote" TEXT DEFAULT '',
        ADD COLUMN IF NOT EXISTS "pickupEta" VARCHAR(80) DEFAULT '',
        ADD COLUMN IF NOT EXISTS "pickupUpdatedAt" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS "currentLocation" VARCHAR(150) DEFAULT '',
        ADD COLUMN IF NOT EXISTS "currentMood" VARCHAR(80) DEFAULT '',
        ADD COLUMN IF NOT EXISTS "lastFedAt" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS "lastMealNote" TEXT DEFAULT '',
        ADD COLUMN IF NOT EXISTS "paymentMethod" VARCHAR(40) DEFAULT 'Cash at Shelter',
        ADD COLUMN IF NOT EXISTS "paymentStatus" VARCHAR(40) DEFAULT 'Unpaid',
        ADD COLUMN IF NOT EXISTS "paymentTracker" VARCHAR(150) DEFAULT '';
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS shelter_care_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "bookingId" UUID NOT NULL REFERENCES shelter_bookings(id) ON DELETE CASCADE,
        "shelterId" UUID NOT NULL REFERENCES shelter_profiles(id) ON DELETE CASCADE,
        "petId" TEXT NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
        "authorId" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        category VARCHAR(50) NOT NULL DEFAULT 'General',
        title VARCHAR(200) NOT NULL DEFAULT '',
        details TEXT NOT NULL DEFAULT '',
        "foodItem" VARCHAR(200) DEFAULT '',
        "locationNote" VARCHAR(200) DEFAULT '',
        mood VARCHAR(80) DEFAULT '',
        photo TEXT DEFAULT '',
        "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);

    tablesChecked = true;
  } catch (err) {
    console.warn('ensureShelterTables warning:', err.message);
  }
};

// Helper to extract authenticated user ID from headers or token safely
const extractUserId = (req) => {
  let requesterId = req.headers['x-requester-id'] || req.headers['x-user-id'] || req.user?.id || req.user?._id;
  if (!requesterId && req.headers['authorization']) {
    try {
      const authHeader = req.headers['authorization'];
      if (authHeader.startsWith('Bearer ')) {
        const token = authHeader.split(' ')[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'petlink_super_secret_key_2026');
        if (decoded && decoded.id) requesterId = decoded.id;
      }
    } catch (err) {
      // Ignored invalid token error
    }
  }
  return requesterId;
};

// Helper to check user role from DB
const checkRole = async (userId, allowedRoles = ['shelter_provider', 'admin']) => {
  if (!userId) return false;
  try {
    const res = await pool.query('SELECT role FROM users WHERE id = $1', [userId]);
    if (res.rows.length === 0) return false;
    const dbRole = res.rows[0].role ? res.rows[0].role.toLowerCase().trim() : '';
    return allowedRoles.some(r => r.toLowerCase() === dbRole || dbRole.includes('shelter'));
  } catch (err) {
    console.error('checkRole error:', err.message);
    return false;
  }
};


// @desc    Check unique shelter name
// @route   GET /api/shelter/check-name
// @access  Public
exports.checkNameUniqueness = async (req, res) => {
  try {
    await ensureShelterTables();
    const { name } = req.query;
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Name parameter is required' });
    }

    const { rows } = await pool.query(
      'SELECT id FROM shelter_profiles WHERE LOWER(name) = LOWER($1)',
      [name.trim()]
    );

    const available = rows.length === 0;
    return res.status(200).json({ 
      available, 
      message: available ? '✓ Shelter name available' : 'That shelter name is already in use.' 
    });
  } catch (error) {
    console.error('Error checking name uniqueness:', error);
    return res.status(500).json({ message: 'Error checking name uniqueness', error: error.message });
  }
};

// @desc    Get shelter profile of logged in user
// @route   GET /api/shelter/profile
// @access  Private
exports.getShelterProfile = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access: Missing user identification' });
    }

    const { rows } = await pool.query(
      `SELECT sp.*,
              COALESCE(ROUND(AVG(sr.rating)::numeric, 1), 0)::float AS "averageRating",
              COUNT(sr.id)::int AS "reviewCount"
       FROM shelter_profiles sp
       LEFT JOIN shelter_reviews sr ON sr."shelterId" = sp.id
       WHERE sp."userId" = $1
       GROUP BY sp.id`,
      [requesterId]
    );

    if (rows.length === 0) {
      return res.status(200).json(null);
    }
    const profileRow = rows[0];
    return res.status(200).json({
      ...profileRow,
      rating: profileRow.reviewCount > 0 ? Number(profileRow.averageRating) : 0
    });
  } catch (error) {
    console.error('Error retrieving shelter profile:', error);
    return res.status(500).json({ message: 'Error retrieving shelter profile', error: error.message });
  }
};

// @desc    Create or update shelter profile
// @route   POST /api/shelter/profile
// @access  Private (Shelter Provider)
exports.upsertShelterProfile = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access: Missing user identification' });
    }

    const isAuthorized = await checkRole(requesterId);
    if (!isAuthorized) {
      return res.status(403).json({ message: 'Forbidden: Shelter Provider access only' });
    }

    const body = req.body || {};
    const shelterName = body.name ? body.name.trim() : '';
    if (!shelterName) {
      return res.status(400).json({ message: 'Shelter name is required' });
    }

    const uploadedLogo = await ensureCloudinaryUrl(body.logo || '', 'petlink/shelters');

    // Check collision with another user's shelter profile
    const collisionCheck = await pool.query(
      'SELECT id, "userId" FROM shelter_profiles WHERE LOWER(name) = LOWER($1)',
      [shelterName]
    );
    if (collisionCheck.rows.length > 0 && collisionCheck.rows[0].userId !== requesterId) {
      return res.status(409).json({ message: 'That shelter name is already in use.' });
    }

    const existingRes = await pool.query(
      'SELECT id FROM shelter_profiles WHERE "userId" = $1',
      [requesterId]
    );

    const now = new Date().toISOString();
    let resultRow;
    let statusCode = 200;

    if (existingRes.rows.length > 0) {
      // Update existing profile
      const updateRes = await pool.query(
        `UPDATE shelter_profiles SET
          name = $1,
          logo = $2,
          description = $3,
          phone = $4,
          email = $5,
          address = $6,
          country = $7,
          province = $8,
          city = $9,
          area = $10,
          "postalCode" = $11,
          latitude = $12,
          longitude = $13,
          "shelterTypes" = $14,
          "acceptedSpecies" = $15,
          "acceptedBreeds" = $16,
          capacity = $17,
          facilities = $18,
          "providesPickup" = $19,
          "pickupServiceType" = $20,
          "pickupRadius" = $21,
          "pickupFee" = $22,
          "pickupFeeType" = $23,
          "pickupFeePerKm" = $24,
          "dailyRate" = $25,
          "weeklyRate" = $26,
          "monthlyRate" = $27,
          "dayCareRate" = $28,
          "overnightRate" = $29,
          "openingTime" = $30,
          "closingTime" = $31,
          "daysOpen" = $32,
          rules = $33,
          "updatedAt" = $34
        WHERE "userId" = $35
        RETURNING *`,
        [
          shelterName,
          uploadedLogo,
          body.description || '',
          body.phone || '',
          body.email || '',
          body.address || '',
          body.country || 'Pakistan',
          body.province || '',
          body.city || '',
          body.area || '',
          body.postalCode || '',
          body.latitude || null,
          body.longitude || null,
          body.shelterTypes || [],
          body.acceptedSpecies || [],
          body.acceptedBreeds || [],
          body.capacity || 10,
          body.facilities || [],
          Boolean(body.providesPickup),
          body.pickupServiceType || 'None',
          body.pickupRadius || 0,
          body.pickupFee || 0,
          body.pickupFeeType || 'Free',
          body.pickupFeePerKm || 0,
          body.dailyRate || 0,
          body.weeklyRate || 0,
          body.monthlyRate || 0,
          body.dayCareRate || 0,
          body.overnightRate || 0,
          body.openingTime || '',
          body.closingTime || '',
          body.daysOpen || [],
          body.rules || [],
          now,
          requesterId
        ]
      );
      resultRow = updateRes.rows[0];
      statusCode = 200;
    } else {
      // Create new profile
      statusCode = 201;
      const insertRes = await pool.query(
        `INSERT INTO shelter_profiles (
          "userId", name, logo, description, phone, email, address, country, province, city, area,
          "postalCode", latitude, longitude, "shelterTypes", "acceptedSpecies", "acceptedBreeds",
          capacity, facilities, "providesPickup", "pickupServiceType", "pickupRadius", "pickupFee",
          "pickupFeeType", "pickupFeePerKm", "dailyRate", "weeklyRate", "monthlyRate", "dayCareRate",
          "overnightRate", "openingTime", "closingTime", "daysOpen", rules, status, "createdAt", "updatedAt"
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
          $12, $13, $14, $15, $16, $17, $18, $19, $20, $21,
          $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32, $33, $34, $35, $36, $37
        ) RETURNING *`,
        [
          requesterId,
          shelterName,
          uploadedLogo,
          body.description || '',
          body.phone || '',
          body.email || '',
          body.address || '',
          body.country || 'Pakistan',
          body.province || '',
          body.city || '',
          body.area || '',
          body.postalCode || '',
          body.latitude || null,
          body.longitude || null,
          body.shelterTypes || [],
          body.acceptedSpecies || [],
          body.acceptedBreeds || [],
          body.capacity || 10,
          body.facilities || [],
          Boolean(body.providesPickup),
          body.pickupServiceType || 'None',
          body.pickupRadius || 0,
          body.pickupFee || 0,
          body.pickupFeeType || 'Free',
          body.pickupFeePerKm || 0,
          body.dailyRate || 0,
          body.weeklyRate || 0,
          body.monthlyRate || 0,
          body.dayCareRate || 0,
          body.overnightRate || 0,
          body.openingTime || '',
          body.closingTime || '',
          body.daysOpen || [],
          body.rules || [],
          body.status || 'Active',
          now,
          now
        ]
      );
      resultRow = insertRes.rows[0];
    }

    return res.status(statusCode).json(resultRow);
  } catch (error) {
    console.error('Error saving shelter profile:', error);
    return res.status(500).json({ message: 'Error saving shelter profile', error: error.message });
  }
};

// @desc    Get provider shelter services
// @route   GET /api/shelter/services
// @access  Private (Shelter Provider)
exports.getShelterServices = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access' });
    }

    const { rows: profiles } = await pool.query(
      'SELECT id FROM shelter_profiles WHERE "userId" = $1',
      [requesterId]
    );

    if (profiles.length === 0) {
      return res.status(404).json({ message: 'No shelter profile found for user' });
    }

    const { rows: services } = await pool.query(
      'SELECT * FROM shelter_services WHERE "shelterId" = $1 ORDER BY "createdAt" DESC',
      [profiles[0].id]
    );

    return res.status(200).json(services);
  } catch (error) {
    console.error('Error retrieving shelter services:', error);
    return res.status(500).json({ message: 'Error retrieving shelter services', error: error.message });
  }
};

// @desc    Create shelter service
// @route   POST /api/shelter/services
// @access  Private (Shelter Provider)
exports.createShelterService = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access' });
    }

    const { rows: profiles } = await pool.query(
      'SELECT id FROM shelter_profiles WHERE "userId" = $1',
      [requesterId]
    );

    if (profiles.length === 0) {
      return res.status(400).json({ message: 'Create a shelter profile first' });
    }

    const body = req.body || {};
    const now = new Date().toISOString();
    const uploadedServiceImages = await ensureCloudinaryUrlArray(body.images || [], 'petlink/shelters');

    const { rows } = await pool.query(
      `INSERT INTO shelter_services (
        "shelterId", name, description, images, "acceptedPetTypes", "maxCapacity",
        "dailyRate", facilities, address, city, province, availability, status, "createdAt", "updatedAt"
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
      RETURNING *`,
      [
        profiles[0].id,
        body.name || 'Standard Service',
        body.description || '',
        uploadedServiceImages,
        body.acceptedPetTypes || [],
        body.maxCapacity || 0,
        body.dailyRate || 0,
        body.facilities || [],
        body.address || '',
        body.city || '',
        body.province || '',
        body.availability || 'Available',
        body.status || 'Active',
        now,
        now
      ]
    );

    return res.status(201).json(rows[0]);
  } catch (error) {
    console.error('Error creating shelter service:', error);
    return res.status(500).json({ message: 'Error creating shelter service', error: error.message });
  }
};

// @desc    Update shelter service
// @route   PUT /api/shelter/services/:id
// @access  Private (Shelter Provider)
exports.updateShelterService = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access' });
    }

    const { rows: profiles } = await pool.query(
      'SELECT id FROM shelter_profiles WHERE "userId" = $1',
      [requesterId]
    );

    if (profiles.length === 0) {
      return res.status(404).json({ message: 'Shelter profile not found' });
    }

    const { id } = req.params;
    const body = req.body || {};
    const now = new Date().toISOString();

    const { rows } = await pool.query(
      `UPDATE shelter_services SET
        name = COALESCE($1, name),
        description = COALESCE($2, description),
        "dailyRate" = COALESCE($3, "dailyRate"),
        "maxCapacity" = COALESCE($4, "maxCapacity"),
        availability = COALESCE($5, availability),
        "updatedAt" = $6
      WHERE id = $7 AND "shelterId" = $8
      RETURNING *`,
      [
        body.name,
        body.description,
        body.dailyRate,
        body.maxCapacity,
        body.availability,
        now,
        id,
        profiles[0].id
      ]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Service not found or unauthorized' });
    }

    return res.status(200).json(rows[0]);
  } catch (error) {
    console.error('Error updating shelter service:', error);
    return res.status(500).json({ message: 'Error updating shelter service', error: error.message });
  }
};

// @desc    Delete/Deactivate shelter service
// @route   DELETE /api/shelter/services/:id
// @access  Private (Shelter Provider)
exports.deleteShelterService = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access' });
    }

    const { rows: profiles } = await pool.query(
      'SELECT id FROM shelter_profiles WHERE "userId" = $1',
      [requesterId]
    );

    if (profiles.length === 0) {
      return res.status(404).json({ message: 'Shelter profile not found' });
    }

    const { id } = req.params;
    const now = new Date().toISOString();

    const { rows } = await pool.query(
      `UPDATE shelter_services SET status = 'Inactive', "updatedAt" = $1
       WHERE id = $2 AND "shelterId" = $3 RETURNING *`,
      [now, id, profiles[0].id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Service not found' });
    }

    return res.status(200).json(rows[0]);
  } catch (error) {
    console.error('Error deactivating shelter service:', error);
    return res.status(500).json({ message: 'Error deactivating shelter service', error: error.message });
  }
};

// @desc    Get shelter bookings
// @route   GET /api/shelter/bookings
// @access  Private (Shelter Provider)
exports.getShelterBookings = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access' });
    }

    const { rows: profiles } = await pool.query(
      'SELECT id FROM shelter_profiles WHERE "userId" = $1',
      [requesterId]
    );

    if (profiles.length === 0) {
      return res.status(404).json({ message: 'Shelter profile not found' });
    }

    const { rows: bookings } = await pool.query(
      `SELECT b.*,
              u.name AS "ownerName", u.email AS "ownerEmail", u.phone AS "ownerPhone",
              p.name AS "petName", p.breed AS "petBreed", p.species AS "petSpecies", p.image AS "petImage", p."activeStatus" AS "petActiveStatus",
              s.name AS "serviceName"
       FROM shelter_bookings b
       LEFT JOIN users u ON b."ownerId" = u.id
       LEFT JOIN pets p ON b."petId" = p.id
       LEFT JOIN shelter_services s ON b."serviceId" = s.id
       WHERE b."shelterId" = $1
       ORDER BY b."createdAt" DESC`,
      [profiles[0].id]
    );

    const bookingIds = bookings.map(b => b.id);
    const logsByBooking = new Map();
    if (bookingIds.length > 0) {
      const { rows: careLogs } = await pool.query(
        `SELECT id, "bookingId", category, title, details, "foodItem", "locationNote", mood, photo, "createdAt"
         FROM shelter_care_logs
         WHERE "bookingId" = ANY($1::uuid[])
         ORDER BY "createdAt" DESC`,
        [bookingIds]
      );
      careLogs.forEach(log => {
        const key = String(log.bookingId);
        if (!logsByBooking.has(key)) logsByBooking.set(key, []);
        if (logsByBooking.get(key).length < 20) {
          logsByBooking.get(key).push(log);
        }
      });
    }

    const enriched = bookings.map(b => ({
      ...b,
      pet: {
        id: b.petId,
        name: b.petName || 'Pet',
        breed: b.petBreed || 'Unknown breed',
        species: b.petSpecies || 'Pet',
        image: b.petImage || '',
        activeStatus: b.petActiveStatus || 'IN_SHELTER'
      },
      owner: {
        id: b.ownerId,
        name: b.ownerName || 'Owner',
        email: b.ownerEmail || '',
        phone: b.ownerPhone || 'N/A'
      },
      service: {
        id: b.serviceId,
        name: b.serviceName || 'Boarding'
      },
      careLogs: logsByBooking.get(String(b.id)) || []
    }));

    return res.status(200).json(enriched);
  } catch (error) {
    console.error('Error retrieving bookings:', error);
    return res.status(500).json({ message: 'Error retrieving bookings', error: error.message });
  }
};

// @desc    Update booking status
// @route   PUT /api/shelter/bookings/:id/status
// @access  Private (Shelter Provider)
exports.updateBookingStatus = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access' });
    }

    const { rows: profiles } = await pool.query(
      'SELECT id FROM shelter_profiles WHERE "userId" = $1',
      [requesterId]
    );

    if (profiles.length === 0) {
      return res.status(404).json({ message: 'Shelter profile not found' });
    }

    const { id } = req.params;
    const { status, rejectionReason } = req.body || {};
    const nextStatus = status || 'Pending';
    const now = new Date().toISOString();

    const { rows: updated } = await pool.query(
      `UPDATE shelter_bookings SET
        status = $1,
        "rejectionReason" = $2,
        "updatedAt" = $3
       WHERE id = $4 AND "shelterId" = $5
       RETURNING *`,
      [
        nextStatus,
        nextStatus === 'Rejected' ? rejectionReason || '' : '',
        now,
        id,
        profiles[0].id
      ]
    );

    if (updated.length === 0) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    // Keep pet activeStatus synchronized with shelter stay lifecycle
    const bookingPetId = updated[0].petId;
    if (bookingPetId) {
      try {
        if (['Completed', 'Rejected', 'Cancelled'].includes(nextStatus)) {
          const { rows: otherActive } = await pool.query(
            `SELECT id FROM shelter_bookings
             WHERE "petId" = $1 AND id <> $2
               AND status IN ('Pending', 'Accepted', 'Active', 'Approved', 'Confirmed', 'Checked In')
             LIMIT 1`,
            [bookingPetId, updated[0].id]
          );
          if (otherActive.length === 0) {
            await pool.query(
              `UPDATE pets SET "activeStatus" = 'ACTIVE', "updatedAt" = $1
               WHERE id = $2 AND "activeStatus" = 'IN_SHELTER'`,
              [now, bookingPetId]
            );
          }
        } else if (['Pending', 'Accepted', 'Active', 'Approved', 'Confirmed', 'Checked In'].includes(nextStatus)) {
          await pool.query(
            `UPDATE pets SET "activeStatus" = 'IN_SHELTER', "updatedAt" = $1 WHERE id = $2`,
            [now, bookingPetId]
          );
        }
      } catch (petSyncErr) {
        console.error('Error syncing pet shelter status:', petSyncErr.message);
      }
    }

    // Trigger notification to pet owner
    try {
      const { rows: shelterRow } = await pool.query('SELECT name FROM shelter_profiles WHERE id = $1', [profiles[0].id]);
      const shelterName = shelterRow[0]?.name || 'Shelter';
      await createNotificationInternal(
        updated[0].ownerId,
        `Booking ${nextStatus}`,
        `Your boarding request at ${shelterName} was ${nextStatus.toLowerCase()}${nextStatus === 'Rejected' && rejectionReason ? `: ${rejectionReason}` : '.'}`,
        'ShelterBooking'
      );
    } catch (notifErr) {
      console.error('Error triggering booking status notification:', notifErr.message);
    }

    // Calculate occupied spaces
    const activeRes = await pool.query(
      `SELECT count(*) FROM shelter_bookings WHERE "shelterId" = $1 AND status IN ('Accepted', 'Active', 'Approved', 'Confirmed', 'Checked In')`,
      [profiles[0].id]
    );
    const occupiedCount = parseInt(activeRes.rows[0].count, 10) || 0;

    await pool.query(
      'UPDATE shelter_profiles SET "occupiedSpaces" = $1 WHERE id = $2',
      [occupiedCount, profiles[0].id]
    );

    return res.status(200).json(updated[0]);
  } catch (error) {
    console.error('Error updating booking status:', error);
    return res.status(500).json({ message: 'Error updating booking status', error: error.message });
  }
};

// @desc    Get public shelters for user discovery
// @route   GET /api/shelter/public/list
// @access  Public
exports.getPublicShelters = async (req, res) => {
  try {
    await ensureShelterTables();
    const { city, pickup } = req.query;

    let queryText = `
      SELECT sp.id, sp."userId", sp.name, sp.logo, sp.description, sp.phone, sp.address,
             sp.city, sp.province, sp."shelterTypes", sp."acceptedSpecies",
             sp.capacity, sp."occupiedSpaces", sp."providesPickup", sp."pickupFee",
             sp."pickupFeeType", sp."dailyRate", sp.status, sp."createdAt",
             COALESCE(ROUND(AVG(sr.rating)::numeric, 1), 0)::float AS "averageRating",
             COUNT(sr.id)::int AS "reviewCount"
      FROM shelter_profiles sp
      LEFT JOIN shelter_reviews sr ON sr."shelterId" = sp.id
      WHERE sp.status IN ('Active', 'Published')
    `;
    const params = [];

    if (city) {
      params.push(`%${city}%`);
      queryText += ` AND sp.city ILIKE $${params.length}`;
    }

    if (pickup === 'true') {
      queryText += ` AND sp."providesPickup" = TRUE`;
    }

    queryText += ' GROUP BY sp.id ORDER BY "averageRating" DESC, sp."createdAt" DESC';

    const { rows } = await pool.query(queryText, params);
    const enriched = rows.map(row => ({
      ...row,
      rating: row.reviewCount > 0 ? Number(row.averageRating) : 0,
      averageRating: row.reviewCount > 0 ? Number(row.averageRating) : 0,
      reviewCount: Number(row.reviewCount) || 0
    }));
    return res.status(200).json(enriched);
  } catch (error) {
    console.error('Error discovering shelters:', error);
    return res.status(500).json({ message: 'Error discovering shelters', error: error.message });
  }
};

// @desc    Get public shelter details by ID
// @route   GET /api/shelter/public/:id
// @access  Public
exports.getPublicShelterDetails = async (req, res) => {
  try {
    await ensureShelterTables();
    const { id } = req.params;

    const { rows: shelters } = await pool.query(
      'SELECT * FROM shelter_profiles WHERE id = $1',
      [id]
    );

    if (shelters.length === 0) {
      return res.status(404).json({ message: 'Shelter not found' });
    }

    const { rows: services } = await pool.query(
      'SELECT * FROM shelter_services WHERE "shelterId" = $1 AND status = \'Active\'',
      [id]
    );

    const { rows: rawReviews } = await pool.query(
      `SELECT r.*, u.name AS "userName", u."profilePic" AS "userProfilePic"
       FROM shelter_reviews r
       LEFT JOIN users u ON r."userId" = u.id
       WHERE r."shelterId" = $1 ORDER BY r."createdAt" DESC`,
      [id]
    );

    const reviews = (rawReviews || []).map(r => ({
      ...r,
      user: {
        name: r.userName || 'Pet Owner',
        profilePic: r.userProfilePic || ''
      }
    }));

    const reviewCount = reviews.length;
    const averageRating = reviewCount > 0
      ? Number((reviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / reviewCount).toFixed(1))
      : 0;

    return res.status(200).json({
      ...shelters[0],
      rating: averageRating,
      averageRating,
      reviewCount,
      services: services || [],
      reviews
    });
  } catch (error) {
    console.error('Error retrieving shelter details:', error);
    return res.status(500).json({ message: 'Error retrieving shelter details', error: error.message });
  }
};

// @desc    Create booking request (by pet owner)
// @route   POST /api/shelter/public/bookings
// @access  Private
exports.createBookingRequest = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access' });
    }

    const body = req.body || {};
    if (!body.shelterId || !body.petId) {
      return res.status(400).json({ message: 'Shelter and pet selection are required.' });
    }

    const checkIn = new Date(body.checkInDate);
    const checkOut = new Date(body.checkOutDate);

    if (isNaN(checkIn.getTime()) || isNaN(checkOut.getTime())) {
      return res.status(400).json({ message: 'Please provide valid check-in and check-out dates.' });
    }

    if (checkOut <= checkIn) {
      return res.status(400).json({ message: 'Check-out date must be after check-in date.' });
    }

    // Verify pet exists, belongs to requester, and is not already in a shelter
    const { rows: petRows } = await pool.query(
      'SELECT id, name, "ownerId", "activeStatus" FROM pets WHERE id = $1',
      [body.petId]
    );

    if (petRows.length === 0) {
      return res.status(404).json({ message: 'Selected pet profile was not found.' });
    }

    const selectedPet = petRows[0];
    if (String(selectedPet.ownerId) !== String(requesterId)) {
      return res.status(403).json({ message: 'You can only book a shelter for your own pet.' });
    }

    if ((selectedPet.activeStatus || '').toUpperCase() === 'IN_SHELTER') {
      return res.status(400).json({
        message: `${selectedPet.name} is already in a shelter. One pet can only be booked into one shelter at a time.`
      });
    }

    // Enforce single active shelter booking per pet at a time
    const { rows: existingActiveBookings } = await pool.query(
      `SELECT b.id, b.status, s.name AS "shelterName"
       FROM shelter_bookings b
       LEFT JOIN shelter_profiles s ON b."shelterId" = s.id
       WHERE b."petId" = $1
         AND b.status IN ('Pending', 'Accepted', 'Active', 'Approved', 'Confirmed', 'Checked In')
       LIMIT 1`,
      [body.petId]
    );

    if (existingActiveBookings.length > 0) {
      const existing = existingActiveBookings[0];
      return res.status(400).json({
        message: `${selectedPet.name} already has an active shelter booking${existing.shelterName ? ` at ${existing.shelterName}` : ''}. One pet can only stay in one shelter at a time.`
      });
    }

    // Verify shelter exists and has space
    const { rows: shelterRows } = await pool.query(
      'SELECT id, "userId", name, capacity, "occupiedSpaces" FROM shelter_profiles WHERE id = $1',
      [body.shelterId]
    );

    if (shelterRows.length === 0) {
      return res.status(404).json({ message: 'Shelter not found.' });
    }

    const shelterInfo = shelterRows[0];
    if ((shelterInfo.occupiedSpaces || 0) >= (shelterInfo.capacity || 10)) {
      return res.status(400).json({ message: 'This shelter currently has no available spaces.' });
    }

    const calculatedDuration = Math.max(
      1,
      Math.ceil((checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24))
    );

    const now = new Date().toISOString();
    const paymentMethod = body.paymentMethod === 'Safepay' ? 'Safepay' : 'Cash at Shelter';
    const { rows } = await pool.query(
      `INSERT INTO shelter_bookings (
        "shelterId", "serviceId", "petId", "ownerId", "checkInDate", "checkOutDate",
        duration, "pickupOption", "pickupAddress", "specialInstructions", "totalAmount",
        "pickupFee", "paymentMethod", "paymentStatus", status, "createdAt", "updatedAt"
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
      RETURNING *`,
      [
        body.shelterId,
        body.serviceId || null,
        body.petId,
        requesterId,
        checkIn.toISOString(),
        checkOut.toISOString(),
        body.duration || calculatedDuration,
        body.pickupOption || 'No Pickup',
        body.pickupAddress || '',
        body.specialInstructions || '',
        body.totalAmount || 0,
        body.pickupFee || 0,
        paymentMethod,
        'Unpaid',
        'Pending',
        now,
        now
      ]
    );

    const newBooking = rows[0];

    // Mark pet as IN_SHELTER immediately so it cannot be used as ACTIVE or double-booked
    await pool.query(
      `UPDATE pets SET "activeStatus" = 'IN_SHELTER', "updatedAt" = $1 WHERE id = $2`,
      [now, body.petId]
    );

    // Trigger notification to shelter provider
    try {
      await createNotificationInternal(
        shelterInfo.userId,
        'New Boarding Request',
        `You received a new shelter boarding request for ${selectedPet.name} at ${shelterInfo.name}.`,
        'ShelterBooking'
      );
    } catch (notifErr) {
      console.error('Error sending provider notification:', notifErr.message);
    }

    return res.status(201).json({ ...newBooking, petStatus: 'IN_SHELTER' });
  } catch (error) {
    console.error('Error submitting booking request:', error);
    return res.status(500).json({ message: 'Error submitting booking request', error: error.message });
  }
};

// @desc    Get user's personal bookings
// @route   GET /api/shelter/user/bookings
// @access  Private
exports.getUserBookings = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access' });
    }

    const { rows } = await pool.query(
      `SELECT b.*,
              s.name AS "shelterName", s.logo AS "shelterLogo", s.address AS "shelterAddress",
              s.city AS "shelterCity", s.phone AS "shelterPhone", s."userId" AS "shelterOwnerId",
              p.name AS "petName", p.species AS "petSpecies", p.breed AS "petBreed",
              p.image AS "petImage", p.age AS "petAge", p."activeStatus" AS "petActiveStatus",
              serv.name AS "serviceName",
              rev.id AS "reviewId", rev.rating AS "reviewRating", rev.comment AS "reviewComment",
              rev.response AS "reviewResponse", rev."createdAt" AS "reviewCreatedAt"
       FROM shelter_bookings b
       LEFT JOIN shelter_profiles s ON b."shelterId" = s.id
       LEFT JOIN pets p ON b."petId" = p.id
       LEFT JOIN shelter_services serv ON b."serviceId" = serv.id
       LEFT JOIN shelter_reviews rev ON rev."bookingId" = b.id
       WHERE b."ownerId" = $1
       ORDER BY b."createdAt" DESC`,
      [requesterId]
    );

    const bookingIds = rows.map(b => b.id);
    const logsByBooking = new Map();
    if (bookingIds.length > 0) {
      const { rows: careLogs } = await pool.query(
        `SELECT id, "bookingId", category, title, details, "foodItem", "locationNote", mood, photo, "createdAt"
         FROM shelter_care_logs
         WHERE "bookingId" = ANY($1::uuid[])
         ORDER BY "createdAt" DESC`,
        [bookingIds]
      );
      careLogs.forEach(log => {
        const key = String(log.bookingId);
        if (!logsByBooking.has(key)) logsByBooking.set(key, []);
        if (logsByBooking.get(key).length < 20) {
          logsByBooking.get(key).push(log);
        }
      });
    }

    const enriched = rows.map(b => ({
      ...b,
      hasReviewed: Boolean(b.reviewId),
      userReview: b.reviewId
        ? {
            id: b.reviewId,
            rating: Number(b.reviewRating) || 0,
            comment: b.reviewComment || '',
            response: b.reviewResponse || '',
            createdAt: b.reviewCreatedAt
          }
        : null,
      careLogs: logsByBooking.get(String(b.id)) || []
    }));

    return res.status(200).json(enriched);
  } catch (error) {
    console.error('Error retrieving user bookings:', error);
    return res.status(500).json({ message: 'Error retrieving user bookings', error: error.message });
  }
};

// @desc    Get reviews for a shelter
// @route   GET /api/shelter/reviews
// @access  Public
exports.getShelterReviews = async (req, res) => {
  try {
    await ensureShelterTables();
    const { shelterId } = req.query;
    if (!shelterId) {
      return res.status(400).json({ message: 'Missing shelterId query parameter' });
    }

    const { rows } = await pool.query(
      `SELECT r.*, u.name AS "userName", u."profilePic" AS "userProfilePic"
       FROM shelter_reviews r
       LEFT JOIN users u ON r."userId" = u.id
       WHERE r."shelterId" = $1
       ORDER BY r."createdAt" DESC`,
      [shelterId]
    );

    const enriched = rows.map(r => ({
      ...r,
      user: {
        name: r.userName || 'Pet Owner',
        profilePic: r.userProfilePic || ''
      }
    }));

    return res.status(200).json(enriched);
  } catch (error) {
    console.error('Error retrieving shelter reviews:', error);
    return res.status(500).json({ message: 'Error retrieving shelter reviews', error: error.message });
  }
};

// @desc    Create a review for completed booking
// @route   POST /api/shelter/reviews
// @access  Private
exports.createReview = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access' });
    }

    const { bookingId, rating, comment } = req.body || {};
    const parsedRating = parseInt(rating, 10);
    if (!bookingId || isNaN(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      return res.status(400).json({ message: 'Booking ID and a rating between 1 and 5 stars are required.' });
    }

    const { rows: bookings } = await pool.query(
      `SELECT b.id, b."shelterId", b.status, s."userId" AS "shelterOwnerId", s.name AS "shelterName", p.name AS "petName"
       FROM shelter_bookings b
       LEFT JOIN shelter_profiles s ON b."shelterId" = s.id
       LEFT JOIN pets p ON b."petId" = p.id
       WHERE b.id = $1 AND b."ownerId" = $2`,
      [bookingId, requesterId]
    );

    if (bookings.length === 0) {
      return res.status(404).json({ message: 'Booking not found or not owned by requester.' });
    }

    const booking = bookings[0];
    if ((booking.status || '').toLowerCase() !== 'completed') {
      return res.status(400).json({ message: 'You can review a shelter only after the pet stay is marked Completed.' });
    }

    const { rows: existingReviews } = await pool.query(
      'SELECT id FROM shelter_reviews WHERE "bookingId" = $1 LIMIT 1',
      [bookingId]
    );
    if (existingReviews.length > 0) {
      return res.status(400).json({ message: 'You have already reviewed this completed stay.' });
    }

    const now = new Date().toISOString();
    const { rows } = await pool.query(
      `INSERT INTO shelter_reviews ("shelterId", "bookingId", "userId", rating, comment, "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [booking.shelterId, bookingId, requesterId, parsedRating, (comment || '').trim(), now, now]
    );

    // Compute updated dynamic average rating for shelter
    const { rows: aggRows } = await pool.query(
      `SELECT COALESCE(ROUND(AVG(rating)::numeric, 1), 0)::float AS "averageRating",
              COUNT(id)::int AS "reviewCount"
       FROM shelter_reviews
       WHERE "shelterId" = $1`,
      [booking.shelterId]
    );

    // Notify shelter provider of new review
    try {
      if (booking.shelterOwnerId) {
        await createNotificationInternal(
          booking.shelterOwnerId,
          `New ${parsedRating}-Star Review`,
          `A pet owner reviewed ${booking.shelterName || 'your shelter'} (${parsedRating}/5 stars) after ${booking.petName || 'a pet'}'s stay.`,
          'ShelterReview'
        );
      }
    } catch (notifErr) {
      console.error('Error notifying shelter of review:', notifErr.message);
    }

    return res.status(201).json({
      ...rows[0],
      shelterAverageRating: Number(aggRows[0]?.averageRating) || parsedRating,
      shelterReviewCount: Number(aggRows[0]?.reviewCount) || 1
    });
  } catch (error) {
    console.error('Error creating review:', error);
    return res.status(500).json({ message: 'Error creating review', error: error.message });
  }
};

// @desc    Respond to review
// @route   POST /api/shelter/reviews/:id/response
// @access  Private (Shelter Provider)
exports.respondToReview = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access' });
    }

    const { id } = req.params;
    const { response } = req.body || {};

    const { rows: profiles } = await pool.query(
      'SELECT id FROM shelter_profiles WHERE "userId" = $1',
      [requesterId]
    );

    if (profiles.length === 0) {
      return res.status(404).json({ message: 'Shelter profile not found' });
    }

    const now = new Date().toISOString();
    const { rows } = await pool.query(
      `UPDATE shelter_reviews SET response = $1, "updatedAt" = $2
       WHERE id = $3 AND "shelterId" = $4
       RETURNING *`,
      [response || '', now, id, profiles[0].id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Review not found' });
    }

    return res.status(200).json(rows[0]);
  } catch (error) {
    console.error('Error responding to review:', error);
    return res.status(500).json({ message: 'Error responding to review', error: error.message });
  }
};

// @desc    Get shelter messages (supports ?since=<ISO> delta polling & bounded limit)
// @route   GET /api/shelter/messages/:bookingId
// @access  Private
exports.getMessages = async (req, res) => {
  try {
    await ensureShelterTables();
    const { bookingId } = req.params;
    const since = req.query.since ? new Date(req.query.since) : null;
    const reqLimit = Math.min(100, Math.max(10, parseInt(req.query.limit, 10) || 50));

    if (since && !isNaN(since.getTime())) {
      const { rows } = await pool.query(
        `SELECT id, "bookingId", "senderId", "receiverId", message, "isRead", "createdAt"
         FROM shelter_messages
         WHERE "bookingId" = $1 AND "createdAt" > $2
         ORDER BY "createdAt" ASC
         LIMIT $3`,
        [bookingId, since.toISOString(), reqLimit]
      );
      return res.status(200).json(rows);
    }

    const { rows } = await pool.query(
      `SELECT id, "bookingId", "senderId", "receiverId", message, "isRead", "createdAt"
       FROM (
         SELECT id, "bookingId", "senderId", "receiverId", message, "isRead", "createdAt"
         FROM shelter_messages
         WHERE "bookingId" = $1
         ORDER BY "createdAt" DESC
         LIMIT $2
       ) recent
       ORDER BY "createdAt" ASC`,
      [bookingId, reqLimit]
    );

    return res.status(200).json(rows);
  } catch (error) {
    console.error('Error retrieving messages:', error);
    return res.status(500).json({ message: 'Error retrieving messages', error: error.message });
  }
};

// @desc    Send message
// @route   POST /api/shelter/messages
// @access  Private
exports.sendMessage = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access' });
    }

    const { bookingId, receiverId, message } = req.body || {};
    if (!bookingId || !receiverId || !message) {
      return res.status(400).json({ message: 'bookingId, receiverId, and message are required' });
    }

    const now = new Date().toISOString();
    const { rows } = await pool.query(
      `INSERT INTO shelter_messages ("bookingId", "senderId", "receiverId", message, "isRead", "createdAt")
       VALUES ($1, $2, $3, $4, FALSE, $5)
       RETURNING *`,
      [bookingId, requesterId, receiverId, message, now]
    );

    const newMessage = rows[0];

    // Trigger notification to message receiver
    try {
      await createNotificationInternal(
        receiverId,
        'New Shelter Message',
        `You received a new message regarding shelter boarding stay.`,
        'Message'
      );
    } catch (notifErr) {
      console.error('Error triggering message notification:', notifErr.message);
    }

    return res.status(201).json(newMessage);
  } catch (error) {
    console.error('Error sending message:', error);
    return res.status(500).json({ message: 'Error sending message', error: error.message });
  }
};

// @desc    Shelter Wishlist toggle
// @route   POST /api/shelter/wishlist
// @access  Private
exports.toggleWishlist = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access' });
    }

    const { shelterId } = req.body || {};
    if (!shelterId) {
      return res.status(400).json({ message: 'shelterId is required' });
    }

    const { rows: existing } = await pool.query(
      'SELECT id FROM shelter_wishlist WHERE "userId" = $1 AND "shelterId" = $2',
      [requesterId, shelterId]
    );

    if (existing.length > 0) {
      await pool.query('DELETE FROM shelter_wishlist WHERE id = $1', [existing[0].id]);
      return res.status(200).json({ wishlisted: false });
    } else {
      await pool.query(
        'INSERT INTO shelter_wishlist ("userId", "shelterId") VALUES ($1, $2)',
        [requesterId, shelterId]
      );
      return res.status(200).json({ wishlisted: true });
    }
  } catch (error) {
    console.error('Wishlist toggle failed:', error);
    return res.status(500).json({ message: 'Wishlist toggle failed', error: error.message });
  }
};

// @desc    Get user's wishlist
// @route   GET /api/shelter/wishlist
// @access  Private
exports.getWishlist = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access' });
    }

    const { rows } = await pool.query(
      `SELECT s.* FROM shelter_wishlist w
       JOIN shelter_profiles s ON w."shelterId" = s.id
       WHERE w."userId" = $1`,
      [requesterId]
    );

    return res.status(200).json(rows);
  } catch (error) {
    console.error('Error retrieving wishlist:', error);
    return res.status(500).json({ message: 'Error retrieving wishlist', error: error.message });
  }
};

// @desc    Get care logs & live tracking for a specific shelter booking (Owner or Shelter Provider)
// @route   GET /api/shelter/bookings/:id/care-logs
// @access  Private
exports.getBookingCareLogs = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access' });
    }

    const { id } = req.params;
    const { rows: bookingRows } = await pool.query(
      `SELECT b.*, s."userId" AS "shelterOwnerId", s.name AS "shelterName"
       FROM shelter_bookings b
       LEFT JOIN shelter_profiles s ON b."shelterId" = s.id
       WHERE b.id = $1`,
      [id]
    );

    if (bookingRows.length === 0) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    const booking = bookingRows[0];
    if (String(booking.ownerId) !== String(requesterId) && String(booking.shelterOwnerId) !== String(requesterId)) {
      return res.status(403).json({ message: 'Forbidden: You cannot view logs for this booking' });
    }

    const { rows: careLogs } = await pool.query(
      `SELECT * FROM shelter_care_logs
       WHERE "bookingId" = $1
       ORDER BY "createdAt" DESC`,
      [id]
    );

    return res.status(200).json({ booking, careLogs });
  } catch (error) {
    console.error('Error fetching booking care logs:', error);
    return res.status(500).json({ message: 'Error fetching care logs', error: error.message });
  }
};

// @desc    Add a daily care / meal / activity update for a sheltered pet (Shelter Provider)
// @route   POST /api/shelter/bookings/:id/care-logs
// @access  Private (Shelter Provider)
exports.addBookingCareLog = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access' });
    }

    const { id } = req.params;
    const { rows: profiles } = await pool.query(
      'SELECT id, name FROM shelter_profiles WHERE "userId" = $1',
      [requesterId]
    );

    if (profiles.length === 0) {
      return res.status(403).json({ message: 'Shelter provider profile not found' });
    }

    const { rows: bookingRows } = await pool.query(
      `SELECT b.*, p.name AS "petName"
       FROM shelter_bookings b
       LEFT JOIN pets p ON b."petId" = p.id
       WHERE b.id = $1 AND b."shelterId" = $2`,
      [id, profiles[0].id]
    );

    if (bookingRows.length === 0) {
      return res.status(404).json({ message: 'Booking not found for this shelter' });
    }

    const booking = bookingRows[0];
    const body = req.body || {};
    const category = (body.category || 'General').trim();
    const title = (body.title || `${category} Update`).trim();
    const details = (body.details || '').trim();
    const foodItem = (body.foodItem || '').trim();
    const locationNote = (body.locationNote || '').trim();
    const mood = (body.mood || '').trim();

    if (!details && !foodItem && !locationNote) {
      return res.status(400).json({ message: 'Please provide care details, meal info, or a location note.' });
    }

    const uploadedPhoto = body.photo
      ? await ensureCloudinaryUrl(body.photo, 'petlink/shelter-care-logs')
      : '';

    const now = new Date().toISOString();
    const { rows: inserted } = await pool.query(
      `INSERT INTO shelter_care_logs (
        "bookingId", "shelterId", "petId", "authorId",
        category, title, details, "foodItem", "locationNote", mood, photo, "createdAt"
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *`,
      [
        booking.id,
        profiles[0].id,
        booking.petId,
        requesterId,
        category,
        title,
        details,
        foodItem,
        locationNote,
        mood,
        uploadedPhoto,
        now
      ]
    );

    // Update quick summary fields on shelter_bookings
    const updateClauses = ['"updatedAt" = $1'];
    const updateValues = [now];

    if (locationNote) {
      updateValues.push(locationNote);
      updateClauses.push(`"currentLocation" = $${updateValues.length}`);
    }
    if (mood) {
      updateValues.push(mood);
      updateClauses.push(`"currentMood" = $${updateValues.length}`);
    }
    if (category === 'Meal' || foodItem) {
      updateValues.push(now);
      updateClauses.push(`"lastFedAt" = $${updateValues.length}`);
      updateValues.push(foodItem || details || title);
      updateClauses.push(`"lastMealNote" = $${updateValues.length}`);
    }

    updateValues.push(booking.id);
    await pool.query(
      `UPDATE shelter_bookings SET ${updateClauses.join(', ')} WHERE id = $${updateValues.length}`,
      updateValues
    );

    // Notify pet owner
    try {
      const petLabel = booking.petName || 'your pet';
      await createNotificationInternal(
        booking.ownerId,
        `${category} Update for ${petLabel}`,
        `${profiles[0].name}: ${title}${foodItem ? ` (${foodItem})` : ''}${details ? ` — ${details}` : ''}`,
        'ShelterCareUpdate'
      );
    } catch (notifErr) {
      console.error('Error sending care update notification:', notifErr.message);
    }

    return res.status(201).json(inserted[0]);
  } catch (error) {
    console.error('Error adding shelter care log:', error);
    return res.status(500).json({ message: 'Error adding care update', error: error.message });
  }
};

// @desc    Update live pickup / road tracking & current shelter location for a booking (Shelter Provider)
// @route   PUT /api/shelter/bookings/:id/tracking
// @access  Private (Shelter Provider)
exports.updateBookingTracking = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access' });
    }

    const { id } = req.params;
    const { rows: profiles } = await pool.query(
      'SELECT id, name FROM shelter_profiles WHERE "userId" = $1',
      [requesterId]
    );

    if (profiles.length === 0) {
      return res.status(403).json({ message: 'Shelter provider profile not found' });
    }

    const { rows: existingRows } = await pool.query(
      `SELECT b.*, p.name AS "petName"
       FROM shelter_bookings b
       LEFT JOIN pets p ON b."petId" = p.id
       WHERE b.id = $1 AND b."shelterId" = $2`,
      [id, profiles[0].id]
    );

    if (existingRows.length === 0) {
      return res.status(404).json({ message: 'Booking not found for this shelter' });
    }

    const existing = existingRows[0];
    const body = req.body || {};
    const now = new Date().toISOString();

    const nextPickupStatus = body.pickupStatus !== undefined ? body.pickupStatus : existing.pickupStatus;
    const nextDriverName = body.pickupDriverName !== undefined ? body.pickupDriverName : existing.pickupDriverName;
    const nextDriverPhone = body.pickupDriverPhone !== undefined ? body.pickupDriverPhone : existing.pickupDriverPhone;
    const nextVehicle = body.pickupVehicle !== undefined ? body.pickupVehicle : existing.pickupVehicle;
    const nextLocationNote = body.pickupLocationNote !== undefined ? body.pickupLocationNote : existing.pickupLocationNote;
    const nextEta = body.pickupEta !== undefined ? body.pickupEta : existing.pickupEta;
    const nextCurrentLocation = body.currentLocation !== undefined ? body.currentLocation : existing.currentLocation;
    const nextCurrentMood = body.currentMood !== undefined ? body.currentMood : existing.currentMood;

    const { rows: updatedRows } = await pool.query(
      `UPDATE shelter_bookings SET
        "pickupStatus" = $1,
        "pickupDriverName" = $2,
        "pickupDriverPhone" = $3,
        "pickupVehicle" = $4,
        "pickupLocationNote" = $5,
        "pickupEta" = $6,
        "pickupUpdatedAt" = $7,
        "currentLocation" = $8,
        "currentMood" = $9,
        "updatedAt" = $10
       WHERE id = $11 AND "shelterId" = $12
       RETURNING *`,
      [
        nextPickupStatus || 'Requested',
        nextDriverName || '',
        nextDriverPhone || '',
        nextVehicle || '',
        nextLocationNote || '',
        nextEta || '',
        now,
        nextCurrentLocation || '',
        nextCurrentMood || '',
        now,
        id,
        profiles[0].id
      ]
    );

    // Automatically log transport / location milestone to the care timeline
    if (body.addTimelineEntry !== false) {
      const parts = [];
      if (nextDriverName) parts.push(`Driver: ${nextDriverName}${nextDriverPhone ? ` (${nextDriverPhone})` : ''}`);
      if (nextVehicle) parts.push(`Vehicle: ${nextVehicle}`);
      if (nextLocationNote) parts.push(`Road/Location: ${nextLocationNote}`);
      if (nextEta) parts.push(`ETA: ${nextEta}`);
      if (nextCurrentLocation) parts.push(`Current Spot: ${nextCurrentLocation}`);

      const logDetails = parts.length > 0
        ? parts.join(' • ')
        : `Status updated to ${nextPickupStatus || 'In Progress'}`;

      await pool.query(
        `INSERT INTO shelter_care_logs (
          "bookingId", "shelterId", "petId", "authorId",
          category, title, details, "locationNote", mood, "createdAt"
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          existing.id,
          profiles[0].id,
          existing.petId,
          requesterId,
          'Pickup / Road',
          nextPickupStatus ? `Pickup Status: ${nextPickupStatus}` : 'Location & Transit Update',
          logDetails,
          nextLocationNote || nextCurrentLocation || '',
          nextCurrentMood || '',
          now
        ]
      );
    }

    // Notify pet owner about live transit/location update
    try {
      const petLabel = existing.petName || 'your pet';
      await createNotificationInternal(
        existing.ownerId,
        `Transit Update for ${petLabel}`,
        `${profiles[0].name}: ${nextPickupStatus || 'Location Updated'}${nextLocationNote ? ` — ${nextLocationNote}` : ''}${nextEta ? ` (ETA: ${nextEta})` : ''}`,
        'ShelterTrackingUpdate'
      );
    } catch (notifErr) {
      console.error('Error sending tracking notification:', notifErr.message);
    }

    return res.status(200).json(updatedRows[0]);
  } catch (error) {
    console.error('Error updating booking tracking:', error);
    return res.status(500).json({ message: 'Error updating pickup & location tracking', error: error.message });
  }
};

// @desc    Cancel a user's own shelter booking (before check-in) & restore pet to ACTIVE
// @route   PUT /api/shelter/user/bookings/:id/cancel
// @access  Private (Pet Owner)
exports.cancelUserBooking = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access' });
    }

    const { id } = req.params;
    const { reason } = req.body || {};

    const { rows: existingRows } = await pool.query(
      `SELECT b.*, s."userId" AS "shelterOwnerId", s.name AS "shelterName", p.name AS "petName"
       FROM shelter_bookings b
       LEFT JOIN shelter_profiles s ON b."shelterId" = s.id
       LEFT JOIN pets p ON b."petId" = p.id
       WHERE b.id = $1 AND b."ownerId"::text = $2::text`,
      [id, String(requesterId)]
    );

    if (existingRows.length === 0) {
      return res.status(404).json({ message: 'Booking not found.' });
    }

    const booking = existingRows[0];
    const cancellable = ['Pending', 'Accepted', 'Approved', 'Confirmed'];
    if (!cancellable.includes(booking.status)) {
      return res.status(400).json({
        message: `Cannot cancel a booking that is already "${booking.status}". Please contact the shelter directly.`
      });
    }

    const now = new Date().toISOString();
    const { rows: updated } = await pool.query(
      `UPDATE shelter_bookings
       SET status = 'Cancelled',
           "rejectionReason" = $1,
           "updatedAt" = $2
       WHERE id = $3
       RETURNING *`,
      [(reason || 'Cancelled by pet owner').trim(), now, id]
    );

    // Restore pet back to ACTIVE if no other active shelter booking exists
    if (booking.petId) {
      const { rows: otherActive } = await pool.query(
        `SELECT id FROM shelter_bookings
         WHERE "petId" = $1 AND id <> $2
           AND status IN ('Pending', 'Accepted', 'Active', 'Approved', 'Confirmed', 'Checked In')
         LIMIT 1`,
        [booking.petId, id]
      );
      if (otherActive.length === 0) {
        await pool.query(
          `UPDATE pets SET "activeStatus" = 'ACTIVE', "updatedAt" = $1
           WHERE id = $2 AND "activeStatus" = 'IN_SHELTER'`,
          [now, booking.petId]
        );
      }
    }

    // Recalculate shelter occupied spaces
    const activeRes = await pool.query(
      `SELECT count(*) FROM shelter_bookings
       WHERE "shelterId" = $1
         AND status IN ('Accepted', 'Active', 'Approved', 'Confirmed', 'Checked In')`,
      [booking.shelterId]
    );
    await pool.query(
      'UPDATE shelter_profiles SET "occupiedSpaces" = $1 WHERE id = $2',
      [parseInt(activeRes.rows[0].count, 10) || 0, booking.shelterId]
    );

    // Notify shelter provider
    try {
      if (booking.shelterOwnerId) {
        await createNotificationInternal(
          booking.shelterOwnerId,
          'Booking Cancelled by Owner',
          `The boarding request for ${booking.petName || 'a pet'} at ${booking.shelterName || 'your shelter'} was cancelled by the pet owner.`,
          'ShelterBooking'
        );
      }
    } catch (notifErr) {
      console.error('Error notifying shelter of cancellation:', notifErr.message);
    }

    return res.status(200).json({ ...updated[0], petStatus: 'ACTIVE' });
  } catch (error) {
    console.error('Error cancelling user booking:', error);
    return res.status(500).json({ message: 'Error cancelling booking', error: error.message });
  }
};

// @desc    Initiate Safepay Pakistan v3 payment session for a shelter booking
// @route   POST /api/shelter/user/bookings/:id/pay-safepay
// @access  Private (Pet Owner)
exports.createShelterSafepayPayment = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access' });
    }

    const { id } = req.params;
    const { returnUrl, uiMode } = req.body || {};

    const { rows } = await pool.query(
      `SELECT b.*, s.name AS "shelterName", p.name AS "petName"
       FROM shelter_bookings b
       LEFT JOIN shelter_profiles s ON b."shelterId" = s.id
       LEFT JOIN pets p ON b."petId" = p.id
       WHERE b.id = $1 AND b."ownerId"::text = $2::text`,
      [id, String(requesterId)]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Shelter booking not found.' });
    }

    const booking = rows[0];
    if ((booking.paymentStatus || '').toLowerCase() === 'paid') {
      return res.status(400).json({ message: 'This shelter booking has already been paid.' });
    }
    if (['Cancelled', 'Rejected'].includes(booking.status)) {
      return res.status(400).json({ message: `Cannot pay for a ${booking.status.toLowerCase()} booking.` });
    }

    const amountPKR = Math.max(1, Number(booking.totalAmount) || 0);
    const activeProvider = resolveOnlineProvider();

    if (activeProvider === 'stripe') {
      const stripe = getStripe();
      if (!stripe) {
        return res.status(503).json({
          success: false,
          message: 'Stripe Test Mode secret key (STRIPE_SECRET_KEY) is not configured. You can pay Cash at Shelter instead.'
        });
      }

      const baseReturn = returnUrl || 'https://pet-link-ashen.vercel.app/';
      const successRedirect = appendUrlParams(baseReturn, {
        shelter_payment: 'success',
        provider: 'stripe',
        tracker: '{CHECKOUT_SESSION_ID}',
        session_id: '{CHECKOUT_SESSION_ID}',
        booking_id: booking.id
      });
      const cancelRedirect = appendUrlParams(baseReturn, {
        shelter_payment: 'cancel',
        provider: 'stripe',
        booking_id: booking.id
      });

      const stripePubKey = cleanEnvVal(process.env.STRIPE_PUBLISHABLE_KEY);
      const useEmbedded = String(uiMode || '').toLowerCase() === 'embedded' && Boolean(stripePubKey);

      const sessionPayload = {
        mode: 'payment',
        allowed_payment_method_types: ['card'],
        line_items: [
          {
            price_data: {
              currency: 'pkr',
              product_data: {
                name: `Shelter Boarding: ${booking.petName || 'Pet'} at ${booking.shelterName || 'PetLink Shelter'}`,
                description: `${booking.duration || 1} night stay (${booking.pickupOption || 'No Pickup'})`
              },
              unit_amount: Math.round(amountPKR * 100)
            },
            quantity: 1
          }
        ],
        client_reference_id: String(booking.id),
        metadata: {
          bookingId: String(booking.id),
          ownerId: String(requesterId)
        }
      };

      if (useEmbedded) {
        sessionPayload.ui_mode = 'embedded_page';
        sessionPayload.return_url = successRedirect;
      } else {
        sessionPayload.success_url = successRedirect;
        sessionPayload.cancel_url = cancelRedirect;
      }

      const session = await stripe.checkout.sessions.create(sessionPayload);

      await pool.query(
        `UPDATE shelter_bookings
         SET "paymentMethod" = 'Stripe',
             "paymentStatus" = 'Pending',
             "paymentTracker" = $1,
             "updatedAt" = NOW()
         WHERE id = $2`,
        [session.id, booking.id]
      );

      return res.status(200).json({
        success: true,
        provider: 'stripe',
        uiMode: useEmbedded ? 'embedded' : 'hosted',
        clientSecret: session.client_secret || null,
        publishableKey: useEmbedded ? stripePubKey : null,
        checkoutUrl: session.url || null,
        url: session.url || null,
        tracker: session.id,
        sessionId: session.id,
        amount: amountPKR,
        currency: 'PKR'
      });
    }

    // Preserved Safepay flow (active whenever PAYMENT_PROVIDER=safepay or STRIPE_SECRET_KEY is unset)
    const safepay = getSafepayConfig();
    if (!safepay.apiKey || !safepay.secretKey) {
      return res.status(503).json({
        success: false,
        message: 'Safepay payment keys are not configured on the server. You can pay Cash at Shelter instead.'
      });
    }

    const minorAmount = Math.round(amountPKR * 100);
    const safepayHeaders = {
      'Content-Type': 'application/json',
      'X-SFPY-MERCHANT-SECRET': safepay.secretKey
    };

    const initRes = await fetch(`${safepay.apiBase}/order/payments/v3/`, {
      method: 'POST',
      headers: safepayHeaders,
      body: JSON.stringify({
        merchant_api_key: safepay.apiKey,
        intent: 'CYBERSOURCE',
        mode: 'payment',
        entry_mode: 'raw',
        currency: 'PKR',
        amount: minorAmount
      })
    });

    const initJson = await initRes.json().catch(() => ({}));
    const trackerToken = initJson?.data?.tracker?.token || initJson?.data?.token;
    if (!initRes.ok || !trackerToken) {
      return res.status(502).json({
        success: false,
        message: initJson?.status?.errors?.[0] || initJson?.message || 'Unable to start Safepay checkout.'
      });
    }

    const passportRes = await fetch(`${safepay.apiBase}/client/passport/v1/token`, {
      method: 'POST',
      headers: safepayHeaders,
      body: JSON.stringify({})
    });

    const passportJson = await passportRes.json().catch(() => ({}));
    const tbtToken = passportJson?.data;
    if (!passportRes.ok || !tbtToken) {
      return res.status(502).json({
        success: false,
        message: 'Unable to authorize Safepay checkout session.'
      });
    }

    await pool.query(
      `UPDATE shelter_bookings
       SET "paymentMethod" = 'Safepay',
           "paymentStatus" = 'Pending',
           "paymentTracker" = $1,
           "updatedAt" = NOW()
       WHERE id = $2`,
      [trackerToken, booking.id]
    );

    const baseReturn = returnUrl || 'https://pet-link-ashen.vercel.app/';
    const successRedirect = appendUrlParams(baseReturn, {
      shelter_payment: 'success',
      tracker: trackerToken,
      booking_id: booking.id
    });
    const cancelRedirect = appendUrlParams(baseReturn, {
      shelter_payment: 'cancel',
      tracker: trackerToken,
      booking_id: booking.id
    });

    const checkoutParams = new URLSearchParams({
      environment: safepay.env,
      tracker: trackerToken,
      tbt: tbtToken,
      source: 'hosted',
      order_id: String(booking.id),
      redirect_url: successRedirect,
      cancel_url: cancelRedirect
    });

    const checkoutUrl = `${safepay.checkoutBase}?${checkoutParams.toString()}`;

    return res.status(200).json({
      success: true,
      checkoutUrl,
      tracker: trackerToken,
      amount: amountPKR,
      currency: 'PKR'
    });
  } catch (error) {
    console.error('Error initializing shelter Safepay payment:', error);
    return res.status(500).json({ message: 'Error initializing Safepay payment', error: error.message });
  }
};

// @desc    Verify Safepay payment for a shelter booking after redirect
// @route   GET /api/shelter/user/bookings/verify-payment/:tracker
// @access  Public / Private
exports.verifyShelterPayment = async (req, res) => {
  try {
    await ensureShelterTables();
    const { tracker } = req.params;
    if (!tracker) {
      return res.status(400).json({ message: 'Payment tracker is required.' });
    }

    const { rows } = await pool.query(
      `SELECT b.*, s."userId" AS "shelterOwnerId", s.name AS "shelterName", p.name AS "petName"
       FROM shelter_bookings b
       LEFT JOIN shelter_profiles s ON b."shelterId" = s.id
       LEFT JOIN pets p ON b."petId" = p.id
       WHERE b."paymentTracker" = $1
       LIMIT 1`,
      [tracker]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Booking for this payment tracker was not found.' });
    }

    const booking = rows[0];
    let verifiedPaid = (booking.paymentStatus || '').toLowerCase() === 'paid';
    let paymentState = verifiedPaid ? 'PAID' : 'UNKNOWN';
    const isStripeSession = String(tracker).startsWith('cs_');
    const providerName = isStripeSession ? 'Stripe' : 'Safepay';

    const paidStates = [
      'TRACKER_ENDED',
      'TRACKER_AUTHORIZED',
      'TRACKER_CAPTURED',
      'PAID',
      'COMPLETED',
      'CAPTURED',
      'AUTHORIZED'
    ];

    if (!verifiedPaid) {
      if (isStripeSession) {
        const stripe = getStripe();
        if (stripe) {
          try {
            const session = await stripe.checkout.sessions.retrieve(tracker);
            paymentState = String(session?.payment_status || session?.status || 'UNKNOWN').toUpperCase();
            if (session?.payment_status === 'paid') {
              verifiedPaid = true;
            }
          } catch (stripeErr) {
            console.warn('Stripe shelter session verify warning:', stripeErr.message);
          }
        }
      } else {
        const safepay = getSafepayConfig();
        if (safepay.secretKey) {
          const authHdr = { 'X-SFPY-MERCHANT-SECRET': safepay.secretKey };
          try {
            const checkRes = await fetch(`${safepay.apiBase}/reporter/api/v1/payments/${encodeURIComponent(tracker)}`, {
              headers: authHdr
            });
            if (checkRes.ok) {
              const checkJson = await checkRes.json().catch(() => ({}));
              const state = String(
                checkJson?.data?.tracker?.state ||
                  checkJson?.data?.payment?.state ||
                  checkJson?.data?.state ||
                  checkJson?.state ||
                  'UNKNOWN'
              ).toUpperCase();
              paymentState = state;
              if (paidStates.includes(state)) {
                verifiedPaid = true;
              }
            }
          } catch (verifyErr) {
            console.warn('Safepay shelter reporter check warning:', verifyErr.message);
          }

          if (!verifiedPaid) {
            try {
              const trackerRes = await fetch(`${safepay.apiBase}/order/payments/v3/${encodeURIComponent(tracker)}`, {
                headers: authHdr
              });
              if (trackerRes.ok) {
                const trackerJson = await trackerRes.json().catch(() => ({}));
                const state = String(
                  trackerJson?.data?.tracker?.state ||
                    trackerJson?.data?.state ||
                    trackerJson?.state ||
                    'UNKNOWN'
                ).toUpperCase();
                if (state !== 'UNKNOWN') paymentState = state;
                if (paidStates.includes(state)) {
                  verifiedPaid = true;
                }
              }
            } catch (trkErr) {
              console.warn('Safepay shelter v3 tracker lookup warning:', trkErr.message);
            }
          }
        }
      }
    }

    if (verifiedPaid && (booking.paymentStatus || '').toLowerCase() !== 'paid') {
      const updated = await pool.query(
        `UPDATE shelter_bookings
         SET "paymentStatus" = 'Paid', "paymentMethod" = $1, "updatedAt" = NOW()
         WHERE id = $2 AND LOWER(COALESCE("paymentStatus", '')) <> 'paid'
         RETURNING id`,
        [providerName, booking.id]
      );
      if (updated.rows.length > 0) {
        try {
          if (booking.shelterOwnerId) {
            await createNotificationInternal(
              booking.shelterOwnerId,
              `Shelter Booking Paid via ${providerName}`,
              `Payment of ${Number(booking.totalAmount || 0).toLocaleString()} PKR received via ${providerName} for ${booking.petName || 'a pet'}'s stay at ${booking.shelterName || 'your shelter'}.`,
              'ShelterBooking'
            );
          }
        } catch (notifErr) {
          console.error('Error notifying shelter of payment:', notifErr.message);
        }
      }
    }

    return res.status(200).json({
      success: true,
      provider: isStripeSession ? 'stripe' : 'safepay',
      paid: verifiedPaid,
      state: verifiedPaid ? 'PAID' : paymentState,
      bookingId: booking.id,
      amount: booking.totalAmount
    });
  } catch (error) {
    console.error('Error verifying shelter payment:', error);
    return res.status(500).json({ message: 'Error verifying payment', error: error.message });
  }
};

// @desc    Shelter Provider marks a booking's payment status (e.g., Cash at Shelter received)
// @route   PUT /api/shelter/bookings/:id/payment-status
// @access  Private (Shelter Provider)
exports.updateBookingPaymentStatus = async (req, res) => {
  try {
    await ensureShelterTables();
    const requesterId = extractUserId(req);
    if (!requesterId) {
      return res.status(401).json({ message: 'Unauthorized access' });
    }

    const { rows: profiles } = await pool.query(
      'SELECT id, name FROM shelter_profiles WHERE "userId" = $1',
      [requesterId]
    );
    if (profiles.length === 0) {
      return res.status(403).json({ message: 'Shelter profile not found' });
    }

    const { id } = req.params;
    const { paymentStatus, paymentMethod } = req.body || {};
    const nextStatus = paymentStatus === 'Paid' ? 'Paid' : 'Unpaid';

    const { rows: updated } = await pool.query(
      `UPDATE shelter_bookings
       SET "paymentStatus" = $1,
           "paymentMethod" = COALESCE(NULLIF($2, ''), "paymentMethod"),
           "updatedAt" = NOW()
       WHERE id = $3 AND "shelterId" = $4
       RETURNING *`,
      [nextStatus, paymentMethod || '', id, profiles[0].id]
    );

    if (updated.length === 0) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    if (nextStatus === 'Paid') {
      try {
        await createNotificationInternal(
          updated[0].ownerId,
          'Shelter Payment Confirmed',
          `${profiles[0].name} confirmed receipt of your ${Number(updated[0].totalAmount || 0).toLocaleString()} PKR boarding payment.`,
          'ShelterBooking'
        );
      } catch (notifErr) {
        console.error('Error sending payment receipt notification:', notifErr.message);
      }
    }

    return res.status(200).json(updated[0]);
  } catch (error) {
    console.error('Error updating booking payment status:', error);
    return res.status(500).json({ message: 'Error updating payment status', error: error.message });
  }
};
