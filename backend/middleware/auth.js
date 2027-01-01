const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');

/**
 * Checks that a decoded token belongs to an existing user and was issued since
 * their last password change. Tokens without a version count as version 0.
 */
const isSessionActive = async (decoded) => {
  if (!mongoose.isValidObjectId(decoded.id)) return false;
  const user = await User.findById(decoded.id).select('tokenVersion');
  return Boolean(user) && (user.tokenVersion || 0) === (decoded.tokenVersion || 0);
};

/**
 * Middleware to strictly verify JWT token.
 * Rejects missing, malformed, expired, or revoked tokens with HTTP 401.
 * Attaches decoded user ID to req.userId.
 */
const verifyToken = async (req, res, next) => {
  let decoded;
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(401).json({ message: 'Not authorized, no token' });
    }

    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      return res.status(401).json({ message: 'Not authorized, token format must be Bearer <token>' });
    }

    const token = parts[1];
    if (!token) {
      return res.status(401).json({ message: 'Not authorized, no token' });
    }

    if (!process.env.JWT_SECRET) {
      console.error('FATAL: JWT_SECRET environment variable is missing.');
      return res.status(500).json({ message: 'Internal server configuration error' });
    }

    decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!decoded || !decoded.id) {
      return res.status(401).json({ message: 'Not authorized, invalid token payload' });
    }

  } catch (error) {
    return res.status(401).json({ message: 'Not authorized, token failed' });
  }

  try {
    if (!(await isSessionActive(decoded))) {
      return res.status(401).json({ message: 'Session expired, please log in again' });
    }
  } catch (error) {
    // A database failure is a server error, not an invalid login
    return next(error);
  }

  req.userId = decoded.id;
  next();
};

/**
 * Middleware that only lets admins through. Must run after verifyToken.
 * The role is read from the database so revoking it takes effect immediately.
 */
const requireAdmin = async (req, res, next) => {
  try {
    const user = await User.findById(req.userId).select('role');
    if (user?.role !== 'admin') {
      return res.status(403).json({ message: 'Admin access required' });
    }
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Middleware for optional authentication.
 * If valid Bearer token is present, sets req.userId.
 * If no token or invalid, proceeds without setting req.userId.
 */
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      if (token && process.env.JWT_SECRET) {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        if (decoded && decoded.id && await isSessionActive(decoded)) {
          req.userId = decoded.id;
        }
      }
    }
  } catch (error) {
    // Intentionally ignore token errors for optional auth
    req.userId = null;
  }
  next();
};

/**
 * Generates a signed JWT token with configurable expiration.
 * @param {string|mongoose.Types.ObjectId} id
 * @param {number} [tokenVersion] - The user's current tokenVersion
 */
const generateToken = (id, tokenVersion = 0) => {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable is required to generate tokens');
  }
  return jwt.sign({ id, tokenVersion }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  });
};

module.exports = {
  verifyToken,
  requireAdmin,
  optionalAuth,
  generateToken
};
