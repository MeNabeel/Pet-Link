const { prisma } = require('../../database/supabase/client');
const { pool } = require('../../database/supabase/init');
const { createNotificationInternal } = require('./notificationController');
const { clearCache } = require('../../utils/responseCache');

const verifyAdminRequester = async (req, res) => {
  const requesterId = req.user?.id || req.headers['x-requester-id'] || req.headers['x-user-id'];
  if (!requesterId) {
    res.status(401).json({ message: 'Unauthorized access' });
    return null;
  }
  const requester = await prisma.user.findUnique({ where: { id: String(requesterId) } });
  if (!requester || requester.role !== 'admin') {
    res.status(403).json({ message: 'Forbidden: Administrator access required' });
    return null;
  }
  return requester;
};

// @desc    Get all registered pet profiles across the platform
// @route   GET /api/admin/pets
exports.getAllPetsAdmin = async (req, res) => {
  try {
    const admin = await verifyAdminRequester(req, res);
    if (!admin) return;

    const pets = await prisma.pet.findMany({
      select: {
        id: true,
        name: true,
        species: true,
        breed: true,
        age: true,
        gender: true,
        weight: true,
        city: true,
        province: true,
        image: true,
        isVaccinated: true,
        activeStatus: true,
        price: true,
        createdAt: true,
        owner: {
          select: { id: true, name: true, email: true, phone: true }
        }
      },
      orderBy: { createdAt: 'desc' },
      take: 200
    });

    return res.status(200).json(
      pets.map(p => ({
        ...p,
        _id: p.id,
        owner: p.owner ? { ...p.owner, _id: p.owner.id } : null
      }))
    );
  } catch (error) {
    console.error('Admin getAllPets error:', error);
    return res.status(500).json({ message: 'Error loading pet profiles', error: error.message });
  }
};

// @desc    Update a pet's activeStatus (admin moderation)
// @route   PUT /api/admin/pets/:petId/status
exports.updatePetStatusAdmin = async (req, res) => {
  try {
    const admin = await verifyAdminRequester(req, res);
    if (!admin) return;

    const { petId } = req.params;
    const { activeStatus } = req.body || {};
    const allowed = ['ACTIVE', 'FOR_SALE', 'FOR_ADOPTION', 'IN_SHELTER', 'LOST', 'ARCHIVED'];
    if (!allowed.includes(activeStatus)) {
      return res.status(400).json({ message: 'Invalid pet status value.' });
    }

    const updated = await prisma.pet.update({
      where: { id: petId },
      data: { activeStatus }
    });
    clearCache('marketplace');
    return res.status(200).json({ success: true, pet: { ...updated, _id: updated.id } });
  } catch (error) {
    return res.status(500).json({ message: 'Error updating pet status', error: error.message });
  }
};

// @desc    Delete a pet profile (admin)
// @route   DELETE /api/admin/pets/:petId
exports.deletePetAdmin = async (req, res) => {
  try {
    const admin = await verifyAdminRequester(req, res);
    if (!admin) return;

    await prisma.pet.delete({ where: { id: req.params.petId } });
    clearCache('marketplace');
    return res.status(200).json({ success: true, message: 'Pet profile deleted.' });
  } catch (error) {
    return res.status(500).json({ message: 'Error deleting pet profile', error: error.message });
  }
};

// @desc    Get all shelters & shelter bookings (admin)
// @route   GET /api/admin/shelters
exports.getAllSheltersAdmin = async (req, res) => {
  try {
    const admin = await verifyAdminRequester(req, res);
    if (!admin) return;

    let shelters = [];
    let bookings = [];

    try {
      const { rows: shelterRows } = await pool.query(`
        SELECT sp.id, sp."userId", sp.name, sp.logo, sp.phone, sp.email, sp.address,
               sp.city, sp.province, sp.capacity, sp."occupiedSpaces", sp."dailyRate",
               sp."providesPickup", sp.status, sp."createdAt",
               u.name AS "ownerName", u.email AS "ownerEmail",
               COALESCE(ROUND(AVG(sr.rating)::numeric, 1), 0)::float AS "averageRating",
               COUNT(sr.id)::int AS "reviewCount"
        FROM shelter_profiles sp
        LEFT JOIN users u ON sp."userId" = u.id
        LEFT JOIN shelter_reviews sr ON sr."shelterId" = sp.id
        GROUP BY sp.id, u.name, u.email
        ORDER BY sp."createdAt" DESC
      `);
      shelters = shelterRows || [];
    } catch (sErr) {
      console.warn('Admin shelters query warning:', sErr.message);
    }

    try {
      const { rows: bookingRows } = await pool.query(`
        SELECT b.id, b."shelterId", b."petId", b."ownerId", b."checkInDate", b."checkOutDate",
               b.duration, b."pickupOption", b."pickupStatus", b."totalAmount",
               b."paymentMethod", b."paymentStatus", b.status, b."createdAt",
               s.name AS "shelterName", s.city AS "shelterCity",
               p.name AS "petName", p.breed AS "petBreed", p.image AS "petImage",
               u.name AS "ownerName", u.phone AS "ownerPhone"
        FROM shelter_bookings b
        LEFT JOIN shelter_profiles s ON b."shelterId" = s.id
        LEFT JOIN pets p ON b."petId" = p.id
        LEFT JOIN users u ON b."ownerId" = u.id
        ORDER BY b."createdAt" DESC
        LIMIT 100
      `);
      bookings = bookingRows || [];
    } catch (bErr) {
      console.warn('Admin shelter bookings query warning:', bErr.message);
    }

    return res.status(200).json({ shelters, bookings });
  } catch (error) {
    return res.status(500).json({ message: 'Error loading shelter operations', error: error.message });
  }
};

// @desc    Approve or suspend a shelter profile
// @route   PUT /api/admin/shelters/:id/status
exports.updateShelterStatusAdmin = async (req, res) => {
  try {
    const admin = await verifyAdminRequester(req, res);
    if (!admin) return;

    const { id } = req.params;
    const { status } = req.body || {};
    const allowed = ['Active', 'Published', 'Pending Approval', 'Suspended', 'Rejected'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ message: 'Invalid shelter status.' });
    }

    const { rows } = await pool.query(
      `UPDATE shelter_profiles SET status = $1, "updatedAt" = NOW() WHERE id = $2 RETURNING *`,
      [status, id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Shelter not found.' });
    }

    clearCache('shelters');
    try {
      await createNotificationInternal(
        rows[0].userId,
        `Shelter Status: ${status}`,
        `Your shelter "${rows[0].name}" status was updated to ${status} by PetLink Administration.`,
        'ShelterBooking'
      );
    } catch {
      // Non-blocking notification
    }

    return res.status(200).json({ success: true, shelter: rows[0] });
  } catch (error) {
    return res.status(500).json({ message: 'Error updating shelter status', error: error.message });
  }
};

// @desc    Get all store orders across the platform (admin)
// @route   GET /api/admin/orders
exports.getAllOrdersAdmin = async (req, res) => {
  try {
    const admin = await verifyAdminRequester(req, res);
    if (!admin) return;

    let orders = [];
    try {
      const { rows } = await pool.query(`
        SELECT o.id, o."userId", o.items, o.amount, o.currency, o.status,
               o."paymentMethod", o."stripeSessionId" AS "reference",
               o."shippingAddress", o."customerEmail", o."customerName",
               o."createdAt", o."updatedAt",
               u.name AS "accountName", u.phone AS "accountPhone"
        FROM orders o
        LEFT JOIN users u ON o."userId"::text = u.id::text
        ORDER BY o."createdAt" DESC
        LIMIT 150
      `);
      orders = rows || [];
    } catch (oErr) {
      console.warn('Admin orders query warning:', oErr.message);
    }

    return res.status(200).json({ orders });
  } catch (error) {
    return res.status(500).json({ message: 'Error loading orders', error: error.message });
  }
};

// @desc    Update order fulfillment/payment status & notify buyer
// @route   PUT /api/admin/orders/:id/status
exports.updateOrderStatusAdmin = async (req, res) => {
  try {
    const admin = await verifyAdminRequester(req, res);
    if (!admin) return;

    const { id } = req.params;
    const { status } = req.body || {};
    const allowed = ['pending', 'confirmed_cod', 'paid', 'processing', 'shipped', 'delivered', 'cancelled'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ message: 'Invalid order status.' });
    }

    const { rows } = await pool.query(
      `UPDATE orders SET status = $1, "updatedAt" = NOW() WHERE id = $2 RETURNING *`,
      [status, id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    if (rows[0].userId) {
      try {
        await createNotificationInternal(
          rows[0].userId,
          `Order Update: ${status.replace('_', ' ').toUpperCase()}`,
          `Your PetLink Store order #${String(rows[0].id).slice(0, 8).toUpperCase()} (${Number(rows[0].amount || 0).toLocaleString()} PKR) is now ${status.replace('_', ' ')}.`,
          'Order'
        );
      } catch {
        // Non-blocking
      }
    }

    return res.status(200).json({ success: true, order: rows[0] });
  } catch (error) {
    return res.status(500).json({ message: 'Error updating order status', error: error.message });
  }
};

// @desc    Unified payments & revenue ledger (Store Orders + Shelter Bookings)
// @route   GET /api/admin/payments
exports.getPaymentsLedgerAdmin = async (req, res) => {
  try {
    const admin = await verifyAdminRequester(req, res);
    if (!admin) return;

    const transactions = [];

    try {
      const { rows: orderRows } = await pool.query(`
        SELECT id, "customerName", "customerEmail", amount, currency, status,
               "paymentMethod", "stripeSessionId" AS "reference", "createdAt"
        FROM orders
        ORDER BY "createdAt" DESC
        LIMIT 100
      `);
      orderRows.forEach(o => {
        const isPaid = ['paid', 'delivered', 'shipped', 'confirmed_cod', 'processing'].includes((o.status || '').toLowerCase());
        transactions.push({
          id: o.id,
          source: 'Store Order',
          customer: o.customerName || o.customerEmail || 'Customer',
          amount: Number(o.amount) || 0,
          currency: o.currency || 'PKR',
          method: (o.paymentMethod || 'safepay').toUpperCase(),
          status: isPaid ? (o.status === 'confirmed_cod' ? 'COD Confirmed' : 'Paid') : (o.status || 'Pending'),
          paid: ['paid', 'delivered'].includes((o.status || '').toLowerCase()),
          reference: o.reference || String(o.id).slice(0, 8).toUpperCase(),
          createdAt: o.createdAt
        });
      });
    } catch (e) {
      console.warn('Admin payments orders warning:', e.message);
    }

    try {
      const { rows: bookingRows } = await pool.query(`
        SELECT b.id, b."totalAmount", b."paymentMethod", b."paymentStatus", b."paymentTracker",
               b.status, b."createdAt", u.name AS "ownerName", s.name AS "shelterName"
        FROM shelter_bookings b
        LEFT JOIN users u ON b."ownerId" = u.id
        LEFT JOIN shelter_profiles s ON b."shelterId" = s.id
        ORDER BY b."createdAt" DESC
        LIMIT 100
      `);
      bookingRows.forEach(b => {
        const isPaid = (b.paymentStatus || '').toLowerCase() === 'paid';
        transactions.push({
          id: b.id,
          source: `Shelter (${b.shelterName || 'Boarding'})`,
          customer: b.ownerName || 'Pet Parent',
          amount: Number(b.totalAmount) || 0,
          currency: 'PKR',
          method: b.paymentMethod || 'Cash at Shelter',
          status: isPaid ? 'Paid' : (b.status === 'Cancelled' || b.status === 'Rejected' ? b.status : 'Unpaid'),
          paid: isPaid,
          reference: b.paymentTracker || String(b.id).slice(0, 8).toUpperCase(),
          createdAt: b.createdAt
        });
      });
    } catch (e) {
      console.warn('Admin payments bookings warning:', e.message);
    }

    transactions.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const summary = transactions.reduce(
      (acc, tx) => {
        if (tx.paid) acc.paidTotal += tx.amount;
        else if (!['Cancelled', 'Rejected'].includes(tx.status)) acc.pendingTotal += tx.amount;

        if (tx.source === 'Store Order') acc.storeTotal += tx.amount;
        else acc.shelterTotal += tx.amount;

        if (String(tx.method).toLowerCase().includes('safepay')) acc.safepayTotal += tx.amount;
        return acc;
      },
      { paidTotal: 0, pendingTotal: 0, storeTotal: 0, shelterTotal: 0, safepayTotal: 0 }
    );

    return res.status(200).json({ summary, transactions });
  } catch (error) {
    return res.status(500).json({ message: 'Error loading payments ledger', error: error.message });
  }
};

// @desc    Broadcast a system announcement notification to users by role
// @route   POST /api/admin/notifications/broadcast
exports.broadcastNotificationAdmin = async (req, res) => {
  try {
    const admin = await verifyAdminRequester(req, res);
    if (!admin) return;

    const { targetRole = 'all', title, message, type = 'Announcement' } = req.body || {};
    if (!title || !title.trim() || !message || !message.trim()) {
      return res.status(400).json({ message: 'Title and message are required.' });
    }

    const where = targetRole === 'all' ? {} : { role: targetRole };
    const recipients = await prisma.user.findMany({
      where,
      select: { id: true }
    });

    if (recipients.length === 0) {
      return res.status(200).json({ success: true, sentCount: 0, message: 'No recipients matched.' });
    }

    const values = [];
    const placeholders = recipients.map((r, idx) => {
      const base = idx * 4;
      values.push(r.id, title.trim(), message.trim(), type);
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4})`;
    });

    await pool.query(
      `INSERT INTO notifications ("userId", title, message, type) VALUES ${placeholders.join(', ')}`,
      values
    );

    return res.status(201).json({
      success: true,
      sentCount: recipients.length,
      message: `Broadcast delivered to ${recipients.length} account(s).`
    });
  } catch (error) {
    return res.status(500).json({ message: 'Error sending broadcast notification', error: error.message });
  }
};

// @desc    Platform reports & breakdown summary
// @route   GET /api/admin/reports
exports.getReportsAdmin = async (req, res) => {
  try {
    const admin = await verifyAdminRequester(req, res);
    if (!admin) return;

    const [usersByRole, petsBySpecies, petsByStatus] = await Promise.all([
      prisma.user.groupBy({ by: ['role'], _count: { id: true } }),
      prisma.pet.groupBy({ by: ['species'], _count: { id: true } }),
      prisma.pet.groupBy({ by: ['activeStatus'], _count: { id: true } })
    ]);

    let ordersSummary = [];
    let bookingsSummary = [];
    let listingReports = [];

    try {
      const { rows } = await pool.query(`
        SELECT status, COUNT(*)::int AS count, COALESCE(SUM(amount), 0)::float AS total
        FROM orders GROUP BY status
      `);
      ordersSummary = rows || [];
    } catch { /* ignore if table absent */ }

    try {
      const { rows } = await pool.query(`
        SELECT status, COUNT(*)::int AS count, COALESCE(SUM("totalAmount"), 0)::float AS total
        FROM shelter_bookings GROUP BY status
      `);
      bookingsSummary = rows || [];
    } catch { /* ignore if table absent */ }

    try {
      listingReports = await prisma.listingReport.findMany({
        include: {
          pet: { select: { id: true, name: true, breed: true, activeStatus: true } },
          reporter: { select: { id: true, name: true, email: true } }
        },
        orderBy: { createdAt: 'desc' },
        take: 30
      });
    } catch { /* ignore if table absent */ }

    return res.status(200).json({
      generatedAt: new Date().toISOString(),
      usersByRole: usersByRole.map(r => ({ label: r.role, count: r._count.id })),
      petsBySpecies: petsBySpecies.map(r => ({ label: r.species || 'Other', count: r._count.id })),
      petsByStatus: petsByStatus.map(r => ({ label: r.activeStatus || 'ACTIVE', count: r._count.id })),
      ordersSummary,
      bookingsSummary,
      listingReports
    });
  } catch (error) {
    return res.status(500).json({ message: 'Error generating platform reports', error: error.message });
  }
};

// @desc    System integration & configuration status (boolean flags only, zero secrets)
// @route   GET /api/admin/system-status
exports.getSystemStatusAdmin = async (req, res) => {
  try {
    const admin = await verifyAdminRequester(req, res);
    if (!admin) return;

    return res.status(200).json({
      database: 'Supabase PostgreSQL (Connected)',
      cloudinaryConfigured: Boolean(process.env.CLOUDINARY_URL || (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY)),
      safepayConfigured: Boolean(process.env.SAFEPAY_API_KEY && process.env.SAFEPAY_SECRET_KEY),
      safepayEnv: (process.env.SAFEPAY_ENV || 'sandbox').toLowerCase(),
      tomtomConfigured: Boolean(process.env.TOMTOM_API_KEY),
      environment: process.env.NODE_ENV || 'development',
      serverTime: new Date().toISOString()
    });
  } catch (error) {
    return res.status(500).json({ message: 'Error fetching system status', error: error.message });
  }
};
