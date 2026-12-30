import AsyncStorage from '@react-native-async-storage/async-storage';

const AUTH_STORAGE_KEY = 'petlink_mobile_auth_v1';
const THEME_STORAGE_KEY = 'petlink_mobile_theme_v1';
const CART_STORAGE_PREFIX = 'petlink_mobile_cart_v1_';
const PRODUCT_WISHLIST_PREFIX = 'petlink_mobile_prod_wish_v1_';
const NOTIF_PREFS_PREFIX = 'petlink_mobile_notif_prefs_v1_';
const PRIVACY_PREFS_PREFIX = 'petlink_mobile_privacy_prefs_v1_';

/**
 * Strips any sensitive fields before persisting user profile metadata locally.
 */
function sanitizeUserForStorage(userObj) {
  if (!userObj || typeof userObj !== 'object') return null;
  const {
    password,
    resetPasswordToken,
    resetPasswordExpire,
    ...safeFields
  } = userObj;
  return safeFields;
}

export async function saveAuthSession(userObj) {
  try {
    const safeUser = sanitizeUserForStorage(userObj);
    if (!safeUser || !(safeUser._id || safeUser.id)) return;
    const payload = {
      user: safeUser,
      token: safeUser.token || null,
      savedAt: Date.now(),
    };
    await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(payload));
  } catch (err) {
    console.log('Storage saveAuthSession error:', err);
  }
}

export async function loadAuthSession() {
  try {
    const raw = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.user || !(parsed.user._id || parsed.user.id)) return null;
    return {
      user: {
        ...parsed.user,
        token: parsed.token || parsed.user.token || null,
      },
      token: parsed.token || parsed.user.token || null,
      savedAt: parsed.savedAt || 0,
    };
  } catch (err) {
    console.log('Storage loadAuthSession error:', err);
    return null;
  }
}

export async function clearAuthSession() {
  try {
    await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
  } catch (err) {
    console.log('Storage clearAuthSession error:', err);
  }
}

export async function saveThemeMode(mode) {
  try {
    if (mode !== 'light' && mode !== 'dark') return;
    await AsyncStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch (err) {
    console.log('Storage saveThemeMode error:', err);
  }
}

export async function loadThemeMode() {
  try {
    const mode = await AsyncStorage.getItem(THEME_STORAGE_KEY);
    if (mode === 'light' || mode === 'dark') return mode;
    return null;
  } catch (err) {
    console.log('Storage loadThemeMode error:', err);
    return null;
  }
}

function getCartKey(userId) {
  return `${CART_STORAGE_PREFIX}${userId ? String(userId) : 'guest'}`;
}

function sanitizeCartEntry(entry) {
  if (!entry || !entry.product || typeof entry.product !== 'object') return null;
  const prod = entry.product;
  const pid = prod._id || prod.id;
  const qty = Math.floor(Number(entry.quantity || 0));
  if (!pid || !Number.isFinite(qty) || qty <= 0) return null;
  return {
    quantity: Math.min(qty, 99),
    product: {
      _id: prod._id || pid,
      id: prod.id || pid,
      name: String(prod.name || 'Product'),
      brand: prod.brand || '',
      salePrice: prod.salePrice ?? null,
      regularPrice: prod.regularPrice ?? prod.price ?? 0,
      price: prod.price ?? prod.regularPrice ?? 0,
      images: Array.isArray(prod.images) ? prod.images.slice(0, 2) : [],
      image: prod.image || '',
      stockStatus: prod.stockStatus || 'In Stock',
      category: prod.category ? { _id: prod.category._id || prod.category.id, name: prod.category.name || '' } : null,
    },
  };
}

export async function saveCartItems(userId, cart) {
  try {
    const key = getCartKey(userId);
    const cleaned = Array.isArray(cart)
      ? cart.map(sanitizeCartEntry).filter(Boolean)
      : [];
    if (cleaned.length === 0) {
      await AsyncStorage.removeItem(key);
      return;
    }
    await AsyncStorage.setItem(
      key,
      JSON.stringify({ items: cleaned, updatedAt: Date.now() })
    );
  } catch (err) {
    console.log('Storage saveCartItems error:', err);
  }
}

export async function loadCartItems(userId) {
  try {
    const raw = await AsyncStorage.getItem(getCartKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed?.items) ? parsed.items : Array.isArray(parsed) ? parsed : [];
    const seen = new Set();
    const valid = [];
    for (const entry of list) {
      const clean = sanitizeCartEntry(entry);
      if (!clean) continue;
      const pid = String(clean.product._id || clean.product.id);
      if (seen.has(pid)) continue;
      seen.add(pid);
      valid.push(clean);
    }
    return valid;
  } catch (err) {
    console.log('Storage loadCartItems error:', err);
    return [];
  }
}

export async function clearCartItems(userId) {
  try {
    await AsyncStorage.removeItem(getCartKey(userId));
  } catch (err) {
    console.log('Storage clearCartItems error:', err);
  }
}

function getProductWishlistKey(userId) {
  return `${PRODUCT_WISHLIST_PREFIX}${userId ? String(userId) : 'guest'}`;
}

export async function saveProductWishlist(userId, ids) {
  try {
    const unique = Array.from(
      new Set((Array.isArray(ids) ? ids : []).filter(Boolean).map(String))
    );
    await AsyncStorage.setItem(getProductWishlistKey(userId), JSON.stringify(unique));
  } catch (err) {
    console.log('Storage saveProductWishlist error:', err);
  }
}

export async function loadProductWishlist(userId) {
  try {
    const raw = await AsyncStorage.getItem(getProductWishlistKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(new Set(parsed.filter(Boolean).map(String)));
  } catch (err) {
    console.log('Storage loadProductWishlist error:', err);
    return [];
  }
}

function getNotifPrefsKey(userId) {
  return `${NOTIF_PREFS_PREFIX}${userId ? String(userId) : 'guest'}`;
}

export async function saveNotificationPrefs(userId, prefs) {
  try {
    await AsyncStorage.setItem(getNotifPrefsKey(userId), JSON.stringify(prefs || {}));
    return { ok: true };
  } catch (err) {
    console.log('Storage saveNotificationPrefs error:', err);
    return { ok: false, error: 'Could not save notification preferences locally.' };
  }
}

export async function loadNotificationPrefs(userId) {
  try {
    const raw = await AsyncStorage.getItem(getNotifPrefsKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (err) {
    console.log('Storage loadNotificationPrefs error:', err);
    return null;
  }
}

function getPrivacyPrefsKey(userId) {
  return `${PRIVACY_PREFS_PREFIX}${userId ? String(userId) : 'guest'}`;
}

export async function savePrivacyPrefs(userId, prefs) {
  try {
    await AsyncStorage.setItem(getPrivacyPrefsKey(userId), JSON.stringify(prefs || {}));
    return { ok: true };
  } catch (err) {
    console.log('Storage savePrivacyPrefs error:', err);
    return { ok: false, error: 'Could not save privacy preferences locally.' };
  }
}

export async function loadPrivacyPrefs(userId) {
  try {
    const raw = await AsyncStorage.getItem(getPrivacyPrefsKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (err) {
    console.log('Storage loadPrivacyPrefs error:', err);
    return null;
  }
}
