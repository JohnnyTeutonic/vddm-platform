const Redis = require('redis');
const logger = require('./logger');

/**
 * Enterprise Rate Limiter with Redis Backend
 * Supports per-user, per-organization, and per-API-key rate limiting
 */
class RateLimiter {
  constructor(config = {}) {
    this.redis = Redis.createClient({
      url: process.env.REDIS_URL || 'redis://localhost:6379',
      retry_strategy: (options) => {
        if (options.error && options.error.code === 'ECONNREFUSED') {
          return new Error('Redis server connection refused');
        }
        if (options.total_retry_time > 1000 * 60 * 60) {
          return new Error('Retry time exhausted');
        }
        return Math.min(options.attempt * 100, 3000);
      }
    });

    this.config = {
      // Default rate limits
      defaultUserLimit: config.defaultUserLimit || 1000, // requests per hour
      defaultOrgLimit: config.defaultOrgLimit || 10000,  // requests per hour
      defaultApiKeyLimit: config.defaultApiKeyLimit || 5000, // requests per hour
      
      // Burst limits
      burstUserLimit: config.burstUserLimit || 100, // requests per minute
      burstOrgLimit: config.burstOrgLimit || 1000,  // requests per minute
      
      // Premium tier limits
      premiumUserLimit: config.premiumUserLimit || 5000,
      premiumOrgLimit: config.premiumOrgLimit || 50000,
      
      // Enterprise tier limits
      enterpriseUserLimit: config.enterpriseUserLimit || 20000,
      enterpriseOrgLimit: config.enterpriseOrgLimit || 200000,
      
      ...config
    };

    this.redis.on('error', (err) => {
      logger.error('Redis rate limiter error:', err);
    });
  }

  /**
   * Check rate limit for a request
   */
  async checkRateLimit(identifier, type = 'user', tier = 'default') {
    try {
      const key = `rate_limit:${type}:${identifier}`;
      const burstKey = `rate_limit_burst:${type}:${identifier}`;
      
      // Get limits based on type and tier
      const limits = this.getLimits(type, tier);
      
      // Check burst limit (per minute)
      const burstCount = await this.redis.incr(burstKey);
      if (burstCount === 1) {
        await this.redis.expire(burstKey, 60); // 1 minute window
      }
      
      if (burstCount > limits.burst) {
        return {
          allowed: false,
          reason: 'burst_limit_exceeded',
          resetTime: await this.redis.ttl(burstKey),
          limit: limits.burst,
          remaining: 0
        };
      }
      
      // Check hourly limit
      const hourlyCount = await this.redis.incr(key);
      if (hourlyCount === 1) {
        await this.redis.expire(key, 3600); // 1 hour window
      }
      
      if (hourlyCount > limits.hourly) {
        return {
          allowed: false,
          reason: 'hourly_limit_exceeded',
          resetTime: await this.redis.ttl(key),
          limit: limits.hourly,
          remaining: 0
        };
      }
      
      return {
        allowed: true,
        limit: limits.hourly,
        remaining: limits.hourly - hourlyCount,
        resetTime: await this.redis.ttl(key)
      };
      
    } catch (error) {
      logger.error('Rate limit check failed:', error);
      // Fail open - allow request if Redis is down
      return { allowed: true, fallback: true };
    }
  }

  /**
   * Get rate limits based on type and tier
   */
  getLimits(type, tier) {
    const baseLimits = {
      user: {
        default: { hourly: this.config.defaultUserLimit, burst: this.config.burstUserLimit },
        premium: { hourly: this.config.premiumUserLimit, burst: this.config.burstUserLimit * 2 },
        enterprise: { hourly: this.config.enterpriseUserLimit, burst: this.config.burstUserLimit * 5 }
      },
      organization: {
        default: { hourly: this.config.defaultOrgLimit, burst: this.config.burstOrgLimit },
        premium: { hourly: this.config.premiumOrgLimit, burst: this.config.burstOrgLimit * 2 },
        enterprise: { hourly: this.config.enterpriseOrgLimit, burst: this.config.burstOrgLimit * 5 }
      },
      api_key: {
        default: { hourly: this.config.defaultApiKeyLimit, burst: this.config.burstUserLimit },
        premium: { hourly: this.config.premiumUserLimit * 2, burst: this.config.burstUserLimit * 3 },
        enterprise: { hourly: this.config.enterpriseUserLimit * 2, burst: this.config.burstUserLimit * 10 }
      }
    };

    return baseLimits[type]?.[tier] || baseLimits[type]?.default || baseLimits.user.default;
  }

  /**
   * Middleware for Express rate limiting
   */
  middleware() {
    return async (req, res, next) => {
      try {
        let identifier, type, tier;
        
        // Determine identifier and type
        if (req.headers['x-api-key']) {
          // API key authentication
          identifier = req.headers['x-api-key'];
          type = 'api_key';
          tier = req.apiKeyTier || 'default';
        } else if (req.user) {
          // User authentication
          identifier = req.user.id;
          type = 'user';
          tier = req.user.tier || 'default';
          
          // Also check organization limits
          if (req.user.organizationId) {
            const orgResult = await this.checkRateLimit(
              req.user.organizationId, 
              'organization', 
              req.user.organizationTier || 'default'
            );
            
            if (!orgResult.allowed) {
              return res.status(429).json({
                error: 'Rate limit exceeded',
                type: 'organization',
                reason: orgResult.reason,
                resetTime: orgResult.resetTime
              });
            }
          }
        } else {
          // IP-based rate limiting for unauthenticated requests
          identifier = req.ip;
          type = 'ip';
          tier = 'default';
        }
        
        const result = await this.checkRateLimit(identifier, type, tier);
        
        // Add rate limit headers
        res.set({
          'X-RateLimit-Limit': result.limit,
          'X-RateLimit-Remaining': result.remaining,
          'X-RateLimit-Reset': new Date(Date.now() + (result.resetTime * 1000)).toISOString()
        });
        
        if (!result.allowed) {
          return res.status(429).json({
            error: 'Rate limit exceeded',
            type,
            reason: result.reason,
            resetTime: result.resetTime,
            retryAfter: result.resetTime
          });
        }
        
        next();
        
      } catch (error) {
        logger.error('Rate limiting middleware error:', error);
        // Fail open
        next();
      }
    };
  }

  /**
   * Get rate limit status for monitoring
   */
  async getStatus(identifier, type = 'user') {
    const key = `rate_limit:${type}:${identifier}`;
    const burstKey = `rate_limit_burst:${type}:${identifier}`;
    
    const [hourlyCount, burstCount, hourlyTtl, burstTtl] = await Promise.all([
      this.redis.get(key),
      this.redis.get(burstKey),
      this.redis.ttl(key),
      this.redis.ttl(burstKey)
    ]);
    
    return {
      hourly: {
        count: parseInt(hourlyCount) || 0,
        ttl: hourlyTtl
      },
      burst: {
        count: parseInt(burstCount) || 0,
        ttl: burstTtl
      }
    };
  }
}

module.exports = RateLimiter;
