const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const db = require('../../database/connection');
const logger = require('../../services/logger');
const rateLimit = require('express-rate-limit');

const router = express.Router();

/**
 * Rate limiting for auth endpoints
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 attempts per window
  message: {
    error: 'Too many authentication attempts',
    message: 'Please try again in 15 minutes'
  },
  standardHeaders: true,
  legacyHeaders: false
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3, // 3 registrations per hour per IP
  message: {
    error: 'Too many registration attempts',
    message: 'Please try again in 1 hour'
  }
});

/**
 * Validation middleware
 */
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Validation failed',
      details: errors.array()
    });
  }
  next();
};

/**
 * Generate JWT token
 */
const generateToken = (userId, email) => {
  return jwt.sign(
    { userId, email },
    process.env.JWT_SECRET || 'vddm-secret-key',
    { expiresIn: '7d' }
  );
};

/**
 * POST /api/v1/auth/register
 * Register new user
 */
router.post('/register',
  registerLimiter,
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }).matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/),
  body('name').isLength({ min: 2, max: 100 }).trim(),
  body('institution').optional().isLength({ max: 200 }).trim(),
  handleValidationErrors,
  async (req, res) => {
    try {
      const { email, password, name, institution } = req.body;
      
      // Check if user already exists
      const existingUser = await db('users').where({ email }).first();
      if (existingUser) {
        return res.status(409).json({
          error: 'User already exists',
          message: 'An account with this email already exists'
        });
      }
      
      // Hash password
      const saltRounds = 12;
      const hashedPassword = await bcrypt.hash(password, saltRounds);
      
      // Create user
      const [userId] = await db('users').insert({
        email,
        password_hash: hashedPassword,
        name,
        institution: institution || null,
        role: 'researcher',
        is_verified: false,
        created_at: new Date(),
        updated_at: new Date()
      }).returning('id');
      
      // Generate token
      const token = generateToken(userId, email);
      
      logger.info(`New user registered: ${email}`);
      
      res.status(201).json({
        success: true,
        message: 'User registered successfully',
        user: {
          id: userId,
          email,
          name,
          institution,
          role: 'researcher'
        },
        token
      });
      
    } catch (error) {
      logger.error(`Registration error: ${error.message}`);
      res.status(500).json({
        error: 'Registration failed',
        message: 'An error occurred during registration'
      });
    }
  }
);

/**
 * POST /api/v1/auth/login
 * User login
 */
router.post('/login',
  authLimiter,
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 1 }),
  handleValidationErrors,
  async (req, res) => {
    try {
      const { email, password } = req.body;
      
      // Find user
      const user = await db('users').where({ email }).first();
      if (!user) {
        return res.status(401).json({
          error: 'Invalid credentials',
          message: 'Email or password is incorrect'
        });
      }
      
      // Check password
      const isValidPassword = await bcrypt.compare(password, user.password_hash);
      if (!isValidPassword) {
        return res.status(401).json({
          error: 'Invalid credentials',
          message: 'Email or password is incorrect'
        });
      }
      
      // Update last login
      await db('users')
        .where({ id: user.id })
        .update({ 
          last_login: new Date(),
          updated_at: new Date()
        });
      
      // Generate token
      const token = generateToken(user.id, user.email);
      
      logger.info(`User logged in: ${email}`);
      
      res.json({
        success: true,
        message: 'Login successful',
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          institution: user.institution,
          role: user.role,
          is_verified: user.is_verified
        },
        token
      });
      
    } catch (error) {
      logger.error(`Login error: ${error.message}`);
      res.status(500).json({
        error: 'Login failed',
        message: 'An error occurred during login'
      });
    }
  }
);

/**
 * POST /api/v1/auth/refresh
 * Refresh JWT token
 */
router.post('/refresh',
  body('token').isJWT(),
  handleValidationErrors,
  async (req, res) => {
    try {
      const { token } = req.body;
      
      // Verify token (even if expired)
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'vddm-secret-key', {
        ignoreExpiration: true
      });
      
      // Check if user still exists
      const user = await db('users').where({ id: decoded.userId }).first();
      if (!user) {
        return res.status(401).json({
          error: 'Invalid token',
          message: 'User no longer exists'
        });
      }
      
      // Generate new token
      const newToken = generateToken(user.id, user.email);
      
      res.json({
        success: true,
        token: newToken,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role
        }
      });
      
    } catch (error) {
      logger.error(`Token refresh error: ${error.message}`);
      res.status(401).json({
        error: 'Token refresh failed',
        message: 'Invalid or expired token'
      });
    }
  }
);

/**
 * GET /api/v1/auth/profile
 * Get user profile (requires authentication)
 */
router.get('/profile', async (req, res) => {
  try {
    // Extract token from header
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        error: 'No token provided',
        message: 'Authorization header required'
      });
    }
    
    const token = authHeader.substring(7);
    
    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'vddm-secret-key');
    
    // Get user profile
    const user = await db('users')
      .where({ id: decoded.userId })
      .select('id', 'email', 'name', 'institution', 'role', 'is_verified', 'created_at', 'last_login')
      .first();
    
    if (!user) {
      return res.status(404).json({
        error: 'User not found',
        message: 'User profile not found'
      });
    }
    
    // Get user statistics
    const [paperCount, defenseCount, queryCount] = await Promise.all([
      db('papers').where({ author_id: user.id }).count('* as count').first(),
      db('defense_entries')
        .join('papers', 'defense_entries.paper_id', 'papers.id')
        .where('papers.author_id', user.id)
        .count('* as count')
        .first(),
      db('query_logs').where({ user_id: user.id }).count('* as count').first()
    ]);
    
    res.json({
      success: true,
      user: {
        ...user,
        statistics: {
          papers: parseInt(paperCount.count),
          defenses: parseInt(defenseCount.count),
          queries: parseInt(queryCount.count)
        }
      }
    });
    
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        error: 'Invalid token',
        message: 'Token is malformed or invalid'
      });
    }
    
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        error: 'Token expired',
        message: 'Please refresh your token'
      });
    }
    
    logger.error(`Profile fetch error: ${error.message}`);
    res.status(500).json({
      error: 'Profile fetch failed',
      message: 'An error occurred while fetching profile'
    });
  }
});

/**
 * PUT /api/v1/auth/profile
 * Update user profile
 */
router.put('/profile',
  body('name').optional().isLength({ min: 2, max: 100 }).trim(),
  body('institution').optional().isLength({ max: 200 }).trim(),
  handleValidationErrors,
  async (req, res) => {
    try {
      // Extract and verify token
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
          error: 'No token provided'
        });
      }
      
      const token = authHeader.substring(7);
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'vddm-secret-key');
      
      const updates = {
        ...req.body,
        updated_at: new Date()
      };
      
      // Remove undefined fields
      Object.keys(updates).forEach(key => {
        if (updates[key] === undefined) {
          delete updates[key];
        }
      });
      
      const updatedRows = await db('users')
        .where({ id: decoded.userId })
        .update(updates);
      
      if (updatedRows === 0) {
        return res.status(404).json({
          error: 'User not found'
        });
      }
      
      logger.info(`Profile updated for user: ${decoded.userId}`);
      
      res.json({
        success: true,
        message: 'Profile updated successfully'
      });
      
    } catch (error) {
      logger.error(`Profile update error: ${error.message}`);
      res.status(500).json({
        error: 'Profile update failed',
        message: error.message
      });
    }
  }
);

/**
 * POST /api/v1/auth/logout
 * Logout user (client-side token removal)
 */
router.post('/logout', (req, res) => {
  // With JWT, logout is primarily client-side
  // Server can maintain a blacklist for enhanced security
  res.json({
    success: true,
    message: 'Logged out successfully'
  });
});

module.exports = router;
