const { prisma, supabase } = require('../../database/supabase/client');
const { pool } = require('../../database/supabase/init');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const sendEmail = require('../../utils/sendEmail');
const { ensureCloudinaryUrl } = require('../../utils/cloudinary');
const { validateStrongPassword } = require('../../utils/passwordPolicy');

// In-memory rate limiting & brute-force protection for OTP password recovery
const otpCooldownMap = new Map(); // key: userId -> timestamp (ms)
const otpAttemptMap = new Map();  // key: userId -> failed attempt count
const OTP_COOLDOWN_MS = 45 * 1000;
const OTP_MAX_ATTEMPTS = 5;

const hashOtp = (otp) => crypto.createHash('sha256').update(String(otp).trim()).digest('hex');

const maskEmailAddress = (email) => {
  const [local, domain] = String(email || '').split('@');
  if (!local || !domain) return email;
  if (local.length <= 2) return `${local[0]}*@${domain}`;
  return `${local[0]}${'*'.repeat(Math.min(local.length - 2, 5))}${local[local.length - 1]}@${domain}`;
};

// Token generation helper
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET || 'petlink_super_secret_key_2026', {
    expiresIn: '30d',
  });
};

const mapUser = (user) => {
  if (!user) return null;
  const mapped = {
    ...user,
    _id: user.id
  };
  delete mapped.id;
  delete mapped.password;
  return mapped;
};

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
exports.registerUser = async (req, res) => {
  try {
    const { name, email, phone, address, role, password, acceptedTerms } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Full name, email, and password are required.' });
    }

    if (acceptedTerms !== true) {
      return res.status(400).json({
        message: 'You must accept the PetLink Terms of Service and Privacy Policy to create an account.'
      });
    }

    const passwordError = validateStrongPassword(password);
    if (passwordError) {
      return res.status(400).json({ message: passwordError });
    }

    const normalizedEmail = String(email).trim().toLowerCase();

    // Check if user already exists
    const userExists = await prisma.user.findFirst({
      where: { email: { equals: normalizedEmail, mode: 'insensitive' } }
    });
    if (userExists) {
      return res.status(400).json({ message: 'User already exists with this email address' });
    }

    // Encrypt password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Register in Supabase Auth if available
    let userId = undefined;
    if (supabase) {
      try {
        const { data: authData, error: authError } = await supabase.auth.admin.createUser({
          email: normalizedEmail,
          password,
          email_confirm: true,
          user_metadata: { name, role, accepted_terms_at: new Date().toISOString() }
        });
        if (authError) {
          return res.status(400).json({ message: 'Supabase Auth registration failed: ' + authError.message });
        }
        userId = authData.user.id;
      } catch (authErr) {
        console.error("Supabase Auth API failure: ", authErr.message);
      }
    }

    // Create profile record in database
    const user = await prisma.user.create({
      data: {
        id: userId, // UUID string from Supabase (or default UUID if undefined)
        name: String(name).trim(),
        email: normalizedEmail,
        phone: phone || '',
        address: address || '',
        role: role || 'user',
        password: hashedPassword,
        username: '',
        recoveryEmail: '',
        gender: 'male',
        dob: '',
        city: '',
        province: '',
        country: '',
        bio: '',
        profilePic: '',
        coverPhoto: '',
        status: 'Active'
      }
    });

    const responseUser = mapUser(user);
    responseUser.token = generateToken(user.id);

    res.status(201).json(responseUser);
  } catch (error) {
    res.status(500).json({ message: 'Server registration error', error: error.message });
  }
};

// @desc    Authenticate user & get token
// @route   POST /api/auth/login
// @access  Public
exports.loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password credentials' });
    }

    // Verify bcrypt hash comparison
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password credentials' });
    }

    const responseUser = mapUser(user);
    responseUser.token = generateToken(user.id);

    res.status(200).json(responseUser);
  } catch (error) {
    res.status(500).json({ message: 'Server authentication error', error: error.message });
  }
};

// @desc    Update user profile details
// @route   PUT /api/auth/profile
// @access  Private / Public with userId
exports.updateUserProfile = async (req, res) => {
  try {
    const { 
      userId, name, username, recoveryEmail, phone, 
      gender, dob, address, city, province, country, 
      bio, profilePic, coverPhoto 
    } = req.body;

    let targetUserId = userId;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const token = authHeader.split(' ')[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'petlink_super_secret_key_2026');
        if (decoded && decoded.id) {
          targetUserId = decoded.id;
        }
      } catch (err) {
        console.warn('JWT verify warning in updateUserProfile:', err.message);
      }
    }

    if (!targetUserId) {
      return res.status(400).json({ message: 'User ID is required' });
    }

    const user = await prisma.user.findUnique({ where: { id: targetUserId } });
    if (!user) {
      return res.status(404).json({ message: 'User not found in Supabase database' });
    }

    const data = {};
    if (name !== undefined) data.name = name;
    if (username !== undefined) data.username = username;
    if (recoveryEmail !== undefined) data.recoveryEmail = recoveryEmail;
    if (phone !== undefined) data.phone = phone;
    if (gender !== undefined) data.gender = gender;
    if (dob !== undefined) data.dob = dob;
    if (address !== undefined) data.address = address;
    if (city !== undefined) data.city = city;
    if (province !== undefined) data.province = province;
    if (country !== undefined) data.country = country;
    if (bio !== undefined) data.bio = bio;
    if (profilePic !== undefined) {
      data.profilePic = await ensureCloudinaryUrl(profilePic, 'petlink/profiles');
    }
    if (coverPhoto !== undefined) {
      data.coverPhoto = await ensureCloudinaryUrl(coverPhoto, 'petlink/covers');
    }

    const updatedUser = await prisma.user.update({
      where: { id: targetUserId },
      data
    });

    const responseUser = mapUser(updatedUser);
    responseUser.token = generateToken(updatedUser.id);

    res.status(200).json(responseUser);
  } catch (error) {
    console.error('Supabase updateUserProfile error:', error);
    res.status(500).json({ message: 'Server update error', error: error.message });
  }
};

// @desc    Generate hashed password reset OTP and email it (supports primary or recovery email)
// @route   POST /api/auth/forgot-password
// @access  Public
exports.forgotPassword = async (req, res) => {
  try {
    const normalizedInput = String(req.body.email || '').trim().toLowerCase();
    if (!normalizedInput) {
      return res.status(400).json({ message: 'Please enter your registered email address.' });
    }

    // Match primary email first, then recovery email
    let user = await prisma.user.findFirst({
      where: { email: { equals: normalizedInput, mode: 'insensitive' } }
    });
    let deliveryEmail = user?.email;

    if (!user) {
      user = await prisma.user.findFirst({
        where: { recoveryEmail: { equals: normalizedInput, mode: 'insensitive' } }
      });
      deliveryEmail = user?.recoveryEmail || user?.email;
    }

    if (!user) {
      return res.status(404).json({ message: 'No PetLink account found with this email address.' });
    }

    // Enforce resend cooldown
    const lastSentAt = otpCooldownMap.get(user.id) || 0;
    const elapsed = Date.now() - lastSentAt;
    if (elapsed < OTP_COOLDOWN_MS) {
      const waitSecs = Math.ceil((OTP_COOLDOWN_MS - elapsed) / 1000);
      return res.status(429).json({
        message: `Please wait ${waitSecs} seconds before requesting another verification code.`,
        retryAfterSeconds: waitSecs
      });
    }

    // Cryptographically random 6-digit OTP
    const otp = crypto.randomInt(100000, 1000000).toString();
    const hashedOtp = hashOtp(otp);

    // Store SHA-256 hashed OTP with 10-minute expiration
    await prisma.user.update({
      where: { id: user.id },
      data: {
        resetPasswordToken: hashedOtp,
        resetPasswordExpire: new Date(Date.now() + 10 * 60 * 1000)
      }
    });

    // Send Recovery Email
    const message = `
      Hello ${user.name || 'PetLink Member'},

      You requested a password reset for your PetLink account.
      Your 6-digit verification code is: ${otp}

      This code expires in 10 minutes. If you did not request this, you can safely ignore this email.
    `;

    const html = `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; padding: 24px; border: 1px solid #E5E7EB; border-radius: 16px; max-width: 480px; margin: 0 auto; background: #FFFFFF;">
        <div style="background: linear-gradient(135deg, #0066CC 0%, #111827 100%); padding: 18px 20px; border-radius: 12px; color: #FFFFFF; margin-bottom: 20px;">
          <h2 style="margin: 0; font-size: 20px; font-weight: 800;">PetLink Account Recovery</h2>
          <p style="margin: 4px 0 0; font-size: 12.5px; color: #DBEAFE;">One-Time Security Verification Code</p>
        </div>
        <p style="color: #111827; font-size: 14px; line-height: 1.6;">Hi <strong>${user.name || 'there'}</strong>,</p>
        <p style="color: #475569; font-size: 14px; line-height: 1.6;">Use the 6-digit verification code below to reset your PetLink password:</p>
        <div style="font-size: 32px; font-weight: 800; letter-spacing: 8px; text-align: center; background-color: #EFF6FF; padding: 18px; border-radius: 12px; margin: 22px 0; color: #0066CC; border: 1.5px dashed #93C5FD;">
          ${otp}
        </div>
        <p style="color: #64748B; font-size: 12.5px; line-height: 1.5;">This verification code expires in <strong>10 minutes</strong> and becomes invalid after 5 incorrect attempts. If you did not request a password reset, please ignore this message.</p>
      </div>
    `;

    await sendEmail({
      email: deliveryEmail,
      subject: 'PetLink Password Recovery Code',
      message,
      html,
    });

    // Only start cooldown & reset attempts after email actually dispatches
    otpCooldownMap.set(user.id, Date.now());
    otpAttemptMap.set(user.id, 0);

    const maskedEmail = maskEmailAddress(deliveryEmail);
    res.status(200).json({
      message: `6-digit verification code sent to ${maskedEmail}`,
      maskedEmail,
      cooldownSeconds: 60
    });
  } catch (error) {
    console.error('forgotPassword error:', error);
    res.status(500).json({
      message: error.message || 'Forgot password operation failed',
      error: error.message
    });
  }
};

// @desc    Verify hashed OTP and update password (enforces strong password policy)
// @route   POST /api/auth/reset-password
// @access  Public
exports.resetPassword = async (req, res) => {
  try {
    const normalizedInput = String(req.body.email || '').trim().toLowerCase();
    const otp = String(req.body.otp || '').trim();
    const newPassword = String(req.body.newPassword || '');

    if (!normalizedInput || !otp || !newPassword) {
      return res.status(400).json({ message: 'Email, 6-digit OTP code, and new password are required.' });
    }

    const passwordError = validateStrongPassword(newPassword);
    if (passwordError) {
      return res.status(400).json({ message: passwordError });
    }

    let user = await prisma.user.findFirst({
      where: { email: { equals: normalizedInput, mode: 'insensitive' } }
    });
    if (!user) {
      user = await prisma.user.findFirst({
        where: { recoveryEmail: { equals: normalizedInput, mode: 'insensitive' } }
      });
    }

    if (!user || !user.resetPasswordToken || !user.resetPasswordExpire || user.resetPasswordExpire <= new Date()) {
      return res.status(400).json({ message: 'Verification code is invalid or has expired. Please request a new code.' });
    }

    const hashedInputOtp = hashOtp(otp);
    if (user.resetPasswordToken !== hashedInputOtp) {
      const attempts = (otpAttemptMap.get(user.id) || 0) + 1;
      otpAttemptMap.set(user.id, attempts);

      if (attempts >= OTP_MAX_ATTEMPTS) {
        await prisma.user.update({
          where: { id: user.id },
          data: { resetPasswordToken: null, resetPasswordExpire: null }
        });
        otpAttemptMap.delete(user.id);
        return res.status(400).json({
          message: 'Too many incorrect attempts. This verification code has been invalidated—please request a new one.'
        });
      }

      const remaining = OTP_MAX_ATTEMPTS - attempts;
      return res.status(400).json({
        message: `Invalid verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
      });
    }

    // Encrypt strong new password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);

    // Sync in Supabase Auth if user matches a Supabase auth record
    if (supabase) {
      try {
        await supabase.auth.admin.updateUserById(user.id, { password: newPassword });
      } catch (authErr) {
        console.error("Supabase Auth password sync failure: ", authErr.message);
      }
    }

    // Set new password & clear OTP
    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        resetPasswordToken: null,
        resetPasswordExpire: null
      }
    });

    otpAttemptMap.delete(user.id);
    otpCooldownMap.delete(user.id);

    res.status(200).json({ message: 'Your password has been updated securely.' });
  } catch (error) {
    res.status(500).json({ message: 'Password reset operation failed', error: error.message });
  }
};

// @desc    Change password for logged-in user (verifies current password + strong policy)
// @route   PUT /api/auth/change-password
// @access  Private
exports.changePassword = async (req, res) => {
  try {
    const { userId, currentPassword, newPassword } = req.body;
    const targetId = userId || req.headers['x-requester-id'];

    if (!targetId || !currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Current password and new password are required' });
    }

    const passwordError = validateStrongPassword(newPassword);
    if (passwordError) {
      return res.status(400).json({ message: passwordError });
    }

    const user = await prisma.user.findUnique({ where: { id: targetId } });
    if (!user) {
      return res.status(404).json({ message: 'User account not found' });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);

    if (supabase) {
      try {
        await supabase.auth.admin.updateUserById(user.id, { password: newPassword });
      } catch (authErr) {
        console.warn('Supabase Auth password sync warning:', authErr.message);
      }
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { password: hashedPassword }
    });

    return res.status(200).json({ success: true, message: 'Password updated successfully' });
  } catch (error) {
    return res.status(500).json({ message: 'Error updating password', error: error.message });
  }
};

// @desc    Get user profile details by ID
// @route   GET /api/auth/profile/:userId
// @access  Public
exports.getUserProfile = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.params.userId } });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.status(200).json(mapUser(user));
  } catch (error) {
    res.status(500).json({ message: 'Server query error', error: error.message });
  }
};

// @desc    Get all users (admin-only)
// @route   GET /api/auth/users
// @access  Private (Admin)
exports.getAllUsers = async (req, res) => {
  try {
    const requesterId = req.headers['x-requester-id'];
    const requester = await prisma.user.findUnique({ where: { id: requesterId } });
    if (!requester || requester.role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden: Admin access only' });
    }

    const users = await prisma.user.findMany({});
    res.status(200).json(users.map(mapUser));
  } catch (error) {
    res.status(500).json({ message: 'Server query error', error: error.message });
  }
};

// @desc    Update user status (admin-only)
// @route   PUT /api/auth/users/:userId/status
// @access  Private (Admin)
exports.updateUserStatus = async (req, res) => {
  try {
    const requesterId = req.headers['x-requester-id'];
    const requester = await prisma.user.findUnique({ where: { id: requesterId } });
    if (!requester || requester.role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden: Admin access only' });
    }

    const user = await prisma.user.findUnique({ where: { id: req.params.userId } });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const { status } = req.body;
    if (!['Active', 'Suspended', 'Blocked', 'Deleted', 'Pending Verification'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status value' });
    }

    const updated = await prisma.user.update({
      where: { id: req.params.userId },
      data: { status }
    });

    res.status(200).json({ message: `User status updated to ${status} successfully`, user: mapUser(updated) });
  } catch (error) {
    res.status(500).json({ message: 'Server status update error', error: error.message });
  }
};

// @desc    Delete a user (admin-only)
// @route   DELETE /api/auth/users/:userId
// @access  Private (Admin)
exports.deleteUser = async (req, res) => {
  try {
    const requesterId = req.headers['x-requester-id'];
    const requester = await prisma.user.findUnique({ where: { id: requesterId } });
    if (!requester || requester.role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden: Admin access only' });
    }

    const user = await prisma.user.findUnique({ where: { id: req.params.userId } });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (supabase) {
      try {
        await supabase.auth.admin.deleteUser(req.params.userId);
      } catch (authErr) {
        console.error("Supabase Auth delete user failure: ", authErr.message);
      }
    }

    await prisma.user.delete({ where: { id: req.params.userId } });
    res.status(200).json({ message: 'User profile permanently deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server deletion error', error: error.message });
  }
};

// @desc    Get system analytics (admin-only)
// @route   GET /api/auth/analytics
// @access  Private (Admin)
exports.getSystemAnalytics = async (req, res) => {
  try {
    const requesterId = req.headers['x-requester-id'];
    const requester = await prisma.user.findUnique({ where: { id: requesterId } });
    if (!requester || requester.role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden: Admin access only' });
    }

    const [totalUsers, totalPets, activeListings, totalProducts, inShelterPets] = await Promise.all([
      prisma.user.count({}),
      prisma.pet.count({}),
      prisma.pet.count({ where: { activeStatus: { in: ['FOR_SALE', 'FOR_ADOPTION'] } } }),
      prisma.product.count({}).catch(() => 0),
      prisma.pet.count({ where: { activeStatus: 'IN_SHELTER' } }).catch(() => 0)
    ]);

    let totalOrders = 0;
    let pendingOrders = 0;
    let completedOrders = 0;
    let storeRevenue = 0;
    let totalBookings = 0;
    let shelterRevenue = 0;
    let totalShelters = 0;

    try {
      const { rows } = await pool.query(`
        SELECT COUNT(*)::int AS total,
               COUNT(*) FILTER (WHERE LOWER(status) IN ('pending', 'confirmed_cod', 'processing'))::int AS pending,
               COUNT(*) FILTER (WHERE LOWER(status) IN ('paid', 'delivered', 'shipped'))::int AS completed,
               COALESCE(SUM(amount) FILTER (WHERE LOWER(status) NOT IN ('cancelled')), 0)::float AS revenue
        FROM orders
      `);
      if (rows[0]) {
        totalOrders = rows[0].total || 0;
        pendingOrders = rows[0].pending || 0;
        completedOrders = rows[0].completed || 0;
        storeRevenue = Number(rows[0].revenue) || 0;
      }
    } catch { /* orders table may not exist yet */ }

    try {
      const { rows: bRows } = await pool.query(`
        SELECT COUNT(*)::int AS total,
               COALESCE(SUM("totalAmount") FILTER (WHERE status NOT IN ('Cancelled', 'Rejected')), 0)::float AS revenue
        FROM shelter_bookings
      `);
      if (bRows[0]) {
        totalBookings = bRows[0].total || 0;
        shelterRevenue = Number(bRows[0].revenue) || 0;
      }
      const { rows: sRows } = await pool.query('SELECT COUNT(*)::int AS total FROM shelter_profiles');
      totalShelters = sRows[0]?.total || 0;
    } catch { /* shelter tables may not exist yet */ }

    // Build dynamic last-6-months buckets (YYYY-MM) from real database timestamps
    const monthBuckets = [];
    const nowDate = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(nowDate.getFullYear(), nowDate.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short' });
      monthBuckets.push({ key, month: label, users: 0, pets: 0, StoreSales: 0, ShelterBookings: 0 });
    }
    const bucketMap = new Map(monthBuckets.map(b => [b.key, b]));
    const sixMonthsAgoIso = new Date(nowDate.getFullYear(), nowDate.getMonth() - 5, 1).toISOString();

    try {
      const { rows: uMonthly } = await pool.query(
        `SELECT TO_CHAR(DATE_TRUNC('month', "createdAt"), 'YYYY-MM') AS ym, COUNT(*)::int AS cnt
         FROM users WHERE "createdAt" >= $1 GROUP BY 1`,
        [sixMonthsAgoIso]
      );
      uMonthly.forEach(r => {
        if (bucketMap.has(r.ym)) bucketMap.get(r.ym).users = Number(r.cnt) || 0;
      });
    } catch { /* fallback 0 */ }

    try {
      const { rows: pMonthly } = await pool.query(
        `SELECT TO_CHAR(DATE_TRUNC('month', "createdAt"), 'YYYY-MM') AS ym, COUNT(*)::int AS cnt
         FROM pets WHERE "createdAt" >= $1 GROUP BY 1`,
        [sixMonthsAgoIso]
      );
      pMonthly.forEach(r => {
        if (bucketMap.has(r.ym)) bucketMap.get(r.ym).pets = Number(r.cnt) || 0;
      });
    } catch { /* fallback 0 */ }

    try {
      const { rows: oMonthly } = await pool.query(
        `SELECT TO_CHAR(DATE_TRUNC('month', "createdAt"), 'YYYY-MM') AS ym,
                COALESCE(SUM(amount) FILTER (WHERE LOWER(status) NOT IN ('cancelled')), 0)::float AS rev
         FROM orders WHERE "createdAt" >= $1 GROUP BY 1`,
        [sixMonthsAgoIso]
      );
      oMonthly.forEach(r => {
        if (bucketMap.has(r.ym)) bucketMap.get(r.ym).StoreSales = Math.round(Number(r.rev) || 0);
      });
    } catch { /* fallback 0 */ }

    try {
      const { rows: bMonthly } = await pool.query(
        `SELECT TO_CHAR(DATE_TRUNC('month', "createdAt"), 'YYYY-MM') AS ym,
                COALESCE(SUM("totalAmount") FILTER (WHERE status NOT IN ('Cancelled', 'Rejected')), 0)::float AS rev
         FROM shelter_bookings WHERE "createdAt" >= $1 GROUP BY 1`,
        [sixMonthsAgoIso]
      );
      bMonthly.forEach(r => {
        if (bucketMap.has(r.ym)) bucketMap.get(r.ym).ShelterBookings = Math.round(Number(r.rev) || 0);
      });
    } catch { /* fallback 0 */ }

    const growthSeries = monthBuckets.map(({ month, users, pets }) => ({ month, users, pets }));
    const revenueSeries = monthBuckets.map(({ month, StoreSales, ShelterBookings }) => ({ month, StoreSales, ShelterBookings }));

    // Fetch real recent logs dynamically across users, pets, bookings, and orders
    const [recentUsers, recentPets] = await Promise.all([
      prisma.user.findMany({ orderBy: { createdAt: 'desc' }, take: 4 }),
      prisma.pet.findMany({ include: { owner: true }, orderBy: { createdAt: 'desc' }, take: 4 })
    ]);

    const logs = [];
    recentUsers.forEach(u => {
      logs.push({
        type: 'user',
        message: `New account registered: ${u.name} (${(u.role || 'user').replace('_', ' ')})`,
        time: u.createdAt
      });
    });

    recentPets.forEach(p => {
      const ownerName = p.owner ? p.owner.name : 'Unknown';
      logs.push({
        type: 'pet',
        message: `Pet profile added: "${p.name}" (${p.breed || p.species}) by ${ownerName}`,
        time: p.createdAt
      });
    });

    try {
      const { rows: recentBookings } = await pool.query(`
        SELECT b."createdAt", b.status, b."totalAmount", p.name AS "petName", s.name AS "shelterName"
        FROM shelter_bookings b
        LEFT JOIN pets p ON b."petId" = p.id
        LEFT JOIN shelter_profiles s ON b."shelterId" = s.id
        ORDER BY b."createdAt" DESC LIMIT 3
      `);
      recentBookings.forEach(b => {
        logs.push({
          type: 'shelter',
          message: `Shelter booking (${b.status}): ${b.petName || 'Pet'} at ${b.shelterName || 'Shelter'} (${Number(b.totalAmount || 0).toLocaleString()} PKR)`,
          time: b.createdAt
        });
      });
    } catch { /* ignore */ }

    try {
      const { rows: recentOrders } = await pool.query(`
        SELECT "createdAt", status, amount, "customerName"
        FROM orders ORDER BY "createdAt" DESC LIMIT 3
      `);
      recentOrders.forEach(o => {
        logs.push({
          type: 'order',
          message: `Store order (${o.status}): ${o.customerName || 'Customer'} • ${Number(o.amount || 0).toLocaleString()} PKR`,
          time: o.createdAt
        });
      });
    } catch { /* ignore */ }

    logs.sort((a, b) => new Date(b.time) - new Date(a.time));
    const totalRevenueNum = Math.round(storeRevenue + shelterRevenue);

    res.status(200).json({
      users: totalUsers,
      pets: totalPets,
      inShelterPets,
      listings: activeListings,
      products: totalProducts,
      shelters: totalShelters,
      orders: totalOrders,
      revenue: `${totalRevenueNum.toLocaleString()} PKR`,
      totalRevenueNum,
      storeRevenue: Math.round(storeRevenue),
      shelterRevenue: Math.round(shelterRevenue),
      bookings: totalBookings,
      pendingOrders,
      completedOrders,
      notifications: logs.length,
      growthSeries,
      revenueSeries,
      logs: logs.slice(0, 10)
    });
  } catch (error) {
    res.status(500).json({ message: 'Server analytics error', error: error.message });
  }
};

// @desc    Update user role (admin-only)
// @route   PUT /api/auth/users/:userId/role
// @access  Private (Admin)
exports.updateUserRole = async (req, res) => {
  try {
    const requesterId = req.headers['x-requester-id'];
    const requester = await prisma.user.findUnique({ where: { id: requesterId } });
    if (!requester || requester.role !== 'admin') {
      return res.status(403).json({ message: 'Forbidden: Admin access only' });
    }

    const user = await prisma.user.findUnique({ where: { id: req.params.userId } });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const { role } = req.body;
    if (!['admin', 'user', 'shelter_provider'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role value' });
    }

    if (supabase) {
      try {
        await supabase.auth.admin.updateUserById(req.params.userId, { user_metadata: { role } });
      } catch (authErr) {
        console.error("Supabase Auth role sync failure: ", authErr.message);
      }
    }

    const updated = await prisma.user.update({
      where: { id: req.params.userId },
      data: { role }
    });

    res.status(200).json({ message: `User role updated to ${role} successfully`, user: mapUser(updated) });
  } catch (error) {
    res.status(500).json({ message: 'Server role update error', error: error.message });
  }
};
