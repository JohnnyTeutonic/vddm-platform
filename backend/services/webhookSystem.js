const crypto = require('crypto');
const axios = require('axios');
const db = require('../database/connection');
const logger = require('./logger');

/**
 * Enterprise Webhook System
 * Handles outbound webhooks for external integrations
 */
class WebhookSystem {
  constructor(config = {}) {
    this.config = {
      maxRetries: config.maxRetries || 3,
      retryDelay: config.retryDelay || 1000, // 1 second
      timeout: config.timeout || 10000, // 10 seconds
      batchSize: config.batchSize || 100,
      processingInterval: config.processingInterval || 5000, // 5 seconds
      ...config
    };

    this.processingTimer = null;
    this.isProcessing = false;
  }

  /**
   * Initialize webhook system
   */
  async initialize() {
    try {
      await this.createWebhookTables();
      await this.startProcessing();
      
      logger.info('Webhook system initialized');
    } catch (error) {
      logger.error('Failed to initialize webhook system:', error);
      throw error;
    }
  }

  /**
   * Create webhook tables if they don't exist
   */
  async createWebhookTables() {
    const tables = [
      `CREATE TABLE IF NOT EXISTS webhook_endpoints (
        id SERIAL PRIMARY KEY,
        organization_id INTEGER NOT NULL,
        name VARCHAR(255) NOT NULL,
        url TEXT NOT NULL,
        secret VARCHAR(255),
        events JSONB NOT NULL DEFAULT '[]',
        headers JSONB DEFAULT '{}',
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`,

      `CREATE TABLE IF NOT EXISTS webhook_deliveries (
        id SERIAL PRIMARY KEY,
        webhook_endpoint_id INTEGER NOT NULL,
        event_type VARCHAR(100) NOT NULL,
        payload JSONB NOT NULL,
        status VARCHAR(20) DEFAULT 'pending',
        attempts INTEGER DEFAULT 0,
        last_attempt_at TIMESTAMP,
        response_status INTEGER,
        response_body TEXT,
        error_message TEXT,
        scheduled_for TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (webhook_endpoint_id) REFERENCES webhook_endpoints(id) ON DELETE CASCADE
      )`
    ];

    for (const table of tables) {
      await db.raw(table);
    }

    // Create indexes
    await db.raw('CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_status ON webhook_deliveries(status, scheduled_for)');
    await db.raw('CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_endpoint ON webhook_deliveries(webhook_endpoint_id)');
  }

  /**
   * Register a webhook endpoint
   */
  async registerWebhook(organizationId, webhookData) {
    try {
      const [webhookId] = await db('webhook_endpoints').insert({
        organization_id: organizationId,
        name: webhookData.name,
        url: webhookData.url,
        secret: webhookData.secret || this.generateSecret(),
        events: JSON.stringify(webhookData.events || []),
        headers: JSON.stringify(webhookData.headers || {}),
        is_active: webhookData.isActive !== false,
        created_at: new Date(),
        updated_at: new Date()
      }).returning('id');

      logger.info(`Webhook registered: ${webhookData.name} for organization ${organizationId}`);
      
      return await this.getWebhook(webhookId);
      
    } catch (error) {
      logger.error('Failed to register webhook:', error);
      throw error;
    }
  }

  /**
   * Update webhook endpoint
   */
  async updateWebhook(webhookId, organizationId, updateData) {
    try {
      const updated = await db('webhook_endpoints')
        .where({ id: webhookId, organization_id: organizationId })
        .update({
          ...updateData,
          events: updateData.events ? JSON.stringify(updateData.events) : undefined,
          headers: updateData.headers ? JSON.stringify(updateData.headers) : undefined,
          updated_at: new Date()
        });

      if (updated === 0) {
        throw new Error('Webhook not found or access denied');
      }

      return await this.getWebhook(webhookId);
      
    } catch (error) {
      logger.error('Failed to update webhook:', error);
      throw error;
    }
  }

  /**
   * Delete webhook endpoint
   */
  async deleteWebhook(webhookId, organizationId) {
    try {
      const deleted = await db('webhook_endpoints')
        .where({ id: webhookId, organization_id: organizationId })
        .delete();

      if (deleted === 0) {
        throw new Error('Webhook not found or access denied');
      }

      logger.info(`Webhook deleted: ${webhookId}`);
      
    } catch (error) {
      logger.error('Failed to delete webhook:', error);
      throw error;
    }
  }

  /**
   * Get webhook endpoint
   */
  async getWebhook(webhookId) {
    try {
      const webhook = await db('webhook_endpoints')
        .where('id', webhookId)
        .first();

      if (webhook) {
        webhook.events = JSON.parse(webhook.events || '[]');
        webhook.headers = JSON.parse(webhook.headers || '{}');
      }

      return webhook;
      
    } catch (error) {
      logger.error('Failed to get webhook:', error);
      return null;
    }
  }

  /**
   * List webhooks for organization
   */
  async listWebhooks(organizationId) {
    try {
      const webhooks = await db('webhook_endpoints')
        .where('organization_id', organizationId)
        .select('*')
        .orderBy('created_at', 'desc');

      return webhooks.map(webhook => ({
        ...webhook,
        events: JSON.parse(webhook.events || '[]'),
        headers: JSON.parse(webhook.headers || '{}')
      }));
      
    } catch (error) {
      logger.error('Failed to list webhooks:', error);
      return [];
    }
  }

  /**
   * Trigger webhook event
   */
  async triggerEvent(eventType, payload, organizationId = null) {
    try {
      // Find all webhooks that should receive this event
      let query = db('webhook_endpoints')
        .where('is_active', true)
        .whereRaw("events::jsonb ? ?", [eventType]);

      if (organizationId) {
        query = query.where('organization_id', organizationId);
      }

      const webhooks = await query.select('*');

      if (webhooks.length === 0) {
        logger.debug(`No webhooks found for event: ${eventType}`);
        return;
      }

      // Create delivery records for each webhook
      const deliveries = webhooks.map(webhook => ({
        webhook_endpoint_id: webhook.id,
        event_type: eventType,
        payload: JSON.stringify(payload),
        status: 'pending',
        attempts: 0,
        scheduled_for: new Date(),
        created_at: new Date()
      }));

      await db('webhook_deliveries').insert(deliveries);

      logger.info(`Queued ${deliveries.length} webhook deliveries for event: ${eventType}`);
      
    } catch (error) {
      logger.error('Failed to trigger webhook event:', error);
    }
  }

  /**
   * Start webhook processing
   */
  async startProcessing() {
    if (this.processingTimer) return;

    this.processingTimer = setInterval(async () => {
      if (!this.isProcessing) {
        await this.processWebhooks();
      }
    }, this.config.processingInterval);

    logger.info('Webhook processing started');
  }

  /**
   * Process pending webhooks
   */
  async processWebhooks() {
    if (this.isProcessing) return;

    this.isProcessing = true;

    try {
      // Get pending deliveries
      const deliveries = await db('webhook_deliveries')
        .join('webhook_endpoints', 'webhook_deliveries.webhook_endpoint_id', 'webhook_endpoints.id')
        .where('webhook_deliveries.status', 'pending')
        .where('webhook_deliveries.scheduled_for', '<=', new Date())
        .where('webhook_endpoints.is_active', true)
        .select(
          'webhook_deliveries.*',
          'webhook_endpoints.url',
          'webhook_endpoints.secret',
          'webhook_endpoints.headers'
        )
        .limit(this.config.batchSize);

      if (deliveries.length === 0) {
        return;
      }

      logger.debug(`Processing ${deliveries.length} webhook deliveries`);

      // Process deliveries in parallel
      await Promise.all(
        deliveries.map(delivery => this.processDelivery(delivery))
      );

    } catch (error) {
      logger.error('Webhook processing failed:', error);
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Process individual webhook delivery
   */
  async processDelivery(delivery) {
    try {
      // Parse headers and payload
      const headers = JSON.parse(delivery.headers || '{}');
      const payload = JSON.parse(delivery.payload);

      // Add webhook signature if secret is provided
      if (delivery.secret) {
        const signature = this.generateSignature(delivery.payload, delivery.secret);
        headers['X-Webhook-Signature'] = signature;
      }

      // Add standard headers
      headers['Content-Type'] = 'application/json';
      headers['User-Agent'] = 'VDDM-Webhook/1.0';
      headers['X-Webhook-Event'] = delivery.event_type;
      headers['X-Webhook-Delivery'] = delivery.id.toString();

      // Make HTTP request
      const response = await axios.post(delivery.url, payload, {
        headers,
        timeout: this.config.timeout,
        validateStatus: () => true // Don't throw on HTTP errors
      });

      // Update delivery record
      await db('webhook_deliveries')
        .where('id', delivery.id)
        .update({
          status: response.status >= 200 && response.status < 300 ? 'delivered' : 'failed',
          attempts: delivery.attempts + 1,
          last_attempt_at: new Date(),
          response_status: response.status,
          response_body: JSON.stringify(response.data).substring(0, 1000), // Limit size
          error_message: null
        });

      if (response.status >= 200 && response.status < 300) {
        logger.debug(`Webhook delivered successfully: ${delivery.id}`);
      } else {
        logger.warn(`Webhook delivery failed: ${delivery.id}, status: ${response.status}`);
        await this.scheduleRetry(delivery);
      }

    } catch (error) {
      logger.error(`Webhook delivery error: ${delivery.id}`, error);

      // Update delivery record with error
      await db('webhook_deliveries')
        .where('id', delivery.id)
        .update({
          status: 'failed',
          attempts: delivery.attempts + 1,
          last_attempt_at: new Date(),
          error_message: error.message
        });

      await this.scheduleRetry(delivery);
    }
  }

  /**
   * Schedule webhook retry
   */
  async scheduleRetry(delivery) {
    if (delivery.attempts >= this.config.maxRetries) {
      // Mark as permanently failed
      await db('webhook_deliveries')
        .where('id', delivery.id)
        .update({ status: 'failed_permanently' });

      logger.warn(`Webhook delivery permanently failed after ${delivery.attempts} attempts: ${delivery.id}`);
      return;
    }

    // Calculate exponential backoff delay
    const delay = this.config.retryDelay * Math.pow(2, delivery.attempts);
    const scheduledFor = new Date(Date.now() + delay);

    await db('webhook_deliveries')
      .where('id', delivery.id)
      .update({
        status: 'pending',
        scheduled_for: scheduledFor
      });

    logger.debug(`Webhook delivery scheduled for retry: ${delivery.id}, attempt: ${delivery.attempts + 1}`);
  }

  /**
   * Generate webhook signature
   */
  generateSignature(payload, secret) {
    return crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest('hex');
  }

  /**
   * Generate webhook secret
   */
  generateSecret() {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Verify webhook signature
   */
  verifySignature(payload, signature, secret) {
    const expectedSignature = this.generateSignature(payload, secret);
    return crypto.timingSafeEqual(
      Buffer.from(signature, 'hex'),
      Buffer.from(expectedSignature, 'hex')
    );
  }

  /**
   * Get webhook delivery statistics
   */
  async getDeliveryStats(organizationId, timeRange = '24h') {
    try {
      const hours = timeRange === '24h' ? 24 : timeRange === '7d' ? 168 : 24;
      const startTime = new Date(Date.now() - (hours * 60 * 60 * 1000));

      const stats = await db('webhook_deliveries')
        .join('webhook_endpoints', 'webhook_deliveries.webhook_endpoint_id', 'webhook_endpoints.id')
        .where('webhook_endpoints.organization_id', organizationId)
        .where('webhook_deliveries.created_at', '>=', startTime)
        .select(
          'webhook_deliveries.status',
          db.raw('COUNT(*) as count')
        )
        .groupBy('webhook_deliveries.status');

      const totalDeliveries = stats.reduce((sum, stat) => sum + parseInt(stat.count), 0);
      const successfulDeliveries = stats.find(s => s.status === 'delivered')?.count || 0;
      const successRate = totalDeliveries > 0 ? (successfulDeliveries / totalDeliveries) * 100 : 0;

      return {
        timeRange,
        totalDeliveries,
        successfulDeliveries,
        successRate: Math.round(successRate * 100) / 100,
        statusBreakdown: stats
      };

    } catch (error) {
      logger.error('Failed to get delivery stats:', error);
      return null;
    }
  }

  /**
   * Test webhook endpoint
   */
  async testWebhook(webhookId, organizationId) {
    try {
      const webhook = await db('webhook_endpoints')
        .where({ id: webhookId, organization_id: organizationId })
        .first();

      if (!webhook) {
        throw new Error('Webhook not found');
      }

      const testPayload = {
        event: 'webhook.test',
        timestamp: new Date().toISOString(),
        data: {
          message: 'This is a test webhook delivery from VDDM Platform'
        }
      };

      // Create test delivery
      const [deliveryId] = await db('webhook_deliveries').insert({
        webhook_endpoint_id: webhookId,
        event_type: 'webhook.test',
        payload: JSON.stringify(testPayload),
        status: 'pending',
        attempts: 0,
        scheduled_for: new Date(),
        created_at: new Date()
      }).returning('id');

      return { deliveryId, message: 'Test webhook queued for delivery' };

    } catch (error) {
      logger.error('Webhook test failed:', error);
      throw error;
    }
  }

  /**
   * Stop webhook processing
   */
  async shutdown() {
    if (this.processingTimer) {
      clearInterval(this.processingTimer);
      this.processingTimer = null;
    }

    logger.info('Webhook system shutdown complete');
  }
}

module.exports = WebhookSystem;
