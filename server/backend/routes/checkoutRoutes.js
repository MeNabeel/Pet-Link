const express = require('express');
const router = express.Router();
const {
  createCheckoutSession,
  verifySafepayPayment,
  handleSafepayWebhook,
  handleWebhook,
  getOrderStatus
} = require('../controllers/checkoutController');

// Safepay checkout session creation (also supports Cash on Delivery)
router.post('/create-session', createCheckoutSession);

// Safepay payment verification on redirect return
router.get('/verify/:tracker', verifySafepayPayment);

// Safepay asynchronous webhook handler
router.post('/safepay-webhook', handleSafepayWebhook);

// Legacy Stripe webhook handler (paused/commented internally, kept for future use)
router.post('/webhook', handleWebhook);

// Check order status by order ID or tracker/session ID
router.get('/status/:identifier', getOrderStatus);

module.exports = router;
