import API_URL from '../config';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Image,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Alert,
  Modal,
  TextInput,
} from 'react-native';
import { Feather, FontAwesome } from '@expo/vector-icons';
import RoadPickupTimeline from './RoadPickupTimeline';
import SafepayModal from './SafepayModal';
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
  SkeletonBox,
  useUITheme,
} from './ui';

const ACTIVE_STATUSES = ['Pending', 'Accepted', 'Active', 'Approved', 'Confirmed', 'Checked In'];
const CANCELLABLE_STATUSES = ['Pending', 'Accepted', 'Approved', 'Confirmed'];

const formatDateShort = (iso) => {
  if (!iso) return 'N/A';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'N/A';
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
};

const getLogIcon = (category = '') => {
  const c = category.toLowerCase();
  if (c.includes('meal') || c.includes('food')) return 'coffee';
  if (c.includes('pickup') || c.includes('road') || c.includes('transit')) return 'truck';
  if (c.includes('walk') || c.includes('play')) return 'sun';
  if (c.includes('med') || c.includes('health')) return 'activity';
  if (c.includes('groom') || c.includes('bath')) return 'scissors';
  return 'clipboard';
};

export default function ShelteredPetsSection({ user, onBrowseShelters }) {
  const { tokens } = useUITheme();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [filterMode, setFilterMode] = useState('all'); // 'active' | 'all'
  const [selectedId, setSelectedId] = useState(null);

  // Cancel booking state
  const [cancellingId, setCancellingId] = useState(null);

  // In-app Safepay shelter payment state
  const [payingId, setPayingId] = useState(null);
  const [safepaySession, setSafepaySession] = useState(null);

  // Verified Post-Stay Review state
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Photo viewer modal
  const [photoPreview, setPhotoPreview] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const userId = user?._id || user?.id;

  const authHeaders = useCallback(() => {
    const headers = { 'Content-Type': 'application/json' };
    if (userId) headers['x-requester-id'] = userId;
    if (user?.token) headers.Authorization = `Bearer ${user.token}`;
    return headers;
  }, [userId, user?.token]);

  const showNotice = (type, text) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 3500);
  };

  const fetchBookings = useCallback(async (isRefresh = false) => {
    if (!userId) {
      setLoading(false);
      return;
    }
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_URL}/api/shelter/user/bookings`, {
        headers: authHeaders(),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'Unable to load shelter bookings.');
      }
      const data = await res.json();
      const list = Array.isArray(data) ? data : [];
      setBookings(list);
      setSelectedId((prev) => {
        if (prev && list.some((b) => String(b.id) === String(prev))) return prev;
        const firstActive = list.find((b) => ACTIVE_STATUSES.includes(b.status));
        return firstActive ? firstActive.id : (list[0]?.id || null);
      });
    } catch (err) {
      setError(err.message || 'Could not load your shelter stays.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId, authHeaders]);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  const visibleBookings = useMemo(() => {
    if (filterMode === 'active') {
      return bookings.filter((b) => ACTIVE_STATUSES.includes(b.status));
    }
    return bookings;
  }, [bookings, filterMode]);

  const selectedBooking = useMemo(
    () => visibleBookings.find((b) => String(b.id) === String(selectedId)) || visibleBookings[0] || null,
    [visibleBookings, selectedId]
  );

  useEffect(() => {
    setReviewRating(5);
    setReviewComment('');
  }, [selectedBooking?.id]);

  const handleCancelBooking = (booking) => {
    Alert.alert(
      'Cancel Shelter Booking',
      `Cancel boarding stay for ${booking.petName || 'your pet'} at ${booking.shelterName || 'this shelter'}? Your pet status will return to Active.`,
      [
        { text: 'Keep Booking', style: 'cancel' },
        {
          text: 'Cancel Stay',
          style: 'destructive',
          onPress: async () => {
            setCancellingId(booking.id);
            try {
              const res = await fetch(`${API_URL}/api/shelter/user/bookings/${booking.id}/cancel`, {
                method: 'PUT',
                headers: authHeaders(),
                body: JSON.stringify({ reason: 'Cancelled by pet owner via mobile app' }),
              });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(data.message || 'Could not cancel booking.');
              showNotice('success', 'Booking cancelled and pet status restored to Active.');
              await fetchBookings(true);
            } catch (err) {
              showNotice('error', err.message || 'Cancellation failed.');
            } finally {
              setCancellingId(null);
            }
          },
        },
      ]
    );
  };

  const handleStartSafepay = async (booking) => {
    if (!booking?.id) return;
    setPayingId(booking.id);
    try {
      const res = await fetch(`${API_URL}/api/shelter/user/bookings/${booking.id}/pay-safepay`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          returnUrl: `${API_URL}/api/checkout/mobile-return`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      const payUrl = data.checkoutUrl || data.url;
      const trackerToken = data.tracker || data.sessionId || '';
      if (!res.ok || !payUrl || !trackerToken) {
        throw new Error(data.message || 'Unable to launch Safepay checkout for this booking.');
      }
      setSafepaySession({
        bookingId: booking.id,
        url: payUrl,
        tracker: trackerToken,
        amount: Number(booking.totalAmount || 0),
        shelterName: booking.shelterName || 'Shelter Boarding',
      });
    } catch (err) {
      showNotice('error', err.message || 'Payment initialization failed.');
    } finally {
      setPayingId(null);
    }
  };

  const handleSubmitReview = async () => {
    if (!selectedBooking?.id) return;
    if (!reviewRating || reviewRating < 1 || reviewRating > 5) {
      showNotice('error', 'Please select a star rating from 1 to 5.');
      return;
    }

    setSubmittingReview(true);
    try {
      const res = await fetch(`${API_URL}/api/shelter/reviews`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          bookingId: selectedBooking.id,
          rating: reviewRating,
          comment: reviewComment.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Unable to submit review.');
      setReviewComment('');
      showNotice('success', 'Thank you! Your verified shelter review has been published.');
      await fetchBookings(true);
    } catch (err) {
      showNotice('error', err.message || 'Could not submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <VStack space="md" style={{ padding: 16 }}>
        {[1, 2].map((k) => (
          <Card key={k} p="lg">
            <SkeletonBox width="60%" height={16} />
            <SkeletonBox width="85%" height={12} style={{ marginTop: 8 }} />
            <SkeletonBox width="100%" height={60} style={{ marginTop: 12 }} />
          </Card>
        ))}
      </VStack>
    );
  }

  if (error) {
    return (
      <Box p="lg">
        <Card p="xl" variant="outline">
          <VStack space="md" align="center">
            <Box p="md" rounded="full" bg={tokens.dangerSoft}>
              <Feather name="alert-circle" size={24} color={tokens.danger} />
            </Box>
            <Heading size="md" center>Could Not Load Stays</Heading>
            <UIText size="sm" tone="muted" center>{error}</UIText>
            <UIButton title="Retry" leftIcon="refresh-cw" onPress={() => fetchBookings()} />
          </VStack>
        </Card>
      </Box>
    );
  }

  if (bookings.length === 0) {
    return (
      <Box p="lg">
        <Card p="2xl" variant="outline">
          <VStack space="md" align="center">
            <Box p="md" rounded="full" bg={tokens.primarySoft}>
              <Feather name="home" size={28} color={tokens.primary} />
            </Box>
            <Heading size="md" center>No Sheltered Pets Yet</Heading>
            <UIText size="sm" tone="muted" center>
              Once you book a verified shelter, track daily meals, caretaker photos, road pickup checkpoints, and payments right here.
            </UIText>
            {onBrowseShelters && (
              <UIButton title="Explore Shelters" leftIcon="search" onPress={onBrowseShelters} />
            )}
          </VStack>
        </Card>
      </Box>
    );
  }

  const activeCount = bookings.filter((b) => ACTIVE_STATUSES.includes(b.status)).length;
  const careLogs = Array.isArray(selectedBooking?.careLogs) ? selectedBooking.careLogs : [];
  const statusStr = String(selectedBooking?.status || 'Pending');
  const isCompleted = statusStr.toLowerCase() === 'completed';
  const isCancelled = statusStr.toLowerCase().includes('cancel') || statusStr.toLowerCase() === 'rejected';
  const canCancel = CANCELLABLE_STATUSES.includes(statusStr);
  const payStatus = String(selectedBooking?.paymentStatus || 'Unpaid');
  const isPaid = payStatus.toLowerCase() === 'paid';
  const canPayOnline = !isPaid && !isCancelled && Number(selectedBooking?.totalAmount || 0) > 0;
  const hasPickup =
    selectedBooking &&
    ((selectedBooking.pickupOption && selectedBooking.pickupOption !== 'No Pickup') ||
      selectedBooking.pickupStatus ||
      selectedBooking.pickupDriverName ||
      selectedBooking.pickupLocationNote);

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 32 }}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => fetchBookings(true)} tintColor={tokens.primary} />
      }
    >
      {feedback && (
        <Box
          px="md"
          py="sm"
          rounded="md"
          style={{
            backgroundColor: feedback.type === 'error' ? tokens.dangerSoft : tokens.successSoft,
            borderWidth: 1,
            borderColor: feedback.type === 'error' ? tokens.dangerBorder : tokens.successBorder,
          }}
        >
          <HStack space="xs" align="center">
            <Feather
              name={feedback.type === 'error' ? 'alert-circle' : 'check-circle'}
              size={14}
              color={feedback.type === 'error' ? tokens.danger : tokens.success}
            />
            <UIText size="xs" bold tone={feedback.type === 'error' ? 'danger' : 'success'} style={{ flex: 1 }}>
              {feedback.text}
            </UIText>
          </HStack>
        </Box>
      )}

      {/* Filter Pills */}
      <HStack space="sm" justify="space-between" align="center">
        <HStack space="xs">
          {[
            { key: 'active', label: `Active (${activeCount})` },
            { key: 'all', label: `All Stays (${bookings.length})` },
          ].map((t) => {
            const active = filterMode === t.key;
            return (
              <TouchableOpacity
                key={t.key}
                style={[
                  styles.filterPill,
                  { backgroundColor: active ? tokens.primary : tokens.surfaceSubtle },
                ]}
                onPress={() => setFilterMode(t.key)}
              >
                <UIText size="xs" bold tone={active ? 'inverse' : 'secondary'}>{t.label}</UIText>
              </TouchableOpacity>
            );
          })}
        </HStack>

        <TouchableOpacity onPress={() => fetchBookings(true)}>
          <HStack space="xs" align="center">
            <Feather name="refresh-cw" size={13} color={tokens.primary} />
            <UIText size="xs" bold tone="primary">Refresh</UIText>
          </HStack>
        </TouchableOpacity>
      </HStack>

      {/* Horizontal Selector for Multiple Bookings */}
      {visibleBookings.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {visibleBookings.map((b) => {
            const isSel = selectedBooking && String(b.id) === String(selectedBooking.id);
            return (
              <TouchableOpacity
                key={b.id}
                activeOpacity={0.85}
                onPress={() => setSelectedId(b.id)}
                style={[
                  styles.stayChip,
                  {
                    backgroundColor: isSel ? tokens.primarySoft : tokens.surface,
                    borderColor: isSel ? tokens.primary : tokens.border,
                  },
                ]}
              >
                <HStack space="sm" align="center">
                  {b.petImage ? (
                    <Image source={{ uri: b.petImage }} style={styles.chipAvatar} />
                  ) : (
                    <Box rounded="full" bg="subtle" style={styles.chipAvatarFallback}>
                      <Feather name="heart" size={14} color={tokens.primary} />
                    </Box>
                  )}
                  <View>
                    <UIText size="xs" bold numberOfLines={1}>{b.petName || 'Companion'}</UIText>
                    <UIText size="2xs" tone="muted" numberOfLines={1}>{b.shelterName || 'Shelter'}</UIText>
                  </View>
                  <Badge
                    label={b.status || 'Pending'}
                    action={
                      b.status === 'Completed'
                        ? 'success'
                        : String(b.status || '').includes('Cancel')
                        ? 'error'
                        : 'info'
                    }
                  />
                </HStack>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      ) : (
        <Card p="xl" variant="outline">
          <UIText size="sm" tone="muted" center>
            No active shelter stays right now. Switch to All Stays to review completed bookings.
          </UIText>
        </Card>
      )}

      {/* Selected Booking Detail Stack */}
      {selectedBooking && (
        <VStack space="md">
          {/* Overview & Payment Card */}
          <Card p="lg">
            <VStack space="md">
              <HStack justify="space-between" align="flex-start" space="sm">
                <View style={{ flex: 1 }}>
                  <Heading size="lg">{selectedBooking.petName || 'Companion'}</Heading>
                  <UIText size="xs" tone="muted" style={{ marginTop: 2 }}>
                    {selectedBooking.shelterName || 'Verified Shelter'}
                    {selectedBooking.shelterCity ? ` • ${selectedBooking.shelterCity}` : ''}
                  </UIText>
                </View>
                <Badge
                  label={statusStr}
                  action={isCompleted ? 'success' : isCancelled ? 'error' : 'info'}
                />
              </HStack>

              <HStack space="sm" wrap>
                <Badge
                  label={`${formatDateShort(selectedBooking.checkInDate)} → ${formatDateShort(selectedBooking.checkOutDate)}`}
                  action="muted"
                  icon="calendar"
                />
                <Badge
                  label={`PKR ${Number(selectedBooking.totalAmount || 0).toLocaleString()}`}
                  action="info"
                  icon="tag"
                />
                <Badge
                  label={isPaid ? 'Paid' : payStatus}
                  action={isPaid ? 'success' : 'warning'}
                  icon="credit-card"
                />
              </HStack>

              {/* Actions: In-App Safepay & Cancel before check-in */}
              {(canPayOnline || canCancel) && (
                <>
                  <Divider />
                  <HStack space="sm">
                    {canPayOnline && (
                      <UIButton
                        title="Pay with Safepay"
                        size="sm"
                        leftIcon="credit-card"
                        loading={payingId === selectedBooking.id}
                        onPress={() => handleStartSafepay(selectedBooking)}
                        style={{ flex: 1 }}
                      />
                    )}
                    {canCancel && (
                      <UIButton
                        title="Cancel Booking"
                        size="sm"
                        action="danger"
                        leftIcon="x-circle"
                        loading={cancellingId === selectedBooking.id}
                        onPress={() => handleCancelBooking(selectedBooking)}
                        style={{ flex: 1 }}
                      />
                    )}
                  </HStack>
                </>
              )}
            </VStack>
          </Card>

          {/* Road Pickup 5-Stage Timeline (Real Backend Status Only) */}
          {hasPickup && (
            <Card p="lg">
              <RoadPickupTimeline
                pickupStatus={selectedBooking.pickupStatus}
                bookingStatus={selectedBooking.status}
                driverName={selectedBooking.pickupDriverName}
                vehicleInfo={selectedBooking.pickupVehicleInfo}
                locationNote={selectedBooking.pickupLocationNote}
                eta={selectedBooking.pickupEta}
              />
            </Card>
          )}

          {/* Daily Meal, Care Logs & Caretaker Photos */}
          <Card p="lg">
            <VStack space="md">
              <HStack justify="space-between" align="center">
                <Heading size="md">Daily Care &amp; Meal Logs</Heading>
                <Badge label={`${careLogs.length} update${careLogs.length === 1 ? '' : 's'}`} action="info" />
              </HStack>

              {careLogs.length === 0 ? (
                <Box p="lg" rounded="md" bg="subtle">
                  <VStack space="xs" align="center">
                    <Feather name="clipboard" size={20} color={tokens.textMuted} />
                    <UIText size="xs" tone="muted" center>
                      No care updates logged yet. Meals, walks, health notes, and photos from your shelter will appear here.
                    </UIText>
                  </VStack>
                </Box>
              ) : (
                <VStack space="sm">
                  {careLogs.map((log, idx) => (
                    <Box
                      key={log.id || idx}
                      p="md"
                      rounded="md"
                      bg="subtle"
                      border
                    >
                      <VStack space="xs">
                        <HStack justify="space-between" align="center">
                          <HStack space="xs" align="center">
                            <Feather name={getLogIcon(log.category)} size={13} color={tokens.primary} />
                            <UIText size="xs" bold tone="primary">{log.category || 'Care Update'}</UIText>
                          </HStack>
                          <UIText size="2xs" tone="muted">
                            {log.createdAt ? new Date(log.createdAt).toLocaleString() : ''}
                          </UIText>
                        </HStack>

                        {log.title ? <Heading size="xs">{log.title}</Heading> : null}
                        {log.notes || log.description ? (
                          <UIText size="xs" tone="secondary" style={{ lineHeight: 18 }}>
                            {log.notes || log.description}
                          </UIText>
                        ) : null}

                        {log.mood ? (
                          <Badge label={`Mood: ${log.mood}`} action="success" icon="smile" />
                        ) : null}

                        {log.photoUrl || log.imageUrl ? (
                          <TouchableOpacity
                            activeOpacity={0.9}
                            onPress={() => setPhotoPreview(log.photoUrl || log.imageUrl)}
                          >
                            <Image
                              source={{ uri: log.photoUrl || log.imageUrl }}
                              style={styles.logPhoto}
                            />
                          </TouchableOpacity>
                        ) : null}
                      </VStack>
                    </Box>
                  ))}
                </VStack>
              )}
            </VStack>
          </Card>

          {/* Verified Post-Stay Review Form (Completed Stays Only, Prevents Duplicates) */}
          {isCompleted && (
            <Card p="lg">
              {selectedBooking.hasReviewed ? (
                <HStack space="sm" align="center">
                  <Box p="sm" rounded="full" bg={tokens.successSoft}>
                    <Feather name="check-circle" size={18} color={tokens.success} />
                  </Box>
                  <View style={{ flex: 1 }}>
                    <Heading size="xs">Verified Review Submitted</Heading>
                    <UIText size="xs" tone="muted">
                      Thank you for rating {selectedBooking.shelterName}. Only one review is allowed per completed stay.
                    </UIText>
                  </View>
                </HStack>
              ) : (
                <VStack space="md">
                  <VStack space="xs">
                    <Heading size="md">Rate Your Stay</Heading>
                    <UIText size="xs" tone="muted">
                      Share your verified experience at {selectedBooking.shelterName}.
                    </UIText>
                  </VStack>

                  <HStack space="sm" align="center">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <TouchableOpacity key={star} onPress={() => setReviewRating(star)}>
                        <FontAwesome
                          name={star <= reviewRating ? 'star' : 'star-o'}
                          size={26}
                          color={star <= reviewRating ? '#F59E0B' : tokens.borderStrong}
                        />
                      </TouchableOpacity>
                    ))}
                    <UIText size="sm" bold tone="primary" style={{ marginLeft: 6 }}>
                      {reviewRating} / 5
                    </UIText>
                  </HStack>

                  <TextInput
                    style={[
                      styles.reviewInput,
                      {
                        backgroundColor: tokens.surfaceSubtle,
                        borderColor: tokens.borderStrong,
                        color: tokens.text,
                      },
                    ]}
                    placeholder="Write about cleanliness, care updates, and staff..."
                    placeholderTextColor={tokens.textMuted}
                    value={reviewComment}
                    onChangeText={setReviewComment}
                    multiline
                    numberOfLines={3}
                  />

                  <UIButton
                    title="Submit Verified Review"
                    leftIcon="star"
                    loading={submittingReview}
                    onPress={handleSubmitReview}
                    fullWidth
                  />
                </VStack>
              )}
            </Card>
          )}
        </VStack>
      )}

      {/* Fullscreen Caretaker Photo Viewer */}
      <Modal visible={Boolean(photoPreview)} transparent animationType="fade" onRequestClose={() => setPhotoPreview(null)}>
        <TouchableOpacity
          activeOpacity={1}
          style={[styles.photoOverlay, { backgroundColor: tokens.overlay }]}
          onPress={() => setPhotoPreview(null)}
        >
          {photoPreview && (
            <Image source={{ uri: photoPreview }} style={styles.fullPhoto} resizeMode="contain" />
          )}
        </TouchableOpacity>
      </Modal>

      {/* Reusable In-App Safepay WebView Checkout for Shelter Bookings */}
      <SafepayModal
        visible={Boolean(safepaySession)}
        checkoutUrl={safepaySession?.url}
        tracker={safepaySession?.tracker}
        orderId={safepaySession?.bookingId}
        amount={safepaySession?.amount}
        title={`Pay ${safepaySession?.shelterName || 'Shelter'}`}
        verifyUrl={
          safepaySession?.tracker
            ? `${API_URL}/api/shelter/user/bookings/verify-payment/${encodeURIComponent(safepaySession.tracker)}`
            : ''
        }
        verifyUrlBuilder={(trk) =>
          `${API_URL}/api/shelter/user/bookings/verify-payment/${encodeURIComponent(trk)}`
        }
        returnBaseUrl={`${API_URL}/api/checkout/mobile-return`}
        authHeaders={authHeaders()}
        onVerifiedSuccess={() => {
          setSafepaySession(null);
          showNotice('success', 'Shelter payment verified and marked Paid!');
          fetchBookings(true);
        }}
        onCancel={() => setSafepaySession(null)}
        onFailure={() => {}}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  filterPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
  },
  stayChip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  chipAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  chipAvatarFallback: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logPhoto: {
    width: '100%',
    height: 170,
    borderRadius: 12,
    marginTop: 6,
  },
  reviewInput: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    minHeight: 82,
    textAlignVertical: 'top',
    fontSize: 13.5,
  },
  photoOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  fullPhoto: {
    width: '100%',
    height: '75%',
    borderRadius: 16,
  },
});
