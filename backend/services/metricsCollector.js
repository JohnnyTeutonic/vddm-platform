const prometheus = require('prom-client');
const logger = require('./logger');

/**
 * Enterprise Metrics Collection Service
 * Prometheus-compatible metrics for monitoring and alerting
 */
class MetricsCollector {
  constructor() {
    // Create a Registry to register the metrics
    this.register = new prometheus.Registry();
    
    // Add default metrics
    prometheus.collectDefaultMetrics({ 
      register: this.register,
      prefix: 'vddm_'
    });

    // Initialize custom metrics
    this.initializeMetrics();
    
    logger.info('Metrics collector initialized with Prometheus registry');
  }

  /**
   * Initialize custom application metrics
   */
  initializeMetrics() {
    // HTTP Request metrics
    this.httpRequestDuration = new prometheus.Histogram({
      name: 'vddm_http_request_duration_seconds',
      help: 'Duration of HTTP requests in seconds',
      labelNames: ['method', 'route', 'status_code', 'organization_id'],
      buckets: [0.1, 0.3, 0.5, 0.7, 1, 3, 5, 7, 10]
    });

    this.httpRequestTotal = new prometheus.Counter({
      name: 'vddm_http_requests_total',
      help: 'Total number of HTTP requests',
      labelNames: ['method', 'route', 'status_code', 'organization_id']
    });

    // AI Service metrics
    this.aiRequestDuration = new prometheus.Histogram({
      name: 'vddm_ai_request_duration_seconds',
      help: 'Duration of AI service requests in seconds',
      labelNames: ['provider', 'model', 'operation', 'status'],
      buckets: [1, 5, 10, 30, 60, 120, 300]
    });

    this.aiRequestTotal = new prometheus.Counter({
      name: 'vddm_ai_requests_total',
      help: 'Total number of AI service requests',
      labelNames: ['provider', 'model', 'operation', 'status']
    });

    this.aiTokensUsed = new prometheus.Counter({
      name: 'vddm_ai_tokens_used_total',
      help: 'Total number of AI tokens consumed',
      labelNames: ['provider', 'model', 'type'] // type: input, output
    });

    // Critique Engine metrics
    this.critiqueGenerated = new prometheus.Counter({
      name: 'vddm_critiques_generated_total',
      help: 'Total number of critiques generated',
      labelNames: ['critic_type', 'organization_id', 'domain']
    });

    this.critiqueQuality = new prometheus.Histogram({
      name: 'vddm_critique_quality_score',
      help: 'Quality scores of generated critiques',
      labelNames: ['critic_type', 'organization_id'],
      buckets: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0]
    });

    // Consensus Engine metrics
    this.consensusProposals = new prometheus.Counter({
      name: 'vddm_consensus_proposals_total',
      help: 'Total number of consensus proposals',
      labelNames: ['type', 'status', 'institution']
    });

    this.consensusDuration = new prometheus.Histogram({
      name: 'vddm_consensus_duration_seconds',
      help: 'Time taken to reach consensus',
      labelNames: ['type', 'participants'],
      buckets: [1, 5, 10, 30, 60, 300, 600]
    });

    // Database metrics
    this.dbQueryDuration = new prometheus.Histogram({
      name: 'vddm_db_query_duration_seconds',
      help: 'Database query execution time',
      labelNames: ['operation', 'table'],
      buckets: [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 5]
    });

    this.dbConnectionPool = new prometheus.Gauge({
      name: 'vddm_db_connection_pool_size',
      help: 'Current database connection pool size',
      labelNames: ['state'] // active, idle, waiting
    });

    // Cache metrics
    this.cacheOperations = new prometheus.Counter({
      name: 'vddm_cache_operations_total',
      help: 'Total cache operations',
      labelNames: ['operation', 'result'] // operation: get/set/del, result: hit/miss/success/error
    });

    this.cacheSize = new prometheus.Gauge({
      name: 'vddm_cache_size_bytes',
      help: 'Current cache size in bytes',
      labelNames: ['cache_type']
    });

    // Rate Limiting metrics
    this.rateLimitHits = new prometheus.Counter({
      name: 'vddm_rate_limit_hits_total',
      help: 'Total rate limit hits',
      labelNames: ['type', 'tier', 'limit_type'] // type: user/org/api_key, limit_type: hourly/burst
    });

    // Collaboration metrics
    this.activeCollaborators = new prometheus.Gauge({
      name: 'vddm_active_collaborators',
      help: 'Number of active collaborators',
      labelNames: ['document_id', 'organization_id']
    });

    this.documentOperations = new prometheus.Counter({
      name: 'vddm_document_operations_total',
      help: 'Total document operations',
      labelNames: ['operation', 'document_type'] // operation: create/edit/delete/transform
    });

    // Business metrics
    this.researchPapersProcessed = new prometheus.Counter({
      name: 'vddm_research_papers_processed_total',
      help: 'Total research papers processed',
      labelNames: ['organization_id', 'domain', 'status']
    });

    this.userSessions = new prometheus.Gauge({
      name: 'vddm_active_user_sessions',
      help: 'Number of active user sessions',
      labelNames: ['organization_id', 'user_type']
    });

    // Register all metrics
    this.register.registerMetric(this.httpRequestDuration);
    this.register.registerMetric(this.httpRequestTotal);
    this.register.registerMetric(this.aiRequestDuration);
    this.register.registerMetric(this.aiRequestTotal);
    this.register.registerMetric(this.aiTokensUsed);
    this.register.registerMetric(this.critiqueGenerated);
    this.register.registerMetric(this.critiqueQuality);
    this.register.registerMetric(this.consensusProposals);
    this.register.registerMetric(this.consensusDuration);
    this.register.registerMetric(this.dbQueryDuration);
    this.register.registerMetric(this.dbConnectionPool);
    this.register.registerMetric(this.cacheOperations);
    this.register.registerMetric(this.cacheSize);
    this.register.registerMetric(this.rateLimitHits);
    this.register.registerMetric(this.activeCollaborators);
    this.register.registerMetric(this.documentOperations);
    this.register.registerMetric(this.researchPapersProcessed);
    this.register.registerMetric(this.userSessions);
  }

  /**
   * Record HTTP request metrics
   */
  recordHttpRequest(method, route, statusCode, duration, organizationId = 'unknown') {
    const labels = {
      method,
      route,
      status_code: statusCode,
      organization_id: organizationId
    };

    this.httpRequestTotal.inc(labels);
    this.httpRequestDuration.observe(labels, duration);
  }

  /**
   * Record AI service request metrics
   */
  recordAiRequest(provider, model, operation, status, duration, inputTokens = 0, outputTokens = 0) {
    const labels = {
      provider,
      model,
      operation,
      status
    };

    this.aiRequestTotal.inc(labels);
    this.aiRequestDuration.observe(labels, duration);

    if (inputTokens > 0) {
      this.aiTokensUsed.inc({ provider, model, type: 'input' }, inputTokens);
    }
    if (outputTokens > 0) {
      this.aiTokensUsed.inc({ provider, model, type: 'output' }, outputTokens);
    }
  }

  /**
   * Record critique generation metrics
   */
  recordCritique(criticType, organizationId, domain, qualityScore = null) {
    this.critiqueGenerated.inc({
      critic_type: criticType,
      organization_id: organizationId,
      domain
    });

    if (qualityScore !== null) {
      this.critiqueQuality.observe({
        critic_type: criticType,
        organization_id: organizationId
      }, qualityScore);
    }
  }

  /**
   * Record consensus metrics
   */
  recordConsensus(type, status, institution, duration = null, participants = 0) {
    this.consensusProposals.inc({
      type,
      status,
      institution
    });

    if (duration !== null) {
      this.consensusDuration.observe({
        type,
        participants: participants.toString()
      }, duration);
    }
  }

  /**
   * Record database query metrics
   */
  recordDbQuery(operation, table, duration) {
    this.dbQueryDuration.observe({
      operation,
      table
    }, duration);
  }

  /**
   * Update database connection pool metrics
   */
  updateDbConnectionPool(active, idle, waiting) {
    this.dbConnectionPool.set({ state: 'active' }, active);
    this.dbConnectionPool.set({ state: 'idle' }, idle);
    this.dbConnectionPool.set({ state: 'waiting' }, waiting);
  }

  /**
   * Record cache operation metrics
   */
  recordCacheOperation(operation, result, cacheType = 'default') {
    this.cacheOperations.inc({
      operation,
      result
    });
  }

  /**
   * Update cache size metrics
   */
  updateCacheSize(cacheType, sizeBytes) {
    this.cacheSize.set({ cache_type: cacheType }, sizeBytes);
  }

  /**
   * Record rate limit hit
   */
  recordRateLimitHit(type, tier, limitType) {
    this.rateLimitHits.inc({
      type,
      tier,
      limit_type: limitType
    });
  }

  /**
   * Update active collaborators
   */
  updateActiveCollaborators(documentId, organizationId, count) {
    this.activeCollaborators.set({
      document_id: documentId,
      organization_id: organizationId
    }, count);
  }

  /**
   * Record document operation
   */
  recordDocumentOperation(operation, documentType) {
    this.documentOperations.inc({
      operation,
      document_type: documentType
    });
  }

  /**
   * Record research paper processing
   */
  recordResearchPaper(organizationId, domain, status) {
    this.researchPapersProcessed.inc({
      organization_id: organizationId,
      domain,
      status
    });
  }

  /**
   * Update active user sessions
   */
  updateUserSessions(organizationId, userType, count) {
    this.userSessions.set({
      organization_id: organizationId,
      user_type: userType
    }, count);
  }

  /**
   * Express middleware for automatic HTTP metrics collection
   */
  middleware() {
    return (req, res, next) => {
      const start = Date.now();
      
      // Capture response finish event
      res.on('finish', () => {
        const duration = (Date.now() - start) / 1000;
        const organizationId = req.organizationId || req.user?.organizationId || 'unknown';
        
        this.recordHttpRequest(
          req.method,
          req.route?.path || req.path,
          res.statusCode,
          duration,
          organizationId
        );
      });

      next();
    };
  }

  /**
   * Get metrics in Prometheus format
   */
  async getMetrics() {
    return await this.register.metrics();
  }

  /**
   * Get metrics as JSON for debugging
   */
  async getMetricsJson() {
    const metrics = await this.register.getMetricsAsJSON();
    return metrics;
  }

  /**
   * Health check for metrics system
   */
  healthCheck() {
    try {
      const metricCount = this.register._metrics.size;
      return {
        status: 'healthy',
        metricsRegistered: metricCount,
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }
}

module.exports = MetricsCollector;
