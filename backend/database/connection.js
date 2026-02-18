const knex = require('knex');
const knexConfig = require('./knexfile');
const logger = require('../services/logger');

const environment = process.env.NODE_ENV || 'development';
const config = knexConfig[environment];

// ENHANCED: Add robust connection pooling configuration
const enhancedConfig = {
  ...config,
  pool: {
    min: parseInt(process.env.DB_POOL_MIN) || 2,
    max: parseInt(process.env.DB_POOL_MAX) || 20,
    createTimeoutMillis: 30000,
    acquireTimeoutMillis: 60000,
    idleTimeoutMillis: 30000,
    reapIntervalMillis: 1000,
    createRetryIntervalMillis: 100,
    propagateCreateError: false // Do not kill pool on creation error
  },
  acquireConnectionTimeout: 60000,
  debug: process.env.NODE_ENV === 'development'
};

// Create database connection with enhanced pooling
const db = knex(enhancedConfig);

// Pool monitoring and health checks
let connectionPoolStats = {
  activeConnections: 0,
  idleConnections: 0,
  totalConnections: 0,
  lastHealthCheck: null
};

// Monitor connection pool health
const monitorConnectionPool = () => {
  try {
    const pool = db.client.pool;
    connectionPoolStats = {
      activeConnections: pool.numUsed(),
      idleConnections: pool.numFree(), 
      totalConnections: pool.numUsed() + pool.numFree(),
      pendingAcquisitions: pool.numPendingAcquisitions(),
      lastHealthCheck: new Date().toISOString()
    };
    
    logger.debug('Connection pool stats:', connectionPoolStats);
    
    // Warn if pool is getting saturated
    if (connectionPoolStats.activeConnections > enhancedConfig.pool.max * 0.8) {
      logger.warn(`Database pool saturation warning: ${connectionPoolStats.activeConnections}/${enhancedConfig.pool.max} active connections`);
    }
  } catch (error) {
    logger.error('Failed to get connection pool stats:', error.message);
  }
};

// Start monitoring (every 30 seconds)
const monitoringInterval = setInterval(monitorConnectionPool, 30000);

// Export pool stats getter
const getConnectionPoolStats = () => connectionPoolStats;

// Test database connection
async function testConnection() {
  try {
    await db.raw('SELECT 1');
    logger.info(`Database connected successfully (${environment})`);
    return true;
  } catch (error) {
    logger.error('Database connection failed:', error);
    throw error;
  }
}

// Enhanced graceful shutdown with cleanup
const gracefulShutdown = async (signal) => {
  logger.info(`Received ${signal}. Starting graceful shutdown...`);
  
  try {
    // Stop monitoring
    if (monitoringInterval) {
      clearInterval(monitoringInterval);
    }
    
    // Log final pool stats
    logger.info('Final connection pool stats:', getConnectionPoolStats());
    
    // Close database connections
    logger.info('Closing database connection pool...');
    await db.destroy();
    
    logger.info('Database connections closed successfully');
    process.exit(0);
  } catch (error) {
    logger.error('Error during graceful shutdown:', error);
    process.exit(1);
  }
};

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

// Enhanced connection testing with retry logic
async function testConnectionWithRetry(maxRetries = 5) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await db.raw('SELECT 1');
      logger.info(`Database connected successfully (${environment}) - Attempt ${attempt}/${maxRetries}`);
      
      // Log initial pool configuration
      logger.info('Database pool configuration:', {
        min: enhancedConfig.pool.min,
        max: enhancedConfig.pool.max,
        acquireTimeout: enhancedConfig.acquireConnectionTimeout
      });
      
      return true;
    } catch (error) {
      logger.error(`Database connection attempt ${attempt}/${maxRetries} failed:`, error.message);
      
      if (attempt === maxRetries) {
        throw error;
      }
      
      // Wait before retry (exponential backoff)
      const delay = Math.min(1000 * Math.pow(2, attempt - 1), 10000);
      logger.info(`Retrying database connection in ${delay}ms...`);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
}

// Initialize connection on startup with retry logic
testConnectionWithRetry().catch(error => {
  logger.error('Failed to establish database connection after all retries:', error);
  process.exit(1);
});

// Export database connection and utilities
module.exports = db;
module.exports.getConnectionPoolStats = getConnectionPoolStats;
module.exports.testConnection = testConnection;
