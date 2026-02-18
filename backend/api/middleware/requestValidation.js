const ValidationService = require('../../services/validationService');
const logger = require('../../services/logger');

/**
 * Request validation middleware for VDDM API
 * Ensures all incoming requests are properly formatted and secure
 */

/**
 * Validate request format and content type
 */
const validateRequest = (req, res, next) => {
  try {
    // Validate request body format
    if (req.body && typeof req.body !== 'object') {
      return res.status(400).json({
        error: 'Invalid request body format',
        message: 'Request body must be a valid JSON object'
      });
    }

    // Validate content type for POST/PUT requests
    if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
      const contentType = req.headers['content-type'];
      if (contentType && !contentType.includes('application/json')) {
        return res.status(400).json({
          error: 'Invalid content type',
          message: 'Content-Type must be application/json for this endpoint'
        });
      }
    }

    // Sanitize all input data
    if (req.body) {
      req.body = ValidationService.sanitizeInput(req.body);
    }
    if (req.query) {
      req.query = ValidationService.sanitizeInput(req.query);
    }
    if (req.params) {
      req.params = ValidationService.sanitizeInput(req.params);
    }

    next();
  } catch (error) {
    logger.error(`Request validation error: ${error.message}`);
    res.status(400).json({
      error: 'Request validation failed',
      message: error.message
    });
  }
};

/**
 * Validate paper creation/update requests
 */
const validatePaperRequest = (req, res, next) => {
  try {
    ValidationService.validatePaper(req.body);
    next();
  } catch (error) {
    logger.error(`Paper validation error: ${error.message}`);
    res.status(400).json({
      error: 'Paper validation failed',
      message: error.message
    });
  }
};

/**
 * Validate defense entry creation/update requests
 */
const validateDefenseEntryRequest = (req, res, next) => {
  try {
    ValidationService.validateDefenseEntry(req.body);
    next();
  } catch (error) {
    logger.error(`Defense entry validation error: ${error.message}`);
    res.status(400).json({
      error: 'Defense entry validation failed',
      message: error.message
    });
  }
};

/**
 * Validate query parameters for search endpoints
 */
const validateQueryRequest = (req, res, next) => {
  try {
    const schema = {
      query: { required: true, type: 'string', minLength: 1, maxLength: 1000 },
      limit: { required: false, type: 'number', min: 1, max: 100 },
      offset: { required: false, type: 'number', min: 0 },
      paperId: { required: false, type: 'string' },
      includeMetadata: { required: false, type: 'boolean' }
    };

    const params = { ...req.query, ...req.body };
    ValidationService.validateRequestParams(params, schema);
    next();
  } catch (error) {
    logger.error(`Query validation error: ${error.message}`);
    res.status(400).json({
      error: 'Query validation failed',
      message: error.message
    });
  }
};

/**
 * Validate critique request parameters
 */
const validateCritiqueRequest = (req, res, next) => {
  try {
    const schema = {
      paperId: { required: true, type: 'string' },
      critiqueType: { required: false, type: 'string', enum: ['comprehensive', 'targeted'] },
      focusAreas: { required: false, isArray: true },
      includeDefenseMatrix: { required: false, type: 'boolean' },
      saveResults: { required: false, type: 'boolean' }
    };

    const params = { ...req.params, ...req.body };
    ValidationService.validateRequestParams(params, schema);

    // Additional validation for focus areas
    if (params.focusAreas) {
      const validFocusAreas = ['methodology', 'logic', 'evidence', 'historical', 'contrarian', 'questioning'];
      const invalidAreas = params.focusAreas.filter(area => !validFocusAreas.includes(area));
      if (invalidAreas.length > 0) {
        throw new Error(`Invalid focus areas: ${invalidAreas.join(', ')}`);
      }
    }

    next();
  } catch (error) {
    logger.error(`Critique validation error: ${error.message}`);
    res.status(400).json({
      error: 'Critique validation failed',
      message: error.message
    });
  }
};

/**
 * Validate batch request parameters
 */
const validateBatchRequest = (req, res, next) => {
  try {
    const schema = {
      paperIds: { required: true, isArray: true },
      critiqueType: { required: true, type: 'string', enum: ['comprehensive', 'targeted'] },
      focusAreas: { required: false, isArray: true },
      maxConcurrent: { required: false, type: 'number', min: 1, max: 5 }
    };

    ValidationService.validateRequestParams(req.body, schema);

    // Validate batch size
    if (req.body.paperIds.length > 10) {
      throw new Error('Batch size too large - maximum 10 papers per batch request');
    }

    // Validate paper ID format (should be UUIDs)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const invalidIds = req.body.paperIds.filter(id => !uuidRegex.test(id));
    if (invalidIds.length > 0) {
      throw new Error(`Invalid paper ID format: ${invalidIds.join(', ')}`);
    }

    next();
  } catch (error) {
    logger.error(`Batch validation error: ${error.message}`);
    res.status(400).json({
      error: 'Batch validation failed',
      message: error.message
    });
  }
};

/**
 * Rate limiting per user (not just IP)
 */
const createUserRateLimit = (rateLimit) => {
  return rateLimit({
    keyGenerator: (req) => {
      // Use user ID if authenticated, otherwise fall back to IP
      return req.user?.id || req.ip;
    },
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 50, // 50 requests per user per window
    message: {
      error: 'Rate limit exceeded',
      message: 'Too many requests from this user, please try again later.',
      retryAfter: 15 * 60 // seconds
    },
    standardHeaders: true,
    legacyHeaders: false
  });
};

module.exports = {
  validateRequest,
  validatePaperRequest,
  validateDefenseEntryRequest,
  validateQueryRequest,
  validateCritiqueRequest,
  validateBatchRequest,
  createUserRateLimit
};
