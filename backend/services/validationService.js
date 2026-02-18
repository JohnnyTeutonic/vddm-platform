const logger = require('./logger');

// SECURITY: Import proper sanitization libraries
let DOMPurify, jsdom;
try {
  const { JSDOM } = require('jsdom');
  const createDOMPurify = require('dompurify');
  jsdom = JSDOM;
  DOMPurify = createDOMPurify;
  logger.info('DOMPurify security library loaded successfully');
} catch (error) {
  logger.error('DOMPurify not available, falling back to basic sanitization:', error.message);
}

/**
 * Comprehensive validation service for VDDM platform
 * Ensures data integrity and prevents runtime failures
 */
class ValidationService {
  
  /**
   * Validate defense matrix entry structure and content
   * @param {Object} entry - Defense matrix entry to validate
   * @throws {Error} - If validation fails
   */
  static validateDefenseEntry(entry) {
    const required = ['objection_text', 'response_text', 'confidence_level'];
    const missing = required.filter(field => !entry[field] && entry[field] !== 0);
    
    if (missing.length > 0) {
      throw new Error(`Missing required fields in defense entry: ${missing.join(', ')}`);
    }

    // Validate confidence level
    if (typeof entry.confidence_level !== 'number' || 
        entry.confidence_level < 0 || 
        entry.confidence_level > 1) {
      throw new Error('Confidence level must be a number between 0 and 1');
    }

    // Validate text fields
    if (typeof entry.objection_text !== 'string' || entry.objection_text.trim().length === 0) {
      throw new Error('Objection text must be a non-empty string');
    }

    if (typeof entry.response_text !== 'string' || entry.response_text.trim().length === 0) {
      throw new Error('Response text must be a non-empty string');
    }

    // Validate optional fields
    if (entry.objection_category && typeof entry.objection_category !== 'string') {
      throw new Error('Objection category must be a string');
    }

    if (entry.objection_keywords && !Array.isArray(entry.objection_keywords)) {
      throw new Error('Objection keywords must be an array');
    }

    if (entry.supporting_evidence && !Array.isArray(entry.supporting_evidence)) {
      throw new Error('Supporting evidence must be an array');
    }

    return true;
  }

  /**
   * Validate vector embedding format and content
   * @param {Array} embedding - Vector embedding to validate
   * @param {number} expectedDimensions - Expected number of dimensions (default: 1536)
   * @throws {Error} - If validation fails
   */
  static validateEmbedding(embedding, expectedDimensions = 1536) {
    if (!Array.isArray(embedding)) {
      throw new Error('Embedding must be an array');
    }

    if (embedding.length !== expectedDimensions) {
      throw new Error(`Embedding must have exactly ${expectedDimensions} dimensions, got ${embedding.length}`);
    }

    const invalidValues = embedding.filter((val, index) => {
      if (typeof val !== 'number' || isNaN(val) || !isFinite(val)) {
        return true;
      }
      return false;
    });

    if (invalidValues.length > 0) {
      throw new Error(`Embedding contains ${invalidValues.length} invalid values (must be finite numbers)`);
    }

    return true;
  }

  /**
   * Validate AI response structure and content
   * @param {Object} response - AI service response to validate
   * @param {string} expectedType - Expected response type
   * @throws {Error} - If validation fails
   */
  static validateAIResponse(response, expectedType = 'critique') {
    if (!response || typeof response !== 'object') {
      throw new Error('AI response must be a valid object');
    }

    switch (expectedType) {
      case 'critique':
        if (!response.critique || !Array.isArray(response.critique)) {
          throw new Error('AI critique response must contain a critique array');
        }
        
        response.critique.forEach((item, index) => {
          if (!item.objection || typeof item.objection !== 'string') {
            throw new Error(`Critique item ${index} missing valid objection text`);
          }
          if (!item.category || typeof item.category !== 'string') {
            throw new Error(`Critique item ${index} missing valid category`);
          }
        });
        break;

      case 'embedding':
        if (!response.embedding || !Array.isArray(response.embedding)) {
          throw new Error('AI embedding response must contain an embedding array');
        }
        this.validateEmbedding(response.embedding);
        break;

      case 'analysis':
        if (!response.analysis || typeof response.analysis !== 'string') {
          throw new Error('AI analysis response must contain analysis text');
        }
        break;

      default:
        logger.warn(`Unknown AI response type for validation: ${expectedType}`);
    }

    return true;
  }

  /**
   * Validate paper metadata structure
   * @param {Object} paper - Paper object to validate
   * @throws {Error} - If validation fails
   */
  static validatePaper(paper) {
    const required = ['title', 'authors'];
    const missing = required.filter(field => !paper[field]);
    
    if (missing.length > 0) {
      throw new Error(`Missing required paper fields: ${missing.join(', ')}`);
    }

    if (typeof paper.title !== 'string' || paper.title.trim().length === 0) {
      throw new Error('Paper title must be a non-empty string');
    }

    if (!Array.isArray(paper.authors) || paper.authors.length === 0) {
      throw new Error('Paper must have at least one author');
    }

    // Validate DOI format if provided
    if (paper.doi) {
      const doiRegex = /^10\.\d{4,}\/[-._;()\/:a-zA-Z0-9]+$/;
      if (!doiRegex.test(paper.doi)) {
        throw new Error('Invalid DOI format');
      }
    }

    return true;
  }

  /**
   * SECURE sanitization using DOMPurify to prevent XSS and injection attacks
   * @param {*} input - Input to sanitize
   * @param {Object} options - Sanitization options
   * @returns {*} - Sanitized input
   */
  static sanitizeInput(input, options = {}) {
    if (typeof input === 'string') {
      // Use DOMPurify if available (SECURE)
      if (DOMPurify && jsdom) {
        try {
          const window = new jsdom('').window;
          const purify = DOMPurify(window);
          
          if (options.allowHTML) {
            // Allow safe HTML tags for rich text content
            return purify.sanitize(input, {
              ALLOWED_TAGS: ['b', 'i', 'u', 'em', 'strong', 'p', 'br', 'ul', 'ol', 'li'],
              ALLOWED_ATTR: [],
              KEEP_CONTENT: true
            });
          } else {
            // Strip all HTML for plain text fields
            return purify.sanitize(input, { 
              ALLOWED_TAGS: [],
              ALLOWED_ATTR: [],
              KEEP_CONTENT: true
            });
          }
        } catch (error) {
          logger.error('DOMPurify sanitization failed, using fallback:', error.message);
        }
      }
      
      // FALLBACK: Enhanced regex-based sanitization (still not as secure as DOMPurify)
      logger.warn('Using fallback sanitization - install DOMPurify for better security');
      return input
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
        .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
        .replace(/<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi, '')
        .replace(/<embed\b[^<]*(?:(?!<\/embed>)<[^<]*)*<\/embed>/gi, '')
        .replace(/javascript:/gi, '')
        .replace(/vbscript:/gi, '')
        .replace(/on\w+\s*=/gi, '')
        .replace(/expression\s*\(/gi, '')
        .replace(/eval\s*\(/gi, '')
        .replace(/-moz-binding/gi, '')
        .replace(/data:text\/html/gi, '');
    }
    
    if (Array.isArray(input)) {
      return input.map(item => this.sanitizeInput(item, options));
    }
    
    if (input && typeof input === 'object') {
      const sanitized = {};
      for (const [key, value] of Object.entries(input)) {
        const cleanKey = this.sanitizeInput(key, { allowHTML: false });
        sanitized[cleanKey] = this.sanitizeInput(value, options);
      }
      return sanitized;
    }
    
    return input;
  }

  /**
   * Sanitize HTML content specifically (allows safe HTML tags)
   * @param {string} html - HTML content to sanitize
   * @returns {string} - Sanitized HTML
   */
  static sanitizeHTML(html) {
    return this.sanitizeInput(html, { allowHTML: true });
  }

  /**
   * Sanitize plain text (strips all HTML)
   * @param {string} text - Text content to sanitize
   * @returns {string} - Sanitized text
   */
  static sanitizeText(text) {
    return this.sanitizeInput(text, { allowHTML: false });
  }

  /**
   * Validate request parameters for API endpoints
   * @param {Object} params - Request parameters to validate
   * @param {Object} schema - Validation schema
   * @throws {Error} - If validation fails
   */
  static validateRequestParams(params, schema) {
    for (const [field, rules] of Object.entries(schema)) {
      const value = params[field];
      
      // Check required fields
      if (rules.required && (value === undefined || value === null || value === '')) {
        throw new Error(`Required parameter missing: ${field}`);
      }
      
      // Skip further validation if field is not required and not provided
      if (!rules.required && (value === undefined || value === null)) {
        continue;
      }
      
      // Type validation
      if (rules.type && typeof value !== rules.type) {
        throw new Error(`Parameter ${field} must be of type ${rules.type}, got ${typeof value}`);
      }
      
      // Array validation
      if (rules.isArray && !Array.isArray(value)) {
        throw new Error(`Parameter ${field} must be an array`);
      }
      
      // String length validation
      if (rules.minLength && typeof value === 'string' && value.length < rules.minLength) {
        throw new Error(`Parameter ${field} must be at least ${rules.minLength} characters long`);
      }
      
      if (rules.maxLength && typeof value === 'string' && value.length > rules.maxLength) {
        throw new Error(`Parameter ${field} must be no more than ${rules.maxLength} characters long`);
      }
      
      // Numeric range validation
      if (rules.min !== undefined && typeof value === 'number' && value < rules.min) {
        throw new Error(`Parameter ${field} must be at least ${rules.min}`);
      }
      
      if (rules.max !== undefined && typeof value === 'number' && value > rules.max) {
        throw new Error(`Parameter ${field} must be no more than ${rules.max}`);
      }
      
      // Enum validation
      if (rules.enum && !rules.enum.includes(value)) {
        throw new Error(`Parameter ${field} must be one of: ${rules.enum.join(', ')}`);
      }
    }
    
    return true;
  }

  /**
   * Validate environment variables on startup
   * @param {Array} requiredVars - Array of required environment variable names
   * @throws {Error} - If required variables are missing
   */
  static validateEnvironment(requiredVars) {
    const missing = requiredVars.filter(varName => !process.env[varName]);
    
    if (missing.length > 0) {
      throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
    }
    
    // Validate specific formats
    if (process.env.DATABASE_URL && !process.env.DATABASE_URL.startsWith('postgres://')) {
      logger.warn('DATABASE_URL should start with postgres:// for PostgreSQL');
    }
    
    if (process.env.PORT && isNaN(parseInt(process.env.PORT))) {
      throw new Error('PORT environment variable must be a valid number');
    }
    
    return true;
  }
}

module.exports = ValidationService;
