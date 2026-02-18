const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const logger = require('../services/logger');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const authMiddleware = require('./middleware/auth');
const CollaborativeEditor = require('../services/collaborativeEditor');

// NEW: Enhanced reliability services
const ValidationService = require('../services/validationService');
const AICircuitBreaker = require('../services/aiCircuitBreaker');
const cacheService = require('../services/cacheService');
const { validateRequest, createUserRateLimit } = require('./middleware/requestValidation');

// NEW: Enterprise-grade services
const DistributedConsensusEngine = require('../services/distributedConsensus');
const DistributedNetworkingService = require('../services/distributedNetworking');
const MultiLLMConsensusAssessment = require('../services/criticQualityAssessment');
const EnterpriseCollaborationService = require('../services/enterpriseCollaboration');
const OperationalTransformationEngine = require('../services/operationalTransformation');

// Import routes
const paperRoutes = require('./routes/papers');
const defenseRoutes = require('./routes/defenses');
const queryRoutes = require('./routes/queries');
const enhancedQueryRoutes = require('./routes/enhancedQueries');
const analyticsRoutes = require('./routes/analytics');
const authRoutes = require('./routes/auth');
const adversarialCritiqueRoutes = require('./routes/adversarialCritique');
const validationRoutes = require('./routes/validation');
const academicIntegrationRoutes = require('./routes/academicIntegration');
const pdfIngestionRoutes = require('./routes/pdfIngestion');
const aiRoutes = require('./routes/ai');

// Validate critical environment variables on startup
try {
  const requiredEnvVars = ['DATABASE_URL', 'OPENAI_API_KEY', 'FRONTEND_URL'];
  ValidationService.validateEnvironment(requiredEnvVars);
  logger.info('Environment validation passed');
} catch (error) {
  logger.error(`Environment validation failed: ${error.message}`);
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 3001;

// Initialize AI circuit breakers
const aiCircuitBreakers = {
  openai: new AICircuitBreaker({ failureThreshold: 5, resetTimeout: 60000 }),
  anthropic: new AICircuitBreaker({ failureThreshold: 3, resetTimeout: 90000 }),
  google: new AICircuitBreaker({ failureThreshold: 4, resetTimeout: 75000 })
};

// Security middleware
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));

// Enhanced rate limiting with user-based limits
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: {
    error: 'Rate limit exceeded',
    message: 'Too many requests from this IP, please try again later.',
    retryAfter: 15 * 60
  },
  standardHeaders: true,
  legacyHeaders: false
});
app.use('/api/', limiter);

// User-based rate limiting (more sophisticated)
const userLimiter = createUserRateLimit(rateLimit);
app.use('/api/v1/', userLimiter);

// Query-specific rate limiting (more restrictive)
const queryLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 30, // limit each IP to 30 queries per minute
  message: {
    error: 'Query rate limit exceeded',
    message: 'Too many queries, please try again later.',
    retryAfter: 60
  }
});
app.use('/api/v1/query', queryLimiter);

// Body parsing middleware
app.use(compression());
app.use(express.json({ 
  limit: '10mb',
  verify: (req, res, buf, encoding) => {
    // Additional JSON validation
    if (buf && buf.length) {
      try {
        JSON.parse(buf);
      } catch (error) {
        throw new Error('Invalid JSON format');
      }
    }
  }
}));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request validation middleware (must come before routes)
app.use(validateRequest);

// Logging middleware
app.use(morgan('combined', { stream: { write: message => logger.info(message.trim()) } }));

// Enhanced health check endpoint
app.get('/health', async (req, res) => {
  try {
    const checks = {
      server: { status: 'ok', uptime: process.uptime() },
      memory: process.memoryUsage(),
      cache: cacheService.getStats(),
      aiServices: {
        openai: aiCircuitBreakers.openai.getStatus(),
        anthropic: aiCircuitBreakers.anthropic.getStatus(),
        google: aiCircuitBreakers.google.getStatus()
      }
    };
    
    // Check if any AI services are unhealthy
    const aiHealthy = Object.values(checks.aiServices).every(service => 
      service.state === 'CLOSED' && service.healthScore > 0.8
    );
    
    const healthy = aiHealthy && checks.server.status === 'ok';
    
    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV || 'development',
      checks
    });
  } catch (error) {
    logger.error(`Health check failed: ${error.message}`);
    res.status(503).json({
      status: 'unhealthy',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// API routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/papers', authMiddleware, paperRoutes);
app.use('/api/v1/defenses', authMiddleware, defenseRoutes);
app.use('/api/v1/query', queryRoutes); // Public queries allowed
app.use('/api/v1/queries', enhancedQueryRoutes); // Enhanced query capabilities
app.use('/api/v1/analytics', authMiddleware, analyticsRoutes);
app.use('/api/v1/critique', authMiddleware, adversarialCritiqueRoutes);
app.use('/api/v1/validation', authMiddleware, validationRoutes);
app.use('/api/v1/academic', authMiddleware, academicIntegrationRoutes);
app.use('/api/v1/pdf-ingestion', authMiddleware, pdfIngestionRoutes);
app.use('/api/v1/ai', authMiddleware, aiRoutes);

// 404 handler for unmatched routes
app.use('*', notFoundHandler);

// Global error handler
app.use(errorHandler);

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully');
  process.exit(0);
});

// Start server
const server = app.listen(PORT, () => {
  logger.info(`VDDM Backend API server running on port ${PORT}`);
  logger.info(`Environment: ${process.env.NODE_ENV || 'development'}`);
  logger.info(`Health check: http://localhost:${PORT}/health`);
});

// Initialize collaborative editor WebSocket server
const collaborativeEditor = new CollaborativeEditor();
collaborativeEditor.initializeWebSocketServer(server);
collaborativeEditor.startCleanupTimer();

// NEW: Initialize enterprise-grade services
const nodeId = process.env.NODE_ID || `vddm_node_${Date.now()}`;

// Initialize distributed consensus engine
const consensusEngine = new DistributedConsensusEngine(nodeId, {
  consensusThreshold: parseFloat(process.env.CONSENSUS_THRESHOLD) || 0.67,
  maxByzantineNodes: parseInt(process.env.MAX_BYZANTINE_NODES) || 1
});

// Initialize distributed networking
const networkingService = new DistributedNetworkingService(nodeId, {
  port: parseInt(process.env.P2P_PORT) || 8080,
  maxConnections: parseInt(process.env.MAX_P2P_CONNECTIONS) || 100
});

// Initialize ML pipeline for critic quality assessment
let mlPipeline = null;
if (process.env.ENABLE_ML_PIPELINE !== 'false') {
  mlPipeline = new CriticQualityAssessmentPipeline({
    qualityThreshold: parseFloat(process.env.QUALITY_THRESHOLD) || 0.7
  });
  mlPipeline.initialize().catch(err => {
    logger.error('Failed to initialize ML pipeline:', err);
  });
}

// Initialize enterprise collaboration service
const enterpriseCollaboration = new EnterpriseCollaborationService({
  maxDocuments: parseInt(process.env.MAX_DOCUMENTS) || 1000,
  maxUsersPerDocument: parseInt(process.env.MAX_USERS_PER_DOC) || 50
});

// Set up service integration
consensusEngine.on('broadcastMessage', (message) => {
  networkingService.broadcastMessage(message);
});

networkingService.on('consensusMessage', (message) => {
  if (message.type === 'consensus_vote') {
    consensusEngine.processIncomingVote(message.vote);
  }
});

if (mlPipeline) {
  // Integrate ML pipeline with consensus for quality assessments
  mlPipeline.on('qualityAssessmentComplete', async (assessment) => {
    if (assessment.compositeScore < 0.7) {
      await consensusEngine.proposeCriticQualityAssessment(
        assessment.criticId,
        assessment.qualityScores,
        assessment.features
      );
    }
  });
}

// Add all services to app context for route access
app.locals.enterpriseServices = {
  consensusEngine,
  networkingService,
  mlPipeline,
  enterpriseCollaboration
};

app.locals.reliabilityServices = {
  aiCircuitBreakers,
  cacheService,
  validationService: ValidationService
};

logger.info('Enterprise VDDM services initialized successfully');

module.exports = app;
