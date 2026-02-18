const logger = require('./logger');

/**
 * Circuit breaker pattern for AI service reliability
 * Prevents cascading failures when AI services are unavailable
 */
class AICircuitBreaker {
  constructor(options = {}) {
    this.failureThreshold = options.failureThreshold || 5;
    this.resetTimeout = options.resetTimeout || 60000; // 1 minute
    this.monitoringWindow = options.monitoringWindow || 300000; // 5 minutes
    
    this.failureCount = 0;
    this.lastFailureTime = null;
    this.state = 'CLOSED'; // CLOSED, OPEN, HALF_OPEN
    this.nextAttempt = null;
    
    // Statistics
    this.stats = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      circuitOpenCount: 0
    };
  }

  /**
   * Execute an AI function with circuit breaker protection
   * @param {Function} aiFunction - The AI service function to execute
   * @param {string} serviceName - Name of the AI service for logging
   * @returns {Promise} - Result of the AI function or circuit breaker error
   */
  async call(aiFunction, serviceName = 'AI Service') {
    this.stats.totalRequests++;

    if (this.state === 'OPEN') {
      if (Date.now() < this.nextAttempt) {
        const error = new Error(`${serviceName} circuit breaker is OPEN - service temporarily unavailable`);
        error.circuitBreakerOpen = true;
        throw error;
      } else {
        this.state = 'HALF_OPEN';
        logger.info(`${serviceName} circuit breaker transitioning to HALF_OPEN state`);
      }
    }

    try {
      const result = await aiFunction();
      this.onSuccess(serviceName);
      return result;
    } catch (error) {
      this.onFailure(serviceName, error);
      throw error;
    }
  }

  /**
   * Handle successful AI service call
   * @param {string} serviceName - Name of the service
   */
  onSuccess(serviceName) {
    this.stats.successfulRequests++;
    
    if (this.state === 'HALF_OPEN') {
      this.state = 'CLOSED';
      this.failureCount = 0;
      this.lastFailureTime = null;
      this.nextAttempt = null;
      logger.info(`${serviceName} circuit breaker reset to CLOSED state`);
    }
  }

  /**
   * Handle failed AI service call
   * @param {string} serviceName - Name of the service
   * @param {Error} error - The error that occurred
   */
  onFailure(serviceName, error) {
    this.stats.failedRequests++;
    this.failureCount++;
    this.lastFailureTime = Date.now();

    logger.error(`${serviceName} failure ${this.failureCount}/${this.failureThreshold}: ${error.message}`);

    if (this.failureCount >= this.failureThreshold) {
      this.state = 'OPEN';
      this.nextAttempt = Date.now() + this.resetTimeout;
      this.stats.circuitOpenCount++;
      
      logger.warn(`${serviceName} circuit breaker OPENED - service will be unavailable for ${this.resetTimeout}ms`);
    }
  }

  /**
   * Get current circuit breaker status
   * @returns {Object} - Current status and statistics
   */
  getStatus() {
    return {
      state: this.state,
      failureCount: this.failureCount,
      lastFailureTime: this.lastFailureTime,
      nextAttempt: this.nextAttempt,
      stats: { ...this.stats },
      healthScore: this.calculateHealthScore()
    };
  }

  /**
   * Calculate health score based on success rate
   * @returns {number} - Health score between 0 and 1
   */
  calculateHealthScore() {
    if (this.stats.totalRequests === 0) return 1;
    return this.stats.successfulRequests / this.stats.totalRequests;
  }

  /**
   * Reset circuit breaker to initial state
   */
  reset() {
    this.state = 'CLOSED';
    this.failureCount = 0;
    this.lastFailureTime = null;
    this.nextAttempt = null;
    logger.info('Circuit breaker manually reset');
  }

  /**
   * Check if circuit breaker is healthy
   * @returns {boolean} - True if circuit is closed and healthy
   */
  isHealthy() {
    return this.state === 'CLOSED' && this.calculateHealthScore() > 0.8;
  }
}

module.exports = AICircuitBreaker;
