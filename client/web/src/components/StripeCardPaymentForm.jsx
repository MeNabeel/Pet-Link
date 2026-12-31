import React, { useEffect, useRef, useState } from 'react';
import { CreditCard, Lock, ShieldCheck, Loader2, AlertCircle } from 'lucide-react';
import API_URL from '@/config';

/**
 * Clean, PCI-compliant Stripe CardElement form rendered natively inside PetLink Web.
 * Avoids Stripe's hosted TEST MODE banner and Link wallet buttons, handles 3DS automatically,
 * and verifies payment server-side via /api/checkout/verify/:paymentIntentId before calling onSuccess.
 */
export default function StripeCardPaymentForm({
  clientSecret,
  publishableKey,
  paymentIntentId,
  orderId,
  amount,
  itemCount = 1,
  defaultName = '',
  defaultEmail = '',
  onSuccess,
  onCancel
}) {
  const cardMountRef = useRef(null);
  const stripeRef = useRef(null);
  const cardElementRef = useRef(null);

  const [cardholderName, setCardholderName] = useState(defaultName || '');
  const [isReady, setIsReady] = useState(false);
  const [isCardComplete, setIsCardComplete] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    setCardholderName(defaultName || '');
  }, [defaultName]);

  useEffect(() => {
    if (!publishableKey || !clientSecret) return undefined;

    let cancelled = false;
    setIsReady(false);
    setErrorMessage('');

    try {
      if (typeof window.Stripe !== 'function') {
        setErrorMessage('Stripe.js failed to load. Please refresh the page and try again.');
        return undefined;
      }

      const stripe = window.Stripe(publishableKey);
      stripeRef.current = stripe;

      const elements = stripe.elements();
      const cardElement = elements.create('card', {
        hidePostalCode: true,
        style: {
          base: {
            color: '#0F172A',
            fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
            fontSmoothing: 'antialiased',
            fontSize: '15px',
            lineHeight: '24px',
            iconColor: '#0066CC',
            '::placeholder': {
              color: '#94A3B8'
            }
          },
          invalid: {
            color: '#DC2626',
            iconColor: '#DC2626'
          }
        }
      });

      cardElement.on('ready', () => {
        if (!cancelled) setIsReady(true);
      });

      cardElement.on('change', (event) => {
        if (cancelled) return;
        setIsCardComplete(Boolean(event.complete));
        setErrorMessage(event.error ? event.error.message : '');
      });

      if (cardMountRef.current) {
        cardMountRef.current.innerHTML = '';
        cardElement.mount(cardMountRef.current);
      }

      cardElementRef.current = cardElement;
    } catch (err) {
      if (!cancelled) {
        setErrorMessage(err.message || 'Unable to initialize secure card input.');
      }
    }

    return () => {
      cancelled = true;
      if (cardElementRef.current) {
        try {
          cardElementRef.current.unmount();
          cardElementRef.current.destroy();
        } catch {}
        cardElementRef.current = null;
      }
    };
  }, [publishableKey, clientSecret]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isProcessing) return;

    const stripe = stripeRef.current;
    const cardElement = cardElementRef.current;
    if (!stripe || !cardElement) {
      setErrorMessage('Payment form is still loading. Please wait a moment.');
      return;
    }

    const trimmedName = cardholderName.trim();
    if (!trimmedName) {
      setErrorMessage('Please enter the cardholder name.');
      return;
    }

    setErrorMessage('');
    setIsProcessing(true);
    setStatusLabel('Authorizing card...');

    try {
      const result = await stripe.confirmCardPayment(clientSecret, {
        payment_method: {
          card: cardElement,
          billing_details: {
            name: trimmedName,
            ...(defaultEmail ? { email: defaultEmail } : {})
          }
        }
      });

      if (result.error) {
        setErrorMessage(result.error.message || 'Card payment failed. Please check your details and try again.');
        setIsProcessing(false);
        setStatusLabel('');
        return;
      }

      const pi = result.paymentIntent;
      if (!pi || pi.status !== 'succeeded') {
        setErrorMessage(`Payment could not be completed (status: ${pi?.status || 'unknown'}).`);
        setIsProcessing(false);
        setStatusLabel('');
        return;
      }

      // Authoritative server-side verification to mark order paid & decrement stock
      setStatusLabel('Confirming order...');
      const verifyId = pi.id || paymentIntentId;
      const verifyRes = await fetch(`${API_URL}/api/checkout/verify/${encodeURIComponent(verifyId)}`);
      const verifyData = await verifyRes.json().catch(() => ({}));

      if (!verifyRes.ok || !verifyData.paid) {
        setErrorMessage(
          verifyData.message || 'Payment succeeded, but server confirmation is pending. Please check My Orders.'
        );
        setIsProcessing(false);
        setStatusLabel('');
        return;
      }

      setIsProcessing(false);
      setStatusLabel('');
      if (onSuccess) {
        onSuccess({
          orderId: verifyData.orderId || orderId,
          orderCode: verifyData.orderCode || (verifyData.orderId ? `PL-${String(verifyData.orderId).replace(/-/g, '').slice(0, 8).toUpperCase()}` : ''),
          paymentIntentId: verifyId,
          order: verifyData.order || null
        });
      }
    } catch (err) {
      setErrorMessage(err.message || 'Network error while processing payment. Please try again.');
      setIsProcessing(false);
      setStatusLabel('');
    }
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Order Summary Strip */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '14px 16px',
          borderRadius: '12px',
          backgroundColor: '#F8FAFC',
          border: '1px solid #E2E8F0'
        }}
      >
        <div>
          <div style={{ fontSize: '12px', fontWeight: 600, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Total Payable
          </div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#0F172A', marginTop: '2px' }}>
            PKR {Number(amount || 0).toLocaleString()}
          </div>
        </div>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 10px',
            borderRadius: '999px',
            backgroundColor: '#EFF6FF',
            color: '#0066CC',
            fontSize: '12px',
            fontWeight: 700
          }}
        >
          <CreditCard size={14} />
          <span>{itemCount} {itemCount === 1 ? 'item' : 'items'}</span>
        </div>
      </div>

      {/* Cardholder Name */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <label
          htmlFor="petlink-cardholder-name"
          style={{ fontSize: '13px', fontWeight: 600, color: '#334155' }}
        >
          Cardholder Name
        </label>
        <input
          id="petlink-cardholder-name"
          type="text"
          required
          value={cardholderName}
          onChange={(e) => setCardholderName(e.target.value)}
          placeholder="Name on Visa or Mastercard"
          disabled={isProcessing}
          style={{
            width: '100%',
            padding: '11px 14px',
            borderRadius: '10px',
            border: '1.5px solid #CBD5E1',
            fontSize: '14.5px',
            color: '#0F172A',
            backgroundColor: '#FFFFFF',
            outline: 'none',
            boxSizing: 'border-box'
          }}
        />
      </div>

      {/* Stripe PCI-Compliant Card Input */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155' }}>
          Card Number, Expiry &amp; CVC
        </label>
        <div
          style={{
            padding: '13px 14px',
            borderRadius: '10px',
            border: errorMessage ? '1.5px solid #EF4444' : '1.5px solid #CBD5E1',
            backgroundColor: '#FFFFFF',
            minHeight: '46px',
            transition: 'border-color 0.15s ease'
          }}
        >
          <div ref={cardMountRef} />
        </div>
        {!isReady && !errorMessage && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#64748B', marginTop: '2px' }}>
            <Loader2 size={13} className="cart-drawer-spinner" />
            <span>Loading encrypted card fields...</span>
          </div>
        )}
      </div>

      {/* Validation / Payment Error */}
      {errorMessage && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px',
            padding: '10px 12px',
            borderRadius: '10px',
            backgroundColor: '#FEF2F2',
            border: '1px solid #FECACA',
            color: '#B91C1C',
            fontSize: '13px',
            fontWeight: 500,
            lineHeight: 1.4
          }}
        >
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Primary Submit Button */}
      <button
        type="submit"
        disabled={!isReady || isProcessing || !isCardComplete}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          padding: '13px 18px',
          borderRadius: '12px',
          border: 'none',
          backgroundColor: (!isReady || isProcessing || !isCardComplete) ? '#93C5FD' : '#0066CC',
          color: '#FFFFFF',
          fontSize: '15px',
          fontWeight: 700,
          cursor: (!isReady || isProcessing || !isCardComplete) ? 'not-allowed' : 'pointer',
          transition: 'background-color 0.15s ease'
        }}
      >
        {isProcessing ? (
          <>
            <Loader2 size={17} className="cart-drawer-spinner" />
            <span>{statusLabel || 'Processing...'}</span>
          </>
        ) : (
          <>
            <Lock size={16} />
            <span>Pay PKR {Number(amount || 0).toLocaleString()}</span>
          </>
        )}
      </button>

      {onCancel && !isProcessing && (
        <button
          type="button"
          onClick={onCancel}
          style={{
            width: '100%',
            padding: '10px',
            borderRadius: '10px',
            border: '1px solid #E2E8F0',
            backgroundColor: '#FFFFFF',
            color: '#475569',
            fontSize: '13.5px',
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          Cancel
        </button>
      )}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
          fontSize: '12px',
          color: '#64748B',
          paddingTop: '4px'
        }}
      >
        <ShieldCheck size={14} color="#0066CC" />
        <span>256-bit SSL Encrypted • Powered by Stripe</span>
      </div>
    </form>
  );
}
