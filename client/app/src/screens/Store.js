import API_URL from '../config';
import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  View,
  Image,
  TouchableOpacity,
  FlatList,
  ScrollView,
  RefreshControl,
  Modal,
  Linking,
  Alert,
  AppState,
} from 'react-native';
import { Feather, FontAwesome } from '@expo/vector-icons';
import PetImage from '../components/PetImage';
import SafepayModal from '../components/SafepayModal';
import AddressSelector from '../components/AddressSelector';
import {
  loadCartItems,
  saveCartItems,
  clearCartItems,
  loadProductWishlist,
  saveProductWishlist,
} from '../utils/storage';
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
  FeedbackBanner,
  StatusStateCard,
  useUITheme,
} from '../components/ui';

export default function Store({
  user,
  onBack,
  initialMode,
  initialProductId,
  onConsumeInitialProduct,
  onOpenOrders,
  onOpenChat,
}) {
  const { tokens } = useUITheme();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [pets, setPets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState('');

  const [viewMode, setViewMode] = useState(initialMode || 'products'); // 'products' | 'pets'
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all'); // 'all' | 'SAVED' | categoryId
  const [priceSort, setPriceSort] = useState('default'); // 'default' | 'asc' | 'desc'
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [petFilter, setPetFilter] = useState('all'); // 'all' | 'FOR_ADOPTION' | 'FOR_SALE' | 'SAVED'
  const [wishlist, setWishlist] = useState([]); // persisted store product favorites
  const [petWishlist, setPetWishlist] = useState([]); // synced with /api/wishlist/owner/:userId
  const [petWishPending, setPetWishPending] = useState({});

  // Real shopping cart state (persisted via AsyncStorage)
  const [cart, setCart] = useState([]); // [{ product, quantity }]
  const [cartHydrated, setCartHydrated] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedPet, setSelectedPet] = useState(null);

  // Checkout state (Saved Addresses + manual fallback)
  const [paymentMethod, setPaymentMethod] = useState('cod'); // 'cod' | 'safepay'
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [isManualAddress, setIsManualAddress] = useState(false);
  const [shipName, setShipName] = useState(user?.name || '');
  const [shipPhone, setShipPhone] = useState(user?.phone || '');
  const [shipAddress, setShipAddress] = useState(user?.address || '');
  const [shipCity, setShipCity] = useState(user?.city || 'Lahore');
  const [checkingOut, setCheckingOut] = useState(false);
  const [toast, setToast] = useState(null);

  const userId = user?._id || user?.id || null;

  // Post-Checkout Modals:
  // 1) COD or Confirmed Safepay Order Receipt
  const [orderReceipt, setOrderReceipt] = useState(null);
  // 2) In-App Safepay WebView Session
  const [safepayPending, setSafepayPending] = useState(null); // { url, tracker, orderId, amount, items, addressText }

  useEffect(() => {
    if (initialMode) setViewMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (!initialProductId || products.length === 0) return;
    const match = products.find((p) => String(p._id || p.id) === String(initialProductId));
    if (match) {
      setViewMode('products');
      setSelectedProduct(match);
      if (onConsumeInitialProduct) onConsumeInitialProduct();
    }
  }, [initialProductId, products, onConsumeInitialProduct]);

  useEffect(() => {
    if (selectedProduct && Array.isArray(selectedProduct.variants) && selectedProduct.variants.length > 0) {
      const first = selectedProduct.variants[0];
      setSelectedVariant(typeof first === 'string' ? first : first?.name || null);
    } else {
      setSelectedVariant(null);
    }
  }, [selectedProduct]);

  const showToast = useCallback((type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3200);
  }, []);

  // Hydrate persisted Cart + Product Wishlist from AsyncStorage on startup / user switch
  useEffect(() => {
    let active = true;
    (async () => {
      const [savedCart, savedProdWish] = await Promise.all([
        loadCartItems(userId),
        loadProductWishlist(userId),
      ]);
      if (!active) return;
      setCart(savedCart);
      setWishlist(savedProdWish);
      setCartHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  // Persist cart immediately on every change after initial hydration
  useEffect(() => {
    if (!cartHydrated) return;
    saveCartItems(userId, cart);
  }, [cart, cartHydrated, userId]);

  // Sync Marketplace pet wishlist from backend /api/wishlist/owner/:userId on auth
  const fetchPetWishlist = useCallback(async () => {
    if (!userId) {
      setPetWishlist([]);
      return;
    }
    try {
      const headers = {};
      if (user?.token) headers.Authorization = `Bearer ${user.token}`;
      const res = await fetch(`${API_URL}/api/wishlist/owner/${encodeURIComponent(userId)}`, {
        headers,
      });
      if (!res.ok) return;
      const data = await res.json();
      const list = Array.isArray(data?.wishlist) ? data.wishlist : [];
      const uniqueIds = Array.from(
        new Set(list.map((p) => String(p._id || p.id || '')).filter(Boolean))
      );
      setPetWishlist(uniqueIds);
    } catch (err) {
      console.log('Mobile pet wishlist fetch error:', err);
    }
  }, [userId, user?.token]);

  // Sync Store product wishlist from backend /api/wishlist/products/owner/:userId (Web <-> Mobile live sync)
  const fetchProductWishlist = useCallback(async () => {
    if (!userId) return;
    try {
      const headers = { 'x-requester-id': String(userId) };
      if (user?.token) headers.Authorization = `Bearer ${user.token}`;
      const res = await fetch(`${API_URL}/api/wishlist/products/owner/${encodeURIComponent(userId)}`, {
        headers,
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success && Array.isArray(data.productIds)) {
        const uniqueIds = Array.from(new Set(data.productIds.map(String).filter(Boolean)));
        setWishlist(uniqueIds);
        saveProductWishlist(userId, uniqueIds);
      }
    } catch (err) {
      console.log('Mobile product wishlist fetch error:', err);
    }
  }, [userId, user?.token]);

  useEffect(() => {
    fetchPetWishlist();
    fetchProductWishlist();

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        fetchPetWishlist();
        fetchProductWishlist();
      }
    });
    return () => sub?.remove?.();
  }, [fetchPetWishlist, fetchProductWishlist]);

  const fetchData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setFetchError('');
    try {
      const [catRes, prodRes, marketRes] = await Promise.all([
        fetch(`${API_URL}/api/categories`).catch(() => null),
        fetch(`${API_URL}/api/products?status=Published&visibility=Public`).catch(() => null),
        fetch(`${API_URL}/api/marketplace`).catch(() => null),
      ]);

      if (!prodRes && !marketRes) {
        setFetchError('Unable to reach PetLink servers. Check your internet connection and retry.');
      } else if (prodRes && !prodRes.ok && marketRes && !marketRes.ok) {
        setFetchError('Could not load store and marketplace listings right now.');
      }

      if (catRes && catRes.ok) {
        const catData = await catRes.json();
        setCategories(Array.isArray(catData) ? catData.filter((c) => c.status === 'Active') : []);
      }
      if (prodRes && prodRes.ok) {
        const prodData = await prodRes.json();
        const liveProducts = Array.isArray(prodData) ? prodData : [];
        setProducts(liveProducts);

        // Reconcile persisted cart items against live catalog (refresh prices, drop removed items)
        if (liveProducts.length > 0) {
          const liveById = new Map(
            liveProducts.map((p) => [String(p._id || p.id), p])
          );
          setCart((prev) => {
            if (prev.length === 0) return prev;
            let removed = 0;
            const reconciled = [];
            for (const entry of prev) {
              const pid = String(entry.product?._id || entry.product?.id || '');
              const fresh = liveById.get(pid);
              if (fresh) {
                reconciled.push({ product: fresh, quantity: entry.quantity });
              } else {
                removed += 1;
              }
            }
            if (removed > 0) {
              showToast('error', `${removed} outdated cart item(s) were removed.`);
            }
            return reconciled;
          });
        }
      }
      if (marketRes && marketRes.ok) {
        const marketData = await marketRes.json();
        const petList = Array.isArray(marketData?.pets)
          ? marketData.pets
          : Array.isArray(marketData)
          ? marketData
          : [];
        setPets(petList);
      }
      if (isRefresh) {
        await Promise.all([fetchPetWishlist(), fetchProductWishlist()]);
      }
    } catch (err) {
      console.log('Mobile store/marketplace fetch error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [fetchPetWishlist, fetchProductWishlist, showToast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const toggleWishlist = async (id) => {
    const sid = String(id);
    const alreadySaved = wishlist.includes(sid);
    const optimisticNext = alreadySaved
      ? wishlist.filter((x) => x !== sid)
      : Array.from(new Set([...wishlist, sid]));

    setWishlist(optimisticNext);
    saveProductWishlist(userId, optimisticNext);

    if (!userId) return;
    try {
      const endpoint = alreadySaved ? '/api/wishlist/products/remove' : '/api/wishlist/products/add';
      const headers = { 'Content-Type': 'application/json', 'x-requester-id': String(userId) };
      if (user?.token) headers.Authorization = `Bearer ${user.token}`;
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ userId: String(userId), productId: sid }),
      });
      if (!res.ok) {
        throw new Error('Could not sync product favorite.');
      }
      showToast('success', alreadySaved ? 'Removed from favorites.' : 'Saved product to favorites.');
    } catch (err) {
      const rollback = alreadySaved
        ? Array.from(new Set([...optimisticNext, sid]))
        : optimisticNext.filter((x) => x !== sid);
      setWishlist(rollback);
      saveProductWishlist(userId, rollback);
      showToast('error', err.message || 'Favorite sync failed.');
    }
  };

  const togglePetWishlist = async (pet) => {
    const petId = String(pet._id || pet.id || '');
    if (!petId) return;
    if (!userId) {
      Alert.alert('Sign In Required', 'Please sign in to save pets to your wishlist.');
      return;
    }
    if (petWishPending[petId]) return;

    const alreadySaved = petWishlist.includes(petId);
    setPetWishPending((prev) => ({ ...prev, [petId]: true }));

    // Optimistic update without duplicates
    setPetWishlist((prev) =>
      alreadySaved ? prev.filter((id) => id !== petId) : Array.from(new Set([...prev, petId]))
    );

    try {
      const endpoint = alreadySaved ? '/api/wishlist/remove' : '/api/wishlist/add';
      const headers = { 'Content-Type': 'application/json' };
      if (user?.token) headers.Authorization = `Bearer ${user.token}`;
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ userId, petId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new Error(data.message || 'Could not update wishlist.');
      }
      showToast(
        'success',
        alreadySaved ? `Removed ${pet.name} from saved pets.` : `Saved ${pet.name} to wishlist.`
      );
    } catch (err) {
      // Rollback on network / conflict error
      setPetWishlist((prev) =>
        alreadySaved ? Array.from(new Set([...prev, petId])) : prev.filter((id) => id !== petId)
      );
      showToast('error', err.message || 'Wishlist sync failed. Please try again.');
    } finally {
      setPetWishPending((prev) => {
        const copy = { ...prev };
        delete copy[petId];
        return copy;
      });
    }
  };

  const handleSelectSavedAddress = useCallback((addr) => {
    if (!addr) return;
    const aid = String(addr.id || addr._id || '');
    const streetCombined = addr.apartment
      ? `${addr.streetAddress}, ${addr.apartment}`
      : addr.streetAddress || '';
    setSelectedAddressId(aid);
    setIsManualAddress(false);
    setShipName(addr.fullName || user?.name || '');
    setShipPhone(addr.phone || user?.phone || '');
    setShipAddress(streetCombined);
    setShipCity(addr.city || user?.city || 'Lahore');
  }, [user?.name, user?.phone, user?.city]);

  const handleUseManualAddress = useCallback(() => {
    setSelectedAddressId(null);
    setIsManualAddress(true);
  }, []);

  const addToCart = (product, variantLabel = null) => {
    const pid = String(product._id || product.id);
    setCart((prev) => {
      const exists = prev.find((i) => String(i.product._id || i.product.id) === pid);
      if (exists) {
        return prev.map((i) =>
          String(i.product._id || i.product.id) === pid
            ? { ...i, quantity: i.quantity + 1, selectedVariant: variantLabel || i.selectedVariant || null }
            : i
        );
      }
      return [...prev, { product, quantity: 1, selectedVariant: variantLabel || null }];
    });
    showToast('success', `Added ${product.name} to cart.`);
  };

  const updateCartQty = (pid, delta) => {
    const spid = String(pid);
    setCart((prev) =>
      prev
        .map((i) =>
          String(i.product._id || i.product.id) === spid ? { ...i, quantity: i.quantity + delta } : i
        )
        .filter((i) => i.quantity > 0)
    );
  };

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const cartSubtotal = cart.reduce(
    (sum, i) => sum + Number(i.product.salePrice || i.product.regularPrice || i.product.price || 0) * i.quantity,
    0
  );

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    if (!shipName.trim() || !shipAddress.trim() || !shipCity.trim() || !shipPhone.trim()) {
      Alert.alert('Missing Details', 'Please select a saved address or enter recipient name, phone, street address, and city.');
      return;
    }
    if (shipPhone.replace(/\D/g, '').length < 7) {
      Alert.alert('Invalid Phone', 'Please enter a valid contact phone number for delivery.');
      return;
    }

    setCheckingOut(true);
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (userId) headers['x-requester-id'] = userId;
      if (user?.token) headers.Authorization = `Bearer ${user.token}`;

      const payloadItems = cart.map((entry) => ({
        productId: entry.product._id || entry.product.id,
        name: entry.product.name,
        price: Number(entry.product.salePrice || entry.product.regularPrice || entry.product.price || 0),
        quantity: entry.quantity,
        selectedVariant: entry.selectedVariant || null,
        image: (entry.product.images && entry.product.images[0]) || entry.product.image || '',
      }));

      const shippingObj = {
        fullName: shipName.trim(),
        phone: shipPhone.trim(),
        streetAddress: shipAddress.trim(),
        address: shipAddress.trim(),
        city: shipCity.trim(),
      };
      const addressText = `${shippingObj.streetAddress}, ${shippingObj.city} (${shippingObj.phone})`;
      const mobileReturnUrl = `${API_URL}/api/checkout/mobile-return`;

      const res = await fetch(`${API_URL}/api/checkout/create-session`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          items: payloadItems,
          paymentMethod,
          customerEmail: user?.email || '',
          customerName: shippingObj.fullName,
          shippingAddress: shippingObj,
          successUrl: mobileReturnUrl,
          cancelUrl: mobileReturnUrl,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new Error(data.message || 'Unable to initialize checkout.');
      }

      // ONLINE CARD PAYMENT FLOW (Stripe Test Mode or Safepay): Open inside the app via in-app WebView modal
      if (paymentMethod === 'safepay') {
        const payUrl = data.url || data.checkoutUrl;
        const trackerToken = data.tracker || data.sessionId || '';
        if (!payUrl || !trackerToken) {
          throw new Error('Online payment session was incomplete (missing URL or session ID). Please try again.');
        }

        const pendingInfo = {
          provider: data.provider || 'stripe',
          url: payUrl,
          tracker: trackerToken,
          orderId: String(data.orderReference || data.orderId || `PL-CARD-${Date.now().toString().slice(-6)}`),
          amount: Number(data.amount || cartSubtotal),
          items: payloadItems,
          addressText,
        };

        setCartOpen(false);
        setSafepayPending(pendingInfo);
        return;
      }

      // CASH ON DELIVERY FLOW: Show complete Order Confirmation Receipt with real generated Order ID & tracking link
      const confirmedRef = String(
        data.orderCode || data.orderReference || data.orderId || `PL-COD-${Date.now().toString().slice(-6)}`
      );
      setCart([]);
      await clearCartItems(userId);
      setCartOpen(false);
      setOrderReceipt({
        orderId: confirmedRef,
        paymentMethod: 'Cash on Delivery',
        status: 'Confirmed • Preparing Dispatch',
        amount: Number(data.amount || cartSubtotal),
        items: payloadItems,
        addressText,
      });
    } catch (err) {
      Alert.alert('Checkout Error', err.message || 'Could not complete order.');
    } finally {
      setCheckingOut(false);
    }
  };

  const handleSafepayVerified = async (verifyData) => {
    if (!safepayPending) return;
    const providerLabel =
      (verifyData?.provider || safepayPending.provider) === 'stripe'
        ? 'Stripe Card (Verified)'
        : 'Safepay Pakistan (Verified)';
    setCart([]);
    await clearCartItems(userId);
    setOrderReceipt({
      orderId: String(verifyData?.orderCode || verifyData?.orderId || safepayPending.orderId),
      paymentMethod: providerLabel,
      status: 'Paid • Preparing Dispatch',
      amount: safepayPending.amount,
      items: safepayPending.items,
      addressText: safepayPending.addressText,
    });
    setSafepayPending(null);
  };

  const filteredProducts = products
    .filter((p) => {
      const pid = String(p._id || p.id);
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        (p.name || '').toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q);
      if (selectedCategory === 'SAVED') {
        return matchesSearch && wishlist.includes(pid);
      }
      const catId = p.category?._id || p.category?.id || p.categoryId;
      const matchesCat = selectedCategory === 'all' || String(catId) === String(selectedCategory);
      return matchesSearch && matchesCat;
    })
    .sort((a, b) => {
      if (priceSort === 'default') return 0;
      const pa = Number(a.salePrice || a.regularPrice || a.price || 0);
      const pb = Number(b.salePrice || b.regularPrice || b.price || 0);
      return priceSort === 'asc' ? pa - pb : pb - pa;
    });

  const filteredPets = pets.filter((p) => {
    const status = String(p.activeStatus || '').toUpperCase();
    const petId = String(p._id || p.id || '');
    if (petFilter === 'SAVED') {
      if (!petWishlist.includes(petId)) return false;
    } else if (petFilter !== 'all' && status !== petFilter) {
      return false;
    }
    const q = search.trim().toLowerCase();
    return (
      !q ||
      (p.name || '').toLowerCase().includes(q) ||
      (p.breed || '').toLowerCase().includes(q) ||
      (p.species || '').toLowerCase().includes(q) ||
      (p.city || '').toLowerCase().includes(q)
    );
  });

  const renderProductCard = ({ item }) => {
    const pid = String(item._id || item.id);
    const price = Number(item.salePrice || item.regularPrice || item.price || 0);
    const regPrice = Number(item.regularPrice || 0);
    const isWish = wishlist.includes(pid);
    const imgUri = (item.images && item.images[0]) || item.image;
    const qtyInCart = cart.find((c) => String(c.product._id || c.product.id) === pid)?.quantity || 0;

    return (
      <Card p="sm" style={styles.gridItemCard}>
        <TouchableOpacity activeOpacity={0.9} onPress={() => setSelectedProduct(item)}>
          <View style={[styles.mediaWrap, { backgroundColor: tokens.surfaceSubtle }]}>
            {imgUri ? (
              <Image source={{ uri: imgUri }} style={styles.cardImg} />
            ) : (
              <Feather name="package" size={28} color={tokens.textMuted} />
            )}
            <TouchableOpacity
              style={[styles.wishCircle, { backgroundColor: tokens.surface }]}
              onPress={() => toggleWishlist(pid)}
            >
              <FontAwesome
                name={isWish ? 'heart' : 'heart-o'}
                size={13}
                color={isWish ? tokens.danger : tokens.textMuted}
              />
            </TouchableOpacity>
          </View>

          <VStack space="xs" style={{ marginTop: 8 }}>
            <UIText size="2xs" bold tone="primary" numberOfLines={1}>
              {(item.brand || item.category?.name || 'PETLINK').toUpperCase()}
            </UIText>
            <Heading size="xs" numberOfLines={1}>{item.name}</Heading>
            <HStack align="baseline" space="xs">
              <UIText size="sm" bold tone="primary">PKR {price.toLocaleString()}</UIText>
              {item.salePrice && regPrice > price ? (
                <UIText size="2xs" tone="muted" style={{ textDecorationLine: 'line-through' }}>
                  {regPrice.toLocaleString()}
                </UIText>
              ) : null}
            </HStack>
          </VStack>
        </TouchableOpacity>

        {qtyInCart > 0 ? (
          <View
            style={[
              styles.cardQtyBar,
              {
                backgroundColor: tokens.primarySoft,
                borderColor: tokens.primaryBorder,
              },
            ]}
          >
            <TouchableOpacity
              style={[styles.cardQtyBtn, { backgroundColor: tokens.primary }]}
              onPress={() => updateCartQty(pid, -1)}
              accessibilityLabel="Decrease quantity"
            >
              <Feather name="minus" size={14} color="#FFFFFF" />
            </TouchableOpacity>
            <UIText size="sm" bold tone="primary" style={{ minWidth: 26, textAlign: 'center' }}>
              {qtyInCart}
            </UIText>
            <TouchableOpacity
              style={[styles.cardQtyBtn, { backgroundColor: tokens.primary }]}
              onPress={() => updateCartQty(pid, 1)}
              accessibilityLabel="Increase quantity"
            >
              <Feather name="plus" size={14} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        ) : (
          <UIButton
            title="Add to Cart"
            size="sm"
            leftIcon="shopping-cart"
            onPress={() => addToCart(item)}
            fullWidth
            style={{ marginTop: 10 }}
          />
        )}
      </Card>
    );
  };

  const renderPetCard = ({ item }) => {
    const isAdoption = item.activeStatus === 'FOR_ADOPTION';
    const petPrice = Number(item.price || item.adoptionFee || 0);
    const petId = String(item._id || item.id || '');
    const isPetSaved = petWishlist.includes(petId);
    return (
      <Card p="sm" style={styles.gridItemCard}>
        <TouchableOpacity activeOpacity={0.9} onPress={() => setSelectedPet(item)}>
          <View style={[styles.mediaWrap, { backgroundColor: tokens.surfaceSubtle }]}>
            <PetImage src={item.image} imageSettings={item.imageSettings} type="card" style={{ height: 118 }} />
            <View style={{ position: 'absolute', top: 6, left: 6 }}>
              <Badge
                label={isAdoption ? 'Adoption' : 'For Sale'}
                action={isAdoption ? 'success' : 'info'}
              />
            </View>
            <TouchableOpacity
              style={[styles.wishCircle, { backgroundColor: tokens.surface }]}
              onPress={() => togglePetWishlist(item)}
              disabled={Boolean(petWishPending[petId])}
              accessibilityLabel={isPetSaved ? 'Remove pet from wishlist' : 'Save pet to wishlist'}
            >
              <FontAwesome
                name={isPetSaved ? 'heart' : 'heart-o'}
                size={13}
                color={isPetSaved ? tokens.danger : tokens.textMuted}
              />
            </TouchableOpacity>
          </View>

          <VStack space="xs" style={{ marginTop: 8 }}>
            <Heading size="sm" numberOfLines={1}>{item.name}</Heading>
            <UIText size="xs" tone="muted" numberOfLines={1}>
              {item.breed || item.species} {item.city ? `• ${item.city}` : ''}
            </UIText>
            <HStack justify="space-between" align="center">
              <UIText size="xs" bold tone={isAdoption ? 'success' : 'primary'}>
                {isAdoption ? 'Adoption' : petPrice > 0 ? `PKR ${petPrice.toLocaleString()}` : 'Contact Owner'}
              </UIText>
              {item.isVaccinated && <Badge label="Vax" action="success" />}
            </HStack>
          </VStack>
        </TouchableOpacity>

        <UIButton
          title="View Details"
          size="sm"
          action="outline"
          onPress={() => setSelectedPet(item)}
          fullWidth
          style={{ marginTop: 10 }}
        />
      </Card>
    );
  };

  return (
    <Box flex={1} bg="bg">
      {/* Top Header: Segmented Switch + Cart Button */}
      <Box px="lg" py="md" bg="surface" style={{ borderBottomWidth: 1, borderBottomColor: tokens.border }}>
        <VStack space="sm">
          <HStack justify="space-between" align="center" space="sm">
            <HStack
              space="xs"
              style={{
                flex: 1,
                backgroundColor: tokens.surfaceSubtle,
                padding: 4,
                borderRadius: 12,
              }}
            >
              {[
                { id: 'products', label: 'Pet Store', icon: 'shopping-bag' },
                { id: 'pets', label: `Marketplace (${pets.length})`, icon: 'heart' },
              ].map((t) => {
                const active = viewMode === t.id;
                return (
                  <TouchableOpacity
                    key={t.id}
                    style={[styles.segBtn, active && { backgroundColor: tokens.primary }]}
                    onPress={() => setViewMode(t.id)}
                  >
                    <Feather name={t.icon} size={13} color={active ? '#FFFFFF' : tokens.textMuted} />
                    <UIText size="xs" bold tone={active ? 'inverse' : 'secondary'}>
                      {t.label}
                    </UIText>
                  </TouchableOpacity>
                );
              })}
            </HStack>

            <TouchableOpacity
              style={[styles.cartBtn, { backgroundColor: tokens.primarySoft, borderColor: tokens.primaryBorder }]}
              onPress={() => setCartOpen(true)}
            >
              <Feather name="shopping-cart" size={18} color={tokens.primary} />
              {cartCount > 0 && (
                <View style={[styles.cartBadge, { backgroundColor: tokens.danger }]}>
                  <UIText size="2xs" bold tone="inverse">{cartCount}</UIText>
                </View>
              )}
            </TouchableOpacity>
          </HStack>

          <UIInput
            icon="search"
            value={search}
            onChangeText={setSearch}
            placeholder={viewMode === 'products' ? 'Search food, toys, accessories...' : 'Search breed, pet name, city...'}
          />

          {/* Filter Chips */}
          {viewMode === 'products' ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              <TouchableOpacity
                style={[
                  styles.filterChip,
                  { backgroundColor: selectedCategory === 'all' ? tokens.primary : tokens.surfaceSubtle },
                ]}
                onPress={() => setSelectedCategory('all')}
              >
                <UIText size="xs" bold tone={selectedCategory === 'all' ? 'inverse' : 'secondary'}>All Items</UIText>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.filterChip,
                  { backgroundColor: selectedCategory === 'SAVED' ? tokens.danger : tokens.surfaceSubtle },
                ]}
                onPress={() => setSelectedCategory('SAVED')}
              >
                <UIText size="xs" bold tone={selectedCategory === 'SAVED' ? 'inverse' : 'secondary'}>
                  Saved ({wishlist.length})
                </UIText>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: priceSort !== 'default' ? tokens.primarySoft : tokens.surfaceSubtle,
                    borderWidth: priceSort !== 'default' ? 1 : 0,
                    borderColor: tokens.primary,
                  },
                ]}
                onPress={() =>
                  setPriceSort((prev) => (prev === 'default' ? 'asc' : prev === 'asc' ? 'desc' : 'default'))
                }
              >
                <UIText size="xs" bold tone={priceSort !== 'default' ? 'primary' : 'secondary'}>
                  {priceSort === 'asc' ? 'Price: Low-High' : priceSort === 'desc' ? 'Price: High-Low' : 'Sort Price'}
                </UIText>
              </TouchableOpacity>
              {categories.map((cat) => {
                const cid = cat._id || cat.id;
                const active = selectedCategory === cid;
                return (
                  <TouchableOpacity
                    key={cid}
                    style={[
                      styles.filterChip,
                      { backgroundColor: active ? tokens.primary : tokens.surfaceSubtle },
                    ]}
                    onPress={() => setSelectedCategory(cid)}
                  >
                    <UIText size="xs" bold tone={active ? 'inverse' : 'secondary'}>{cat.name}</UIText>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {[
                { key: 'all', label: 'All Pets' },
                { key: 'FOR_ADOPTION', label: 'Adoption' },
                { key: 'FOR_SALE', label: 'For Sale' },
                { key: 'SAVED', label: `Saved (${petWishlist.length})` },
              ].map((f) => {
                const active = petFilter === f.key;
                return (
                  <TouchableOpacity
                    key={f.key}
                    style={[
                      styles.filterChip,
                      { backgroundColor: active ? tokens.primary : tokens.surfaceSubtle },
                    ]}
                    onPress={() => setPetFilter(f.key)}
                  >
                    <UIText size="xs" bold tone={active ? 'inverse' : 'secondary'}>{f.label}</UIText>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </VStack>
      </Box>

      {/* Inline Toast */}
      {toast ? (
        <FeedbackBanner
          type={toast.type === 'error' ? 'error' : 'success'}
          text={toast.text}
          style={{ marginHorizontal: 14, marginTop: 10 }}
        />
      ) : null}

      {/* Main Grid */}
      {loading ? (
        <View style={styles.skeletonGrid}>
          {[1, 2, 3, 4].map((k) => (
            <Card key={k} p="sm" style={styles.gridItemCard}>
              <SkeletonBox height={116} radius={12} />
              <SkeletonBox width="60%" height={11} style={{ marginTop: 10 }} />
              <SkeletonBox width="85%" height={14} style={{ marginTop: 6 }} />
              <SkeletonBox width="50%" height={13} style={{ marginTop: 6 }} />
              <SkeletonBox height={32} radius={10} style={{ marginTop: 10 }} />
            </Card>
          ))}
        </View>
      ) : fetchError && products.length === 0 && pets.length === 0 ? (
        <Box p="lg">
          <StatusStateCard
            icon="wifi-off"
            tone="danger"
            title="Could Not Load Catalog"
            description={fetchError}
            actionLabel="Retry"
            actionIcon="refresh-cw"
            onAction={() => fetchData(false)}
          />
        </Box>
      ) : (
        <FlatList
          data={viewMode === 'products' ? filteredProducts : filteredPets}
          keyExtractor={(item, idx) => String(item._id || item.id || idx)}
          numColumns={2}
          columnWrapperStyle={{ gap: 12 }}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => fetchData(true)} tintColor={tokens.primary} />
          }
          renderItem={viewMode === 'products' ? renderProductCard : renderPetCard}
          ListEmptyComponent={
            <Card p="2xl" variant="outline" style={{ marginTop: 24 }}>
              <VStack space="sm" align="center">
                <Box p="md" rounded="full" bg="subtle">
                  <Feather name={viewMode === 'products' ? 'package' : 'search'} size={26} color={tokens.textMuted} />
                </Box>
                <Heading size="md" center>
                  {viewMode === 'products' ? 'No Products Found' : 'No Matching Pets Found'}
                </Heading>
                <UIText size="sm" tone="muted" center>
                  Try clearing your search or choosing a different filter.
                </UIText>
                <UIButton
                  title="Reset Filters"
                  size="sm"
                  action="outline"
                  onPress={() => {
                    setSearch('');
                    setSelectedCategory('all');
                    setPetFilter('all');
                  }}
                />
              </VStack>
            </Card>
          }
        />
      )}

      {/* Product Detail Modal */}
      <Modal visible={Boolean(selectedProduct)} transparent animationType="slide" onRequestClose={() => setSelectedProduct(null)}>
        {selectedProduct && (
          <View style={[styles.modalOverlay, { backgroundColor: tokens.overlay }]}>
            <Card p="xl" style={{ width: '100%', maxWidth: 440, maxHeight: '84%' }}>
              <ScrollView showsVerticalScrollIndicator={false}>
                <VStack space="md">
                  <HStack justify="space-between" align="center">
                    <Badge label={selectedProduct.category?.name || 'Pet Store'} action="info" />
                    <TouchableOpacity onPress={() => setSelectedProduct(null)}>
                      <Feather name="x" size={20} color={tokens.textMuted} />
                    </TouchableOpacity>
                  </HStack>

                  {(selectedProduct.images?.[0] || selectedProduct.image) ? (
                    <Image
                      source={{ uri: selectedProduct.images?.[0] || selectedProduct.image }}
                      style={styles.modalPhoto}
                    />
                  ) : null}

                  <Heading size="lg">{selectedProduct.name}</Heading>
                  <HStack justify="space-between" align="center">
                    <Heading size="md" tone="primary">
                      PKR {Number(selectedProduct.salePrice || selectedProduct.regularPrice || 0).toLocaleString()}
                    </Heading>
                    <Badge label={selectedProduct.stockStatus || 'In Stock'} action="success" />
                  </HStack>
                  <UIText size="sm" tone="secondary" style={{ lineHeight: 20 }}>
                    {selectedProduct.description || selectedProduct.shortDescription || 'Verified PetLink store product.'}
                  </UIText>

                  {Array.isArray(selectedProduct.variants) && selectedProduct.variants.length > 0 ? (
                    <VStack space="xs">
                      <UIText size="xs" bold tone="secondary">SELECT VARIANT</UIText>
                      <HStack space="xs" wrap>
                        {selectedProduct.variants.map((v, idx) => {
                          const label = typeof v === 'string' ? v : v?.name || `Option ${idx + 1}`;
                          const active = selectedVariant === label;
                          return (
                            <TouchableOpacity
                              key={label + idx}
                              style={[
                                styles.filterChip,
                                {
                                  backgroundColor: active ? tokens.primary : tokens.surfaceSubtle,
                                  borderWidth: 1,
                                  borderColor: active ? tokens.primary : tokens.border,
                                },
                              ]}
                              onPress={() => setSelectedVariant(label)}
                            >
                              <UIText size="xs" bold tone={active ? 'inverse' : 'secondary'}>{label}</UIText>
                            </TouchableOpacity>
                          );
                        })}
                      </HStack>
                    </VStack>
                  ) : null}

                  {(() => {
                    const selPid = String(selectedProduct._id || selectedProduct.id);
                    const selQty = cart.find((c) => String(c.product._id || c.product.id) === selPid)?.quantity || 0;
                    return selQty > 0 ? (
                      <View
                        style={[
                          styles.cardQtyBar,
                          {
                            backgroundColor: tokens.primarySoft,
                            borderColor: tokens.primaryBorder,
                            padding: 5,
                          },
                        ]}
                      >
                        <TouchableOpacity
                          style={[styles.cardQtyBtn, { width: 38, height: 34, backgroundColor: tokens.primary }]}
                          onPress={() => updateCartQty(selPid, -1)}
                        >
                          <Feather name="minus" size={16} color="#FFFFFF" />
                        </TouchableOpacity>
                        <UIText size="md" bold tone="primary">{selQty} in Cart</UIText>
                        <TouchableOpacity
                          style={[styles.cardQtyBtn, { width: 38, height: 34, backgroundColor: tokens.primary }]}
                          onPress={() => updateCartQty(selPid, 1)}
                        >
                          <Feather name="plus" size={16} color="#FFFFFF" />
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <UIButton
                        title="Add to Cart"
                        leftIcon="shopping-cart"
                        onPress={() => addToCart(selectedProduct, selectedVariant)}
                        fullWidth
                      />
                    );
                  })()}
                </VStack>
              </ScrollView>
            </Card>
          </View>
        )}
      </Modal>

      {/* Pet Marketplace Detail Modal */}
      <Modal visible={Boolean(selectedPet)} transparent animationType="slide" onRequestClose={() => setSelectedPet(null)}>
        {selectedPet && (
          <View style={[styles.modalOverlay, { backgroundColor: tokens.overlay }]}>
            <Card p="xl" style={{ width: '100%', maxWidth: 440, maxHeight: '85%' }}>
              <ScrollView showsVerticalScrollIndicator={false}>
                <VStack space="md">
                  <HStack justify="space-between" align="center">
                    <Badge
                      label={selectedPet.activeStatus === 'FOR_ADOPTION' ? 'Available for Adoption' : 'For Sale'}
                      action={selectedPet.activeStatus === 'FOR_ADOPTION' ? 'success' : 'info'}
                    />
                    <HStack space="sm" align="center">
                      <TouchableOpacity
                        onPress={() => togglePetWishlist(selectedPet)}
                        disabled={Boolean(petWishPending[String(selectedPet._id || selectedPet.id || '')])}
                      >
                        <FontAwesome
                          name={
                            petWishlist.includes(String(selectedPet._id || selectedPet.id || ''))
                              ? 'heart'
                              : 'heart-o'
                          }
                          size={18}
                          color={
                            petWishlist.includes(String(selectedPet._id || selectedPet.id || ''))
                              ? tokens.danger
                              : tokens.textMuted
                          }
                        />
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => setSelectedPet(null)}>
                        <Feather name="x" size={20} color={tokens.textMuted} />
                      </TouchableOpacity>
                    </HStack>
                  </HStack>

                  <View style={{ borderRadius: 14, overflow: 'hidden' }}>
                    <PetImage src={selectedPet.image} imageSettings={selectedPet.imageSettings} type="hero" style={{ height: 200 }} />
                  </View>

                  <Heading size="xl">{selectedPet.name}</Heading>
                  <UIText size="sm" tone="muted">
                    {selectedPet.breed} • {selectedPet.species} • {selectedPet.gender}
                  </UIText>

                  <HStack space="xs" wrap>
                    {selectedPet.age ? <Badge label={`Age: ${selectedPet.age}`} action="muted" /> : null}
                    {selectedPet.weight ? <Badge label={`Weight: ${selectedPet.weight}`} action="muted" /> : null}
                    {selectedPet.city ? <Badge label={selectedPet.city} action="info" icon="map-pin" /> : null}
                    {selectedPet.isVaccinated ? <Badge label="Vaccinated" action="success" icon="check" /> : null}
                  </HStack>

                  <UIText size="sm" tone="secondary" style={{ lineHeight: 20 }}>
                    {selectedPet.aboutPet || 'Healthy companion listed by a verified PetLink pet parent.'}
                  </UIText>

                  {onOpenChat &&
                  String(selectedPet.ownerId || selectedPet.owner?._id || selectedPet.owner?.id || '') !==
                    String(user?._id || user?.id || '') ? (
                    <UIButton
                      title="Message Owner"
                      leftIcon="message-circle"
                      onPress={() => {
                        const targetPet = selectedPet;
                        setSelectedPet(null);
                        onOpenChat(targetPet);
                      }}
                      fullWidth
                    />
                  ) : null}

                  {selectedPet.owner?.phone ? (
                    <UIButton
                      title={`Call Owner (${selectedPet.owner.name || 'Owner'})`}
                      action="outline"
                      leftIcon="phone"
                      onPress={() => Linking.openURL(`tel:${selectedPet.owner.phone}`).catch(() => {})}
                      fullWidth
                    />
                  ) : null}

                  <UIButton
                    title="Close"
                    action="secondary"
                    onPress={() => setSelectedPet(null)}
                    fullWidth
                  />
                </VStack>
              </ScrollView>
            </Card>
          </View>
        )}
      </Modal>

      {/* Shopping Cart & Checkout Modal */}
      <Modal visible={cartOpen} transparent animationType="slide" onRequestClose={() => setCartOpen(false)}>
        <View style={[styles.modalOverlay, { backgroundColor: tokens.overlay }]}>
          <Card p="xl" style={{ width: '100%', maxWidth: 460, maxHeight: '88%' }}>
            <HStack justify="space-between" align="center" style={{ marginBottom: 12 }}>
              <Heading size="lg">Your Cart ({cartCount})</Heading>
              <TouchableOpacity onPress={() => setCartOpen(false)}>
                <Feather name="x" size={20} color={tokens.textMuted} />
              </TouchableOpacity>
            </HStack>

            {cart.length === 0 ? (
              <VStack space="md" align="center" style={{ paddingVertical: 28 }}>
                <Box p="md" rounded="full" bg="subtle">
                  <Feather name="shopping-cart" size={26} color={tokens.textMuted} />
                </Box>
                <UIText size="sm" tone="muted" center>Your shopping cart is empty.</UIText>
              </VStack>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false}>
                <VStack space="md">
                  {cart.map(({ product, quantity }) => {
                    const pid = product._id || product.id;
                    const price = Number(product.salePrice || product.regularPrice || 0);
                    return (
                      <Card key={pid} p="sm" variant="filled">
                        <HStack justify="space-between" align="center" space="sm">
                          <View style={{ flex: 1 }}>
                            <UIText size="sm" semibold numberOfLines={1}>{product.name}</UIText>
                            <UIText size="xs" bold tone="primary">
                              PKR {(price * quantity).toLocaleString()}
                            </UIText>
                          </View>
                          <HStack space="xs" align="center">
                            <TouchableOpacity
                              style={[styles.qtyBtn, { backgroundColor: tokens.surface, borderColor: tokens.border }]}
                              onPress={() => updateCartQty(pid, -1)}
                            >
                              <Feather name="minus" size={13} color={tokens.text} />
                            </TouchableOpacity>
                            <UIText size="sm" bold style={{ minWidth: 20, textAlign: 'center' }}>{quantity}</UIText>
                            <TouchableOpacity
                              style={[styles.qtyBtn, { backgroundColor: tokens.surface, borderColor: tokens.border }]}
                              onPress={() => updateCartQty(pid, 1)}
                            >
                              <Feather name="plus" size={13} color={tokens.text} />
                            </TouchableOpacity>
                          </HStack>
                        </HStack>
                      </Card>
                    );
                  })}

                  <Divider />

                  <HStack justify="space-between" align="center">
                    <UIText size="md" semibold>Total Payable</UIText>
                    <Heading size="md" tone="primary">PKR {cartSubtotal.toLocaleString()}</Heading>
                  </HStack>

                  {/* Payment Method Selector */}
                  <VStack space="xs">
                    <UIText size="xs" bold tone="muted">PAYMENT METHOD</UIText>
                    <HStack space="sm">
                      {[
                        { id: 'cod', label: 'Cash on Delivery', icon: 'truck' },
                        { id: 'safepay', label: 'Card Payment', icon: 'credit-card' },
                      ].map((pm) => {
                        const active = paymentMethod === pm.id;
                        return (
                          <TouchableOpacity
                            key={pm.id}
                            style={[
                              styles.payPill,
                              {
                                backgroundColor: active ? tokens.primarySoft : tokens.surfaceSubtle,
                                borderColor: active ? tokens.primary : tokens.border,
                              },
                            ]}
                            onPress={() => setPaymentMethod(pm.id)}
                          >
                            <Feather name={pm.icon} size={14} color={active ? tokens.primary : tokens.textMuted} />
                            <UIText size="xs" bold tone={active ? 'primary' : 'secondary'}>{pm.label}</UIText>
                          </TouchableOpacity>
                        );
                      })}
                    </HStack>
                    <UIText size="2xs" tone="muted">
                      {paymentMethod === 'safepay'
                        ? 'Opens encrypted card checkout inside the app and verifies payment securely.'
                        : 'Pay cash at your doorstep and receive an instant Order ID to track delivery.'}
                    </UIText>
                  </VStack>

                  {/* Reusable Saved Address Selector + Manual Fallback */}
                  <AddressSelector
                    user={user}
                    selectedAddressId={selectedAddressId}
                    isManualMode={isManualAddress}
                    onSelectAddress={handleSelectSavedAddress}
                    onUseManual={handleUseManualAddress}
                  />

                  {isManualAddress || !selectedAddressId ? (
                    <VStack space="sm">
                      <UIInput label="Recipient Name" icon="user" value={shipName} onChangeText={setShipName} placeholder="Full name" />
                      <UIInput label="Delivery Phone" icon="phone" keyboardType="phone-pad" value={shipPhone} onChangeText={setShipPhone} placeholder="03xxxxxxxxx" />
                      <UIInput label="Street Address" icon="map-pin" value={shipAddress} onChangeText={setShipAddress} placeholder="House #, Street, Area" />
                      <UIInput label="City" value={shipCity} onChangeText={setShipCity} placeholder="Lahore" />
                    </VStack>
                  ) : (
                    <Box
                      p="sm"
                      rounded="md"
                      style={{
                        backgroundColor: tokens.successSoft,
                        borderWidth: 1,
                        borderColor: tokens.successBorder,
                      }}
                    >
                      <HStack space="xs" align="center">
                        <Feather name="check-circle" size={14} color={tokens.success} />
                        <UIText size="2xs" bold tone="success" style={{ flex: 1 }}>
                          Delivering to {shipName} • {shipAddress}, {shipCity} ({shipPhone})
                        </UIText>
                      </HStack>
                    </Box>
                  )}

                  <UIButton
                    title={paymentMethod === 'safepay' ? 'Proceed to Card Payment' : 'Confirm COD Order'}
                    leftIcon={paymentMethod === 'safepay' ? 'credit-card' : 'check-circle'}
                    loading={checkingOut}
                    onPress={handleCheckout}
                    fullWidth
                  />
                </VStack>
              </ScrollView>
            )}
          </Card>
        </View>
      </Modal>

      {/* Reusable In-App Card Payment WebView Checkout Modal (Stripe / Safepay) */}
      <SafepayModal
        visible={Boolean(safepayPending)}
        checkoutUrl={safepayPending?.url}
        tracker={safepayPending?.tracker}
        orderId={safepayPending?.orderId}
        amount={safepayPending?.amount}
        title={safepayPending?.provider === 'stripe' ? 'Stripe Secure Checkout' : 'Safepay Card Checkout'}
        verifyUrl={
          safepayPending?.tracker
            ? `${API_URL}/api/checkout/verify/${encodeURIComponent(safepayPending.tracker)}`
            : ''
        }
        verifyUrlBuilder={(trk) => `${API_URL}/api/checkout/verify/${encodeURIComponent(trk)}`}
        returnBaseUrl={`${API_URL}/api/checkout/mobile-return`}
        authHeaders={{
          ...(user?._id || user?.id ? { 'x-requester-id': user._id || user.id } : {}),
          ...(user?.token ? { Authorization: `Bearer ${user.token}` } : {}),
        }}
        onVerifiedSuccess={handleSafepayVerified}
        onCancel={() => setSafepayPending(null)}
        onFailure={() => {}}
      />

      {/* Order Confirmed Receipt Modal (COD & Verified Safepay) */}
      <Modal visible={Boolean(orderReceipt)} transparent animationType="fade" onRequestClose={() => setOrderReceipt(null)}>
        {orderReceipt && (
          <View style={[styles.modalOverlay, { backgroundColor: tokens.overlay }]}>
            <Card p="xl" style={{ width: '100%', maxWidth: 440 }}>
              <VStack space="md">
                <VStack space="xs" align="center">
                  <Box p="md" rounded="full" bg={tokens.successSoft}>
                    <Feather name="check-circle" size={32} color={tokens.success} />
                  </Box>
                  <Heading size="xl" center>Order Confirmed!</Heading>
                  <UIText size="xs" tone="muted" center>
                    Track your order status anytime in Profile → My Orders
                  </UIText>
                </VStack>

                <Card p="md" variant="filled">
                  <VStack space="sm">
                    <HStack justify="space-between" align="center">
                      <UIText size="xs" tone="muted">Order ID</UIText>
                      <Badge label={orderReceipt.orderId} action="info" />
                    </HStack>
                    <Divider />
                    <HStack justify="space-between" align="center">
                      <UIText size="xs" tone="muted">Payment Method</UIText>
                      <UIText size="xs" bold>{orderReceipt.paymentMethod}</UIText>
                    </HStack>
                    <HStack justify="space-between" align="center">
                      <UIText size="xs" tone="muted">Current Status</UIText>
                      <UIText size="xs" bold tone="success">{orderReceipt.status}</UIText>
                    </HStack>
                    <HStack justify="space-between" align="center">
                      <UIText size="xs" tone="muted">Total Amount</UIText>
                      <UIText size="sm" bold tone="primary">PKR {orderReceipt.amount.toLocaleString()}</UIText>
                    </HStack>
                    <Divider />
                    <UIText size="xs" tone="muted">Delivery To:</UIText>
                    <UIText size="xs" semibold>{orderReceipt.addressText}</UIText>
                  </VStack>
                </Card>

                <UIButton
                  title="Track Order Status Now"
                  leftIcon="package"
                  onPress={() => {
                    setOrderReceipt(null);
                    if (onOpenOrders) onOpenOrders();
                  }}
                  fullWidth
                />

                <UIButton
                  title="Continue Shopping"
                  action="secondary"
                  onPress={() => setOrderReceipt(null)}
                  fullWidth
                />
              </VStack>
            </Card>
          </View>
        )}
      </Modal>
    </Box>
  );
}

const styles = StyleSheet.create({
  segBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 9,
  },
  cartBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  cartBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 999,
  },
  listContent: {
    padding: 14,
    gap: 12,
    paddingBottom: 28,
  },
  skeletonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    padding: 14,
  },
  gridItemCard: {
    flex: 1,
    maxWidth: '48.5%',
  },
  mediaWrap: {
    width: '100%',
    height: 118,
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  cardImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  wishCircle: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalPhoto: {
    width: '100%',
    height: 190,
    borderRadius: 14,
    resizeMode: 'cover',
  },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardQtyBar: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
  },
  cardQtyBtn: {
    width: 30,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 11,
    borderWidth: 1.5,
  },
});
