const jwt = require('jsonwebtoken');
const db = require('../../database/connection');
const logger = require('../../services/logger');
const { UnauthorizedError, ForbiddenError } = require('./errorHandler');

/**
 * Secure JWT Manager with proper secret validation
 */
class JWTManager {
  constructor() {
    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET environment variable is required');
    }
    if (process.env.JWT_SECRET.length < 64) {
      throw new Error('JWT_SECRET must be at least 64 characters long');
    }
    this.secret = process.env.JWT_SECRET;
    this.algorithm = 'HS256';
  }
  
  verify(token) {
    return jwt.verify(token, this.secret, { 
      algorithms: [this.algorithm],
      maxAge: '24h'
    });
  }
  
  sign(payload) {
    return jwt.sign(payload, this.secret, {
      algorithm: this.algorithm,
      expiresIn: '24h'
    });
  }
}

const jwtManager = new JWTManager();

/**
 * JWT Authentication Middleware
 * Verifies JWT tokens and attaches user info to request
 */
const authMiddleware = async (req, res, next) => {
  try {
    // Extract token from Authorization header
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('No token provided. Authorization header required.');
    }
    
    const token = authHeader.substring(7); // Remove 'Bearer ' prefix
    
    // Verify JWT token using secure manager
    const decoded = jwtManager.verify(token);
    
    // Get user from database
    const user = await db('users')
      .where({ id: decoded.userId })
      .select('id', 'email', 'name', 'role', 'is_verified', 'created_at')
      .first();
    
    if (!user) {
      throw new UnauthorizedError('User not found. Token may be invalid.');
    }
    
    // Attach user info to request
    req.user = user;
    req.userId = user.id;
    
    // Log successful authentication (optional, for security auditing)
    if (process.env.LOG_AUTH_SUCCESS === 'true') {
      logger.info(`Authenticated request: ${user.email} - ${req.method} ${req.originalUrl}`);
    }
    
    next();
    
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return next(new UnauthorizedError('Invalid token format'));
    }
    
    if (error.name === 'TokenExpiredError') {
      return next(new UnauthorizedError('Token has expired. Please refresh your token.'));
    }
    
    if (error.name === 'NotBeforeError') {
      return next(new UnauthorizedError('Token not yet valid'));
    }
    
    // Pass through custom errors
    if (error instanceof UnauthorizedError) {
      return next(error);
    }
    
    logger.error(`Authentication error: ${error.message}`);
    next(new UnauthorizedError('Authentication failed'));
  }
};

/**
 * Role-based authorization middleware
 * Requires specific roles to access endpoints
 */
const requireRole = (allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }
    
    const userRole = req.user.role;
    
    // Convert single role to array
    const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
    
    if (!roles.includes(userRole)) {
      logger.warn(`Access denied: User ${req.user.email} (${userRole}) attempted to access ${req.originalUrl} requiring roles: ${roles.join(', ')}`);
      return next(new ForbiddenError(`Access denied. Required role(s): ${roles.join(', ')}`));
    }
    
    next();
  };
};

/**
 * Admin-only middleware
 */
const requireAdmin = requireRole('admin');

/**
 * Researcher or Admin middleware
 */
const requireResearcher = requireRole(['researcher', 'admin']);

/**
 * Verified user middleware
 * Requires user to have verified email
 */
const requireVerified = (req, res, next) => {
  if (!req.user) {
    return next(new UnauthorizedError('Authentication required'));
  }
  
  if (!req.user.is_verified) {
    return next(new ForbiddenError('Email verification required'));
  }
  
  next();
};

/**
 * Optional authentication middleware
 * Attaches user info if token is present, but doesn't require it
 */
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      // No token provided, continue without user info
      return next();
    }
    
    const token = authHeader.substring(7);
    const decoded = jwtManager.verify(token);
    
    const user = await db('users')
      .where({ id: decoded.userId })
      .select('id', 'email', 'name', 'role', 'is_verified')
      .first();
    
    if (user) {
      req.user = user;
      req.userId = user.id;
    }
    
    next();
    
  } catch (error) {
    // Ignore token errors for optional auth, just continue without user
    next();
  }
};

/**
 * Resource ownership middleware
 * Ensures user owns the resource they're trying to access/modify
 */
const requireOwnership = (resourceTable, resourceIdParam = 'id', ownerField = 'author_id') => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return next(new UnauthorizedError('Authentication required'));
      }
      
      const resourceId = req.params[resourceIdParam];
      
      if (!resourceId) {
        return next(new Error(`Resource ID parameter '${resourceIdParam}' not found`));
      }
      
      // Check if resource exists and user owns it
      const resource = await db(resourceTable)
        .where({ id: resourceId })
        .select('id', ownerField)
        .first();
      
      if (!resource) {
        return next(new Error('Resource not found'));
      }
      
      // Admin can access any resource
      if (req.user.role === 'admin') {
        return next();
      }
      
      // Check ownership
      if (resource[ownerField] !== req.user.id) {
        logger.warn(`Ownership violation: User ${req.user.email} attempted to access resource ${resourceId} owned by ${resource[ownerField]}`);
        return next(new ForbiddenError('Access denied. You do not own this resource.'));
      }
      
      next();
      
    } catch (error) {
      logger.error(`Ownership check error: ${error.message}`);
      next(error);
    }
  };
};

/**
 * Paper ownership middleware
 */
const requirePaperOwnership = requireOwnership('papers', 'paper_id', 'author_id');

/**
 * Memory-safe rate limiting per user
 */
class MemorySafeRateLimit {
  constructor(maxRequests, windowMs) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.userRequests = new Map();
    
    // Cleanup old entries every minute to prevent memory leaks
    this.cleanupInterval = setInterval(() => this.cleanup(), 60000);
  }
  
  cleanup() {
    const cutoff = Date.now() - this.windowMs;
    let cleanedCount = 0;
    
    for (const [userId, requests] of this.userRequests) {
      const validRequests = requests.filter(ts => ts > cutoff);
      if (validRequests.length === 0) {
        this.userRequests.delete(userId);
        cleanedCount++;
      } else {
        this.userRequests.set(userId, validRequests);
      }
    }
    
    if (cleanedCount > 0) {
      logger.debug(`Rate limit cleanup: removed ${cleanedCount} expired user entries`);
    }
  }
  
  middleware() {
    return (req, res, next) => {
      if (!req.user) {
        return next();
      }
      
      const userId = req.user.id;
      const now = Date.now();
      const windowStart = now - this.windowMs;
      
      // Get user's request history
      let requests = this.userRequests.get(userId) || [];
      
      // Remove old requests outside the window
      requests = requests.filter(timestamp => timestamp > windowStart);
      
      // Check if limit exceeded
      if (requests.length >= this.maxRequests) {
        logger.warn(`Rate limit exceeded for user ${req.user.email}: ${requests.length}/${this.maxRequests} requests`);
        return res.status(429).json({
          error: 'Rate limit exceeded',
          message: `Maximum ${this.maxRequests} requests per ${this.windowMs / 1000} seconds`,
          retryAfter: Math.ceil((requests[0] + this.windowMs - now) / 1000)
        });
      }
      
      // Add current request
      requests.push(now);
      this.userRequests.set(userId, requests);
      
      next();
    };
  }
  
  destroy() {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }
  }
}

/**
 * Rate limiting per user (legacy wrapper)
 */
const userRateLimit = (maxRequests, windowMs) => {
  const rateLimiter = new MemorySafeRateLimit(maxRequests, windowMs);
  return rateLimiter.middleware();
};

/**
 * API key authentication (for external integrations)
 */
const apiKeyAuth = async (req, res, next) => {
  try {
    const apiKey = req.headers['x-api-key'];
    
    if (!apiKey) {
      return next(new UnauthorizedError('API key required'));
    }
    
    if (!process.env.VDDM_API_KEY) {
      logger.error('VDDM_API_KEY environment variable not configured');
      return next(new UnauthorizedError('API authentication not configured'));
    }
    
    if (apiKey !== process.env.VDDM_API_KEY) {
      logger.warn(`Invalid API key attempt from IP: ${req.ip}`);
      return next(new UnauthorizedError('Invalid API key'));
    }
    
    // Set a special user object for API access
    req.user = {
      id: 'api',
      email: 'api@vddm.org',
      name: 'API Access',
      role: 'api',
      is_verified: true
    };
    
    next();
    
  } catch (error) {
    logger.error(`API key authentication error: ${error.message}`);
    next(new UnauthorizedError('API authentication failed'));
  }
};

module.exports = {
  authMiddleware,
  requireRole,
  requireAdmin,
  requireResearcher,
  requireVerified,
  optionalAuth,
  requireOwnership,
  requirePaperOwnership,
  userRateLimit,
  apiKeyAuth,
  jwtManager,
  MemorySafeRateLimit
};
