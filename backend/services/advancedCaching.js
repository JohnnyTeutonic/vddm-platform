const Redis = require('redis');
const logger = require('./logger');

/**
 * Advanced Caching Service with Redis Clustering and CDN Integration
 * Provides multi-tier caching for global deployment
 */
class AdvancedCaching {
  constructor(config = {}) {
    this.config = {
      // Redis cluster configuration
      redisNodes: config.redisNodes || [
        { host: 'localhost', port: 6379 }
      ],
      redisOptions: {
        password: process.env.REDIS_PASSWORD,
        retryDelayOnFailover: 100,
        enableReadyCheck: false,
        maxRetriesPerRequest: null,
        ...config.redisOptions
      },
      
      // Cache tiers and TTLs
      cacheTiers: {
        memory: { ttl: 300, maxSize: 100 }, // 5 minutes, 100 items
        redis: { ttl: 3600 }, // 1 hour
        cdn: { ttl: 86400 } // 24 hours
      },
      
      // CDN configuration
      cdnConfig: {
        enabled: config.cdnEnabled || false,
        endpoint: config.cdnEndpoint || process.env.CDN_ENDPOINT,
        apiKey: config.cdnApiKey || process.env.CDN_API_KEY,
        zone: config.cdnZone || process.env.CDN_ZONE
      },
      
      ...config
    };

    this.redisCluster = null;
    this.memoryCache = new Map();
    this.cacheStats = {
      hits: { memory: 0, redis: 0, cdn: 0 },
      misses: { memory: 0, redis: 0, cdn: 0 },
      sets: { memory: 0, redis: 0, cdn: 0 },
      evictions: { memory: 0, redis: 0 }
    };
  }

  /**
   * Initialize advanced caching system
   */
  async initialize() {
    try {
      await this.initializeRedisCluster();
      await this.initializeCDN();
      
      logger.info('Advanced caching system initialized');
    } catch (error) {
      logger.error('Failed to initialize advanced caching:', error);
      throw error;
    }
  }

  /**
   * Initialize Redis cluster
   */
  async initializeRedisCluster() {
    try {
      if (this.config.redisNodes.length === 1) {
        // Single Redis instance
        this.redisCluster = Redis.createClient({
          socket: {
            host: this.config.redisNodes[0].host,
            port: this.config.redisNodes[0].port
          },
          ...this.config.redisOptions
        });
      } else {
        // Redis cluster
        const { Cluster } = require('ioredis');
        this.redisCluster = new Cluster(this.config.redisNodes, {
          redisOptions: this.config.redisOptions,
          enableOfflineQueue: false
        });
      }

      this.redisCluster.on('error', (err) => {
        logger.error('Redis cluster error:', err);
      });

      this.redisCluster.on('connect', () => {
        logger.info('Connected to Redis cluster');
      });

      await this.redisCluster.connect();
      
    } catch (error) {
      logger.error('Redis cluster initialization failed:', error);
      throw error;
    }
  }

  /**
   * Initialize CDN integration
   */
  async initializeCDN() {
    if (!this.config.cdnConfig.enabled) {
      logger.info('CDN integration disabled');
      return;
    }

    try {
      // Test CDN connectivity
      const testResponse = await fetch(`${this.config.cdnConfig.endpoint}/zones/${this.config.cdnConfig.zone}`, {
        headers: {
          'Authorization': `Bearer ${this.config.cdnConfig.apiKey}`,
          'Content-Type': 'application/json'
        }
      });

      if (testResponse.ok) {
        logger.info('CDN integration initialized successfully');
      } else {
        logger.warn('CDN connectivity test failed, disabling CDN caching');
        this.config.cdnConfig.enabled = false;
      }
      
    } catch (error) {
      logger.warn('CDN initialization failed, disabling CDN caching:', error.message);
      this.config.cdnConfig.enabled = false;
    }
  }

  /**
   * Get value from cache (checks all tiers)
   */
  async get(key, options = {}) {
    const cacheKey = this.buildCacheKey(key, options);
    
    try {
      // 1. Check memory cache first
      if (this.memoryCache.has(cacheKey)) {
        const cached = this.memoryCache.get(cacheKey);
        if (cached.expires > Date.now()) {
          this.cacheStats.hits.memory++;
          return cached.value;
        } else {
          this.memoryCache.delete(cacheKey);
          this.cacheStats.evictions.memory++;
        }
      }
      this.cacheStats.misses.memory++;

      // 2. Check Redis cache
      const redisValue = await this.redisCluster.get(cacheKey);
      if (redisValue !== null) {
        this.cacheStats.hits.redis++;
        const parsed = JSON.parse(redisValue);
        
        // Store in memory cache for faster access
        this.setMemoryCache(cacheKey, parsed, this.config.cacheTiers.memory.ttl);
        
        return parsed;
      }
      this.cacheStats.misses.redis++;

      // 3. Check CDN cache (for static content)
      if (this.config.cdnConfig.enabled && options.cdnEnabled) {
        const cdnValue = await this.getCDNCache(cacheKey);
        if (cdnValue !== null) {
          this.cacheStats.hits.cdn++;
          
          // Store in lower tiers
          await this.setRedisCache(cacheKey, cdnValue, this.config.cacheTiers.redis.ttl);
          this.setMemoryCache(cacheKey, cdnValue, this.config.cacheTiers.memory.ttl);
          
          return cdnValue;
        }
      }
      this.cacheStats.misses.cdn++;

      return null;
      
    } catch (error) {
      logger.error('Cache get operation failed:', error);
      return null;
    }
  }

  /**
   * Set value in cache (stores in appropriate tiers)
   */
  async set(key, value, options = {}) {
    const cacheKey = this.buildCacheKey(key, options);
    const ttl = options.ttl || this.config.cacheTiers.redis.ttl;
    
    try {
      // Always store in Redis
      await this.setRedisCache(cacheKey, value, ttl);
      this.cacheStats.sets.redis++;

      // Store in memory cache if it fits
      if (this.shouldCacheInMemory(value)) {
        this.setMemoryCache(cacheKey, value, Math.min(ttl, this.config.cacheTiers.memory.ttl));
        this.cacheStats.sets.memory++;
      }

      // Store in CDN for static content
      if (this.config.cdnConfig.enabled && options.cdnEnabled) {
        await this.setCDNCache(cacheKey, value, options.cdnTtl || this.config.cacheTiers.cdn.ttl);
        this.cacheStats.sets.cdn++;
      }

      return true;
      
    } catch (error) {
      logger.error('Cache set operation failed:', error);
      return false;
    }
  }

  /**
   * Delete from all cache tiers
   */
  async delete(key, options = {}) {
    const cacheKey = this.buildCacheKey(key, options);
    
    try {
      // Delete from all tiers
      this.memoryCache.delete(cacheKey);
      await this.redisCluster.del(cacheKey);
      
      if (this.config.cdnConfig.enabled && options.cdnEnabled) {
        await this.deleteCDNCache(cacheKey);
      }

      return true;
      
    } catch (error) {
      logger.error('Cache delete operation failed:', error);
      return false;
    }
  }

  /**
   * Invalidate cache by pattern
   */
  async invalidatePattern(pattern) {
    try {
      // Get all keys matching pattern from Redis
      const keys = await this.redisCluster.keys(pattern);
      
      if (keys.length > 0) {
        // Delete from Redis
        await this.redisCluster.del(...keys);
        
        // Delete from memory cache
        for (const key of keys) {
          this.memoryCache.delete(key);
        }
        
        logger.info(`Invalidated ${keys.length} cache entries matching pattern: ${pattern}`);
      }

      return keys.length;
      
    } catch (error) {
      logger.error('Cache pattern invalidation failed:', error);
      return 0;
    }
  }

  /**
   * Set memory cache with size limits
   */
  setMemoryCache(key, value, ttl) {
    // Check memory cache size limit
    if (this.memoryCache.size >= this.config.cacheTiers.memory.maxSize) {
      // Evict oldest entry
      const firstKey = this.memoryCache.keys().next().value;
      this.memoryCache.delete(firstKey);
      this.cacheStats.evictions.memory++;
    }

    this.memoryCache.set(key, {
      value,
      expires: Date.now() + (ttl * 1000)
    });
  }

  /**
   * Set Redis cache
   */
  async setRedisCache(key, value, ttl) {
    const serialized = JSON.stringify(value);
    await this.redisCluster.setex(key, ttl, serialized);
  }

  /**
   * Get CDN cache
   */
  async getCDNCache(key) {
    if (!this.config.cdnConfig.enabled) return null;

    try {
      const response = await fetch(`${this.config.cdnConfig.endpoint}/cache/${key}`, {
        headers: {
          'Authorization': `Bearer ${this.config.cdnConfig.apiKey}`
        }
      });

      if (response.ok) {
        return await response.json();
      }

      return null;
      
    } catch (error) {
      logger.error('CDN cache get failed:', error);
      return null;
    }
  }

  /**
   * Set CDN cache
   */
  async setCDNCache(key, value, ttl) {
    if (!this.config.cdnConfig.enabled) return;

    try {
      await fetch(`${this.config.cdnConfig.endpoint}/cache/${key}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${this.config.cdnConfig.apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          value,
          ttl
        })
      });
      
    } catch (error) {
      logger.error('CDN cache set failed:', error);
    }
  }

  /**
   * Delete CDN cache
   */
  async deleteCDNCache(key) {
    if (!this.config.cdnConfig.enabled) return;

    try {
      await fetch(`${this.config.cdnConfig.endpoint}/cache/${key}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${this.config.cdnConfig.apiKey}`
        }
      });
      
    } catch (error) {
      logger.error('CDN cache delete failed:', error);
    }
  }

  /**
   * Build cache key with namespace and options
   */
  buildCacheKey(key, options = {}) {
    const namespace = options.namespace || 'vddm';
    const version = options.version || 'v1';
    const organizationId = options.organizationId || 'global';
    
    return `${namespace}:${version}:${organizationId}:${key}`;
  }

  /**
   * Check if value should be cached in memory
   */
  shouldCacheInMemory(value) {
    const serialized = JSON.stringify(value);
    const sizeKB = Buffer.byteLength(serialized, 'utf8') / 1024;
    
    // Don't cache large objects in memory (>100KB)
    return sizeKB < 100;
  }

  /**
   * Cache wrapper for functions
   */
  wrap(key, fn, options = {}) {
    return async (...args) => {
      const cacheKey = `${key}:${JSON.stringify(args)}`;
      
      // Try to get from cache
      let result = await this.get(cacheKey, options);
      
      if (result === null) {
        // Execute function and cache result
        result = await fn(...args);
        await this.set(cacheKey, result, options);
      }
      
      return result;
    };
  }

  /**
   * Batch get multiple keys
   */
  async mget(keys, options = {}) {
    const cacheKeys = keys.map(key => this.buildCacheKey(key, options));
    
    try {
      // Get from Redis in batch
      const values = await this.redisCluster.mget(...cacheKeys);
      
      return values.map((value, index) => {
        if (value !== null) {
          this.cacheStats.hits.redis++;
          return JSON.parse(value);
        } else {
          this.cacheStats.misses.redis++;
          return null;
        }
      });
      
    } catch (error) {
      logger.error('Batch cache get failed:', error);
      return new Array(keys.length).fill(null);
    }
  }

  /**
   * Batch set multiple keys
   */
  async mset(keyValuePairs, options = {}) {
    const ttl = options.ttl || this.config.cacheTiers.redis.ttl;
    
    try {
      const pipeline = this.redisCluster.pipeline();
      
      for (const [key, value] of keyValuePairs) {
        const cacheKey = this.buildCacheKey(key, options);
        const serialized = JSON.stringify(value);
        pipeline.setex(cacheKey, ttl, serialized);
      }
      
      await pipeline.exec();
      this.cacheStats.sets.redis += keyValuePairs.length;
      
      return true;
      
    } catch (error) {
      logger.error('Batch cache set failed:', error);
      return false;
    }
  }

  /**
   * Get cache statistics
   */
  getStats() {
    const totalHits = Object.values(this.cacheStats.hits).reduce((sum, hits) => sum + hits, 0);
    const totalMisses = Object.values(this.cacheStats.misses).reduce((sum, misses) => sum + misses, 0);
    const totalRequests = totalHits + totalMisses;
    
    return {
      ...this.cacheStats,
      hitRate: totalRequests > 0 ? (totalHits / totalRequests) * 100 : 0,
      memorySize: this.memoryCache.size,
      redisConnected: this.redisCluster?.status === 'ready',
      cdnEnabled: this.config.cdnConfig.enabled
    };
  }

  /**
   * Clear all caches
   */
  async clear() {
    try {
      // Clear memory cache
      this.memoryCache.clear();
      
      // Clear Redis cache (use with caution in production)
      await this.redisCluster.flushdb();
      
      logger.info('All caches cleared');
      
    } catch (error) {
      logger.error('Cache clear failed:', error);
    }
  }

  /**
   * Health check for caching system
   */
  async healthCheck() {
    try {
      // Test Redis connectivity
      const testKey = 'health_check_' + Date.now();
      await this.redisCluster.set(testKey, 'ok', 'EX', 10);
      const testValue = await this.redisCluster.get(testKey);
      await this.redisCluster.del(testKey);
      
      const redisHealthy = testValue === 'ok';
      
      return {
        status: redisHealthy ? 'healthy' : 'unhealthy',
        redis: {
          connected: redisHealthy,
          nodes: this.config.redisNodes.length
        },
        cdn: {
          enabled: this.config.cdnConfig.enabled
        },
        memory: {
          size: this.memoryCache.size,
          maxSize: this.config.cacheTiers.memory.maxSize
        },
        stats: this.getStats()
      };
      
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message
      };
    }
  }

  /**
   * Shutdown caching system
   */
  async shutdown() {
    try {
      if (this.redisCluster) {
        await this.redisCluster.quit();
      }
      
      this.memoryCache.clear();
      
      logger.info('Advanced caching system shutdown complete');
      
    } catch (error) {
      logger.error('Cache shutdown error:', error);
    }
  }
}

module.exports = AdvancedCaching;
