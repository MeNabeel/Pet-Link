const express = require('express');
const router = express.Router();
const { verifyAuth } = require('../middleware/authMiddleware');
const {
  checkNameUniqueness,
  getShelterProfile,
  upsertShelterProfile,
  getShelterServices,
  createShelterService,
  updateShelterService,
  deleteShelterService,
  getShelterBookings,
  updateBookingStatus,
  getBookingCareLogs,
  addBookingCareLog,
  updateBookingTracking,
  cancelUserBooking,
  createShelterSafepayPayment,
  verifyShelterPayment,
  updateBookingPaymentStatus,
  getPublicShelters,
  getPublicShelterDetails,
  createBookingRequest,
  getUserBookings,
  getShelterReviews,
  createReview,
  respondToReview,
  getMessages,
  sendMessage,
  toggleWishlist,
  getWishlist
} = require('../controllers/supabase/shelterController');

// Profile checking and config
router.get('/check-name', checkNameUniqueness);
router.get('/profile', verifyAuth, getShelterProfile);
router.post('/profile', verifyAuth, upsertShelterProfile);

// Services CRUD
router.get('/services', verifyAuth, getShelterServices);
router.post('/services', verifyAuth, createShelterService);
router.put('/services/:id', verifyAuth, updateShelterService);
router.delete('/services/:id', verifyAuth, deleteShelterService);

// Bookings management (Provider)
router.get('/bookings', verifyAuth, getShelterBookings);
router.put('/bookings/:id/status', verifyAuth, updateBookingStatus);
router.put('/bookings/:id/payment-status', verifyAuth, updateBookingPaymentStatus);
router.get('/bookings/:id/care-logs', verifyAuth, getBookingCareLogs);
router.post('/bookings/:id/care-logs', verifyAuth, addBookingCareLog);
router.put('/bookings/:id/tracking', verifyAuth, updateBookingTracking);

// User specific bookings, cancellation & Safepay payment
router.get('/user/bookings', verifyAuth, getUserBookings);
router.put('/user/bookings/:id/cancel', verifyAuth, cancelUserBooking);
router.post('/user/bookings/:id/pay-safepay', verifyAuth, createShelterSafepayPayment);
router.get('/user/bookings/verify-payment/:tracker', verifyShelterPayment);

// Messages endpoints
router.get('/messages/:bookingId', getMessages);
router.post('/messages', verifyAuth, sendMessage);

// Reviews
router.get('/reviews', getShelterReviews);
router.post('/reviews', verifyAuth, createReview);
router.post('/reviews/:id/response', verifyAuth, respondToReview);

// Wishlists
router.post('/wishlist', verifyAuth, toggleWishlist);
router.get('/wishlist', verifyAuth, getWishlist);

// Public discovery
router.get('/public/list', getPublicShelters);
router.get('/public/:id', getPublicShelterDetails);
router.post('/public/bookings', verifyAuth, createBookingRequest);

module.exports = router;
