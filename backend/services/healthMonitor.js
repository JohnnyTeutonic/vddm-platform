const os = require('os');
const fs = require('fs').promises;
const db = require('../database/connection');
const Redis = require('redis');
const logger = require('./logger');

/**
 * Comprehensive Health Monitoring Service
 * Kubernetes-ready health checks and system monitoring
 */
class HealthMonitor {
  constructor(config = {}) {
    this.config = {
      checkInterval: config.checkInterval || 30000, // 30 seconds
      redisUrl: config.redisUrl || process.env.REDIS_URL || 'redis://localhost:6379',
      healthCheckTimeout: config.healthCheckTimeout || 5000, // 5 seconds
      criticalThresholds: {
        memoryUsage: config.memoryThreshold || 0.9, // 90%
        diskUsage: config.diskThreshold || 0.9, // 90%
        cpuUsage: config.cpuThreshold || 0.9, // 90%
        dbConnectionTime: config.dbConnectionThreshold || 1000, // 1 second
        redisConnectionTime: config.redisConnectionThreshold || 500 // 500ms
      },
      ...config
    };

    this.healthStatus = {
      status: 'unknown',
      timestamp: new Date(),
      checks: {},
      uptime: 0,
      version: process.env.npm_package_version || '1.0.0'
    };

    this.redis = null;
    this.monitoring = false;
    this.checkTimer = null;
  }

  /**
   * Initialize health monitoring
   */
  async initialize() {
    try {
      // Initialize Redis connection for health checks
      this.redis = Redis.createClient({
        url: this.config.redisUrl,
        socket: {
          connectTimeout: this.config.healthCheckTimeout
        }
      });

      this.redis.on('error', (err) => {
        logger.error('Redis health check connection error:', err);
      });

      // Start monitoring
      await this.startMonitoring();
      
      logger.info('Health monitoring initialized');
      
    } catch (error) {
      logger.error('Failed to initialize health monitoring:', error);
      throw error;
    }
  }

  /**
   * Start continuous health monitoring
   */
  async startMonitoring() {
    if (this.monitoring) return;

    this.monitoring = true;
    
    // Initial health check
    await this.performHealthCheck();
    
    // Schedule periodic checks
    this.checkTimer = setInterval(async () => {
      try {
        await this.performHealthCheck();
      } catch (error) {
        logger.error('Health check failed:', error);
      }
    }, this.config.checkInterval);

    logger.info(`Health monitoring started with ${this.config.checkInterval}ms interval`);
  }

  /**
   * Stop health monitoring
   */
  async stopMonitoring() {
    if (!this.monitoring) return;

    this.monitoring = false;
    
    if (this.checkTimer) {
      clearInterval(this.checkTimer);
      this.checkTimer = null;
    }

    if (this.redis) {
      await this.redis.quit();
    }

    logger.info('Health monitoring stopped');
  }

  /**
   * Perform comprehensive health check
   */
  async performHealthCheck() {
    const startTime = Date.now();
    const checks = {};

    try {
      // Run all health checks in parallel
      const [
        systemHealth,
        databaseHealth,
        redisHealth,
        diskHealth,
        memoryHealth,
        cpuHealth
      ] = await Promise.allSettled([
        this.checkSystemHealth(),
        this.checkDatabaseHealth(),
        this.checkRedisHealth(),
        this.checkDiskHealth(),
        this.checkMemoryHealth(),
        this.checkCpuHealth()
      ]);

      // Process results
      checks.system = this.processCheckResult(systemHealth);
      checks.database = this.processCheckResult(databaseHealth);
      checks.redis = this.processCheckResult(redisHealth);
      checks.disk = this.processCheckResult(diskHealth);
      checks.memory = this.processCheckResult(memoryHealth);
      checks.cpu = this.processCheckResult(cpuHealth);

      // Determine overall status
      const allHealthy = Object.values(checks).every(check => check.status === 'healthy');
      const anyUnhealthy = Object.values(checks).some(check => check.status === 'unhealthy');

      let overallStatus = 'healthy';
      if (anyUnhealthy) {
        overallStatus = 'unhealthy';
      } else if (!allHealthy) {
        overallStatus = 'degraded';
      }

      // Update health status
      this.healthStatus = {
        status: overallStatus,
        timestamp: new Date(),
        checks,
        uptime: process.uptime(),
        version: this.config.version || '1.0.0',
        nodeId: process.env.NODE_ID || os.hostname(),
        checkDuration: Date.now() - startTime
      };

      // Log status changes
      if (this.lastStatus && this.lastStatus !== overallStatus) {
        logger.warn(`Health status changed: ${this.lastStatus} -> ${overallStatus}`);
      }
      this.lastStatus = overallStatus;

    } catch (error) {
      logger.error('Health check execution failed:', error);
      
      this.healthStatus = {
        status: 'unhealthy',
        timestamp: new Date(),
        error: error.message,
        uptime: process.uptime(),
        version: this.config.version || '1.0.0',
        checkDuration: Date.now() - startTime
      };
    }

    return this.healthStatus;
  }

  /**
   * Process individual check result
   */
  processCheckResult(result) {
    if (result.status === 'fulfilled') {
      return result.value;
    } else {
      return {
        status: 'unhealthy',
        error: result.reason?.message || 'Check failed',
        timestamp: new Date()
      };
    }
  }

  /**
   * Check system health
   */
  async checkSystemHealth() {
    const loadAvg = os.loadavg();
    const cpuCount = os.cpus().length;
    
    return {
      status: 'healthy',
      timestamp: new Date(),
      details: {
        platform: os.platform(),
        arch: os.arch(),
        nodeVersion: process.version,
        uptime: os.uptime(),
        loadAverage: loadAvg,
        cpuCount,
        loadPerCpu: loadAvg[0] / cpuCount
      }
    };
  }

  /**
   * Check database connectivity and performance
   */
  async checkDatabaseHealth() {
    const startTime = Date.now();
    
    try {
      // Test basic connectivity
      const result = await Promise.race([
        db.raw('SELECT 1 as health_check'),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Database timeout')), this.config.healthCheckTimeout)
        )
      ]);

      const connectionTime = Date.now() - startTime;
      
      // Get connection pool stats
      const pool = db.client.pool;
      const poolStats = {
        size: pool.size,
        available: pool.available,
        borrowed: pool.borrowed,
        invalid: pool.invalid,
        pending: pool.pending
      };

      const status = connectionTime > this.config.criticalThresholds.dbConnectionTime ? 'degraded' : 'healthy';

      return {
        status,
        timestamp: new Date(),
        details: {
          connectionTime,
          poolStats,
          query: result[0]?.health_check === 1
        }
      };

    } catch (error) {
      return {
        status: 'unhealthy',
        timestamp: new Date(),
        error: error.message,
        details: {
          connectionTime: Date.now() - startTime
        }
      };
    }
  }

  /**
   * Check Redis connectivity and performance
   */
  async checkRedisHealth() {
    const startTime = Date.now();
    
    try {
      if (!this.redis.isOpen) {
        await this.redis.connect();
      }

      // Test Redis with ping
      await Promise.race([
        this.redis.ping(),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Redis timeout')), this.config.healthCheckTimeout)
        )
      ]);

      const connectionTime = Date.now() - startTime;
      
      // Get Redis info
      const info = await this.redis.info('memory');
      const memoryInfo = this.parseRedisInfo(info);

      const status = connectionTime > this.config.criticalThresholds.redisConnectionTime ? 'degraded' : 'healthy';

      return {
        status,
        timestamp: new Date(),
        details: {
          connectionTime,
          connected: this.redis.isOpen,
          memory: memoryInfo
        }
      };

    } catch (error) {
      return {
        status: 'unhealthy',
        timestamp: new Date(),
        error: error.message,
        details: {
          connectionTime: Date.now() - startTime,
          connected: false
        }
      };
    }
  }

  /**
   * Check disk usage
   */
  async checkDiskHealth() {
    try {
      const stats = await fs.stat('.');
      const diskUsage = await this.getDiskUsage();
      
      const status = diskUsage.usagePercent > this.config.criticalThresholds.diskUsage ? 'unhealthy' : 'healthy';

      return {
        status,
        timestamp: new Date(),
        details: diskUsage
      };

    } catch (error) {
      return {
        status: 'unhealthy',
        timestamp: new Date(),
        error: error.message
      };
    }
  }

  /**
   * Check memory usage
   */
  async checkMemoryHealth() {
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;
    const usagePercent = usedMem / totalMem;

    const processMemory = process.memoryUsage();
    
    const status = usagePercent > this.config.criticalThresholds.memoryUsage ? 'unhealthy' : 'healthy';

    return {
      status,
      timestamp: new Date(),
      details: {
        total: totalMem,
        free: freeMem,
        used: usedMem,
        usagePercent: Math.round(usagePercent * 100) / 100,
        process: {
          rss: processMemory.rss,
          heapTotal: processMemory.heapTotal,
          heapUsed: processMemory.heapUsed,
          external: processMemory.external
        }
      }
    };
  }

  /**
   * Check CPU usage
   */
  async checkCpuHealth() {
    const cpus = os.cpus();
    const loadAvg = os.loadavg();
    
    // Calculate CPU usage (simplified)
    const cpuUsage = loadAvg[0] / cpus.length;
    
    const status = cpuUsage > this.config.criticalThresholds.cpuUsage ? 'unhealthy' : 'healthy';

    return {
      status,
      timestamp: new Date(),
      details: {
        cores: cpus.length,
        loadAverage: loadAvg,
        usage: Math.round(cpuUsage * 100) / 100,
        model: cpus[0]?.model || 'unknown'
      }
    };
  }

  /**
   * Get disk usage information
   */
  async getDiskUsage() {
    try {
      // This is a simplified version - in production you'd use a proper disk usage library
      const stats = await fs.stat('.');
      
      return {
        total: 'N/A', // Would need platform-specific implementation
        free: 'N/A',
        used: 'N/A',
        usagePercent: 0 // Default to healthy
      };
    } catch (error) {
      throw new Error(`Failed to get disk usage: ${error.message}`);
    }
  }

  /**
   * Parse Redis INFO response
   */
  parseRedisInfo(info) {
    const lines = info.split('\r\n');
    const result = {};
    
    for (const line of lines) {
      if (line.includes(':')) {
        const [key, value] = line.split(':');
        result[key] = value;
      }
    }
    
    return result;
  }

  /**
   * Get current health status
   */
  getHealthStatus() {
    return this.healthStatus;
  }

  /**
   * Kubernetes liveness probe endpoint
   */
  livenessProbe() {
    // Simple check - is the service running?
    return {
      status: 'ok',
      timestamp: new Date(),
      uptime: process.uptime()
    };
  }

  /**
   * Kubernetes readiness probe endpoint
   */
  readinessProbe() {
    // More comprehensive check - is the service ready to handle requests?
    const isReady = this.healthStatus.status === 'healthy' || this.healthStatus.status === 'degraded';
    
    return {
      status: isReady ? 'ready' : 'not_ready',
      timestamp: new Date(),
      healthStatus: this.healthStatus.status,
      uptime: process.uptime()
    };
  }

  /**
   * Express middleware for health endpoints
   */
  middleware() {
    return {
      // Full health check
      health: (req, res) => {
        const health = this.getHealthStatus();
        const statusCode = health.status === 'healthy' ? 200 : 
                          health.status === 'degraded' ? 200 : 503;
        
        res.status(statusCode).json(health);
      },

      // Kubernetes liveness probe
      liveness: (req, res) => {
        const liveness = this.livenessProbe();
        res.status(200).json(liveness);
      },

      // Kubernetes readiness probe
      readiness: (req, res) => {
        const readiness = this.readinessProbe();
        const statusCode = readiness.status === 'ready' ? 200 : 503;
        res.status(statusCode).json(readiness);
      }
    };
  }
}

module.exports = HealthMonitor;
