const OpenAI = require('openai');
const Anthropic = require('@anthropic-ai/sdk');
const logger = require('./logger');
const db = require('../database/connection');

/**
 * Resilient AI Service with Fallback Strategies
 * Handles AI service failures gracefully with cached responses and degradation modes
 */
class ResilientAIService {
  constructor() {
    this.providers = {
      openai: new OpenAI({ apiKey: process.env.OPENAI_API_KEY }),
      anthropic: new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
    };
    
    this.availability = {
      openai: !!process.env.OPENAI_API_KEY,
      anthropic: !!process.env.ANTHROPIC_API_KEY
    };
    
    // Fallback cache for common responses
    this.responseCache = new Map();
    this.cacheTimeout = 24 * 60 * 60 * 1000; // 24 hours
    
    // Circuit breaker states
    this.circuitBreakers = {
      openai: { failures: 0, lastFailure: null, state: 'closed' },
      anthropic: { failures: 0, lastFailure: null, state: 'closed' }
    };
    
    this.maxFailures = 5;
    this.resetTimeout = 5 * 60 * 1000; // 5 minutes
    
    this.initializeFallbackResponses();
  }
  
  /**
   * Initialize common fallback responses
   */
  async initializeFallbackResponses() {
    // Load cached responses from database
    try {
      const cachedResponses = await db('cached_ai_responses')
        .select('*')
        .where('expires_at', '>', new Date());
        
      cachedResponses.forEach(cached => {
        this.responseCache.set(cached.cache_key, {
          response: JSON.parse(cached.response_data),
          timestamp: cached.created_at,
          provider: cached.provider
        });
      });
      
      logger.info(`Loaded ${cachedResponses.length} cached AI responses`);
    } catch (error) {
      logger.warn('Failed to load cached responses:', error.message);
    }
  }
  
  /**
   * Execute AI request with full resilience
   */
  async executeWithFallback(provider, prompt, options = {}) {
    const cacheKey = this.generateCacheKey(provider, prompt);
    
    try {
      // Try primary execution
      const result = await this.executePrimary(provider, prompt, options);
      
      // Cache successful response
      await this.cacheResponse(cacheKey, result, provider);
      
      return result;
    } catch (primaryError) {
      logger.warn(`Primary AI service ${provider} failed: ${primaryError.message}`);
      
      // Try fallback provider
      try {
        const fallbackProvider = this.getFallbackProvider(provider);
        if (fallbackProvider) {
          const result = await this.executePrimary(fallbackProvider, prompt, options);
          await this.cacheResponse(cacheKey, result, fallbackProvider);
          return result;
        }
      } catch (fallbackError) {
        logger.warn(`Fallback provider also failed: ${fallbackError.message}`);
      }
      
      // Try cached response
      const cached = this.responseCache.get(cacheKey);
      if (cached) {
        logger.info(`Using cached response for ${provider} request`);
        return {
          ...cached.response,
          source: 'cache',
          cached: true,
          original_provider: cached.provider
        };
      }
      
      // Try similar cached responses
      const similarResponse = await this.findSimilarCachedResponse(prompt);
      if (similarResponse) {
        logger.info(`Using similar cached response as fallback`);
        return {
          ...similarResponse,
          source: 'similar_cache',
          cached: true,
          adapted: true
        };
      }
      
      // Generate degraded response
      return this.generateDegradedResponse(prompt, primaryError);
    }
  }
  
  /**
   * Execute primary AI request
   */
  async executePrimary(provider, prompt, options) {
    // Check circuit breaker
    if (this.isCircuitOpen(provider)) {
      throw new Error(`Circuit breaker open for ${provider}`);
    }
    
    try {
      let result;
      
      if (provider === 'openai') {
        const response = await this.providers.openai.chat.completions.create({
          model: options.model || 'gpt-4',
          messages: [
            { role: 'system', content: options.systemPrompt || '' },
            { role: 'user', content: prompt }
          ],
          temperature: options.temperature || 0.7,
          max_tokens: options.maxTokens || 2000
        });
        
        result = {
          content: response.choices[0].message.content,
          provider: 'openai',
          model: options.model || 'gpt-4',
          usage: response.usage
        };
      } else if (provider === 'anthropic') {
        const response = await this.providers.anthropic.messages.create({
          model: options.model || 'claude-3-5-sonnet-20241022',
          max_tokens: options.maxTokens || 2000,
          temperature: options.temperature || 0.7,
          system: options.systemPrompt || '',
          messages: [{ role: 'user', content: prompt }]
        });
        
        result = {
          content: response.content[0].text,
          provider: 'anthropic',
          model: options.model || 'claude-3-5-sonnet-20241022',
          usage: response.usage
        };
      }
      
      // Reset circuit breaker on success
      this.resetCircuitBreaker(provider);
      
      return result;
    } catch (error) {
      // Update circuit breaker on failure
      this.recordFailure(provider);
      throw error;
    }
  }
  
  /**
   * Get fallback provider
   */
  getFallbackProvider(primary) {
    if (primary === 'openai' && this.availability.anthropic && !this.isCircuitOpen('anthropic')) {
      return 'anthropic';
    }
    if (primary === 'anthropic' && this.availability.openai && !this.isCircuitOpen('openai')) {
      return 'openai';
    }
    return null;
  }
  
  /**
   * Check if circuit breaker is open
   */
  isCircuitOpen(provider) {
    const breaker = this.circuitBreakers[provider];
    if (breaker.state === 'open') {
      // Check if reset timeout has passed
      if (Date.now() - breaker.lastFailure > this.resetTimeout) {
        breaker.state = 'half-open';
        logger.info(`Circuit breaker for ${provider} moving to half-open`);
      }
      return breaker.state === 'open';
    }
    return false;
  }
  
  /**
   * Record failure and update circuit breaker
   */
  recordFailure(provider) {
    const breaker = this.circuitBreakers[provider];
    breaker.failures++;
    breaker.lastFailure = Date.now();
    
    if (breaker.failures >= this.maxFailures) {
      breaker.state = 'open';
      logger.warn(`Circuit breaker opened for ${provider} after ${breaker.failures} failures`);
    }
  }
  
  /**
   * Reset circuit breaker on success
   */
  resetCircuitBreaker(provider) {
    const breaker = this.circuitBreakers[provider];
    if (breaker.state === 'half-open') {
      breaker.state = 'closed';
      logger.info(`Circuit breaker closed for ${provider}`);
    }
    breaker.failures = 0;
    breaker.lastFailure = null;
  }
  
  /**
   * Generate cache key for request
   */
  generateCacheKey(provider, prompt) {
    const hash = require('crypto')
      .createHash('sha256')
      .update(`${provider}:${prompt}`)
      .digest('hex')
      .substring(0, 16);
    return `ai_${provider}_${hash}`;
  }
  
  /**
   * Cache successful response
   */
  async cacheResponse(cacheKey, response, provider) {
    try {
      // Cache in memory
      this.responseCache.set(cacheKey, {
        response,
        timestamp: Date.now(),
        provider
      });
      
      // Cache in database
      const expiresAt = new Date(Date.now() + this.cacheTimeout);
      await db('cached_ai_responses')
        .insert({
          cache_key: cacheKey,
          provider,
          response_data: JSON.stringify(response),
          expires_at: expiresAt,
          created_at: new Date()
        })
        .onConflict('cache_key')
        .merge(['response_data', 'expires_at', 'updated_at']);
        
    } catch (error) {
      logger.warn('Failed to cache AI response:', error.message);
    }
  }
  
  /**
   * Find similar cached response using semantic similarity
   */
  async findSimilarCachedResponse(prompt) {
    try {
      // Simple similarity check - in production could use vector similarity
      const promptWords = prompt.toLowerCase().split(' ');
      const candidates = [];
      
      for (const [key, cached] of this.responseCache) {
        // Simple keyword overlap check
        const cachePrompt = key.toLowerCase();
        const overlap = promptWords.filter(word => cachePrompt.includes(word)).length;
        const similarity = overlap / promptWords.length;
        
        if (similarity > 0.6) {
          candidates.push({ ...cached.response, similarity });
        }
      }
      
      if (candidates.length > 0) {
        // Return most similar
        return candidates.sort((a, b) => b.similarity - a.similarity)[0];
      }
      
      return null;
    } catch (error) {
      logger.warn('Error finding similar cached response:', error.message);
      return null;
    }
  }
  
  /**
   * Generate degraded response when all else fails
   */
  generateDegradedResponse(prompt, error) {
    logger.warn(`Generating degraded response for: ${prompt.substring(0, 100)}...`);
    
    return {
      content: `[DEGRADED RESPONSE] The AI service is temporarily unavailable. This appears to be a request about ${this.extractTopic(prompt)}. Please try again later when AI services are restored. Error: ${error.message}`,
      provider: 'degraded',
      model: 'fallback',
      degraded: true,
      error: error.message,
      timestamp: new Date().toISOString()
    };
  }
  
  /**
   * Extract topic from prompt for degraded responses
   */
  extractTopic(prompt) {
    const keywords = prompt.toLowerCase().match(/\b(?:consciousness|methodology|defense|critique|research|paper|analysis|argument|philosophy|science|study)\b/g);
    return keywords ? keywords[0] : 'academic research';
  }
  
  /**
   * Cleanup old cached responses
   */
  async cleanupCache() {
    try {
      // Remove expired entries from database
      const deleted = await db('cached_ai_responses')
        .where('expires_at', '<', new Date())
        .del();
        
      // Remove expired entries from memory
      for (const [key, cached] of this.responseCache) {
        if (Date.now() - cached.timestamp > this.cacheTimeout) {
          this.responseCache.delete(key);
        }
      }
      
      logger.info(`Cleaned up ${deleted} expired cached responses`);
    } catch (error) {
      logger.error('Failed to cleanup cache:', error.message);
    }
  }
  
  /**
   * Get service status
   */
  getStatus() {
    return {
      providers: this.availability,
      circuitBreakers: this.circuitBreakers,
      cacheSize: this.responseCache.size,
      timestamp: new Date().toISOString()
    };
  }
}

module.exports = ResilientAIService;
