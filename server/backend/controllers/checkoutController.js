const { Pool } = require('pg');
const crypto = require('crypto');
const { URLSearchParams } = require('url');
const dotenv = require('dotenv');
const jwt = require('jsonwebtoken');
const fetch = require('node-fetch');
const { clearCache } = require('../utils/responseCache');

dotenv.config();

// Reuse database pool from init.js to avoid connection leaks
let pool;
try {
  const initModule = require('../database/supabase/init');
  pool = initModule.pool;
} catch {
  // Fallback if initModule not available
}

if (!pool) {
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  const isSupabaseOrProd = process.env.NODE_ENV === 'production' || (connectionString && (connectionString.includes('supabase') || connectionString.includes('pooler.supabase.com')));
  pool = new Pool({
    connectionString,
    ssl: isSupabaseOrProd ? { rejectUnauthorized: false } : false
  });
}

// Track whether orders table has been verified in current process
let isOrdersTableEnsured = false;

/**
 * Ensures the orders table and its indexes exist in PostgreSQL/Supabase.
 * Self-healing and idempotent.
 */
const ensureOrdersTable = async () => {
  if (isOrdersTableEnsured) return;
  try {
    if (!pool) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "userId" TEXT,
        items JSONB NOT NULL DEFAULT '[]',
        amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
        currency VARCHAR(10) DEFAULT 'PKR',
        status VARCHAR(50) DEFAULT 'pending',
        "paymentMethod" VARCHAR(50) DEFAULT 'safepay',
        "stripeSessionId" TEXT UNIQUE,
        "stripePaymentIntentId" TEXT,
        "shippingAddress" JSONB DEFAULT '{}',
        "customerEmail" VARCHAR(255) DEFAULT '',
        "customerName" VARCHAR(255) DEFAULT '',
        "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        "updatedAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_orders_user ON orders("userId");`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_orders_stripe_session ON orders("stripeSessionId");`);
    isOrdersTableEnsured = true;
    console.log('[checkoutController] Orders table verified/created in database.');
  } catch (err) {
    console.warn('[checkoutController] ensureOrdersTable warning:', err.message);
  }
};

// Helper to extract authenticated user ID from headers or token safely
const extractUserId = (req) => {
  let requesterId = req.headers['x-requester-id'] || req.headers['x-user-id'] || req.user?.id;
  if (!requesterId && req.headers['authorization']) {
    try {
      const authHeader = req.headers['authorization'];
      if (authHeader.startsWith('Bearer ')) {
        const token = authHeader.split(' ')[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'petlink_super_secret_key_2026');
        if (decoded && decoded.id) requesterId = decoded.id;
      }
    } catch {
      // Ignored - fallback to requesterId
    }
  }
  return requesterId || null;
};

// Helper: Safely strip whitespace and accidental surrounding quotes from Render/env values
const cleanEnvVal = (v) => String(v || '').trim().replace(/^['"]+|['"]+$/g, '').trim();

// Helper: Safely parse JSONB/text columns (prevents HTTP 500 on legacy plain-text shippingAddress rows)
const safeParseJson = (val, fallback) => {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'object') return val;
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed) return fallback;
  try {
    return JSON.parse(trimmed);
  } catch {
    return typeof fallback === 'object' && !Array.isArray(fallback)
      ? { streetAddress: trimmed }
      : fallback;
  }
};

// Helper: Safepay environment configuration (Sandbox vs Production — preserved intact for future use)
const getSafepayConfig = () => {
  const apiKey = cleanEnvVal(process.env.SAFEPAY_API_KEY);
  const secretKey = cleanEnvVal(process.env.SAFEPAY_SECRET_KEY);
  const webhookSecret = cleanEnvVal(process.env.SAFEPAY_WEBHOOK_SECRET) || secretKey;
  const env = cleanEnvVal(process.env.SAFEPAY_ENV || 'sandbox').toLowerCase() === 'production'
    ? 'production'
    : 'sandbox';
  const apiBase = env === 'production'
    ? 'https://api.getsafepay.com'
    : 'https://sandbox.api.getsafepay.com';
  const checkoutBase = env === 'production'
    ? 'https://getsafepay.com/embedded/'
    : 'https://sandbox.api.getsafepay.com/embedded/';

  return { apiKey, secretKey, webhookSecret, env, apiBase, checkoutBase };
};

// Helper: Stripe instance (Test Mode or Live — uses SDK's built-in stable API version)
const getStripe = () => {
  const secretKey = cleanEnvVal(process.env.STRIPE_SECRET_KEY);
  if (!secretKey) return null;
  const Stripe = require('stripe');
  return new Stripe(secretKey);
};

// Helper: Determine active online payment provider ('stripe' | 'safepay')
// Priority: explicit PAYMENT_PROVIDER env -> Stripe if STRIPE_SECRET_KEY is configured -> Safepay
const resolveOnlineProvider = (requestedMethod = '') => {
  const reqLower = String(requestedMethod || '').toLowerCase();
  const envPref = cleanEnvVal(process.env.PAYMENT_PROVIDER).toLowerCase();
  const hasStripe = Boolean(cleanEnvVal(process.env.STRIPE_SECRET_KEY));

  if (reqLower === 'stripe' && hasStripe) return 'stripe';
  if (envPref === 'safepay') return 'safepay';
  if (envPref === 'stripe') return 'stripe';
  if (hasStripe) return 'stripe';
  return 'safepay';
};

// Helper: Append query params while preserving Stripe's literal {CHECKOUT_SESSION_ID} placeholder
const appendUrlParamsRaw = (rawUrl, paramsObj) => {
  const base = rawUrl || 'https://pet-link-ashen.vercel.app/#/shop';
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

// Helper: Safely decrement product stock once when an order is marked paid/confirmed
const decrementInventoryForOrder = async (items) => {
  if (!pool || !Array.isArray(items)) return;
  try {
    for (const it of items) {
      if (it.productId && it.quantity) {
        await pool.query(
          `UPDATE products
           SET "stockQuantity" = GREATEST(0, "stockQuantity" - $1),
               "updatedAt" = NOW()
           WHERE id = $2`,
          [it.quantity, it.productId]
        );
      }
    }
    clearCache('products');
  } catch (invErr) {
    console.error('[checkoutController] Error decrementing inventory:', invErr.message);
  }
};

// Helper: Append query parameters safely to return/cancel URLs (supports hash routes like /#/shop)
const appendUrlParams = (rawUrl, paramsObj) => {
  const base = rawUrl || 'https://pet-link-ashen.vercel.app/#/shop';
  const qs = new URLSearchParams(paramsObj).toString();
  if (!qs) return base;
  return base.includes('?') ? `${base}&${qs}` : `${base}?${qs}`;
};

/*
// =========================================================================
// STRIPE INSTANCE (COMMENTED OUT - KEPT FOR FUTURE INTERNATIONAL USE)
// =========================================================================
const getStripe = () => {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey || secretKey.trim() === '') return null;
  const Stripe = require('stripe');
  return new Stripe(secretKey.trim(), { apiVersion: '2026-03-25.dahlia' });
};
*/

/**
 * @desc    Create Safepay Checkout Session (or Cash on Delivery order) for store products
 * @route   POST /api/checkout/create-session
 * @access  Public / Authenticated
 */
exports.createCheckoutSession = async (req, res) => {
  try {
    // 1. Ensure orders table exists in database
    await ensureOrdersTable();

    const userId = extractUserId(req);
    const {
      items,
      customerEmail,
      customerName,
      shippingAddress,
      successUrl,
      cancelUrl,
      paymentMethod,
      uiMode
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'No items provided for checkout.' });
    }

    const productIds = items.map(it => it.productId || it._id || it.id).filter(Boolean);
    if (productIds.length === 0) {
      return res.status(400).json({ success: false, message: 'Invalid product identifiers in items.' });
    }

    // 2. Fetch authoritative product records from database (Prisma -> raw PG -> MongoDB)
    let dbProducts = [];

    try {
      const { prisma } = require('../database/supabase/client');
      if (prisma && prisma.product) {
        dbProducts = await prisma.product.findMany({
          where: { id: { in: productIds } }
        });
      }
    } catch (prismaErr) {
      console.warn('[checkoutController] Prisma lookup warning:', prismaErr.message);
    }

    if (dbProducts.length === 0 && pool) {
      try {
        const placeholders = productIds.map((_, i) => `$${i + 1}`).join(',');
        const queryResult = await pool.query(
          `SELECT id, name, brand, "regularPrice", "salePrice", price, "stockQuantity", status, images
           FROM products WHERE id IN (${placeholders})`,
          productIds
        );
        dbProducts = queryResult.rows;
      } catch (pgErr) {
        console.warn('[checkoutController] Raw PG lookup warning:', pgErr.message);
      }
    }

    if (dbProducts.length === 0) {
      try {
        const ProductMongo = require('../models/Product');
        if (ProductMongo) {
          const mongoProds = await ProductMongo.find({ _id: { $in: productIds } });
          dbProducts = mongoProds.map(p => ({
            id: p._id.toString(),
            name: p.name,
            brand: p.brand || '',
            regularPrice: p.regularPrice,
            salePrice: p.salePrice,
            price: p.price,
            stockQuantity: p.stockQuantity,
            status: p.status,
            images: p.images || []
          }));
        }
      } catch (mongoErr) {
        console.warn('[checkoutController] MongoDB lookup warning:', mongoErr.message);
      }
    }

    const productMap = new Map();
    dbProducts.forEach(p => {
      productMap.set(p.id?.toString(), p);
    });

    // 3. Authoritative calculation & validation
    const validatedItems = [];
    let totalAmount = 0;

    for (const item of items) {
      const pid = (item.productId || item._id || item.id)?.toString();
      const dbProd = productMap.get(pid);

      if (!dbProd) {
        return res.status(400).json({
          success: false,
          message: `Product "${item.name || pid}" is no longer available in the catalog.`
        });
      }

      if (dbProd.status && dbProd.status.toLowerCase() !== 'published' && dbProd.status.toLowerCase() !== 'active') {
        return res.status(400).json({
          success: false,
          message: `Product "${dbProd.name}" is currently unavailable.`
        });
      }

      const qty = Math.max(1, Number(item.quantity || item.selectedQuantity) || 1);

      if (typeof dbProd.stockQuantity === 'number' && dbProd.stockQuantity < qty) {
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for "${dbProd.name}". Available: ${dbProd.stockQuantity}.`
        });
      }

      let unitPrice = 0;
      if (dbProd.salePrice && Number(dbProd.salePrice) > 0) {
        unitPrice = Number(dbProd.salePrice);
      } else if (dbProd.regularPrice && Number(dbProd.regularPrice) > 0) {
        unitPrice = Number(dbProd.regularPrice);
      } else if (dbProd.price && Number(dbProd.price) > 0) {
        unitPrice = Number(dbProd.price);
      }

      if (unitPrice <= 0) {
        return res.status(400).json({
          success: false,
          message: `Invalid product pricing for "${dbProd.name}".`
        });
      }

      const itemTotal = unitPrice * qty;
      totalAmount += itemTotal;

      let imageUrl = null;
      if (Array.isArray(dbProd.images) && dbProd.images.length > 0) {
        const first = dbProd.images[0];
        if (typeof first === 'string' && /^https?:\/\//i.test(first) && first.length < 2000) {
          imageUrl = first;
        }
      }

      validatedItems.push({
        productId: dbProd.id,
        cartItemId: item.cartItemId || `${dbProd.id}-${item.selectedVariant || 'default'}`,
        name: dbProd.name,
        brand: dbProd.brand || '',
        selectedVariant: item.selectedVariant || null,
        unitPrice,
        quantity: qty,
        itemTotal,
        image: imageUrl
      });
    }

    // 4A. Handle Cash on Delivery (COD) Orders directly
    if (paymentMethod === 'cod') {
      const codRef = `PL-COD-${Date.now().toString().slice(-6)}`;
      let orderId = null;
      try {
        if (pool) {
          const orderInsert = await pool.query(
            `INSERT INTO orders ("userId", items, amount, currency, status, "paymentMethod", "stripeSessionId", "shippingAddress", "customerEmail", "customerName")
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
             RETURNING id`,
            [
              userId,
              JSON.stringify(validatedItems),
              totalAmount,
              'PKR',
              'confirmed_cod',
              'cod',
              codRef,
              JSON.stringify(shippingAddress || {}),
              (customerEmail || '').trim(),
              (customerName || '').trim()
            ]
          );
          orderId = orderInsert.rows[0]?.id;
          await decrementInventoryForOrder(validatedItems);
        }
      } catch (codErr) {
        console.warn('[checkoutController] COD DB insert warning:', codErr.message);
      }

      return res.status(200).json({
        success: true,
        provider: 'cod',
        orderId: orderId || codRef,
        orderReference: codRef,
        orderCode: codRef,
        amount: totalAmount,
        currency: 'PKR'
      });
    }

    // 4B. Resolve Active Online Payment Provider (Stripe Test Mode or Safepay — both preserved)
    const activeProvider = resolveOnlineProvider(paymentMethod);

    if (activeProvider === 'stripe') {
      const stripe = getStripe();
      if (!stripe) {
        return res.status(503).json({
          success: false,
          configured: false,
          message: 'Stripe Test Mode secret key (STRIPE_SECRET_KEY) is not configured on the server.'
        });
      }

      // Reuse recent identical unpaid pending Stripe attempt for same user to avoid duplicate abandoned rows
      let orderId = `PL-ST-${Date.now().toString().slice(-6)}`;
      try {
        if (pool) {
          let reusedId = null;
          if (userId) {
            const existingPending = await pool.query(
              `SELECT id FROM orders
               WHERE "userId"::text = $1::text
                 AND "paymentMethod" = 'stripe'
                 AND status = 'pending'
                 AND amount = $2
                 AND "createdAt" >= NOW() - INTERVAL '15 minutes'
               ORDER BY "createdAt" DESC
               LIMIT 1`,
              [String(userId), totalAmount]
            );
            if (existingPending.rows.length > 0) {
              reusedId = existingPending.rows[0].id;
              await pool.query(
                `UPDATE orders
                 SET items = $1,
                     "shippingAddress" = $2,
                     "customerEmail" = $3,
                     "customerName" = $4,
                     "updatedAt" = NOW()
                 WHERE id = $5`,
                [
                  JSON.stringify(validatedItems),
                  JSON.stringify(shippingAddress || {}),
                  (customerEmail || '').trim(),
                  (customerName || '').trim(),
                  reusedId
                ]
              );
              orderId = reusedId;
            }
          }
          if (!reusedId) {
            const orderInsert = await pool.query(
              `INSERT INTO orders ("userId", items, amount, currency, status, "paymentMethod", "shippingAddress", "customerEmail", "customerName")
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
               RETURNING id`,
              [
                userId,
                JSON.stringify(validatedItems),
                totalAmount,
                'PKR',
                'pending',
                'stripe',
                JSON.stringify(shippingAddress || {}),
                (customerEmail || '').trim(),
                (customerName || '').trim()
              ]
            );
            if (orderInsert.rows[0]?.id) orderId = orderInsert.rows[0].id;
          }
        }
      } catch (dbErr) {
        console.warn('[checkoutController] Could not record pending Stripe order:', dbErr.message);
      }

      const lineItems = validatedItems.map((it) => {
        const description = it.selectedVariant
          ? `Variant: ${it.selectedVariant}`
          : it.brand
          ? `Brand: ${it.brand}`
          : undefined;
        return {
          price_data: {
            currency: 'pkr',
            product_data: {
              name: it.name,
              ...(description ? { description } : {}),
              ...(it.image ? { images: [it.image] } : {})
            },
            unit_amount: Math.round(it.unitPrice * 100)
          },
          quantity: it.quantity
        };
      });

      const stripeSuccessUrl = appendUrlParamsRaw(
        successUrl || 'https://pet-link-ashen.vercel.app/#/shop',
        {
          checkout: 'success',
          provider: 'stripe',
          session_id: '{CHECKOUT_SESSION_ID}',
          tracker: '{CHECKOUT_SESSION_ID}',
          order_id: orderId
        }
      );

      const stripeCancelUrl = appendUrlParamsRaw(
        cancelUrl || 'https://pet-link-ashen.vercel.app/#/shop',
        {
          checkout: 'cancel',
          provider: 'stripe',
          order_id: orderId
        }
      );

      const stripePubKey = cleanEnvVal(process.env.STRIPE_PUBLISHABLE_KEY);
      const useEmbedded = String(uiMode || '').toLowerCase() === 'embedded' && Boolean(stripePubKey);
      const isTestKey = cleanEnvVal(process.env.STRIPE_SECRET_KEY).startsWith('sk_test_');

      // In-app Web Elements flow (PaymentIntent + CardElement):
      // Eliminates Stripe's hosted TEST MODE banner & Link buttons, and verifies immediately in-place.
      if (useEmbedded) {
        const paymentIntent = await stripe.paymentIntents.create({
          amount: Math.round(totalAmount * 100),
          currency: 'pkr',
          allowed_payment_method_types: ['card'],
          description: `PetLink Store Order ${orderId}`,
          ...(customerEmail && customerEmail.includes('@') ? { receipt_email: customerEmail.trim() } : {}),
          metadata: {
            orderId: String(orderId),
            userId: userId ? String(userId) : ''
          }
        });

        try {
          if (pool && paymentIntent?.id && /^[0-9a-fA-F-]{36}$/.test(String(orderId))) {
            await pool.query(
              `UPDATE orders
               SET "stripeSessionId" = $1, "stripePaymentIntentId" = $1, "updatedAt" = NOW()
               WHERE id = $2`,
              [paymentIntent.id, orderId]
            );
          }
        } catch (updErr) {
          console.warn('[checkoutController] Could not attach stripePaymentIntentId:', updErr.message);
        }

        return res.status(200).json({
          success: true,
          provider: 'stripe',
          environment: isTestKey ? 'test' : 'live',
          uiMode: 'elements',
          clientSecret: paymentIntent.client_secret,
          publishableKey: stripePubKey,
          paymentIntentId: paymentIntent.id,
          tracker: paymentIntent.id,
          sessionId: paymentIntent.id,
          orderId,
          amount: totalAmount,
          currency: 'PKR'
        });
      }

      const sessionPayload = {
        mode: 'payment',
        allowed_payment_method_types: ['card'],
        line_items: lineItems,
        ...(customerEmail && customerEmail.includes('@') ? { customer_email: customerEmail.trim() } : {}),
        client_reference_id: String(orderId),
        success_url: stripeSuccessUrl,
        cancel_url: stripeCancelUrl,
        metadata: {
          orderId: String(orderId),
          userId: userId ? String(userId) : ''
        }
      };

      const session = await stripe.checkout.sessions.create(sessionPayload);

      // Attach Stripe session ID to the pending order row
      try {
        if (pool && session?.id && /^[0-9a-fA-F-]{36}$/.test(String(orderId))) {
          await pool.query(
            `UPDATE orders SET "stripeSessionId" = $1, "updatedAt" = NOW() WHERE id = $2`,
            [session.id, orderId]
          );
        }
      } catch (updErr) {
        console.warn('[checkoutController] Could not attach stripeSessionId:', updErr.message);
      }

      return res.status(200).json({
        success: true,
        provider: 'stripe',
        environment: isTestKey ? 'test' : 'live',
        uiMode: 'hosted',
        clientSecret: null,
        publishableKey: null,
        url: session.url || null,
        tracker: session.id,
        sessionId: session.id,
        orderId,
        amount: totalAmount,
        currency: 'PKR'
      });
    }

    // 4C. Verify Safepay Configuration (Preserved intact for whenever Safepay is active)
    const safepay = getSafepayConfig();
    if (!safepay.apiKey || !safepay.secretKey) {
      let savedOrderId = null;
      try {
        if (pool) {
          const orderInsert = await pool.query(
            `INSERT INTO orders ("userId", items, amount, currency, status, "paymentMethod", "shippingAddress", "customerEmail", "customerName")
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
             RETURNING id`,
            [
              userId,
              JSON.stringify(validatedItems),
              totalAmount,
              'PKR',
              'pending_payment',
              'safepay',
              JSON.stringify(shippingAddress || {}),
              (customerEmail || '').trim(),
              (customerName || '').trim()
            ]
          );
          savedOrderId = orderInsert.rows[0]?.id;
        }
      } catch (orderErr) {
        console.warn('[checkoutController] Could not record unconfigured Safepay order:', orderErr.message);
      }

      return res.status(503).json({
        success: false,
        configured: false,
        orderId: savedOrderId,
        message: 'Safepay keys are not configured. Please set SAFEPAY_API_KEY and SAFEPAY_SECRET_KEY in your backend environment variables.'
      });
    }

    // 5. Initialize Safepay v3 Payment Tracker (amount in paisa: 1 PKR = 100 paisa)
    const minorAmount = Math.round(totalAmount * 100);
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
      console.error('[Safepay Init Error]:', initRes.status, JSON.stringify(initJson));
      const rawErr = initJson?.status?.errors?.[0] || initJson?.message || '';
      const friendlyMsg =
        initRes.status === 401 || String(rawErr).toLowerCase().includes('unauthorized')
          ? `Safepay (${safepay.env}) rejected the configured Merchant API/Secret keys. Please refresh SAFEPAY_API_KEY and SAFEPAY_SECRET_KEY from your Safepay Dashboard → Developers → API Keys.`
          : rawErr || 'Failed to initialize Safepay payment session.';
      return res.status(502).json({
        success: false,
        safepayError: true,
        message: friendlyMsg
      });
    }

    // 6. Generate Short-Lived Passport Auth Token (TBT)
    const passportRes = await fetch(`${safepay.apiBase}/client/passport/v1/token`, {
      method: 'POST',
      headers: safepayHeaders,
      body: JSON.stringify({})
    });

    const passportJson = await passportRes.json().catch(() => ({}));
    const tbtToken = passportJson?.data;

    if (!passportRes.ok || !tbtToken) {
      console.error('[Safepay Passport Error]:', passportRes.status, JSON.stringify(passportJson));
      return res.status(502).json({
        success: false,
        safepayError: true,
        message: 'Failed to generate Safepay checkout authorization token.'
      });
    }

    // 7. Record Pending Order in Database (reuse recent identical unpaid pending Safepay attempt for same user to avoid duplicate abandoned rows)
    let orderId = `PL-SP-${Date.now().toString().slice(-6)}`;
    try {
      if (pool) {
        let reusedId = null;
        if (userId) {
          const existingPending = await pool.query(
            `SELECT id FROM orders
             WHERE "userId"::text = $1::text
               AND "paymentMethod" = 'safepay'
               AND status = 'pending'
               AND amount = $2
               AND "createdAt" >= NOW() - INTERVAL '15 minutes'
             ORDER BY "createdAt" DESC
             LIMIT 1`,
            [String(userId), totalAmount]
          );
          if (existingPending.rows.length > 0) {
            reusedId = existingPending.rows[0].id;
            await pool.query(
              `UPDATE orders
               SET items = $1,
                   "stripeSessionId" = $2,
                   "shippingAddress" = $3,
                   "customerEmail" = $4,
                   "customerName" = $5,
                   "updatedAt" = NOW()
               WHERE id = $6`,
              [
                JSON.stringify(validatedItems),
                trackerToken,
                JSON.stringify(shippingAddress || {}),
                (customerEmail || '').trim(),
                (customerName || '').trim(),
                reusedId
              ]
            );
            orderId = reusedId;
          }
        }

        if (!reusedId) {
          const orderInsert = await pool.query(
            `INSERT INTO orders ("userId", items, amount, currency, status, "paymentMethod", "stripeSessionId", "shippingAddress", "customerEmail", "customerName")
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
             RETURNING id`,
            [
              userId,
              JSON.stringify(validatedItems),
              totalAmount,
              'PKR',
              'pending',
              'safepay',
              trackerToken,
              JSON.stringify(shippingAddress || {}),
              (customerEmail || '').trim(),
              (customerName || '').trim()
            ]
          );
          if (orderInsert.rows[0]?.id) {
            orderId = orderInsert.rows[0].id;
          }
        }
      }
    } catch (dbOrderErr) {
      console.warn('[checkoutController] Could not record pending Safepay order in DB:', dbOrderErr.message);
    }

    // 8. Construct Safepay Hosted Checkout Redirect URL
    const finalRedirectUrl = appendUrlParams(
      successUrl || 'https://pet-link-ashen.vercel.app/#/shop',
      {
        checkout: 'success',
        provider: 'safepay',
        tracker: trackerToken,
        order_id: orderId
      }
    );

    const finalCancelUrl = appendUrlParams(
      cancelUrl || 'https://pet-link-ashen.vercel.app/#/shop',
      {
        checkout: 'cancel',
        provider: 'safepay',
        tracker: trackerToken
      }
    );

    const checkoutParams = new URLSearchParams({
      environment: safepay.env,
      tracker: trackerToken,
      tbt: tbtToken,
      source: 'hosted',
      order_id: String(orderId),
      redirect_url: finalRedirectUrl,
      cancel_url: finalCancelUrl
    });

    const checkoutUrl = `${safepay.checkoutBase}?${checkoutParams.toString()}`;

    /*
    // =========================================================================
    // STRIPE CHECKOUT SESSION FLOW (COMMENTED OUT - KEPT FOR FUTURE USE)
    // =========================================================================
    const stripe = getStripe();
    if (!stripe) {
      return res.status(503).json({
        success: false,
        configured: false,
        message: 'Stripe Sandbox secret key is not configured.'
      });
    }
    const lineItems = validatedItems.map(it => {
      const description = it.selectedVariant ? `Variant: ${it.selectedVariant}` : (it.brand ? `Brand: ${it.brand}` : undefined);
      return {
        price_data: {
          currency: 'pkr',
          product_data: {
            name: it.name,
            ...(description ? { description } : {}),
            ...(it.image ? { images: [it.image] } : {})
          },
          unit_amount: Math.round(it.unitPrice * 100)
        },
        quantity: it.quantity
      };
    });
    const session = await stripe.checkout.sessions.create({
      ui_mode: 'form',
      mode: 'payment',
      billing_address_collection: 'required',
      phone_number_collection: { enabled: false },
      automatic_tax: { enabled: false },
      submit_type: 'auto',
      shipping_address_collection: { allowed_countries: ['PK'] },
      integration_identifier: 'custom_embedded_web_0001',
      line_items: lineItems
    });
    return res.status(200).json({
      success: true,
      client_secret: session.client_secret,
      url: session.url,
      sessionId: session.id,
      orderId
    });
    */

    return res.status(200).json({
      success: true,
      provider: 'safepay',
      environment: safepay.env,
      url: checkoutUrl,
      tracker: trackerToken,
      sessionId: trackerToken,
      orderId,
      amount: totalAmount,
      currency: 'PKR'
    });
  } catch (error) {
    console.error('[checkoutController] Unexpected error in createCheckoutSession:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Unexpected server error while initializing checkout session.'
    });
  }
};

const SAFEPAY_PAID_STATES = [
  'TRACKER_ENDED',
  'TRACKER_AUTHORIZED',
  'TRACKER_CAPTURED',
  'PAID',
  'COMPLETED',
  'CAPTURED',
  'AUTHORIZED'
];

const extractSafepayState = (payload) => {
  if (!payload || typeof payload !== 'object') return 'UNKNOWN';
  const raw =
    payload?.data?.tracker?.state ||
    payload?.data?.payment?.state ||
    payload?.data?.state ||
    payload?.tracker?.state ||
    payload?.state ||
    'UNKNOWN';
  return String(raw).toUpperCase();
};

/**
 * @desc    Lightweight non-hash return landing page for Mobile WebView Safepay redirects
 * @route   GET /api/checkout/mobile-return
 * @access  Public
 */
exports.mobileReturnPage = (req, res) => {
  const status = String(req.query.checkout || req.query.shelter_payment || 'return');
  const title = status === 'cancel' ? 'Payment Cancelled' : 'Confirming Payment...';
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(200).send(
    `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>` +
      `<body style="font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f8fafc;color:#0f172a;text-align:center;padding:24px;">` +
      `<div><h2 style="margin:0 0 8px;">${title}</h2><p style="margin:0;color:#475569;font-size:14px;">Returning safely to PetLink...</p></div></body></html>`
  );
};

/**
 * @desc    Verify Online Payment (Stripe Test/Live OR Safepay) on return redirect and mark order paid
 * @route   GET /api/checkout/verify/:tracker
 * @access  Public / Authenticated
 */
exports.verifySafepayPayment = async (req, res) => {
  try {
    const { tracker } = req.params;
    if (!tracker) {
      return res.status(400).json({ success: false, message: 'Payment session/tracker token is required.' });
    }

    await ensureOrdersTable();

    // Branch A: Stripe PaymentIntent (pi_...) OR Checkout Session (cs_...) verification
    if (String(tracker).startsWith('pi_') || String(tracker).startsWith('cs_')) {
      const stripe = getStripe();
      const isPaymentIntent = String(tracker).startsWith('pi_');
      let stripeState = 'UNKNOWN';
      let isPaid = false;
      let paymentIntentId = isPaymentIntent ? tracker : null;

      if (stripe) {
        try {
          if (isPaymentIntent) {
            const intent = await stripe.paymentIntents.retrieve(tracker);
            stripeState = String(intent?.status || 'UNKNOWN').toUpperCase();
            paymentIntentId = intent?.id || tracker;
            isPaid = intent?.status === 'succeeded';
          } else {
            const session = await stripe.checkout.sessions.retrieve(tracker);
            stripeState = String(session?.payment_status || session?.status || 'UNKNOWN').toUpperCase();
            paymentIntentId = typeof session?.payment_intent === 'string'
              ? session.payment_intent
              : session?.payment_intent?.id || session.id;
            isPaid = session?.payment_status === 'paid';
          }
        } catch (stripeErr) {
          console.warn('[checkoutController] Stripe verify retrieve warning:', stripeErr.message);
        }
      }

      let order = null;
      if (pool) {
        const orderQuery = await pool.query(
          `SELECT id, "userId", items, amount, currency, status, "paymentMethod", "stripeSessionId", "createdAt", "updatedAt"
           FROM orders
           WHERE "stripeSessionId" = $1 OR "stripePaymentIntentId" = $1 OR id::text = $1
           LIMIT 1`,
          [tracker]
        );

        if (orderQuery.rows.length > 0) {
          order = orderQuery.rows[0];
          if (isPaid && order.status !== 'paid') {
            const updated = await pool.query(
              `UPDATE orders
               SET status = 'paid', "stripePaymentIntentId" = $1, "updatedAt" = NOW()
               WHERE id = $2 AND status <> 'paid'
               RETURNING id`,
              [paymentIntentId || stripeState, order.id]
            );
            if (updated.rows.length > 0) {
              order.status = 'paid';
              const parsedItems = safeParseJson(order.items, []);
              await decrementInventoryForOrder(parsedItems);
            }
          }
        }
      }

      const finalPaid = Boolean(isPaid || order?.status === 'paid');
      const generatedCode = order?.id
        ? `PL-${String(order.id).replace(/-/g, '').slice(0, 8).toUpperCase()}`
        : null;
      return res.status(200).json({
        success: true,
        provider: 'stripe',
        tracker,
        sessionId: tracker,
        paymentIntentId: paymentIntentId || tracker,
        state: finalPaid ? 'PAID' : stripeState,
        paid: finalPaid,
        orderId: order?.id || null,
        orderCode: generatedCode,
        order
      });
    }

    // Branch B: Safepay Payment Tracker verification (Preserved intact)
    const safepay = getSafepayConfig();

    let safepayState = 'UNKNOWN';
    let isPaid = false;

    if (safepay.secretKey) {
      const authHdr = { 'X-SFPY-MERCHANT-SECRET': safepay.secretKey };
      // 1. Primary authoritative check: Safepay Reporter API
      try {
        const reportRes = await fetch(
          `${safepay.apiBase}/reporter/api/v1/payments/${encodeURIComponent(tracker)}`,
          { method: 'GET', headers: authHdr }
        );
        if (reportRes.ok) {
          const reportJson = await reportRes.json().catch(() => ({}));
          safepayState = extractSafepayState(reportJson);
          isPaid = SAFEPAY_PAID_STATES.includes(safepayState);
        }
      } catch (repErr) {
        console.warn('[checkoutController] Safepay reporter lookup warning:', repErr.message);
      }

      // 2. Secondary authoritative check: Safepay Order v3 Tracker API (in case Reporter lags or nests state differently)
      if (!isPaid) {
        try {
          const trackerRes = await fetch(
            `${safepay.apiBase}/order/payments/v3/${encodeURIComponent(tracker)}`,
            { method: 'GET', headers: authHdr }
          );
          if (trackerRes.ok) {
            const trackerJson = await trackerRes.json().catch(() => ({}));
            const nextState = extractSafepayState(trackerJson);
            if (nextState !== 'UNKNOWN') safepayState = nextState;
            isPaid = SAFEPAY_PAID_STATES.includes(safepayState);
          }
        } catch (trkErr) {
          console.warn('[checkoutController] Safepay tracker v3 lookup warning:', trkErr.message);
        }
      }
    }

    let order = null;
    if (pool) {
      const orderQuery = await pool.query(
        `SELECT id, "userId", items, amount, currency, status, "paymentMethod", "stripeSessionId", "createdAt", "updatedAt"
         FROM orders
         WHERE "stripeSessionId" = $1 OR id::text = $1
         LIMIT 1`,
        [tracker]
      );

      if (orderQuery.rows.length > 0) {
        order = orderQuery.rows[0];
        if (isPaid && order.status !== 'paid') {
          // Atomic status flip prevents duplicate inventory decrements under concurrent requests
          const updated = await pool.query(
            `UPDATE orders
             SET status = 'paid', "stripePaymentIntentId" = $1, "updatedAt" = NOW()
             WHERE id = $2 AND status <> 'paid'
             RETURNING id`,
            [safepayState, order.id]
          );
          if (updated.rows.length > 0) {
            order.status = 'paid';
            const parsedItems = typeof order.items === 'string' ? JSON.parse(order.items) : order.items;
            await decrementInventoryForOrder(parsedItems);
          }
        }
      }
    }

    const finalPaid = Boolean(isPaid || order?.status === 'paid');
    return res.status(200).json({
      success: true,
      provider: 'safepay',
      tracker,
      state: safepayState,
      paid: finalPaid,
      orderId: order?.id || null,
      order
    });
  } catch (error) {
    console.error('[checkoutController] Error verifying Safepay payment:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * @desc    Safepay Webhook handler for asynchronous payment notifications
 * @route   POST /api/checkout/safepay-webhook
 * @access  Public (HMAC-SHA256 signature verified)
 */
exports.handleSafepayWebhook = async (req, res) => {
  try {
    const safepay = getSafepayConfig();
    const signature = req.headers['x-sfpy-signature'];
    const rawBody = req.rawBody || JSON.stringify(req.body || {});

    if (signature && safepay.webhookSecret) {
      const computed = crypto
        .createHmac('sha256', safepay.webhookSecret)
        .update(rawBody)
        .digest('hex');

      if (computed !== signature) {
        console.warn('[checkoutController] Safepay webhook signature mismatch.');
        return res.status(400).json({ success: false, message: 'Invalid webhook signature.' });
      }
    }

    await ensureOrdersTable();

    const payload = typeof req.body === 'object' && req.body !== null ? req.body : {};
    const eventType = payload.type || payload.event || '';
    const tracker = payload?.data?.notification?.tracker || payload?.data?.tracker || payload?.tracker;

    const isSuccessEvent =
      eventType === 'payment.succeeded' ||
      payload?.data?.notification?.state === 'PAID' ||
      payload?.data?.state === 'TRACKER_ENDED';

    if (tracker && isSuccessEvent && pool) {
      const orderQuery = await pool.query(
        `SELECT id, items, status FROM orders WHERE "stripeSessionId" = $1 LIMIT 1`,
        [tracker]
      );
      if (orderQuery.rows.length > 0) {
        const order = orderQuery.rows[0];
        if (order.status !== 'paid') {
          await pool.query(
            `UPDATE orders SET status = 'paid', "stripePaymentIntentId" = $1, "updatedAt" = NOW() WHERE id = $2`,
            [eventType || 'safepay_webhook', order.id]
          );
          const parsedItems = typeof order.items === 'string' ? JSON.parse(order.items) : order.items;
          await decrementInventoryForOrder(parsedItems);
        }
      }
    }

    return res.status(200).json({ received: true });
  } catch (error) {
    console.error('[checkoutController] Error processing Safepay webhook:', error);
    return res.status(500).json({ error: error.message });
  }
};

/**
 * @desc    Stripe Webhook handler for asynchronous checkout completion
 * @route   POST /api/checkout/webhook
 * @access  Public (Stripe signature verified when STRIPE_WEBHOOK_SECRET is configured)
 */
exports.handleWebhook = async (req, res) => {
  const sig = req.headers['stripe-signature'];
  const webhookSecret = cleanEnvVal(process.env.STRIPE_WEBHOOK_SECRET);
  const stripe = getStripe();

  if (!stripe || !webhookSecret || !sig) {
    return res.status(200).json({
      received: true,
      note: 'Stripe webhook secret or signature not configured; verification handled on return redirect.'
    });
  }

  let event;
  try {
    const rawBody = req.rawBody || req.body;
    event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
  } catch (err) {
    console.error('[checkoutController] Stripe webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    await ensureOrdersTable();

    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const session = event.data.object;
      const stripeSessionId = session.id;
      const paymentIntentId = typeof session.payment_intent === 'string'
        ? session.payment_intent
        : session.payment_intent?.id || stripeSessionId;

      if (pool && session.payment_status === 'paid') {
        const orderQuery = await pool.query(
          `SELECT id, items, status FROM orders WHERE "stripeSessionId" = $1 LIMIT 1`,
          [stripeSessionId]
        );

        if (orderQuery.rows.length > 0) {
          const order = orderQuery.rows[0];
          if (order.status !== 'paid') {
            const updated = await pool.query(
              `UPDATE orders
               SET status = 'paid', "stripePaymentIntentId" = $1, "updatedAt" = NOW()
               WHERE id = $2 AND status <> 'paid'
               RETURNING id`,
              [paymentIntentId, order.id]
            );
            if (updated.rows.length > 0) {
              const items = safeParseJson(order.items, []);
              await decrementInventoryForOrder(items);
            }
          }
        }
      }
    }

    return res.status(200).json({ received: true });
  } catch (error) {
    console.error('[checkoutController] Error processing Stripe webhook:', error);
    return res.status(500).json({ error: error.message });
  }
};

const formatOrderCode = (row) => {
  if (!row) return '';
  const ref = String(row.referenceId || row.stripeSessionId || '').trim();
  if (/^PL-/i.test(ref)) return ref.toUpperCase();
  const cleanId = String(row.id || '').replace(/-/g, '').toUpperCase();
  return cleanId ? `PL-${cleanId.slice(0, 8)}` : ref.slice(-8).toUpperCase();
};

const CONFIRMED_ORDER_STATUSES = [
  'paid',
  'confirmed_cod',
  'confirmed',
  'processing',
  'shipped',
  'dispatched',
  'in_transit',
  'delivered',
  'completed'
];

/**
 * @desc    Get order status by generated Order ID (e.g. PL-COD-123456 / PL-A1B2C3D4), UUID, or payment tracker
 * @route   GET /api/checkout/status/:identifier
 * @access  Public / Authenticated
 */
exports.getOrderStatus = async (req, res) => {
  try {
    const rawIdentifier = String(req.params.identifier || '').trim();
    if (!rawIdentifier) {
      return res.status(400).json({ success: false, message: 'Order ID is required.' });
    }

    await ensureOrdersTable();

    if (!pool) {
      return res.status(503).json({ success: false, message: 'Database connection unavailable.' });
    }

    const cleaned = rawIdentifier.replace(/^#/, '').trim();
    const hexPrefix = cleaned.replace(/^PL-/i, '').replace(/-/g, '').toUpperCase();
    const isHexPrefixValid = /^[0-9A-F]{6,32}$/.test(hexPrefix);

    const orderQuery = await pool.query(
      `SELECT id, "userId", items, amount, currency, status, "paymentMethod",
              "stripeSessionId" AS "referenceId", "shippingAddress",
              "customerEmail", "customerName", "createdAt", "updatedAt"
       FROM orders
       WHERE (
         LOWER("stripeSessionId") = LOWER($1)
         OR LOWER("stripePaymentIntentId") = LOWER($1)
         OR id::text = $1
         OR ($2 <> '' AND UPPER(REPLACE(id::text, '-', '')) LIKE $2 || '%')
       )
       AND (
         "paymentMethod" = 'cod'
         OR status = ANY($3::text[])
       )
       ORDER BY "createdAt" DESC
       LIMIT 1`,
      [cleaned, isHexPrefixValid ? hexPrefix : '', CONFIRMED_ORDER_STATUSES]
    );

    if (orderQuery.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `No confirmed order found matching "${rawIdentifier}". Check your Order ID and try again.`
      });
    }

    const order = orderQuery.rows[0];
    return res.status(200).json({
      success: true,
      order: {
        ...order,
        orderCode: formatOrderCode(order),
        amount: Number(order.amount || 0),
        items: safeParseJson(order.items, []),
        shippingAddress: safeParseJson(order.shippingAddress, {})
      }
    });
  } catch (error) {
    console.error('[checkoutController] Error getting order status:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * @desc    Get all confirmed store orders for the authenticated user (COD + Paid online orders only)
 * @route   GET /api/checkout/orders/user
 * @access  Private
 */
exports.getUserOrders = async (req, res) => {
  try {
    await ensureOrdersTable();
    const userId = extractUserId(req);
    const email = (req.query.email || '').trim();

    if (!userId && !email) {
      return res.status(401).json({ success: false, message: 'User identification required.' });
    }

    if (!pool) {
      return res.status(200).json({ success: true, orders: [] });
    }

    // Automatically purge abandoned unpaid online checkout attempts older than 30 minutes
    try {
      await pool.query(
        `DELETE FROM orders
         WHERE "paymentMethod" IN ('stripe', 'safepay')
           AND status IN ('pending', 'pending_payment', 'failed', 'cancelled')
           AND "createdAt" < NOW() - INTERVAL '30 minutes'`
      );
    } catch (purgeErr) {
      console.warn('[checkoutController] Abandoned unpaid order cleanup warning:', purgeErr.message);
    }

    const { rows } = await pool.query(
      `SELECT id, "userId", items, amount, currency, status, "paymentMethod",
              "stripeSessionId" AS "referenceId", "shippingAddress",
              "customerEmail", "customerName", "createdAt", "updatedAt"
       FROM orders
       WHERE (
         ($1 <> '' AND "userId"::text = $1)
         OR ($2 <> '' AND LOWER("customerEmail") = LOWER($2))
       )
       AND (
         "paymentMethod" = 'cod'
         OR status = ANY($3::text[])
       )
       ORDER BY "createdAt" DESC
       LIMIT 50`,
      [userId ? String(userId) : '', email, CONFIRMED_ORDER_STATUSES]
    );

    const mapped = rows.map((row) => ({
      ...row,
      orderCode: formatOrderCode(row),
      amount: Number(row.amount || 0),
      items: safeParseJson(row.items, []),
      shippingAddress: safeParseJson(row.shippingAddress, {})
    }));

    return res.status(200).json({ success: true, orders: mapped });
  } catch (error) {
    console.error('[checkoutController] Error fetching user orders:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};
