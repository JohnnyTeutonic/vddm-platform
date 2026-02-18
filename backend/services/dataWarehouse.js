const db = require('../database/connection');
const logger = require('./logger');

/**
 * Data Warehouse Service for Analytics and Reporting
 * Handles ETL processes, data aggregation, and analytics queries
 */
class DataWarehouse {
  constructor(config = {}) {
    this.config = {
      batchSize: config.batchSize || 1000,
      retentionDays: config.retentionDays || 365,
      aggregationInterval: config.aggregationInterval || 3600000, // 1 hour
      ...config
    };

    this.aggregationTimer = null;
    this.isRunning = false;
  }

  /**
   * Initialize data warehouse
   */
  async initialize() {
    try {
      await this.createAnalyticsTables();
      await this.startAggregationProcess();
      
      logger.info('Data warehouse initialized');
    } catch (error) {
      logger.error('Failed to initialize data warehouse:', error);
      throw error;
    }
  }

  /**
   * Create analytics tables if they don't exist
   */
  async createAnalyticsTables() {
    const tables = [
      // Daily critique analytics
      `CREATE TABLE IF NOT EXISTS critique_analytics_daily (
        id SERIAL PRIMARY KEY,
        date DATE NOT NULL,
        organization_id INTEGER,
        critic_type VARCHAR(50),
        domain VARCHAR(100),
        total_critiques INTEGER DEFAULT 0,
        avg_quality_score DECIMAL(3,2),
        avg_processing_time INTEGER,
        success_rate DECIMAL(3,2),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(date, organization_id, critic_type, domain)
      )`,

      // User activity analytics
      `CREATE TABLE IF NOT EXISTS user_activity_daily (
        id SERIAL PRIMARY KEY,
        date DATE NOT NULL,
        organization_id INTEGER,
        user_id INTEGER,
        sessions INTEGER DEFAULT 0,
        requests INTEGER DEFAULT 0,
        papers_submitted INTEGER DEFAULT 0,
        critiques_received INTEGER DEFAULT 0,
        collaboration_time INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(date, organization_id, user_id)
      )`,

      // API usage analytics
      `CREATE TABLE IF NOT EXISTS api_usage_daily (
        id SERIAL PRIMARY KEY,
        date DATE NOT NULL,
        organization_id INTEGER,
        api_key_id INTEGER,
        endpoint VARCHAR(200),
        method VARCHAR(10),
        requests INTEGER DEFAULT 0,
        avg_response_time INTEGER,
        error_rate DECIMAL(3,2),
        bytes_transferred BIGINT DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(date, organization_id, api_key_id, endpoint, method)
      )`,

      // Consensus analytics
      `CREATE TABLE IF NOT EXISTS consensus_analytics_daily (
        id SERIAL PRIMARY KEY,
        date DATE NOT NULL,
        institution VARCHAR(100),
        proposal_type VARCHAR(50),
        proposals_submitted INTEGER DEFAULT 0,
        proposals_accepted INTEGER DEFAULT 0,
        avg_consensus_time INTEGER,
        participation_rate DECIMAL(3,2),
        byzantine_detections INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(date, institution, proposal_type)
      )`,

      // Research domain analytics
      `CREATE TABLE IF NOT EXISTS research_analytics_daily (
        id SERIAL PRIMARY KEY,
        date DATE NOT NULL,
        organization_id INTEGER,
        domain VARCHAR(100),
        papers_processed INTEGER DEFAULT 0,
        avg_critique_count INTEGER,
        quality_improvement DECIMAL(3,2),
        common_issues JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(date, organization_id, domain)
      )`,

      // Performance metrics
      `CREATE TABLE IF NOT EXISTS performance_metrics_hourly (
        id SERIAL PRIMARY KEY,
        timestamp TIMESTAMP NOT NULL,
        metric_name VARCHAR(100),
        metric_value DECIMAL(10,4),
        labels JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`
    ];

    for (const table of tables) {
      await db.raw(table);
    }

    // Create indexes for better query performance
    const indexes = [
      'CREATE INDEX IF NOT EXISTS idx_critique_analytics_date_org ON critique_analytics_daily(date, organization_id)',
      'CREATE INDEX IF NOT EXISTS idx_user_activity_date_org ON user_activity_daily(date, organization_id)',
      'CREATE INDEX IF NOT EXISTS idx_api_usage_date_org ON api_usage_daily(date, organization_id)',
      'CREATE INDEX IF NOT EXISTS idx_consensus_analytics_date ON consensus_analytics_daily(date, institution)',
      'CREATE INDEX IF NOT EXISTS idx_research_analytics_date ON research_analytics_daily(date, organization_id)',
      'CREATE INDEX IF NOT EXISTS idx_performance_metrics_timestamp ON performance_metrics_hourly(timestamp, metric_name)'
    ];

    for (const index of indexes) {
      await db.raw(index);
    }
  }

  /**
   * Start automated aggregation process
   */
  async startAggregationProcess() {
    if (this.isRunning) return;

    this.isRunning = true;
    
    // Run initial aggregation
    await this.runDailyAggregation();
    
    // Schedule periodic aggregations
    this.aggregationTimer = setInterval(async () => {
      try {
        await this.runDailyAggregation();
      } catch (error) {
        logger.error('Aggregation process failed:', error);
      }
    }, this.config.aggregationInterval);

    logger.info('Data aggregation process started');
  }

  /**
   * Run daily data aggregation
   */
  async runDailyAggregation() {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const dateStr = yesterday.toISOString().split('T')[0];

    logger.info(`Running daily aggregation for ${dateStr}`);

    try {
      await Promise.all([
        this.aggregateCritiqueData(dateStr),
        this.aggregateUserActivity(dateStr),
        this.aggregateApiUsage(dateStr),
        this.aggregateConsensusData(dateStr),
        this.aggregateResearchData(dateStr)
      ]);

      // Clean up old data
      await this.cleanupOldData();

      logger.info(`Daily aggregation completed for ${dateStr}`);
    } catch (error) {
      logger.error('Daily aggregation failed:', error);
      throw error;
    }
  }

  /**
   * Aggregate critique generation data
   */
  async aggregateCritiqueData(date) {
    const query = `
      INSERT INTO critique_analytics_daily (
        date, organization_id, critic_type, domain,
        total_critiques, avg_quality_score, avg_processing_time, success_rate
      )
      SELECT 
        $1::date as date,
        COALESCE(u.organization_id, 0) as organization_id,
        cl.critic_type,
        rp.domain,
        COUNT(*) as total_critiques,
        AVG(cqa.quality_score) as avg_quality_score,
        AVG(cl.processing_time) as avg_processing_time,
        (COUNT(*) FILTER (WHERE cl.status = 'completed')::float / COUNT(*)) as success_rate
      FROM critique_logs cl
      LEFT JOIN research_papers rp ON cl.research_paper_id = rp.id
      LEFT JOIN users u ON rp.submitted_by = u.id
      LEFT JOIN critique_quality_assessments cqa ON cl.id = cqa.critique_log_id
      WHERE DATE(cl.created_at) = $1::date
      GROUP BY u.organization_id, cl.critic_type, rp.domain
      ON CONFLICT (date, organization_id, critic_type, domain)
      DO UPDATE SET
        total_critiques = EXCLUDED.total_critiques,
        avg_quality_score = EXCLUDED.avg_quality_score,
        avg_processing_time = EXCLUDED.avg_processing_time,
        success_rate = EXCLUDED.success_rate
    `;

    await db.raw(query, [date]);
  }

  /**
   * Aggregate user activity data
   */
  async aggregateUserActivity(date) {
    const query = `
      INSERT INTO user_activity_daily (
        date, organization_id, user_id,
        sessions, requests, papers_submitted, critiques_received, collaboration_time
      )
      SELECT 
        $1::date as date,
        u.organization_id,
        u.id as user_id,
        COUNT(DISTINCT us.id) as sessions,
        COUNT(al.id) as requests,
        COUNT(DISTINCT rp.id) as papers_submitted,
        COUNT(DISTINCT cl.id) as critiques_received,
        COALESCE(SUM(cs.duration), 0) as collaboration_time
      FROM users u
      LEFT JOIN user_sessions us ON u.id = us.user_id AND DATE(us.created_at) = $1::date
      LEFT JOIN access_logs al ON u.id = al.user_id AND DATE(al.created_at) = $1::date
      LEFT JOIN research_papers rp ON u.id = rp.submitted_by AND DATE(rp.created_at) = $1::date
      LEFT JOIN critique_logs cl ON rp.id = cl.research_paper_id AND DATE(cl.created_at) = $1::date
      LEFT JOIN collaboration_sessions cs ON u.id = cs.user_id AND DATE(cs.created_at) = $1::date
      WHERE u.is_active = true
      GROUP BY u.organization_id, u.id
      HAVING COUNT(DISTINCT us.id) > 0 OR COUNT(al.id) > 0 OR COUNT(DISTINCT rp.id) > 0
      ON CONFLICT (date, organization_id, user_id)
      DO UPDATE SET
        sessions = EXCLUDED.sessions,
        requests = EXCLUDED.requests,
        papers_submitted = EXCLUDED.papers_submitted,
        critiques_received = EXCLUDED.critiques_received,
        collaboration_time = EXCLUDED.collaboration_time
    `;

    await db.raw(query, [date]);
  }

  /**
   * Aggregate API usage data
   */
  async aggregateApiUsage(date) {
    const query = `
      INSERT INTO api_usage_daily (
        date, organization_id, api_key_id, endpoint, method,
        requests, avg_response_time, error_rate, bytes_transferred
      )
      SELECT 
        $1::date as date,
        ak.organization_id,
        ak.id as api_key_id,
        akul.endpoint,
        akul.method,
        COUNT(*) as requests,
        AVG(akul.response_time) as avg_response_time,
        (COUNT(*) FILTER (WHERE akul.status_code >= 400)::float / COUNT(*)) as error_rate,
        SUM(COALESCE(akul.response_size, 0)) as bytes_transferred
      FROM api_key_usage_logs akul
      JOIN api_keys ak ON akul.api_key_id = ak.id
      WHERE DATE(akul.created_at) = $1::date
      GROUP BY ak.organization_id, ak.id, akul.endpoint, akul.method
      ON CONFLICT (date, organization_id, api_key_id, endpoint, method)
      DO UPDATE SET
        requests = EXCLUDED.requests,
        avg_response_time = EXCLUDED.avg_response_time,
        error_rate = EXCLUDED.error_rate,
        bytes_transferred = EXCLUDED.bytes_transferred
    `;

    await db.raw(query, [date]);
  }

  /**
   * Aggregate consensus data
   */
  async aggregateConsensusData(date) {
    const query = `
      INSERT INTO consensus_analytics_daily (
        date, institution, proposal_type,
        proposals_submitted, proposals_accepted, avg_consensus_time,
        participation_rate, byzantine_detections
      )
      SELECT 
        $1::date as date,
        cp.institution,
        cp.proposal_type,
        COUNT(*) as proposals_submitted,
        COUNT(*) FILTER (WHERE cp.status = 'accepted') as proposals_accepted,
        AVG(cp.consensus_duration) as avg_consensus_time,
        AVG(cp.participation_rate) as participation_rate,
        COUNT(*) FILTER (WHERE cp.byzantine_detected = true) as byzantine_detections
      FROM consensus_proposals cp
      WHERE DATE(cp.created_at) = $1::date
      GROUP BY cp.institution, cp.proposal_type
      ON CONFLICT (date, institution, proposal_type)
      DO UPDATE SET
        proposals_submitted = EXCLUDED.proposals_submitted,
        proposals_accepted = EXCLUDED.proposals_accepted,
        avg_consensus_time = EXCLUDED.avg_consensus_time,
        participation_rate = EXCLUDED.participation_rate,
        byzantine_detections = EXCLUDED.byzantine_detections
    `;

    await db.raw(query, [date]);
  }

  /**
   * Aggregate research domain data
   */
  async aggregateResearchData(date) {
    const query = `
      INSERT INTO research_analytics_daily (
        date, organization_id, domain,
        papers_processed, avg_critique_count, quality_improvement, common_issues
      )
      SELECT 
        $1::date as date,
        COALESCE(u.organization_id, 0) as organization_id,
        rp.domain,
        COUNT(DISTINCT rp.id) as papers_processed,
        AVG(critique_counts.critique_count) as avg_critique_count,
        AVG(COALESCE(cqa.quality_score, 0)) as quality_improvement,
        jsonb_agg(DISTINCT vi.issue_type) as common_issues
      FROM research_papers rp
      LEFT JOIN users u ON rp.submitted_by = u.id
      LEFT JOIN (
        SELECT research_paper_id, COUNT(*) as critique_count
        FROM critique_logs
        WHERE DATE(created_at) = $1::date
        GROUP BY research_paper_id
      ) critique_counts ON rp.id = critique_counts.research_paper_id
      LEFT JOIN critique_quality_assessments cqa ON rp.id = cqa.research_paper_id
      LEFT JOIN validation_issues vi ON rp.id = vi.research_paper_id
      WHERE DATE(rp.created_at) = $1::date
      GROUP BY u.organization_id, rp.domain
      ON CONFLICT (date, organization_id, domain)
      DO UPDATE SET
        papers_processed = EXCLUDED.papers_processed,
        avg_critique_count = EXCLUDED.avg_critique_count,
        quality_improvement = EXCLUDED.quality_improvement,
        common_issues = EXCLUDED.common_issues
    `;

    await db.raw(query, [date]);
  }

  /**
   * Store performance metrics
   */
  async storeMetric(metricName, value, labels = {}) {
    try {
      await db('performance_metrics_hourly').insert({
        timestamp: new Date(),
        metric_name: metricName,
        metric_value: value,
        labels: JSON.stringify(labels)
      });
    } catch (error) {
      logger.error('Failed to store metric:', error);
    }
  }

  /**
   * Get analytics dashboard data
   */
  async getDashboardData(organizationId, timeRange = '30d') {
    const days = this.parseTimeRange(timeRange);
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const [
      critiqueStats,
      userStats,
      apiStats,
      researchStats
    ] = await Promise.all([
      this.getCritiqueAnalytics(organizationId, startDate),
      this.getUserAnalytics(organizationId, startDate),
      this.getApiAnalytics(organizationId, startDate),
      this.getResearchAnalytics(organizationId, startDate)
    ]);

    return {
      timeRange,
      organizationId,
      critique: critiqueStats,
      users: userStats,
      api: apiStats,
      research: researchStats,
      generatedAt: new Date()
    };
  }

  /**
   * Get critique analytics
   */
  async getCritiqueAnalytics(organizationId, startDate) {
    const daily = await db('critique_analytics_daily')
      .where('organization_id', organizationId)
      .where('date', '>=', startDate)
      .select('date', 'critic_type', 'total_critiques', 'avg_quality_score', 'success_rate')
      .orderBy('date');

    const summary = await db('critique_analytics_daily')
      .where('organization_id', organizationId)
      .where('date', '>=', startDate)
      .select(
        db.raw('SUM(total_critiques) as total_critiques'),
        db.raw('AVG(avg_quality_score) as avg_quality_score'),
        db.raw('AVG(success_rate) as avg_success_rate')
      )
      .first();

    return { daily, summary };
  }

  /**
   * Get user analytics
   */
  async getUserAnalytics(organizationId, startDate) {
    const daily = await db('user_activity_daily')
      .where('organization_id', organizationId)
      .where('date', '>=', startDate)
      .select(
        'date',
        db.raw('COUNT(DISTINCT user_id) as active_users'),
        db.raw('SUM(sessions) as total_sessions'),
        db.raw('SUM(requests) as total_requests'),
        db.raw('SUM(papers_submitted) as papers_submitted')
      )
      .groupBy('date')
      .orderBy('date');

    return { daily };
  }

  /**
   * Get API analytics
   */
  async getApiAnalytics(organizationId, startDate) {
    const daily = await db('api_usage_daily')
      .where('organization_id', organizationId)
      .where('date', '>=', startDate)
      .select(
        'date',
        db.raw('SUM(requests) as total_requests'),
        db.raw('AVG(avg_response_time) as avg_response_time'),
        db.raw('AVG(error_rate) as avg_error_rate')
      )
      .groupBy('date')
      .orderBy('date');

    return { daily };
  }

  /**
   * Get research analytics
   */
  async getResearchAnalytics(organizationId, startDate) {
    const daily = await db('research_analytics_daily')
      .where('organization_id', organizationId)
      .where('date', '>=', startDate)
      .select('date', 'domain', 'papers_processed', 'avg_critique_count', 'quality_improvement')
      .orderBy('date');

    return { daily };
  }

  /**
   * Clean up old data based on retention policy
   */
  async cleanupOldData() {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - this.config.retentionDays);

    const tables = [
      'critique_analytics_daily',
      'user_activity_daily',
      'api_usage_daily',
      'consensus_analytics_daily',
      'research_analytics_daily',
      'performance_metrics_hourly'
    ];

    for (const table of tables) {
      const deleted = await db(table)
        .where('created_at', '<', cutoffDate)
        .delete();

      if (deleted > 0) {
        logger.info(`Cleaned up ${deleted} old records from ${table}`);
      }
    }
  }

  /**
   * Parse time range string to days
   */
  parseTimeRange(timeRange) {
    const ranges = {
      '1d': 1,
      '7d': 7,
      '30d': 30,
      '90d': 90,
      '365d': 365
    };

    return ranges[timeRange] || 30;
  }

  /**
   * Stop data warehouse processes
   */
  async shutdown() {
    this.isRunning = false;
    
    if (this.aggregationTimer) {
      clearInterval(this.aggregationTimer);
      this.aggregationTimer = null;
    }

    logger.info('Data warehouse shutdown complete');
  }
}

module.exports = DataWarehouse;
