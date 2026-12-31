import React, { useState, useEffect, useMemo } from 'react';
import {
  X, ShoppingCart, Trash2, Plus, Minus, Check, ArrowRight, ArrowLeft, ShieldCheck,
  Package, AlertCircle, Loader2, Sparkles, ExternalLink, CheckCircle2,
  MapPin, Truck, CreditCard, Copy
} from 'lucide-react';
import API_URL from '@/config';
import StripeCardPaymentForm from './StripeCardPaymentForm';
import {
  getCart,
  updateCartQuantity,
  removeFromCart,
  clearCart,
  subscribeToCart,
  closeCartDrawer,
  getCartCount
} from '../utils/cartManager';
import './CartDrawer.css';

export default function CartDrawer({
  isOpen,
  onClose,
  user,
  onViewProductDetails,
  onViewOrders
}) {
  const [cartItems, setCartItems] = useState(() => getCart());
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [showCheckoutSetup, setShowCheckoutSetup] = useState(false);
  const [showEmbeddedCheckout, setShowEmbeddedCheckout] = useState(false);
  const [embeddedSession, setEmbeddedSession] = useState(null); // { clientSecret, publishableKey, paymentIntentId, orderId, orderCode, amount, itemKeys, itemCount }
  const [completedOrder, setCompletedOrder] = useState(null); // { orderId, orderCode, paymentMethod, shippingAddress, paymentIntentId, amount, itemCount }
  const [copiedOrderCode, setCopiedOrderCode] = useState(false);

  // Saved Addresses & Payment Method Selection
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [selectedAddressId, setSelectedAddressId] = useState('manual');
  const [manualAddress, setManualAddress] = useState({
    fullName: user?.name || '',
    phone: user?.phone || '',
    streetAddress: user?.address || '',
    city: user?.city || 'Lahore'
  });
  const [paymentMethod, setPaymentMethod] = useState('cod'); // 'cod' | 'stripe'

  // Keep manual address defaults synced with logged-in user
  useEffect(() => {
    setManualAddress(prev => ({
      fullName: prev.fullName || user?.name || '',
      phone: prev.phone || user?.phone || '',
      streetAddress: prev.streetAddress || user?.address || '',
      city: prev.city || user?.city || 'Lahore'
    }));
  }, [user]);

  // Load saved addresses whenever checkout setup opens
  useEffect(() => {
    if (!showCheckoutSetup || !isOpen) return;
    const userId = user?._id || user?.id || localStorage.getItem('userId');
    if (!userId) return;

    let cancelled = false;
    setLoadingAddresses(true);
    const headers = { 'x-requester-id': String(userId) };
    const token = localStorage.getItem('token') || localStorage.getItem('authToken');
    if (token) headers['Authorization'] = `Bearer ${token}`;

    fetch(`${API_URL}/api/addresses`, { headers })
      .then(res => (res.ok ? res.json() : []))
      .then(data => {
        if (cancelled) return;
        const list = Array.isArray(data) ? data : (Array.isArray(data?.addresses) ? data.addresses : []);
        setSavedAddresses(list);
        if (list.length > 0) {
          const def = list.find(a => a.isDefault) || list[0];
          setSelectedAddressId(def.id || def._id || 'manual');
        } else {
          setSelectedAddressId('manual');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSavedAddresses([]);
          setSelectedAddressId('manual');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingAddresses(false);
      });

    return () => { cancelled = true; };
  }, [showCheckoutSetup, isOpen, user]);

  // Sync with live cart changes
  useEffect(() => {
    const unsub = subscribeToCart((updated) => {
      setCartItems(updated);
    });
    return () => unsub();
  }, []);

  // Initialize all items as selected by default when cart loads or changes
  useEffect(() => {
    if (cartItems.length > 0) {
      setSelectedIds(prev => {
        const next = new Set();
        cartItems.forEach(item => {
          const key = item.cartItemId || item._id || item.id;
          // Retain previous selection if valid, or default to selected
          if (prev.has(key) || prev.size === 0) {
            next.add(key);
          }
        });
        return next.size > 0 ? next : new Set(cartItems.map(i => i.cartItemId || i._id || i.id));
      });
    } else {
      setSelectedIds(new Set());
    }
  }, [cartItems]);

  // Handle ESC key press to close drawer
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const handleClose = () => {
    setErrorMessage(null);
    setShowCheckoutSetup(false);
    setShowEmbeddedCheckout(false);
    setEmbeddedSession(null);
    setCompletedOrder(null);
    setCopiedOrderCode(false);
    setIsCheckingOut(false);
    if (onClose) {
      onClose();
    } else {
      closeCartDrawer();
    }
  };

  const handleToggleSelectAll = () => {
    if (selectedIds.size === cartItems.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(cartItems.map(i => i.cartItemId || i._id || i.id)));
    }
  };

  const handleToggleItem = (key) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleQuantityChange = (cartItemId, currentQty, delta) => {
    const nextQty = Math.max(1, currentQty + delta);
    updateCartQuantity(cartItemId, nextQty);
  };

  const handleRemove = (cartItemId) => {
    removeFromCart(cartItemId);
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.delete(cartItemId);
      return next;
    });
  };

  // Authoritative calculations
  const totalUnits = useMemo(() => getCartCount(cartItems), [cartItems]);

  const selectedItems = useMemo(() => {
    return cartItems.filter(i => selectedIds.has(i.cartItemId || i._id || i.id));
  }, [cartItems, selectedIds]);

  const selectedUnits = useMemo(() => getCartCount(selectedItems), [selectedItems]);

  const selectedSubtotal = useMemo(() => {
    return selectedItems.reduce((acc, item) => {
      const price = Number(item.salePrice || item.regularPrice || item.price || 0);
      const qty = Math.max(1, Number(item.selectedQuantity || item.quantity || 1));
      return acc + (price * qty);
    }, 0);
  }, [selectedItems]);

  // Open Address & Payment Method step inside CartDrawer
  const handleOpenCheckoutSetup = () => {
    if (selectedItems.length === 0) return;
    setErrorMessage(null);
    setShowCheckoutSetup(true);
  };

  // Resolve chosen shipping address (saved address OR manual entry)
  const resolveShippingAddress = () => {
    if (selectedAddressId && selectedAddressId !== 'manual') {
      const found = savedAddresses.find(a => (a.id || a._id) === selectedAddressId);
      if (found) {
        return {
          fullName: found.fullName || user?.name || '',
          phone: found.phone || user?.phone || '',
          streetAddress: found.streetAddress || '',
          apartment: found.apartment || '',
          city: found.city || '',
          province: found.province || '',
          postalCode: found.postalCode || '',
          addressType: found.addressType || 'Home'
        };
      }
    }
    return {
      fullName: manualAddress.fullName.trim(),
      phone: manualAddress.phone.trim(),
      streetAddress: manualAddress.streetAddress.trim(),
      city: manualAddress.city.trim()
    };
  };

  // Confirm Checkout (COD directly OR initialize Stripe CardElement PaymentIntent)
  const handleProceedToCheckout = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (selectedItems.length === 0) return;
    setErrorMessage(null);

    const shippingAddress = resolveShippingAddress();
    if (!shippingAddress.fullName || !shippingAddress.phone || !shippingAddress.streetAddress || !shippingAddress.city) {
      setErrorMessage('Please select a saved delivery address or fill in your full name, phone, street address, and city.');
      return;
    }

    setIsCheckingOut(true);

    try {
      const payloadItems = selectedItems.map(item => ({
        productId: item._id || item.id,
        cartItemId: item.cartItemId || `${item._id || item.id}-${item.selectedVariant || 'default'}`,
        name: item.name,
        quantity: Math.max(1, Number(item.selectedQuantity || item.quantity || 1)),
        selectedVariant: typeof item.selectedVariant === 'string' ? item.selectedVariant : item.selectedVariant?.name || null
      }));

      const selectedItemKeys = selectedItems.map(item => item.cartItemId || item._id || item.id);
      sessionStorage.setItem('petlink_pending_checkout_items', JSON.stringify(selectedItemKeys));

      const authHeaders = { 'Content-Type': 'application/json' };
      const token = localStorage.getItem('token') || localStorage.getItem('authToken');
      if (token) {
        authHeaders['Authorization'] = `Bearer ${token}`;
      }
      const userId = user?._id || user?.id || localStorage.getItem('userId');
      if (userId) {
        authHeaders['x-requester-id'] = userId;
      }

      const returnBaseUrl = `${window.location.origin}/#/shop`;
      const response = await fetch(`${API_URL}/api/checkout/create-session`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          items: payloadItems,
          paymentMethod,
          uiMode: paymentMethod === 'stripe' ? 'embedded' : 'hosted',
          customerEmail: user?.email || '',
          customerName: shippingAddress.fullName || user?.name || '',
          shippingAddress,
          successUrl: returnBaseUrl,
          cancelUrl: returnBaseUrl
        })
      });

      const json = await response.json().catch(() => ({}));
      if (!response.ok || json.success === false) {
        throw new Error(json.message || 'Failed to place order. Please try again.');
      }

      // Cash on Delivery confirmed immediately!
      if (paymentMethod === 'cod') {
        clearCart(selectedItemKeys);
        try { sessionStorage.removeItem('petlink_pending_checkout_items'); } catch {}
        const generatedCode = json.orderCode || json.orderReference || (json.orderId ? `PL-${String(json.orderId).replace(/-/g, '').slice(0, 8).toUpperCase()}` : '');
        setCompletedOrder({
          orderId: json.orderId || generatedCode,
          orderCode: generatedCode,
          paymentMethod: 'cod',
          shippingAddress,
          amount: Number(json.amount || selectedSubtotal),
          itemCount: selectedUnits
        });
        setShowCheckoutSetup(false);
        setIsCheckingOut(false);
        window.dispatchEvent(new CustomEvent('petlink_orders_updated'));
        return;
      }

      const pubKey = json.publishableKey || import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || '';
      if (json.clientSecret && pubKey && typeof window.Stripe === 'function') {
        setEmbeddedSession({
          clientSecret: json.clientSecret,
          publishableKey: pubKey,
          paymentIntentId: json.paymentIntentId || json.tracker || json.sessionId || '',
          orderId: json.orderId || '',
          orderCode: json.orderId ? `PL-${String(json.orderId).replace(/-/g, '').slice(0, 8).toUpperCase()}` : '',
          shippingAddress,
          amount: Number(json.amount || selectedSubtotal),
          itemKeys: selectedItemKeys,
          itemCount: selectedUnits
        });
        setShowCheckoutSetup(false);
        setShowEmbeddedCheckout(true);
        setIsCheckingOut(false);
        return;
      }

      if (json.url) {
        // Fallback when publishable key isn't configured yet or Safepay hosted mode is active
        window.location.href = json.url;
        return;
      }

      throw new Error('Payment checkout could not be initialized. Please try again.');
    } catch (err) {
      console.error('Checkout error:', err);
      setIsCheckingOut(false);
      setErrorMessage(err.message || 'Connection error while communicating with checkout server.');
    }
  };

  const handleCardPaymentSuccess = ({ orderId, orderCode, paymentIntentId }) => {
    const keysToClear = embeddedSession?.itemKeys || [];
    if (keysToClear.length > 0) {
      clearCart(keysToClear);
    }
    try {
      sessionStorage.removeItem('petlink_pending_checkout_items');
    } catch {}

    const finalOrderId = orderId || embeddedSession?.orderId || '';
    const finalOrderCode = orderCode || embeddedSession?.orderCode || (finalOrderId ? `PL-${String(finalOrderId).replace(/-/g, '').slice(0, 8).toUpperCase()}` : '');

    setCompletedOrder({
      orderId: finalOrderId,
      orderCode: finalOrderCode,
      paymentMethod: 'stripe',
      shippingAddress: embeddedSession?.shippingAddress || null,
      paymentIntentId: paymentIntentId || embeddedSession?.paymentIntentId || '',
      amount: embeddedSession?.amount || selectedSubtotal,
      itemCount: embeddedSession?.itemCount || selectedUnits
    });
    setShowEmbeddedCheckout(false);
    setEmbeddedSession(null);
    setIsCheckingOut(false);
    setErrorMessage(null);
    window.dispatchEvent(new CustomEvent('petlink_orders_updated'));
  };

  /*
  // =========================================================================
  // STRIPE DAHLIA EMBEDDED CHECKOUT (COMMENTED OUT - KEPT FOR FUTURE USE)
  // =========================================================================
  const handleProceedToStripeCheckout = () => {
    if (selectedItems.length === 0) return;
    setErrorMessage(null);
    setIsCheckingOut(true);
    setShowEmbeddedCheckout(true);
  };

  useEffect(() => {
    if (!showEmbeddedCheckout) return;

    let isCancelled = false;
    let formInstance = null;

    const setupCheckoutForm = async () => {
      setIsSdkLoading(true);
      try {
        const payloadItems = selectedItems.map(item => ({
          productId: item._id || item.id,
          cartItemId: item.cartItemId || `${item._id || item.id}-${item.selectedVariant || 'default'}`,
          name: item.name,
          quantity: Math.max(1, Number(item.selectedQuantity || item.quantity || 1)),
          selectedVariant: typeof item.selectedVariant === 'string' ? item.selectedVariant : item.selectedVariant?.name || null
        }));

        const selectedItemKeys = selectedItems.map(item => item.cartItemId || item._id || item.id);
        sessionStorage.setItem('petlink_pending_checkout_items', JSON.stringify(selectedItemKeys));

        const authHeaders = { 'Content-Type': 'application/json' };
        const token = localStorage.getItem('token') || localStorage.getItem('authToken');
        if (token) authHeaders['Authorization'] = `Bearer ${token}`;
        const userId = user?._id || user?.id || localStorage.getItem('userId');
        if (userId) authHeaders['x-requester-id'] = userId;

        const clientSecret = fetch(`${API_URL}/api/checkout/create-session`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            items: payloadItems,
            customerEmail: user?.email || '',
            customerName: user?.name || ''
          })
        })
          .then((response) => response.json())
          .then((json) => {
            if (!json.client_secret) {
              throw new Error(json.message || 'Failed to initialize payment session.');
            }
            return json.client_secret;
          });

        if (typeof window.Stripe !== 'function') {
          throw new Error('Stripe.js Dahlia SDK is loading. Please refresh and try again.');
        }

        const publishableKey = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || '';
        const stripe = window.Stripe(publishableKey);

        const appearance = {
          theme: 'stripe',
          labels: 'auto',
          inputs: 'spaced',
          variables: {
            borderRadius: '4px',
            colorBackground: '#ffffff',
            colorDanger: '#df1b41',
            colorPrimary: '#0570de',
            colorSuccess: '#00c853',
            colorText: '#30313d',
            fontFamily: 'default',
            fontSizeBase: '16px',
            spacingUnit: '4px'
          }
        };

        const checkout = stripe.initCheckoutFormSdk({ clientSecret, appearance });
        const form = checkout.createForm({ layout: 'expanded' });
        formInstance = form;

        if (!isCancelled) {
          form.mount('#checkout-form');
          setIsSdkLoading(false);

          const returnUrl = `${window.location.origin}/#/shop?checkout=success`;
          const loadActionsResult = await checkout.loadActions();
          if (loadActionsResult.type === 'success' && !isCancelled) {
            form.on('confirm', async (event) => {
              try {
                await loadActionsResult.actions.confirm({ formConfirmEvent: event, returnUrl });
              } catch (error) {
                console.error('Payment confirmation error:', error);
                setErrorMessage(error.message || 'Payment confirmation failed.');
              }
            });
          }
        }
      } catch (err) {
        if (!isCancelled) {
          console.error('Checkout error:', err);
          setIsSdkLoading(false);
          setShowEmbeddedCheckout(false);
          setIsCheckingOut(false);
          setErrorMessage(err.message || 'Connection error while communicating with checkout server.');
        }
      }
    };

    setupCheckoutForm();

    return () => {
      isCancelled = true;
      if (formInstance && typeof formInstance.unmount === 'function') {
        try { formInstance.unmount(); } catch {}
      }
    };
  }, [showEmbeddedCheckout]);
  */

  const handleOpenProduct = (productId) => {
    if (onViewProductDetails) {
      handleClose();
      onViewProductDetails(productId);
    } else {
      window.location.hash = `#/shop/${productId}`;
      handleClose();
    }
  };

  if (!isOpen) return null;

  const isAllSelected = cartItems.length > 0 && selectedIds.size === cartItems.length;

  return (
    <div className="cart-drawer-root">
      {/* Backdrop */}
      <div
        className="cart-drawer-backdrop"
        onClick={handleClose}
        aria-label="Close cart drawer"
      />

      {/* Drawer slide-out panel */}
      <aside className="cart-drawer-panel" role="dialog" aria-modal="true" aria-labelledby="cart-drawer-title">
        {/* Drawer Header */}
        <header className="cart-drawer-header">
          <div className="cart-drawer-header-title">
            <ShoppingCart size={20} className="cart-drawer-header-icon" />
            <h2 id="cart-drawer-title">Shopping Cart</h2>
            <span className="cart-drawer-badge">
              {totalUnits} {totalUnits === 1 ? 'item' : 'items'}
            </span>
          </div>
          <button
            type="button"
            className="cart-drawer-close-btn"
            onClick={handleClose}
            aria-label="Close cart drawer"
          >
            <X size={20} />
          </button>
        </header>

        {/* Error notification banner if any */}
        {errorMessage && (
          <div className="cart-drawer-error-banner" role="alert">
            <AlertCircle size={18} className="cart-drawer-error-icon" />
            <div className="cart-drawer-error-text">
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              className="cart-drawer-error-dismiss"
              onClick={() => setErrorMessage(null)}
              aria-label="Dismiss error"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Main Content Area */}
        {completedOrder ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, padding: '28px 22px', textAlign: 'center', gap: '15px', overflowY: 'auto' }}>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', backgroundColor: '#DCFCE7', color: '#16A34A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CheckCircle2 size={36} />
            </div>
            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: '20px', fontWeight: 800, color: '#0F172A' }}>
                {completedOrder.paymentMethod === 'cod' ? 'Order Confirmed (COD)!' : 'Payment Successful!'}
              </h3>
              <p style={{ margin: 0, fontSize: '13.5px', color: '#475569', lineHeight: 1.5 }}>
                Use your Order ID below anytime to track your delivery progress.
              </p>
            </div>

            {completedOrder.orderCode && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', width: '100%', padding: '10px 14px', borderRadius: '10px', backgroundColor: '#EFF6FF', border: '1.5px dashed #93C5FD' }}>
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#0066CC', textTransform: 'uppercase' }}>Generated Order ID</div>
                  <div style={{ fontSize: '16px', fontWeight: 800, color: '#0F172A', fontFamily: 'monospace' }}>{completedOrder.orderCode}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      navigator.clipboard.writeText(completedOrder.orderCode);
                      setCopiedOrderCode(true);
                      setTimeout(() => setCopiedOrderCode(false), 2000);
                    } catch {}
                  }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 10px', borderRadius: '8px', border: '1px solid #BFDBFE', backgroundColor: '#FFFFFF', color: '#0066CC', fontSize: '12px', fontWeight: 700, cursor: 'pointer' }}
                >
                  {copiedOrderCode ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedOrderCode ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            )}

            <div style={{ width: '100%', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '12px', padding: '13px 15px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px', color: '#334155', textAlign: 'left' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ color: '#64748B' }}>Payment Method</span>
                <strong style={{ color: '#0F172A' }}>
                  {completedOrder.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Online Card (Stripe)'}
                </strong>
              </div>
              {completedOrder.shippingAddress?.streetAddress && (
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{ color: '#64748B', flexShrink: 0 }}>Deliver To</span>
                  <strong style={{ color: '#0F172A', textAlign: 'right' }}>
                    {completedOrder.shippingAddress.streetAddress}, {completedOrder.shippingAddress.city}
                  </strong>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ color: '#64748B' }}>Items Ordered</span>
                <strong style={{ color: '#0F172A' }}>
                  {completedOrder.itemCount} {completedOrder.itemCount === 1 ? 'item' : 'items'}
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', borderTop: '1px solid #E2E8F0', paddingTop: '8px' }}>
                <span style={{ color: '#64748B' }}>{completedOrder.paymentMethod === 'cod' ? 'Payable on Delivery' : 'Total Paid'}</span>
                <strong style={{ color: '#16A34A', fontSize: '15px' }}>
                  PKR {Number(completedOrder.amount || 0).toLocaleString()}
                </strong>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%', marginTop: '4px' }}>
              <button
                type="button"
                className="cart-drawer-checkout-btn"
                onClick={() => {
                  const trackCode = completedOrder.orderCode || completedOrder.orderId || '';
                  try {
                    if (trackCode) sessionStorage.setItem('petlink_track_order_id', trackCode);
                  } catch {}
                  handleClose();
                  if (onViewOrders) {
                    onViewOrders();
                  } else {
                    window.location.hash = '#/profile';
                  }
                }}
              >
                <Package size={17} />
                <span>Track My Order</span>
              </button>
              <button
                type="button"
                className="cart-drawer-continue-btn"
                onClick={handleClose}
              >
                Continue Shopping
              </button>
            </div>
          </div>
        ) : showEmbeddedCheckout && embeddedSession ? (
          <div className="cart-drawer-checkout-section" style={{ display: 'flex', flexDirection: 'column', flex: 1, overflowY: 'auto', padding: '18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px', borderBottom: '1px solid #E2E8F0', paddingBottom: '12px' }}>
              <button
                type="button"
                onClick={() => {
                  setShowEmbeddedCheckout(false);
                  setEmbeddedSession(null);
                  setShowCheckoutSetup(true);
                  setIsCheckingOut(false);
                }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'none', border: 'none', color: '#0066CC', fontWeight: '600', cursor: 'pointer', fontSize: '14px', padding: 0 }}
              >
                <ArrowLeft size={16} />
                Change Payment / Address
              </button>
              <span style={{ fontSize: '13px', color: '#64748B', fontWeight: '600' }}>
                Card Checkout
              </span>
            </div>

            <StripeCardPaymentForm
              clientSecret={embeddedSession.clientSecret}
              publishableKey={embeddedSession.publishableKey}
              paymentIntentId={embeddedSession.paymentIntentId}
              orderId={embeddedSession.orderId}
              amount={embeddedSession.amount}
              itemCount={embeddedSession.itemCount}
              defaultName={embeddedSession.shippingAddress?.fullName || user?.name || ''}
              defaultEmail={user?.email || ''}
              onSuccess={handleCardPaymentSuccess}
            />
          </div>
        ) : showCheckoutSetup ? (
          <form
            onSubmit={handleProceedToCheckout}
            style={{ display: 'flex', flexDirection: 'column', flex: 1, overflowY: 'auto', padding: '16px 18px', gap: '16px' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #E2E8F0', paddingBottom: '10px' }}>
              <button
                type="button"
                onClick={() => {
                  setShowCheckoutSetup(false);
                  setErrorMessage(null);
                }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'none', border: 'none', color: '#0066CC', fontWeight: 600, cursor: 'pointer', fontSize: '14px', padding: 0 }}
              >
                <ArrowLeft size={16} />
                Back to Cart
              </button>
              <span style={{ fontSize: '13px', color: '#64748B', fontWeight: 700 }}>
                {selectedSubtotal.toLocaleString()} PKR
              </span>
            </div>

            {/* Section 1: Delivery Address Selection */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13.5px', fontWeight: 700, color: '#0F172A' }}>
                  <MapPin size={15} color="#0066CC" />
                  Delivery Address
                </span>
                {loadingAddresses && <Loader2 size={14} className="cart-drawer-spinner" color="#64748B" />}
              </div>

              {savedAddresses.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {savedAddresses.map((addr) => {
                    const aid = addr.id || addr._id;
                    const active = selectedAddressId === aid;
                    return (
                      <div
                        key={aid}
                        onClick={() => setSelectedAddressId(aid)}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '10px',
                          border: active ? '1.5px solid #0066CC' : '1px solid #E2E8F0',
                          backgroundColor: active ? '#EFF6FF' : '#FFFFFF',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '3px' }}>
                          <span style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A' }}>
                            {addr.fullName}
                            <span style={{ marginLeft: '6px', fontSize: '10.5px', fontWeight: 700, padding: '1px 6px', borderRadius: '999px', backgroundColor: '#E2E8F0', color: '#334155' }}>
                              {addr.addressType || 'Home'}
                            </span>
                            {addr.isDefault && (
                              <span style={{ marginLeft: '4px', fontSize: '10.5px', fontWeight: 700, padding: '1px 6px', borderRadius: '999px', backgroundColor: '#DBEAFE', color: '#0066CC' }}>
                                Default
                              </span>
                            )}
                          </span>
                          <input type="radio" checked={active} onChange={() => setSelectedAddressId(aid)} style={{ accentColor: '#0066CC' }} />
                        </div>
                        <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.4 }}>
                          {addr.streetAddress}{addr.apartment ? `, ${addr.apartment}` : ''}, {addr.city}
                        </div>
                        <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '2px' }}>{addr.phone}</div>
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setSelectedAddressId('manual')}
                    style={{
                      textAlign: 'left',
                      padding: '8px 12px',
                      borderRadius: '9px',
                      border: selectedAddressId === 'manual' ? '1.5px solid #0066CC' : '1px dashed #CBD5E1',
                      backgroundColor: selectedAddressId === 'manual' ? '#EFF6FF' : '#F8FAFC',
                      color: '#0066CC',
                      fontSize: '12.5px',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    + Use a different delivery address
                  </button>
                </div>
              )}

              {(selectedAddressId === 'manual' || savedAddresses.length === 0) && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px', borderRadius: '10px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                  <input
                    type="text"
                    required
                    placeholder="Receiver Full Name"
                    value={manualAddress.fullName}
                    onChange={(e) => setManualAddress(prev => ({ ...prev, fullName: e.target.value }))}
                    style={{ width: '100%', padding: '9px 11px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '13px', boxSizing: 'border-box' }}
                  />
                  <input
                    type="tel"
                    required
                    placeholder="Phone Number (e.g. 03001234567)"
                    value={manualAddress.phone}
                    onChange={(e) => setManualAddress(prev => ({ ...prev, phone: e.target.value }))}
                    style={{ width: '100%', padding: '9px 11px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '13px', boxSizing: 'border-box' }}
                  />
                  <input
                    type="text"
                    required
                    placeholder="House / Street / Sector / Area"
                    value={manualAddress.streetAddress}
                    onChange={(e) => setManualAddress(prev => ({ ...prev, streetAddress: e.target.value }))}
                    style={{ width: '100%', padding: '9px 11px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '13px', boxSizing: 'border-box' }}
                  />
                  <input
                    type="text"
                    required
                    placeholder="City (e.g. Lahore)"
                    value={manualAddress.city}
                    onChange={(e) => setManualAddress(prev => ({ ...prev, city: e.target.value }))}
                    style={{ width: '100%', padding: '9px 11px', borderRadius: '8px', border: '1px solid #CBD5E1', fontSize: '13px', boxSizing: 'border-box' }}
                  />
                </div>
              )}
            </div>

            {/* Section 2: Payment Method Selector (COD + Online Card) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F172A' }}>Payment Method</span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cod')}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: '4px',
                    padding: '12px',
                    borderRadius: '10px',
                    border: paymentMethod === 'cod' ? '1.5px solid #0066CC' : '1px solid #E2E8F0',
                    backgroundColor: paymentMethod === 'cod' ? '#EFF6FF' : '#FFFFFF',
                    cursor: 'pointer',
                    textAlign: 'left'
                  }}
                >
                  <Truck size={18} color={paymentMethod === 'cod' ? '#0066CC' : '#64748B'} />
                  <span style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A' }}>Cash on Delivery</span>
                  <span style={{ fontSize: '11px', color: '#64748B' }}>Pay on doorstep</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod('stripe')}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: '4px',
                    padding: '12px',
                    borderRadius: '10px',
                    border: paymentMethod === 'stripe' ? '1.5px solid #0066CC' : '1px solid #E2E8F0',
                    backgroundColor: paymentMethod === 'stripe' ? '#EFF6FF' : '#FFFFFF',
                    cursor: 'pointer',
                    textAlign: 'left'
                  }}
                >
                  <CreditCard size={18} color={paymentMethod === 'stripe' ? '#0066CC' : '#64748B'} />
                  <span style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A' }}>Debit / Credit Card</span>
                  <span style={{ fontSize: '11px', color: '#64748B' }}>Visa &amp; Mastercard</span>
                </button>
              </div>
            </div>

            {/* Order Total + Submit */}
            <div style={{ marginTop: 'auto', borderTop: '1px solid #E2E8F0', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px' }}>
                <span style={{ color: '#475569', fontWeight: 600 }}>Order Total ({selectedUnits} items)</span>
                <strong style={{ color: '#0F172A', fontSize: '16px' }}>{selectedSubtotal.toLocaleString()} PKR</strong>
              </div>
              <button
                type="submit"
                className="cart-drawer-checkout-btn"
                disabled={isCheckingOut}
              >
                {isCheckingOut ? (
                  <>
                    <Loader2 size={18} className="cart-drawer-spinner" />
                    <span>{paymentMethod === 'cod' ? 'Placing COD Order...' : 'Opening Card Payment...'}</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck size={18} />
                    <span>{paymentMethod === 'cod' ? 'Confirm COD Order' : 'Continue to Card Payment'}</span>
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </div>
          </form>
        ) : cartItems.length === 0 ? (
          <div className="cart-drawer-empty">
            <div className="cart-drawer-empty-icon-wrap">
              <ShoppingCart size={48} className="cart-drawer-empty-icon" />
            </div>
            <h3>Your cart is empty</h3>
            <p>Explore our pet products store to find wholesome food, toys, and healthcare supplies for your companion.</p>
            <button
              type="button"
              className="cart-drawer-browse-btn"
              onClick={() => {
                handleClose();
                window.location.hash = '#/shop';
              }}
            >
              Start Shopping
            </button>
          </div>
        ) : (
          <>
            {/* Selection Toolbar */}
            <div className="cart-drawer-toolbar">
              <label className="cart-drawer-select-all-label">
                <input
                  type="checkbox"
                  className="cart-drawer-checkbox"
                  checked={isAllSelected}
                  onChange={handleToggleSelectAll}
                />
                <span>Select All ({cartItems.length})</span>
              </label>

              <span className="cart-drawer-selected-count">
                {selectedIds.size} of {cartItems.length} selected
              </span>
            </div>

            {/* Scrollable Items List */}
            <div className="cart-drawer-items-list">
              {cartItems.map((item) => {
                const key = item.cartItemId || item._id || item.id;
                const isSelected = selectedIds.has(key);
                const price = Number(item.salePrice || item.regularPrice || item.price || 0);
                const qty = Math.max(1, Number(item.selectedQuantity || item.quantity || 1));
                const itemTotal = price * qty;
                const imageSrc = Array.isArray(item.images) && item.images.length > 0
                  ? item.images[0]
                  : (item.image || null);

                return (
                  <div
                    key={key}
                    className={`cart-drawer-item-row ${isSelected ? 'selected' : ''}`}
                  >
                    {/* Item checkbox */}
                    <div className="cart-drawer-item-check">
                      <input
                        type="checkbox"
                        className="cart-drawer-checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleItem(key)}
                        aria-label={`Select ${item.name}`}
                      />
                    </div>

                    {/* Thumbnail */}
                    <div
                      className="cart-drawer-item-thumb"
                      onClick={() => handleOpenProduct(item._id || item.id)}
                      title="View product details"
                    >
                      {imageSrc ? (
                        <img src={imageSrc} alt={item.name} />
                      ) : (
                        <div className="cart-drawer-no-thumb">
                          <Package size={22} />
                        </div>
                      )}
                    </div>

                    {/* Metadata & Controls */}
                    <div className="cart-drawer-item-info">
                      <div className="cart-drawer-item-head">
                        <span
                          className="cart-drawer-item-name"
                          onClick={() => handleOpenProduct(item._id || item.id)}
                          title="View product details"
                        >
                          {item.name}
                        </span>
                        <button
                          type="button"
                          className="cart-drawer-item-delete"
                          onClick={() => handleRemove(key)}
                          title="Remove item"
                          aria-label={`Remove ${item.name} from cart`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>

                      {/* Brand & Variant pills */}
                      <div className="cart-drawer-item-tags">
                        {item.brand && <span className="cart-drawer-brand-pill">{item.brand}</span>}
                        {item.selectedVariant && (
                          <span className="cart-drawer-variant-pill">
                            {typeof item.selectedVariant === 'string' ? item.selectedVariant : item.selectedVariant.name}
                          </span>
                        )}
                      </div>

                      {/* Pricing and Quantity row */}
                      <div className="cart-drawer-item-bottom">
                        <div className="cart-drawer-item-pricing">
                          <span className="cart-drawer-unit-price">
                            {price.toLocaleString()} PKR
                          </span>
                          {qty > 1 && (
                            <span className="cart-drawer-total-price">
                              ({itemTotal.toLocaleString()} PKR total)
                            </span>
                          )}
                        </div>

                        {/* Quantity Counter */}
                        <div className="cart-drawer-qty-group">
                          <button
                            type="button"
                            className="cart-drawer-qty-btn"
                            disabled={qty <= 1}
                            onClick={() => handleQuantityChange(key, qty, -1)}
                            aria-label="Decrease quantity"
                          >
                            <Minus size={13} />
                          </button>
                          <span className="cart-drawer-qty-value">{qty}</span>
                          <button
                            type="button"
                            className="cart-drawer-qty-btn"
                            onClick={() => handleQuantityChange(key, qty, 1)}
                            aria-label="Increase quantity"
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Sticky Drawer Footer */}
            <footer className="cart-drawer-footer">
              <div className="cart-drawer-summary-card">
                <div className="cart-drawer-summary-row">
                  <span>Selected Items</span>
                  <span className="cart-drawer-summary-val">{selectedUnits} units ({selectedItems.length} products)</span>
                </div>
                <div className="cart-drawer-summary-row">
                  <span>Estimated Shipping</span>
                  <span className="cart-drawer-summary-val free-highlight">Calculated at checkout</span>
                </div>
                <div className="cart-drawer-summary-row total">
                  <span>Subtotal</span>
                  <span className="cart-drawer-total-amount">
                    {selectedSubtotal.toLocaleString()} PKR
                  </span>
                </div>
              </div>

              {/* Checkout Action Button */}
              <button
                type="button"
                className="cart-drawer-checkout-btn"
                disabled={selectedItems.length === 0 || isCheckingOut}
                onClick={handleOpenCheckoutSetup}
              >
                <ShieldCheck size={18} />
                <span>Proceed to Checkout ({selectedItems.length})</span>
                <ArrowRight size={16} />
              </button>

              <div className="cart-drawer-footer-actions">
                <button
                  type="button"
                  className="cart-drawer-continue-btn"
                  onClick={handleClose}
                >
                  Continue Shopping
                </button>
              </div>

              <div className="cart-drawer-trust-badge">
                <ShieldCheck size={14} />
                <span>Powered by Stripe • Encrypted Visa &amp; Mastercard Checkout</span>
              </div>
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}

