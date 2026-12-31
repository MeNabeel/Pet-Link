import API_URL from '../config';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  View,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  Linking,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { WebView } from 'react-native-webview';
import {
  Box,
  VStack,
  HStack,
  Heading,
  UIText,
  Card,
  Badge,
  UIButton,
  useUITheme,
} from './ui';

const ALLOWED_CHECKOUT_HOSTS = [
  'getsafepay.com',
  'sandbox.api.getsafepay.com',
  'api.getsafepay.com',
  'checkout.getsafepay.com',
  'checkout.stripe.com',
  'stripe.com',
  'billing.stripe.com',
];

const FALLBACK_RETURN_HOSTS = [
  'pet-link-ashen.vercel.app',
  'pet-link-backend.onrender.com',
];

function parseUrlParts(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  const match = /^(https?):\/\/([^/?#]+)([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/i.exec(trimmed);
  if (!match) return null;
  const protocol = match[1].toLowerCase();
  const hostPort = match[2].toLowerCase();
  const host = hostPort.split(':')[0];
  const path = match[3] || '/';
  const query = match[4] || '';
  const hash = match[5] || '';
  const hashQuery = hash.includes('?') ? hash.split('?').slice(1).join('?') : '';
  return { protocol, host, path, query, hash, combinedQuery: [query, hashQuery].filter(Boolean).join('&') };
}

function getQueryParam(queryStr, key) {
  if (!queryStr) return '';
  const pairs = queryStr.split('&');
  const target = key.toLowerCase();
  for (const pair of pairs) {
    const eq = pair.indexOf('=');
    const k = (eq >= 0 ? pair.slice(0, eq) : pair).trim().toLowerCase();
    if (k === target) {
      const val = eq >= 0 ? pair.slice(eq + 1) : '';
      try {
        return decodeURIComponent(val.replace(/\+/g, ' '));
      } catch {
        return val;
      }
    }
  }
  return '';
}

function isSafepayHost(host = '') {
  const h = String(host).toLowerCase();
  return ALLOWED_CHECKOUT_HOSTS.some((allowed) => h === allowed || h.endsWith(`.${allowed}`));
}

function isValidSafepayStartUrl(rawUrl) {
  const parts = parseUrlParts(rawUrl);
  if (!parts || parts.protocol !== 'https') return false;
  return isSafepayHost(parts.host);
}

/**
 * Allows HTTPS payment/bank 3DS pages and standard browser iframe blanks required by
 * Cybersource / Cardinal 3DS OTP challenges, while blocking unsafe schemes.
 */
function isSafeWebViewNavigationUrl(rawUrl, trustedReturnHost = '') {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const lower = rawUrl.trim().toLowerCase();

  // Explicitly block dangerous or non-web schemes
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('file:') ||
    lower.startsWith('intent:') ||
    lower.startsWith('data:') ||
    lower.startsWith('content:') ||
    lower.startsWith('tel:') ||
    lower.startsWith('mailto:')
  ) {
    return false;
  }

  // Standard safe iframe / 3DS challenge frames
  if (lower === 'about:blank' || lower === 'about:srcdoc' || lower.startsWith('blob:https://')) {
    return true;
  }

  const parts = parseUrlParts(rawUrl);
  if (!parts) return false;
  if (parts.protocol === 'https') return true;

  // Only allow plain http for local dev return URLs (never arbitrary http sites)
  if (
    parts.protocol === 'http' &&
    (parts.host === 'localhost' || parts.host === '10.0.2.2' || (trustedReturnHost && parts.host === trustedReturnHost))
  ) {
    return true;
  }
  return false;
}

/**
 * Strictly inspects ONLY trusted PetLink return hosts/paths.
 * Never triggers on Safepay's own checkout domain even if redirect_url/cancel_url appear in its query string.
 */
function detectRedirectOutcome(urlStr = '', returnBaseUrl = '') {
  const parts = parseUrlParts(urlStr);
  if (!parts) return null;

  // Never treat Safepay's own domain as a final return redirect
  if (isSafepayHost(parts.host)) return null;

  const expectedParts = parseUrlParts(returnBaseUrl);
  const trustedHosts = new Set(FALLBACK_RETURN_HOSTS);
  if (expectedParts?.host) trustedHosts.add(expectedParts.host);

  const apiParts = parseUrlParts(API_URL);
  if (apiParts?.host) trustedHosts.add(apiParts.host);

  if (!trustedHosts.has(parts.host)) return null;

  // If a specific return path is configured on the same host, confirm path matches
  if (expectedParts && parts.host === expectedParts.host && expectedParts.path && expectedParts.path !== '/') {
    const normalizedPath = parts.path.toLowerCase();
    const expectedPath = expectedParts.path.toLowerCase();
    if (!normalizedPath.startsWith(expectedPath)) {
      return null;
    }
  }

  const checkoutParam = getQueryParam(parts.combinedQuery, 'checkout').toLowerCase();
  const shelterParam = getQueryParam(parts.combinedQuery, 'shelter_payment').toLowerCase();
  const statusParam = getQueryParam(parts.combinedQuery, 'status').toLowerCase();
  const returnedTracker =
    getQueryParam(parts.combinedQuery, 'session_id') ||
    getQueryParam(parts.combinedQuery, 'tracker') ||
    getQueryParam(parts.combinedQuery, 'beacon');

  if (
    checkoutParam === 'cancel' ||
    shelterParam === 'cancel' ||
    statusParam === 'cancel' ||
    statusParam === 'failed'
  ) {
    return { outcome: 'cancelled', tracker: returnedTracker };
  }

  if (
    checkoutParam === 'success' ||
    shelterParam === 'success' ||
    statusParam === 'success'
  ) {
    return { outcome: 'success_redirect', tracker: returnedTracker };
  }

  return null;
}

const PAID_STATES = ['TRACKER_ENDED', 'TRACKER_AUTHORIZED', 'TRACKER_CAPTURED', 'PAID', 'COMPLETED', 'CAPTURED', 'AUTHORIZED'];

/**
 * Reusable In-App Safepay Pakistan Checkout Modal
 * - Renders Safepay's encrypted hosted card & 3DS/OTP flow inside an in-app WebView
 * - Detects redirects strictly by trusted return host/path (never false-triggers on Safepay URLs)
 * - ALWAYS verifies authoritatively server-side via verifyUrl (never trusts redirect alone)
 * - Prevents duplicate verification with an atomic lock ref and retries once if gateway is settling
 */
export default function SafepayModal({
  visible,
  checkoutUrl,
  tracker,
  orderId,
  amount,
  title = 'Secure Card Checkout',
  verifyUrl,
  verifyUrlBuilder,
  returnBaseUrl = `${API_URL}/api/checkout/mobile-return`,
  authHeaders = {},
  onVerifiedSuccess,
  onCancel,
  onFailure,
}) {
  const { tokens } = useUITheme();
  const [phase, setPhase] = useState('checkout'); // 'checkout' | 'verifying' | 'error' | 'cancelled'
  const [webLoading, setWebLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const verifyLockRef = useRef(false);
  const mountedRef = useRef(true);
  const resolvedTrackerRef = useRef(tracker || '');

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (visible) {
      verifyLockRef.current = false;
      resolvedTrackerRef.current = tracker || '';
      setErrorMsg('');
      setWebLoading(true);
      if (!isValidSafepayStartUrl(checkoutUrl)) {
        setPhase('error');
        setErrorMsg('Invalid or untrusted payment checkout URL received from server.');
      } else if (!verifyUrl && typeof verifyUrlBuilder !== 'function') {
        setPhase('error');
        setErrorMsg('Payment verification configuration is incomplete. Please try again.');
      } else {
        setPhase('checkout');
      }
    }
  }, [visible, checkoutUrl, tracker, verifyUrl, verifyUrlBuilder]);

  const performVerifyRequest = useCallback(async (targetVerifyUrl) => {
    const AbortCtrl = typeof globalThis !== 'undefined' ? globalThis.AbortController : null;
    const controller = typeof AbortCtrl === 'function' ? new AbortCtrl() : null;
    const timeoutId = setTimeout(() => {
      if (controller) controller.abort();
    }, 20000);

    try {
      const fetchOpts = {
        method: 'GET',
        headers: authHeaders,
      };
      if (controller) fetchOpts.signal = controller.signal;
      const res = await fetch(targetVerifyUrl, fetchOpts);
      clearTimeout(timeoutId);
      const data = await res.json().catch(() => ({}));
      const stateUp = String(data.state || '').toUpperCase();
      const isPaid =
        res.ok &&
        data.paid === true &&
        (PAID_STATES.includes(stateUp) ||
          String(data.order?.status || '').toLowerCase() === 'paid' ||
          Boolean(data.bookingId));

      return { ok: res.ok, isPaid, data, stateUp };
    } catch (err) {
      clearTimeout(timeoutId);
      throw err;
    }
  }, [authHeaders]);

  const runServerVerification = useCallback(async (overrideTracker = '') => {
    if (verifyLockRef.current) return;

    const effectiveTracker = overrideTracker || resolvedTrackerRef.current || tracker || '';
    const targetVerifyUrl =
      verifyUrl ||
      (typeof verifyUrlBuilder === 'function' && effectiveTracker
        ? verifyUrlBuilder(effectiveTracker)
        : '');

    if (!targetVerifyUrl) {
      setPhase('error');
      setErrorMsg('Payment tracker is missing, so verification cannot run. Please retry checkout.');
      return;
    }

    verifyLockRef.current = true;
    setPhase('verifying');
    setErrorMsg('');

    try {
      let attempt = await performVerifyRequest(targetVerifyUrl);

      // Brief settle retry once (2s) if Safepay Reporter is still finalizing right after redirect
      if (!attempt.isPaid && attempt.ok && (!attempt.stateUp || attempt.stateUp === 'UNKNOWN' || attempt.stateUp === 'TRACKER_STARTED')) {
        await new Promise((r) => setTimeout(r, 2000));
        if (!mountedRef.current) return;
        attempt = await performVerifyRequest(targetVerifyUrl);
      }

      if (!mountedRef.current) return;

      if (attempt.isPaid) {
        if (onVerifiedSuccess) {
          onVerifiedSuccess(attempt.data);
        }
      } else {
        verifyLockRef.current = false;
        setPhase('error');
        setErrorMsg(
          attempt.data?.message ||
            `Payment is not confirmed by the payment gateway yet${attempt.stateUp && attempt.stateUp !== 'UNKNOWN' ? ` (Status: ${attempt.stateUp})` : ''}. If you completed card authorization, wait a few seconds and tap Retry Verification.`
        );
        if (onFailure) onFailure(attempt.data?.message || 'Unverified payment');
      }
    } catch (err) {
      if (!mountedRef.current) return;
      verifyLockRef.current = false;
      setPhase('error');
      setErrorMsg(
        err.name === 'AbortError'
          ? 'Verification timed out. Please check your connection and tap Retry Verification.'
          : 'Network error while verifying payment with server. Please retry.'
      );
      if (onFailure) onFailure(err.message);
    }
  }, [tracker, verifyUrl, verifyUrlBuilder, performVerifyRequest, onVerifiedSuccess, onFailure]);

  const handleNavigationChange = (navState) => {
    const url = navState?.url || '';
    const detected = detectRedirectOutcome(url, returnBaseUrl);
    if (!detected) return;

    if (detected.tracker) resolvedTrackerRef.current = detected.tracker;
    if (detected.outcome === 'cancelled') {
      setPhase('cancelled');
      return;
    }
    if (detected.outcome === 'success_redirect' && !verifyLockRef.current) {
      runServerVerification(detected.tracker);
    }
  };

  const handleRequestClose = () => {
    if (phase === 'verifying') return;
    if (phase === 'checkout') {
      Alert.alert(
        'Leave Payment?',
        'If you already completed your card payment, tap "Verify Payment" instead of closing.',
        [
          { text: 'Continue Paying', style: 'cancel' },
          { text: 'Verify Payment', onPress: () => runServerVerification() },
          {
            text: 'Cancel Payment',
            style: 'destructive',
            onPress: () => {
              if (onCancel) onCancel();
            },
          },
        ]
      );
      return;
    }
    if (onCancel) onCancel();
  };

  if (!visible) return null;

  const isWeb = Platform.OS === 'web';
  const trustedReturnHost = parseUrlParts(returnBaseUrl)?.host || '';

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={handleRequestClose}
    >
      <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={[styles.safe, { backgroundColor: tokens.surface }]}>
        {/* In-App Secure Checkout Header */}
        <Box
          px="lg"
          py="md"
          bg="surface"
          style={{ borderBottomWidth: 1, borderBottomColor: tokens.border }}
        >
          <HStack justify="space-between" align="center" space="sm">
            <HStack space="sm" align="center" style={{ flex: 1 }}>
              <Box
                rounded="md"
                style={{
                  width: 34,
                  height: 34,
                  backgroundColor: tokens.primarySoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Feather name="lock" size={16} color={tokens.primary} />
              </Box>
              <View style={{ flex: 1 }}>
                <Heading size="sm" numberOfLines={1}>{title}</Heading>
                <UIText size="2xs" tone="muted" numberOfLines={1}>
                  {orderId ? `Ref #${String(orderId).slice(-8).toUpperCase()} • ` : ''}
                  PKR {Number(amount || 0).toLocaleString()}
                </UIText>
              </View>
            </HStack>

            <HStack space="xs" align="center">
              <Badge label="Encrypted" action="success" icon="shield" />
              <TouchableOpacity
                onPress={handleRequestClose}
                style={[styles.closeBtn, { backgroundColor: tokens.surfaceSubtle }]}
                disabled={phase === 'verifying'}
              >
                <Feather name="x" size={18} color={tokens.text} />
              </TouchableOpacity>
            </HStack>
          </HStack>
        </Box>

        {/* Body States */}
        {phase === 'verifying' ? (
          <Box flex={1} bg="bg" style={styles.centerState}>
            <Card p="2xl" style={{ width: '100%', maxWidth: 380 }}>
              <VStack space="md" align="center">
                <ActivityIndicator size="large" color={tokens.primary} />
                <Heading size="md" center>Verifying Payment</Heading>
                <UIText size="sm" tone="muted" center>
                  Confirming your transaction directly with payment gateway servers. Please do not close the app.
                </UIText>
              </VStack>
            </Card>
          </Box>
        ) : phase === 'cancelled' ? (
          <Box flex={1} bg="bg" style={styles.centerState}>
            <Card p="2xl" style={{ width: '100%', maxWidth: 380 }}>
              <VStack space="md" align="center">
                <Box p="md" rounded="full" bg={tokens.warningSoft}>
                  <Feather name="alert-triangle" size={28} color={tokens.warning} />
                </Box>
                <Heading size="lg" center>Payment Cancelled</Heading>
                <UIText size="sm" tone="muted" center>
                  Your card was not charged. You can retry checkout or return to the app.
                </UIText>
                <UIButton
                  title="Retry Payment"
                  leftIcon="refresh-cw"
                  onPress={() => {
                    verifyLockRef.current = false;
                    setPhase('checkout');
                  }}
                  fullWidth
                />
                <UIButton title="Return to App" action="secondary" onPress={onCancel} fullWidth />
              </VStack>
            </Card>
          </Box>
        ) : phase === 'error' ? (
          <Box flex={1} bg="bg" style={styles.centerState}>
            <Card p="2xl" style={{ width: '100%', maxWidth: 380 }}>
              <VStack space="md" align="center">
                <Box p="md" rounded="full" bg={tokens.dangerSoft}>
                  <Feather name="alert-circle" size={28} color={tokens.danger} />
                </Box>
                <Heading size="lg" center>Verification Issue</Heading>
                <UIText size="sm" tone="secondary" center>
                  {errorMsg || 'We could not confirm your Safepay transaction yet.'}
                </UIText>
                {(verifyUrl || typeof verifyUrlBuilder === 'function') && (
                  <UIButton
                    title="Retry Verification"
                    leftIcon="check-circle"
                    onPress={() => runServerVerification()}
                    fullWidth
                  />
                )}
                {isValidSafepayStartUrl(checkoutUrl) && (
                  <UIButton
                    title="Back to Card Screen"
                    action="outline"
                    onPress={() => setPhase('checkout')}
                    fullWidth
                  />
                )}
                <UIButton title="Close" action="secondary" onPress={onCancel} fullWidth />
              </VStack>
            </Card>
          </Box>
        ) : isWeb ? (
          /* Graceful Expo Web preview fallback (WebView is native-only on Android/iOS) */
          <Box flex={1} bg="bg" style={styles.centerState}>
            <Card p="2xl" style={{ width: '100%', maxWidth: 420 }}>
              <VStack space="md" align="center">
                <Box p="md" rounded="full" bg={tokens.primarySoft}>
                  <Feather name="credit-card" size={28} color={tokens.primary} />
                </Box>
                <Heading size="lg" center>Secure Card Checkout (Web Preview)</Heading>
                <UIText size="sm" tone="muted" center>
                  On Android &amp; iOS this opens directly inside the in-app WebView. In desktop web preview, open the secure checkout tab and then confirm below.
                </UIText>
                <UIButton
                  title="Open Secure Checkout"
                  leftIcon="external-link"
                  onPress={() => Linking.openURL(checkoutUrl).catch(() => {})}
                  fullWidth
                />
                <UIButton
                  title="Verify Completed Payment"
                  action="outline"
                  leftIcon="check-circle"
                  onPress={() => runServerVerification()}
                  fullWidth
                />
              </VStack>
            </Card>
          </Box>
        ) : (
          /* Native Android & iOS In-App Encrypted WebView */
          <View style={{ flex: 1, position: 'relative', backgroundColor: tokens.bg }}>
            {webLoading && (
              <View style={[styles.webLoader, { backgroundColor: tokens.bg }]}>
                <ActivityIndicator size="large" color={tokens.primary} />
                <UIText size="sm" tone="muted" style={{ marginTop: 10 }}>
                  Loading encrypted card checkout...
                </UIText>
              </View>
            )}

            <WebView
              source={{ uri: checkoutUrl }}
              originWhitelist={['https://*', 'about:*', 'blob:*']}
              javaScriptEnabled
              javaScriptCanOpenWindowsAutomatically
              domStorageEnabled
              thirdPartyCookiesEnabled
              sharedCookiesEnabled
              setSupportMultipleWindows={false}
              mixedContentMode="never"
              startInLoadingState={false}
              onLoadEnd={() => setWebLoading(false)}
              onError={(syntheticEvent) => {
                const desc = syntheticEvent?.nativeEvent?.description;
                setWebLoading(false);
                setPhase('error');
                setErrorMsg(desc ? `Could not load checkout (${desc}).` : 'Network error loading payment checkout.');
              }}
              onHttpError={(syntheticEvent) => {
                const status = syntheticEvent?.nativeEvent?.statusCode;
                const url = syntheticEvent?.nativeEvent?.url || '';
                // Ignore non-critical subresource errors; surface main payment gateway 4xx/5xx failures
                if (status >= 400 && isSafepayHost(parseUrlParts(url)?.host)) {
                  setWebLoading(false);
                  setPhase('error');
                  setErrorMsg(`Payment gateway returned HTTP ${status}. Please retry checkout.`);
                }
              }}
              onShouldStartLoadWithRequest={(req) => {
                if (!isSafeWebViewNavigationUrl(req.url, trustedReturnHost)) return false;
                const detected = detectRedirectOutcome(req.url, returnBaseUrl);
                if (detected) {
                  if (detected.tracker) resolvedTrackerRef.current = detected.tracker;
                  if (detected.outcome === 'cancelled') {
                    setPhase('cancelled');
                    return false;
                  }
                  if (detected.outcome === 'success_redirect') {
                    if (!verifyLockRef.current) runServerVerification(detected.tracker);
                    return false;
                  }
                }
                return true;
              }}
              onNavigationStateChange={handleNavigationChange}
            />

            {/* Compact bottom helper bar in case bank 3DS redirect stays on confirmation page */}
            <Box
              px="lg"
              py="sm"
              bg="surface"
              style={{ borderTopWidth: 1, borderTopColor: tokens.border }}
            >
              <HStack justify="space-between" align="center" space="sm">
                <UIText size="xs" tone="muted" style={{ flex: 1 }}>
                  Finished paying? Verification runs automatically.
                </UIText>
                <UIButton
                  title="Verify Now"
                  size="sm"
                  action="outline"
                  leftIcon="check-circle"
                  onPress={() => runServerVerification()}
                />
              </HStack>
            </Box>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerState: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  webLoader: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
