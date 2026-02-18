const logger = require('../../services/logger');

/**
 * Global error handler middleware
 * Handles all unhandled errors in the application
 */
const errorHandler = (err, req, res, next) => {
  // Log the error
  logger.error('Unhandled error:', {
    message: err.message,
    stack: err.stack,
    url: req.originalUrl,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    timestamp: new Date().toISOString()
  });

  // Default error response
  let statusCode = 500;
  let errorResponse = {
    error: 'Internal Server Error',
    message: 'An unexpected error occurred',
    timestamp: new Date().toISOString(),
    requestId: req.id || 'unknown'
  };

  // Handle specific error types
  if (err.name === 'ValidationError') {
    statusCode = 400;
    errorResponse.error = 'Validation Error';
    errorResponse.message = err.message;
    errorResponse.details = err.details || [];
  }
  
  else if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    errorResponse.error = 'Authentication Error';
    errorResponse.message = 'Invalid or malformed token';
  }
  
  else if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    errorResponse.error = 'Authentication Error';
    errorResponse.message = 'Token has expired';
  }
  
  else if (err.name === 'UnauthorizedError') {
    statusCode = 401;
    errorResponse.error = 'Unauthorized';
    errorResponse.message = 'Authentication required';
  }
  
  else if (err.name === 'ForbiddenError') {
    statusCode = 403;
    errorResponse.error = 'Forbidden';
    errorResponse.message = 'Insufficient permissions';
  }
  
  else if (err.name === 'NotFoundError') {
    statusCode = 404;
    errorResponse.error = 'Not Found';
    errorResponse.message = err.message || 'Resource not found';
  }
  
  else if (err.name === 'ConflictError') {
    statusCode = 409;
    errorResponse.error = 'Conflict';
    errorResponse.message = err.message || 'Resource conflict';
  }
  
  else if (err.name === 'RateLimitError') {
    statusCode = 429;
    errorResponse.error = 'Rate Limit Exceeded';
    errorResponse.message = 'Too many requests, please try again later';
    errorResponse.retryAfter = err.retryAfter || 60;
  }
  
  // Database errors
  else if (err.code === 'ECONNREFUSED') {
    statusCode = 503;
    errorResponse.error = 'Service Unavailable';
    errorResponse.message = 'Database connection failed';
  }
  
  else if (err.code === '23505') { // PostgreSQL unique violation
    statusCode = 409;
    errorResponse.error = 'Duplicate Entry';
    errorResponse.message = 'Resource already exists';
  }
  
  else if (err.code === '23503') { // PostgreSQL foreign key violation
    statusCode = 400;
    errorResponse.error = 'Invalid Reference';
    errorResponse.message = 'Referenced resource does not exist';
  }
  
  else if (err.code === '23502') { // PostgreSQL not null violation
    statusCode = 400;
    errorResponse.error = 'Missing Required Field';
    errorResponse.message = 'Required field cannot be null';
  }
  
  // AI Service errors
  else if (err.message && err.message.includes('OpenAI')) {
    statusCode = 503;
    errorResponse.error = 'AI Service Error';
    errorResponse.message = 'AI service temporarily unavailable';
  }
  
  else if (err.message && err.message.includes('Anthropic')) {
    statusCode = 503;
    errorResponse.error = 'AI Service Error';
    errorResponse.message = 'Claude service temporarily unavailable';
  }
  
  // Consensus system errors
  else if (err.message && err.message.includes('consensus')) {
    statusCode = 503;
    errorResponse.error = 'Consensus System Error';
    errorResponse.message = 'Multi-LLM consensus system temporarily unavailable';
  }
  
  // Vector database errors
  else if (err.message && err.message.includes('ChromaDB')) {
    statusCode = 503;
    errorResponse.error = 'Vector Database Error';
    errorResponse.message = 'Vector search temporarily unavailable';
  }
  
  // File upload errors
  else if (err.code === 'LIMIT_FILE_SIZE') {
    statusCode = 413;
    errorResponse.error = 'File Too Large';
    errorResponse.message = 'Uploaded file exceeds size limit';
  }
  
  else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    statusCode = 400;
    errorResponse.error = 'Invalid File';
    errorResponse.message = 'Unexpected file field';
  }
  
  // Network errors
  else if (err.code === 'ENOTFOUND' || err.code === 'ECONNRESET') {
    statusCode = 503;
    errorResponse.error = 'Service Unavailable';
    errorResponse.message = 'External service connection failed';
  }
  
  // Timeout errors
  else if (err.code === 'ETIMEDOUT') {
    statusCode = 504;
    errorResponse.error = 'Gateway Timeout';
    errorResponse.message = 'Request timed out';
  }

  // In development, include stack trace
  if (process.env.NODE_ENV === 'development') {
    errorResponse.stack = err.stack;
    errorResponse.details = {
      name: err.name,
      code: err.code,
      originalMessage: err.message
    };
  }

  // Security: Don't expose sensitive information in production
  if (process.env.NODE_ENV === 'production') {
    // Remove potentially sensitive error details
    if (statusCode === 500) {
      errorResponse.message = 'An unexpected error occurred';
    }
  }

  // Set security headers
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'X-XSS-Protection': '1; mode=block'
  });

  // Send error response
  res.status(statusCode).json(errorResponse);
};

/**
 * 404 handler for unmatched routes
 */
const notFoundHandler = (req, res) => {
  logger.warn(`404 - Route not found: ${req.method} ${req.originalUrl}`, {
    ip: req.ip,
    userAgent: req.get('User-Agent')
  });

  res.status(404).json({
    error: 'Not Found',
    message: `Route ${req.method} ${req.originalUrl} not found`,
    timestamp: new Date().toISOString(),
    availableEndpoints: [
      'GET /api/v1/health',
      'POST /api/v1/auth/login',
      'POST /api/v1/auth/register',
      'GET /api/v1/papers',
      'GET /api/v1/defenses',
      'POST /api/v1/query',
      'GET /api/v1/analytics/platform'
    ]
  });
};

/**
 * Async error wrapper
 * Wraps async route handlers to catch rejected promises
 */
const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

/**
 * Custom error classes
 */
class ValidationError extends Error {
  constructor(message, details = []) {
    super(message);
    this.name = 'ValidationError';
    this.details = details;
  }
}

class UnauthorizedError extends Error {
  constructor(message = 'Authentication required') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

class ForbiddenError extends Error {
  constructor(message = 'Insufficient permissions') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

class NotFoundError extends Error {
  constructor(message = 'Resource not found') {
    super(message);
    this.name = 'NotFoundError';
  }
}

class ConflictError extends Error {
  constructor(message = 'Resource conflict') {
    super(message);
    this.name = 'ConflictError';
  }
}

class RateLimitError extends Error {
  constructor(message = 'Rate limit exceeded', retryAfter = 60) {
    super(message);
    this.name = 'RateLimitError';
    this.retryAfter = retryAfter;
  }
}

module.exports = {
  errorHandler,
  notFoundHandler,
  asyncHandler,
  ValidationError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  RateLimitError
};
