const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'petlink_super_secret_key_2026';

/**
 * Verifies Authorization Bearer JWT when present and pins req.user.id + x-requester-id
 * so a client cannot spoof another user's ID.
 * Rejects tampered/expired tokens with 401.
 */
const verifyAuth = (req, res, next) => {
  const authHeader = req.headers['authorization'] || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token && token !== 'null' && token !== 'undefined') {
      try {
        const decoded = jwt.verify(token, JWT_SECRET);
        if (decoded && decoded.id) {
          req.user = { id: String(decoded.id) };
          req.headers['x-requester-id'] = String(decoded.id);
          req.headers['x-user-id'] = String(decoded.id);
          return next();
        }
      } catch (err) {
        return res.status(401).json({
          success: false,
          message: 'Session expired or invalid authentication token. Please sign in again.'
        });
      }
    }
  }

  // Fallback for cached pre-JWT sessions unless STRICT_JWT_AUTH=true
  if (process.env.STRICT_JWT_AUTH === 'true') {
    return res.status(401).json({
      success: false,
      message: 'Authentication token required.'
    });
  }

  const fallbackId = req.headers['x-requester-id'] || req.headers['x-user-id'];
  if (!fallbackId) {
    return res.status(401).json({
      success: false,
      message: 'Unauthorized access.'
    });
  }

  req.user = { id: String(fallbackId) };
  return next();
};

/**
 * Optional auth middleware: verifies Bearer token if present and sets req.user,
 * but allows unauthenticated requests to pass through for public endpoints.
 */
const optionalAuth = (req, res, next) => {
  const authHeader = req.headers['authorization'] || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token && token !== 'null' && token !== 'undefined') {
      try {
        const decoded = jwt.verify(token, JWT_SECRET);
        if (decoded && decoded.id) {
          req.user = { id: String(decoded.id) };
          req.headers['x-requester-id'] = String(decoded.id);
          req.headers['x-user-id'] = String(decoded.id);
        }
      } catch {
        // Ignore invalid optional token on public routes
      }
    }
  }
  return next();
};

module.exports = {
  verifyAuth,
  optionalAuth
};
