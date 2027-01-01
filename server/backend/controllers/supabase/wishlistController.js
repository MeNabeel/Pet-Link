const { prisma } = require('../../database/supabase/client');
const { pool } = require('../../database/supabase/init');

let productWishlistReady = false;
const ensureProductWishlistTable = async () => {
  if (productWishlistReady || !pool) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS product_wishlist (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "userId" VARCHAR(255) NOT NULL,
        "productId" VARCHAR(255) NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        UNIQUE ("userId", "productId")
      );
      CREATE INDEX IF NOT EXISTS idx_product_wishlist_user ON product_wishlist ("userId");
    `);
    productWishlistReady = true;
  } catch (err) {
    console.warn('[wishlistController] ensureProductWishlistTable warning:', err.message);
  }
};

// @desc    Add pet to user wishlist
// @route   POST /api/wishlist/add
// @access  Public
exports.addToWishlist = async (req, res) => {
  try {
    const { userId, petId } = req.body;
    if (!userId || !petId) {
      return res.status(400).json({ success: false, message: 'Please provide user and pet identifier parameters' });
    }

    // Verify pet exists and is in the marketplace
    const pet = await prisma.pet.findUnique({ where: { id: petId } });
    if (!pet || !['FOR_SALE', 'FOR_ADOPTION'].includes(pet.activeStatus)) {
      return res.status(400).json({ success: false, message: 'Only active marketplace listings can be saved to wishlist' });
    }

    // Create unique wishlist record
    const savedItem = await prisma.wishlist.upsert({
      where: {
        userId_petId: {
          userId,
          petId
        }
      },
      update: {},
      create: {
        userId,
        petId
      }
    });

    // Format response to match MongoDB structure
    const formattedItem = {
      _id: savedItem.id,
      user: savedItem.userId,
      pet: savedItem.petId,
      createdAt: savedItem.createdAt,
      updatedAt: savedItem.updatedAt
    };

    res.status(201).json({ success: true, message: 'Companion saved to your wishlist!', item: formattedItem });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to save to wishlist', error: error.message });
  }
};

// @desc    Remove pet from user wishlist
// @route   POST /api/wishlist/remove
// @access  Public
exports.removeFromWishlist = async (req, res) => {
  try {
    const { userId, petId } = req.body;
    if (!userId || !petId) {
      return res.status(400).json({ success: false, message: 'Please provide user and pet identifier parameters' });
    }

    await prisma.wishlist.deleteMany({
      where: {
        userId,
        petId
      }
    });
    res.status(200).json({ success: true, message: 'Companion removed from wishlist successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to remove from wishlist', error: error.message });
  }
};

// @desc    Get user wishlist with on-the-fly stale records purge
// @route   GET /api/wishlist/owner/:userId
// @access  Public
exports.getWishlist = async (req, res) => {
  try {
    const { userId } = req.params;

    // Load user's wishlist mappings, populate pet details & owners
    const items = await prisma.wishlist.findMany({
      where: { userId },
      include: {
        pet: {
          include: {
            owner: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                city: true,
                province: true,
                profilePic: true
              }
            }
          }
        }
      }
    });

    const validPets = [];
    const staleItemIds = [];

    // Purge records on-the-fly for pets no longer available
    for (const item of items) {
      if (!item.pet || !['FOR_SALE', 'FOR_ADOPTION'].includes(item.pet.activeStatus)) {
        staleItemIds.push(item.id);
      } else {
        // Map keys like id to _id to preserve frontend structure
        const mappedPet = {
          ...item.pet,
          _id: item.pet.id,
          owner: item.pet.owner ? { ...item.pet.owner, _id: item.pet.owner.id } : null
        };
        delete mappedPet.id;
        if (mappedPet.owner) delete mappedPet.owner.id;
        validPets.push(mappedPet);
      }
    }

    // Run clean up delete queries if any stale keys found
    if (staleItemIds.length > 0) {
      await prisma.wishlist.deleteMany({
        where: {
          id: {
            in: staleItemIds
          }
        }
      });
    }

    res.status(200).json({
      success: true,
      wishlist: validPets,
      purgedCount: staleItemIds.length
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to retrieve wishlist directory', error: error.message });
  }
};

// @desc    Add store product to user's synced product wishlist (Web + Mobile)
// @route   POST /api/wishlist/products/add
// @access  Public / Authenticated
exports.addProductToWishlist = async (req, res) => {
  try {
    const userId = String(req.body?.userId || req.headers['x-requester-id'] || '').trim();
    const productId = String(req.body?.productId || '').trim();
    if (!userId || !productId) {
      return res.status(400).json({ success: false, message: 'userId and productId are required.' });
    }

    await ensureProductWishlistTable();
    if (pool) {
      await pool.query(
        `INSERT INTO product_wishlist ("userId", "productId")
         VALUES ($1, $2)
         ON CONFLICT ("userId", "productId") DO NOTHING`,
        [userId, productId]
      );
    }

    return res.status(201).json({
      success: true,
      message: 'Product saved to favorites!',
      productId
    });
  } catch (error) {
    console.error('[wishlistController] addProductToWishlist error:', error.message);
    return res.status(500).json({ success: false, message: 'Failed to save product to favorites', error: error.message });
  }
};

// @desc    Remove store product from user's synced product wishlist (Web + Mobile)
// @route   POST /api/wishlist/products/remove
// @access  Public / Authenticated
exports.removeProductFromWishlist = async (req, res) => {
  try {
    const userId = String(req.body?.userId || req.headers['x-requester-id'] || '').trim();
    const productId = String(req.body?.productId || '').trim();
    if (!userId || !productId) {
      return res.status(400).json({ success: false, message: 'userId and productId are required.' });
    }

    await ensureProductWishlistTable();
    if (pool) {
      await pool.query(
        `DELETE FROM product_wishlist WHERE "userId" = $1 AND "productId" = $2`,
        [userId, productId]
      );
    }

    return res.status(200).json({
      success: true,
      message: 'Product removed from favorites',
      productId
    });
  } catch (error) {
    console.error('[wishlistController] removeProductFromWishlist error:', error.message);
    return res.status(500).json({ success: false, message: 'Failed to remove product from favorites', error: error.message });
  }
};

// @desc    Get user's synced store product favorites (returns both productIds and populated products)
// @route   GET /api/wishlist/products/owner/:userId
// @access  Public / Authenticated
exports.getProductWishlist = async (req, res) => {
  try {
    const userId = String(req.params.userId || req.headers['x-requester-id'] || '').trim();
    if (!userId || !pool) {
      return res.status(200).json({ success: true, productIds: [], products: [] });
    }

    await ensureProductWishlistTable();
    const { rows } = await pool.query(
      `SELECT pw."productId", p.id, p.name, p.brand, p."salePrice", p."regularPrice", p.price,
              p.images, p.stock, p."stockStatus", p.category, pw."createdAt" AS "savedAt"
       FROM product_wishlist pw
       INNER JOIN products p ON p.id::text = pw."productId"::text
       WHERE pw."userId" = $1
       ORDER BY pw."createdAt" DESC`,
      [userId]
    );

    const products = rows.map((r) => ({
      ...r,
      _id: r.id,
      images: typeof r.images === 'string' ? (() => { try { return JSON.parse(r.images); } catch { return []; } })() : (Array.isArray(r.images) ? r.images : [])
    }));
    const productIds = products.map((p) => String(p._id || p.id));

    return res.status(200).json({
      success: true,
      productIds,
      products
    });
  } catch (error) {
    console.error('[wishlistController] getProductWishlist error:', error.message);
    return res.status(500).json({ success: false, message: 'Failed to retrieve product favorites', error: error.message });
  }
};
