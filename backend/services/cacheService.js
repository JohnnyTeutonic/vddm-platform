const NodeCache = require('node-cache');
const logger = require('./logger');

/**
 * Centralized caching service for VDDM platform
 * Improves performance by caching frequently accessed data
 */
class CacheService {
  constructor() {
    // Main cache with 5 minute default TTL
    this.cache = new NodeCache({ 
      stdTTL: 300, // 5 minutes
      checkperiod: 60, // Check for expired keys every minute
      useClones: false // Better performance, but be careful with object mutations
    });

    // Separate cache for embeddings with longer TTL
    this.embeddingCache = new NodeCache({
      stdTTL: 3600, // 1 hour
      checkperiod: 300, // Check every 5 minutes
      useClones: false
    });

    // Cache for AI responses with shorter TTL
    this.aiCache = new NodeCache({
      stdTTL: 900, // 15 minutes
      checkperiod: 120, // Check every 2 minutes
      useClones: false
    });

    // Statistics
    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0
    };

    // Set up event listeners for monitoring
    this.setupEventListeners();
  }

  /**
   * Set up cache event listeners for monitoring and logging
   */
  setupEventListeners() {
    this.cache.on('set', (key, value) => {
      this.stats.sets++;
      logger.debug(`Cache SET: ${key}`);
    });

    this.cache.on('del', (key, value) => {
      this.stats.deletes++;
      logger.debug(`Cache DELETE: ${key}`);
    });

    this.cache.on('expired', (key, value) => {
      logger.debug(`Cache EXPIRED: ${key}`);
    });
  }

  /**
   * Get value from cache
   * @param {string} key - Cache key
   * @param {string} cacheType - Type of cache ('main', 'embedding', 'ai')
   * @returns {*} - Cached value or undefined
   */
  get(key, cacheType = 'main') {
    const cache = this.getCache(cacheType);
    const value = cache.get(key);
    
    if (value !== undefined) {
      this.stats.hits++;
      logger.debug(`Cache HIT: ${key}`);
    } else {
      this.stats.misses++;
      logger.debug(`Cache MISS: ${key}`);
    }
    
    return value;
  }

  /**
   * Set value in cache
   * @param {string} key - Cache key
   * @param {*} value - Value to cache
   * @param {number} ttl - Time to live in seconds (optional)
   * @param {string} cacheType - Type of cache ('main', 'embedding', 'ai')
   * @returns {boolean} - Success status
   */
  set(key, value, ttl = null, cacheType = 'main') {
    const cache = this.getCache(cacheType);
    return cache.set(key, value, ttl);
  }

  /**
   * Delete value from cache
   * @param {string} key - Cache key
   * @param {string} cacheType - Type of cache ('main', 'embedding', 'ai')
   * @returns {number} - Number of deleted entries
   */
  del(key, cacheType = 'main') {
    const cache = this.getCache(cacheType);
    return cache.del(key);
  }

  /**
   * Check if key exists in cache
   * @param {string} key - Cache key
   * @param {string} cacheType - Type of cache ('main', 'embedding', 'ai')
   * @returns {boolean} - True if key exists
   */
  has(key, cacheType = 'main') {
    const cache = this.getCache(cacheType);
    return cache.has(key);
  }

  /**
   * Get cache instance by type
   * @param {string} cacheType - Type of cache
   * @returns {NodeCache} - Cache instance
   */
  getCache(cacheType) {
    switch (cacheType) {
      case 'embedding':
        return this.embeddingCache;
      case 'ai':
        return this.aiCache;
      case 'main':
      default:
        return this.cache;
    }
  }

  /**
   * Create cache middleware for Express routes
   * @param {number} duration - Cache duration in seconds
   * @param {string} cacheType - Type of cache to use
   * @returns {Function} - Express middleware function
   */
  middleware(duration = 300, cacheType = 'main') {
    return (req, res, next) => {
      // Create cache key from request
      const key = this.createCacheKey(req);
      const cached = this.get(key, cacheType);
      
      if (cached) {
        logger.debug(`Serving cached response for ${key}`);
        return res.json(cached);
      }
      
      // Override res.json to cache the response
      const originalJson = res.json;
      res.json = (body) => {
        // Only cache successful responses
        if (res.statusCode === 200) {
          this.set(key, body, duration, cacheType);
        }
        return originalJson.call(res, body);
      };
      
      next();
    };
  }

  /**
   * Create cache key from request object
   * @param {Object} req - Express request object
   * @returns {string} - Cache key
   */
  createCacheKey(req) {
    const method = req.method;
    const path = req.path;
    const query = JSON.stringify(req.query);
    const body = req.method !== 'GET' ? JSON.stringify(req.body) : '';
    const userId = req.user?.id || 'anonymous';
    
    return `${method}:${path}:${query}:${body}:${userId}`;
  }

  /**
   * Cache AI response with automatic key generation
   * @param {string} prompt - AI prompt
   * @param {string} model - AI model name
   * @param {*} response - AI response to cache
   * @param {number} ttl - Time to live in seconds
   */
  cacheAIResponse(prompt, model, response, ttl = 900) {
    const key = `ai:${model}:${this.hashString(prompt)}`;
    this.set(key, response, ttl, 'ai');
  }

  /**
   * Get cached AI response
   * @param {string} prompt - AI prompt
   * @param {string} model - AI model name
   * @returns {*} - Cached response or undefined
   */
  getCachedAIResponse(prompt, model) {
    const key = `ai:${model}:${this.hashString(prompt)}`;
    return this.get(key, 'ai');
  }

  /**
   * Cache vector embedding
   * @param {string} text - Text that was embedded
   * @param {string} model - Embedding model name
   * @param {Array} embedding - Vector embedding
   */
  cacheEmbedding(text, model, embedding) {
    const key = `embedding:${model}:${this.hashString(text)}`;
    this.set(key, embedding, 3600, 'embedding'); // 1 hour TTL
  }

  /**
   * Get cached embedding
   * @param {string} text - Text to get embedding for
   * @param {string} model - Embedding model name
   * @returns {Array} - Cached embedding or undefined
   */
  getCachedEmbedding(text, model) {
    const key = `embedding:${model}:${this.hashString(text)}`;
    return this.get(key, 'embedding');
  }

  /**
   * Simple string hashing function for cache keys
   * @param {string} str - String to hash
   * @returns {string} - Hash string
   */
  hashString(str) {
    let hash = 0;
    if (str.length === 0) return hash.toString();
    
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    
    return Math.abs(hash).toString(36);
  }

  /**
   * Get cache statistics
   * @returns {Object} - Cache statistics
   */
  getStats() {
    return {
      ...this.stats,
      hitRate: this.stats.hits / (this.stats.hits + this.stats.misses) || 0,
      mainCache: {
        keys: this.cache.keys().length,
        stats: this.cache.getStats()
      },
      embeddingCache: {
        keys: this.embeddingCache.keys().length,
        stats: this.embeddingCache.getStats()
      },
      aiCache: {
        keys: this.aiCache.keys().length,
        stats: this.aiCache.getStats()
      }
    };
  }

  /**
   * Clear all caches
   */
  clearAll() {
    this.cache.flushAll();
    this.embeddingCache.flushAll();
    this.aiCache.flushAll();
    logger.info('All caches cleared');
  }

  /**
   * Clear specific cache type
   * @param {string} cacheType - Type of cache to clear
   */
  clear(cacheType = 'main') {
    const cache = this.getCache(cacheType);
    cache.flushAll();
    logger.info(`${cacheType} cache cleared`);
  }
}

// Export singleton instance
module.exports = new CacheService();
