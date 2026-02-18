const crypto = require('crypto');
const db = require('../database/connection');
const logger = require('./logger');

/**
 * Enterprise API Key Management System
 * Handles creation, validation, rotation, and analytics for API keys
 */
class ApiKeyManager {
  constructor() {
    this.keyPrefix = 'vddm_';
    this.keyLength = 32;
  }

  /**
   * Generate a new API key
   */
  generateApiKey() {
    const randomBytes = crypto.randomBytes(this.keyLength);
    const key = this.keyPrefix + randomBytes.toString('hex');
    return key;
  }

  /**
   * Create API key for organization
   */
  async createApiKey(organizationId, options = {}) {
    try {
      const apiKey = this.generateApiKey();
      const hashedKey = this.hashApiKey(apiKey);
      
      const keyData = {
        organization_id: organizationId,
        key_hash: hashedKey,
        name: options.name || 'Default API Key',
        description: options.description || '',
        tier: options.tier || 'default', // default, premium, enterprise
        permissions: JSON.stringify(options.permissions || ['read', 'write']),
        rate_limit_override: options.rateLimitOverride || null,
        ip_whitelist: options.ipWhitelist ? JSON.stringify(options.ipWhitelist) : null,
        expires_at: options.expiresAt || null,
        is_active: true,
        created_at: new Date(),
        last_used_at: null,
        usage_count: 0
      };

      const [keyId] = await db('api_keys').insert(keyData).returning('id');
      
      logger.info(`API key created for organization ${organizationId}: ${keyId}`);
      
      // Return the plain key only once
      return {
        id: keyId,
        key: apiKey, // Only returned on creation
        ...keyData,
        key_hash: undefined // Don't return hash
      };
      
    } catch (error) {
      logger.error('Failed to create API key:', error);
      throw error;
    }
  }

  /**
   * Validate API key and return key info
   */
  async validateApiKey(apiKey) {
    try {
      if (!apiKey || !apiKey.startsWith(this.keyPrefix)) {
        return null;
      }

      const hashedKey = this.hashApiKey(apiKey);
      
      const keyInfo = await db('api_keys')
        .join('organizations', 'api_keys.organization_id', 'organizations.id')
        .where({
          'api_keys.key_hash': hashedKey,
          'api_keys.is_active': true
        })
        .where(function() {
          this.whereNull('api_keys.expires_at')
            .orWhere('api_keys.expires_at', '>', new Date());
        })
        .select(
          'api_keys.*',
          'organizations.name as organization_name',
          'organizations.tier as organization_tier',
          'organizations.is_active as organization_active'
        )
        .first();

      if (!keyInfo || !keyInfo.organization_active) {
        return null;
      }

      // Update last used timestamp and usage count
      await this.updateKeyUsage(keyInfo.id);

      // Parse JSON fields
      keyInfo.permissions = JSON.parse(keyInfo.permissions || '[]');
      keyInfo.ip_whitelist = keyInfo.ip_whitelist ? JSON.parse(keyInfo.ip_whitelist) : null;

      return keyInfo;
      
    } catch (error) {
      logger.error('API key validation failed:', error);
      return null;
    }
  }

  /**
   * Hash API key for secure storage
   */
  hashApiKey(apiKey) {
    return crypto.createHash('sha256').update(apiKey).digest('hex');
  }

  /**
   * Update API key usage statistics
   */
  async updateKeyUsage(keyId) {
    try {
      await db('api_keys')
        .where({ id: keyId })
        .update({
          last_used_at: new Date(),
          usage_count: db.raw('usage_count + 1')
        });
    } catch (error) {
      logger.error('Failed to update key usage:', error);
    }
  }

  /**
   * Rotate API key (create new, deactivate old)
   */
  async rotateApiKey(keyId, organizationId) {
    try {
      const oldKey = await db('api_keys')
        .where({ id: keyId, organization_id: organizationId })
        .first();

      if (!oldKey) {
        throw new Error('API key not found');
      }

      // Create new key with same settings
      const newKey = await this.createApiKey(organizationId, {
        name: oldKey.name + ' (Rotated)',
        description: oldKey.description,
        tier: oldKey.tier,
        permissions: JSON.parse(oldKey.permissions || '[]'),
        rateLimitOverride: oldKey.rate_limit_override,
        ipWhitelist: oldKey.ip_whitelist ? JSON.parse(oldKey.ip_whitelist) : null,
        expiresAt: oldKey.expires_at
      });

      // Deactivate old key
      await db('api_keys')
        .where({ id: keyId })
        .update({ 
          is_active: false,
          deactivated_at: new Date(),
          deactivation_reason: 'rotated'
        });

      logger.info(`API key rotated: ${keyId} -> ${newKey.id}`);
      
      return newKey;
      
    } catch (error) {
      logger.error('API key rotation failed:', error);
      throw error;
    }
  }

  /**
   * Revoke API key
   */
  async revokeApiKey(keyId, organizationId, reason = 'manual') {
    try {
      const result = await db('api_keys')
        .where({ id: keyId, organization_id: organizationId })
        .update({
          is_active: false,
          deactivated_at: new Date(),
          deactivation_reason: reason
        });

      if (result === 0) {
        throw new Error('API key not found');
      }

      logger.info(`API key revoked: ${keyId} (${reason})`);
      
    } catch (error) {
      logger.error('API key revocation failed:', error);
      throw error;
    }
  }

  /**
   * List API keys for organization
   */
  async listApiKeys(organizationId, includeInactive = false) {
    try {
      let query = db('api_keys')
        .where({ organization_id: organizationId });

      if (!includeInactive) {
        query = query.where({ is_active: true });
      }

      const keys = await query
        .select(
          'id', 'name', 'description', 'tier', 'permissions',
          'rate_limit_override', 'ip_whitelist', 'expires_at',
          'is_active', 'created_at', 'last_used_at', 'usage_count',
          'deactivated_at', 'deactivation_reason'
        )
        .orderBy('created_at', 'desc');

      // Parse JSON fields
      return keys.map(key => ({
        ...key,
        permissions: JSON.parse(key.permissions || '[]'),
        ip_whitelist: key.ip_whitelist ? JSON.parse(key.ip_whitelist) : null
      }));
      
    } catch (error) {
      logger.error('Failed to list API keys:', error);
      throw error;
    }
  }

  /**
   * Get API key usage analytics
   */
  async getKeyAnalytics(organizationId, timeRange = '30d') {
    try {
      const timeRanges = {
        '1d': 1,
        '7d': 7,
        '30d': 30,
        '90d': 90
      };

      const days = timeRanges[timeRange] || 30;
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      // Get usage statistics
      const usage = await db('api_key_usage_logs')
        .join('api_keys', 'api_key_usage_logs.api_key_id', 'api_keys.id')
        .where('api_keys.organization_id', organizationId)
        .where('api_key_usage_logs.created_at', '>=', startDate)
        .select(
          db.raw('DATE(api_key_usage_logs.created_at) as date'),
          db.raw('COUNT(*) as requests'),
          db.raw('COUNT(DISTINCT api_keys.id) as active_keys'),
          db.raw('AVG(api_key_usage_logs.response_time) as avg_response_time')
        )
        .groupBy(db.raw('DATE(api_key_usage_logs.created_at)'))
        .orderBy('date');

      // Get top endpoints
      const topEndpoints = await db('api_key_usage_logs')
        .join('api_keys', 'api_key_usage_logs.api_key_id', 'api_keys.id')
        .where('api_keys.organization_id', organizationId)
        .where('api_key_usage_logs.created_at', '>=', startDate)
        .select('endpoint', db.raw('COUNT(*) as requests'))
        .groupBy('endpoint')
        .orderBy('requests', 'desc')
        .limit(10);

      // Get error rates
      const errorRates = await db('api_key_usage_logs')
        .join('api_keys', 'api_key_usage_logs.api_key_id', 'api_keys.id')
        .where('api_keys.organization_id', organizationId)
        .where('api_key_usage_logs.created_at', '>=', startDate)
        .select(
          db.raw('status_code >= 400 as is_error'),
          db.raw('COUNT(*) as count')
        )
        .groupBy(db.raw('status_code >= 400'));

      return {
        timeRange,
        usage,
        topEndpoints,
        errorRates,
        summary: {
          totalRequests: usage.reduce((sum, day) => sum + parseInt(day.requests), 0),
          avgResponseTime: usage.length > 0 ? 
            usage.reduce((sum, day) => sum + parseFloat(day.avg_response_time || 0), 0) / usage.length : 0
        }
      };
      
    } catch (error) {
      logger.error('Failed to get API key analytics:', error);
      throw error;
    }
  }

  /**
   * Middleware for API key authentication
   */
  middleware() {
    return async (req, res, next) => {
      try {
        const apiKey = req.headers['x-api-key'];
        
        if (!apiKey) {
          return next(); // Continue to other auth methods
        }

        const keyInfo = await this.validateApiKey(apiKey);
        
        if (!keyInfo) {
          return res.status(401).json({
            error: 'Invalid API key'
          });
        }

        // Check IP whitelist if configured
        if (keyInfo.ip_whitelist && keyInfo.ip_whitelist.length > 0) {
          const clientIp = req.ip || req.connection.remoteAddress;
          if (!keyInfo.ip_whitelist.includes(clientIp)) {
            logger.warn(`API key ${keyInfo.id} used from unauthorized IP: ${clientIp}`);
            return res.status(403).json({
              error: 'IP address not whitelisted'
            });
          }
        }

        // Attach key info to request
        req.apiKey = keyInfo;
        req.apiKeyTier = keyInfo.tier;
        req.organizationId = keyInfo.organization_id;
        
        // Log usage (async)
        this.logApiKeyUsage(keyInfo.id, req).catch(err => {
          logger.error('Failed to log API key usage:', err);
        });

        next();
        
      } catch (error) {
        logger.error('API key middleware error:', error);
        return res.status(500).json({
          error: 'Authentication service error'
        });
      }
    };
  }

  /**
   * Log API key usage for analytics
   */
  async logApiKeyUsage(keyId, req) {
    try {
      await db('api_key_usage_logs').insert({
        api_key_id: keyId,
        endpoint: req.path,
        method: req.method,
        ip_address: req.ip,
        user_agent: req.get('User-Agent'),
        created_at: new Date()
      });
    } catch (error) {
      logger.error('Failed to log API key usage:', error);
    }
  }
}

module.exports = ApiKeyManager;
