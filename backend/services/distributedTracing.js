const { trace, context, SpanStatusCode, SpanKind } = require('@opentelemetry/api');
const { NodeSDK } = require('@opentelemetry/sdk-node');
const { JaegerExporter } = require('@opentelemetry/exporter-jaeger');
const { Resource } = require('@opentelemetry/resources');
const { SemanticResourceAttributes } = require('@opentelemetry/semantic-conventions');
const crypto = require('crypto');
const logger = require('./logger');

/**
 * Distributed Tracing Service for Multi-Institutional VDDM Deployment
 * Provides end-to-end request tracing across distributed nodes
 */
class DistributedTracing {
  constructor(config = {}) {
    this.config = {
      serviceName: config.serviceName || 'vddm-platform',
      serviceVersion: config.serviceVersion || '1.0.0',
      nodeId: config.nodeId || crypto.randomUUID(),
      jaegerEndpoint: config.jaegerEndpoint || process.env.JAEGER_ENDPOINT || 'http://localhost:14268/api/traces',
      enableConsoleExporter: config.enableConsoleExporter || false,
      sampleRate: config.sampleRate || 0.1, // 10% sampling by default
      ...config
    };

    this.tracer = null;
    this.sdk = null;
    this.initialized = false;
  }

  /**
   * Initialize the tracing system
   */
  async initialize() {
    try {
      // Configure exporters
      const exporters = [];
      
      // Jaeger exporter for production
      if (this.config.jaegerEndpoint) {
        exporters.push(new JaegerExporter({
          endpoint: this.config.jaegerEndpoint,
        }));
      }

      // Console exporter for development
      if (this.config.enableConsoleExporter) {
        const { ConsoleSpanExporter } = require('@opentelemetry/sdk-tracing-base');
        exporters.push(new ConsoleSpanExporter());
      }

      // Initialize SDK
      this.sdk = new NodeSDK({
        resource: new Resource({
          [SemanticResourceAttributes.SERVICE_NAME]: this.config.serviceName,
          [SemanticResourceAttributes.SERVICE_VERSION]: this.config.serviceVersion,
          [SemanticResourceAttributes.SERVICE_INSTANCE_ID]: this.config.nodeId,
        }),
        traceExporter: exporters.length > 0 ? exporters[0] : undefined,
        instrumentations: [
          // Auto-instrument common libraries
          require('@opentelemetry/instrumentation-http').HttpInstrumentation,
          require('@opentelemetry/instrumentation-express').ExpressInstrumentation,
          require('@opentelemetry/instrumentation-redis').RedisInstrumentation,
        ],
      });

      // Start the SDK
      await this.sdk.start();
      
      // Get tracer instance
      this.tracer = trace.getTracer(this.config.serviceName, this.config.serviceVersion);
      
      this.initialized = true;
      logger.info(`Distributed tracing initialized for node ${this.config.nodeId}`);
      
    } catch (error) {
      logger.error('Failed to initialize distributed tracing:', error);
      throw error;
    }
  }

  /**
   * Create a new span
   */
  startSpan(name, options = {}) {
    if (!this.initialized) {
      logger.warn('Tracing not initialized, creating no-op span');
      return trace.getActiveSpan() || trace.getTracer('noop').startSpan('noop');
    }

    const span = this.tracer.startSpan(name, {
      kind: options.kind || SpanKind.INTERNAL,
      attributes: {
        'vddm.node_id': this.config.nodeId,
        'vddm.service': this.config.serviceName,
        ...options.attributes
      },
      ...options
    });

    return span;
  }

  /**
   * Start a span for HTTP requests
   */
  startHttpSpan(method, url, options = {}) {
    return this.startSpan(`HTTP ${method}`, {
      kind: SpanKind.CLIENT,
      attributes: {
        'http.method': method,
        'http.url': url,
        'http.scheme': new URL(url).protocol.slice(0, -1),
        'http.host': new URL(url).host,
        ...options.attributes
      },
      ...options
    });
  }

  /**
   * Start a span for database operations
   */
  startDbSpan(operation, table, options = {}) {
    return this.startSpan(`DB ${operation}`, {
      kind: SpanKind.CLIENT,
      attributes: {
        'db.system': 'postgresql',
        'db.operation': operation,
        'db.sql.table': table,
        ...options.attributes
      },
      ...options
    });
  }

  /**
   * Start a span for AI service calls
   */
  startAiSpan(provider, model, operation, options = {}) {
    return this.startSpan(`AI ${provider}`, {
      kind: SpanKind.CLIENT,
      attributes: {
        'ai.provider': provider,
        'ai.model': model,
        'ai.operation': operation,
        ...options.attributes
      },
      ...options
    });
  }

  /**
   * Start a span for consensus operations
   */
  startConsensusSpan(operation, proposalId, options = {}) {
    return this.startSpan(`Consensus ${operation}`, {
      kind: SpanKind.INTERNAL,
      attributes: {
        'consensus.operation': operation,
        'consensus.proposal_id': proposalId,
        'consensus.node_id': this.config.nodeId,
        ...options.attributes
      },
      ...options
    });
  }

  /**
   * Start a span for critique generation
   */
  startCritiqueSpan(criticType, researchId, options = {}) {
    return this.startSpan(`Critique ${criticType}`, {
      kind: SpanKind.INTERNAL,
      attributes: {
        'critique.type': criticType,
        'critique.research_id': researchId,
        ...options.attributes
      },
      ...options
    });
  }

  /**
   * Add event to current span
   */
  addEvent(name, attributes = {}) {
    const span = trace.getActiveSpan();
    if (span) {
      span.addEvent(name, {
        timestamp: Date.now(),
        ...attributes
      });
    }
  }

  /**
   * Set span attributes
   */
  setAttributes(attributes) {
    const span = trace.getActiveSpan();
    if (span) {
      span.setAttributes(attributes);
    }
  }

  /**
   * Set span status
   */
  setStatus(code, message = '') {
    const span = trace.getActiveSpan();
    if (span) {
      span.setStatus({
        code,
        message
      });
    }
  }

  /**
   * Record an exception in the current span
   */
  recordException(error) {
    const span = trace.getActiveSpan();
    if (span) {
      span.recordException(error);
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: error.message
      });
    }
  }

  /**
   * Execute function within a span context
   */
  async withSpan(name, fn, options = {}) {
    const span = this.startSpan(name, options);
    
    try {
      const result = await context.with(trace.setSpan(context.active(), span), fn);
      span.setStatus({ code: SpanStatusCode.OK });
      return result;
    } catch (error) {
      this.recordException(error);
      throw error;
    } finally {
      span.end();
    }
  }

  /**
   * Express middleware for automatic request tracing
   */
  middleware() {
    return (req, res, next) => {
      // Extract trace context from headers
      const traceId = req.headers['x-trace-id'] || crypto.randomUUID();
      const spanId = req.headers['x-span-id'] || crypto.randomUUID();
      const parentSpanId = req.headers['x-parent-span-id'];

      // Create span for the request
      const span = this.startSpan(`${req.method} ${req.path}`, {
        kind: SpanKind.SERVER,
        attributes: {
          'http.method': req.method,
          'http.route': req.route?.path || req.path,
          'http.url': req.url,
          'http.user_agent': req.get('User-Agent'),
          'http.remote_addr': req.ip,
          'vddm.trace_id': traceId,
          'vddm.span_id': spanId,
          'vddm.parent_span_id': parentSpanId,
          'vddm.organization_id': req.organizationId || req.user?.organizationId,
          'vddm.user_id': req.user?.id
        }
      });

      // Add trace headers to response
      res.set({
        'X-Trace-Id': traceId,
        'X-Span-Id': spanId
      });

      // Attach tracing info to request
      req.tracing = {
        traceId,
        spanId,
        span
      };

      // Handle response
      res.on('finish', () => {
        span.setAttributes({
          'http.status_code': res.statusCode,
          'http.response_size': res.get('Content-Length') || 0
        });

        if (res.statusCode >= 400) {
          span.setStatus({
            code: SpanStatusCode.ERROR,
            message: `HTTP ${res.statusCode}`
          });
        } else {
          span.setStatus({ code: SpanStatusCode.OK });
        }

        span.end();
      });

      // Continue with request in span context
      context.with(trace.setSpan(context.active(), span), () => {
        next();
      });
    };
  }

  /**
   * Get current trace context for propagation
   */
  getCurrentTraceContext() {
    const span = trace.getActiveSpan();
    if (!span) return null;

    const spanContext = span.spanContext();
    return {
      traceId: spanContext.traceId,
      spanId: spanContext.spanId,
      traceFlags: spanContext.traceFlags
    };
  }

  /**
   * Create headers for trace propagation
   */
  getTraceHeaders() {
    const context = this.getCurrentTraceContext();
    if (!context) return {};

    return {
      'X-Trace-Id': context.traceId,
      'X-Parent-Span-Id': context.spanId
    };
  }

  /**
   * Instrument database queries
   */
  instrumentDbQuery(queryFn) {
    return async (query, params = []) => {
      const operation = query.trim().split(' ')[0].toUpperCase();
      const table = this.extractTableName(query);
      
      return await this.withSpan(`DB ${operation}`, async () => {
        this.setAttributes({
          'db.statement': query,
          'db.operation': operation,
          'db.sql.table': table
        });

        const start = Date.now();
        try {
          const result = await queryFn(query, params);
          
          this.setAttributes({
            'db.rows_affected': result.rowCount || result.length || 0,
            'db.duration_ms': Date.now() - start
          });

          return result;
        } catch (error) {
          this.setAttributes({
            'db.error': error.message,
            'db.duration_ms': Date.now() - start
          });
          throw error;
        }
      }, {
        kind: SpanKind.CLIENT,
        attributes: {
          'db.system': 'postgresql'
        }
      });
    };
  }

  /**
   * Extract table name from SQL query
   */
  extractTableName(query) {
    const match = query.match(/(?:FROM|INTO|UPDATE|JOIN)\s+([`"]?)(\w+)\1/i);
    return match ? match[2] : 'unknown';
  }

  /**
   * Shutdown tracing system
   */
  async shutdown() {
    if (this.sdk) {
      await this.sdk.shutdown();
      logger.info('Distributed tracing shutdown complete');
    }
  }

  /**
   * Health check for tracing system
   */
  healthCheck() {
    return {
      status: this.initialized ? 'healthy' : 'unhealthy',
      nodeId: this.config.nodeId,
      serviceName: this.config.serviceName,
      jaegerEndpoint: this.config.jaegerEndpoint,
      timestamp: new Date().toISOString()
    };
  }
}

module.exports = DistributedTracing;
