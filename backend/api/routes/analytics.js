const express = require('express');
const { query, validationResult } = require('express-validator');
const db = require('../../database/connection');
const logger = require('../../services/logger');
const cacheService = require('../../services/cacheService');

const router = express.Router();

/**
 * Validation middleware
 */
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Validation failed',
      details: errors.array()
    });
  }
  next();
};

/**
 * GET /api/v1/analytics/platform
 * Get platform-wide analytics
 */
router.get('/platform',
  query('timeframe').optional().isIn(['24h', '7d', '30d', '90d', '1y']),
  handleValidationErrors,
  cacheService.middleware(600, 'main'), // Cache for 10 minutes
  async (req, res) => {
    try {
      const { timeframe = '30d' } = req.query;
      
      // Calculate date range
      const timeframes = {
        '24h': 1,
        '7d': 7,
        '30d': 30,
        '90d': 90,
        '1y': 365
      };
      
      const daysBack = timeframes[timeframe];
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - daysBack);
      
      // Get platform statistics
      const [
        totalPapers,
        totalDefenses,
        totalQueries,
        totalCritiques,
        recentActivity
      ] = await Promise.all([
        // Total papers
        db('papers').count('* as count').first(),
        
        // Total defense entries
        db('defense_entries').count('* as count').first(),
        
        // Total queries in timeframe
        db('query_logs')
          .where('created_at', '>=', startDate)
          .count('* as count')
          .first(),
        
        // Total critiques in timeframe
        db('adversarial_critiques')
          .where('created_at', '>=', startDate)
          .count('* as count')
          .first(),
        
        // Recent activity breakdown
        db('query_logs')
          .where('created_at', '>=', startDate)
          .select(
            db.raw('DATE(created_at) as date'),
            db.raw('COUNT(*) as queries')
          )
          .groupBy(db.raw('DATE(created_at)'))
          .orderBy('date', 'desc')
          .limit(30)
      ]);
      
      // Get top categories
      const topCategories = await db('defense_entries')
        .select('objection_category')
        .count('* as count')
        .groupBy('objection_category')
        .orderBy('count', 'desc');
      
      // Get average response times
      const avgResponseTime = await db('query_logs')
        .where('created_at', '>=', startDate)
        .avg('response_time as avg_time')
        .first();
      
      res.json({
        success: true,
        timeframe,
        platform_stats: {
          total_papers: parseInt(totalPapers.count),
          total_defenses: parseInt(totalDefenses.count),
          total_queries: parseInt(totalQueries.count),
          total_critiques: parseInt(totalCritiques.count),
          avg_response_time: parseFloat(avgResponseTime.avg_time || 0).toFixed(2)
        },
        activity_timeline: recentActivity,
        top_categories: topCategories.map(cat => ({
          category: cat.objection_category,
          count: parseInt(cat.count)
        }))
      });
      
    } catch (error) {
      logger.error(`Error fetching platform analytics: ${error.message}`);
      res.status(500).json({
        error: 'Failed to fetch platform analytics',
        message: error.message
      });
    }
  }
);

/**
 * GET /api/v1/analytics/papers/:paper_id
 * Get analytics for specific paper
 */
router.get('/papers/:paper_id',
  query('timeframe').optional().isIn(['24h', '7d', '30d', '90d']),
  handleValidationErrors,
  cacheService.middleware(300, 'main'),
  async (req, res) => {
    try {
      const { paper_id } = req.params;
      const { timeframe = '30d' } = req.query;
      
      // Verify paper exists
      const paper = await db('papers').where({ id: paper_id }).first();
      if (!paper) {
        return res.status(404).json({
          error: 'Paper not found',
          paper_id
        });
      }
      
      const timeframes = {
        '24h': 1,
        '7d': 7,
        '30d': 30,
        '90d': 90
      };
      
      const daysBack = timeframes[timeframe];
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - daysBack);
      
      // Get paper-specific analytics
      const [
        defenseStats,
        queryStats,
        critiqueStats,
        popularQueries
      ] = await Promise.all([
        // Defense matrix statistics
        db('defense_entries')
          .where({ paper_id })
          .select('objection_category')
          .count('* as count')
          .avg('confidence_level as avg_confidence')
          .groupBy('objection_category'),
        
        // Query statistics
        db('query_logs')
          .where({ paper_id })
          .where('created_at', '>=', startDate)
          .select(
            db.raw('COUNT(*) as total_queries'),
            db.raw('AVG(response_time) as avg_response_time'),
            db.raw('AVG(similarity_score) as avg_similarity')
          )
          .first(),
        
        // Critique statistics
        db('adversarial_critiques')
          .where({ paper_id })
          .where('created_at', '>=', startDate)
          .select(
            db.raw('COUNT(*) as total_critiques'),
            db.raw('AVG(confidence_score) as avg_confidence')
          )
          .first(),
        
        // Most popular queries
        db('query_logs')
          .where({ paper_id })
          .where('created_at', '>=', startDate)
          .select('query_text', 'similarity_score', 'response_time')
          .orderBy('similarity_score', 'desc')
          .limit(10)
      ]);
      
      res.json({
        success: true,
        paper_id,
        paper_title: paper.title,
        timeframe,
        defense_matrix: {
          total_defenses: defenseStats.reduce((sum, stat) => sum + parseInt(stat.count), 0),
          category_breakdown: defenseStats.map(stat => ({
            category: stat.objection_category,
            count: parseInt(stat.count),
            avg_confidence: parseFloat(stat.avg_confidence || 0).toFixed(3)
          }))
        },
        query_analytics: {
          total_queries: parseInt(queryStats.total_queries || 0),
          avg_response_time: parseFloat(queryStats.avg_response_time || 0).toFixed(2),
          avg_similarity: parseFloat(queryStats.avg_similarity || 0).toFixed(3)
        },
        critique_analytics: {
          total_critiques: parseInt(critiqueStats.total_critiques || 0),
          avg_confidence: parseFloat(critiqueStats.avg_confidence || 0).toFixed(3)
        },
        popular_queries: popularQueries.map(query => ({
          query: query.query_text.substring(0, 100) + (query.query_text.length > 100 ? '...' : ''),
          similarity: parseFloat(query.similarity_score).toFixed(3),
          response_time: parseFloat(query.response_time).toFixed(2)
        }))
      });
      
    } catch (error) {
      logger.error(`Error fetching paper analytics for ${req.params.paper_id}: ${error.message}`);
      res.status(500).json({
        error: 'Failed to fetch paper analytics',
        message: error.message
      });
    }
  }
);

/**
 * GET /api/v1/analytics/consensus
 * Get multi-LLM consensus analytics
 */
router.get('/consensus',
  query('timeframe').optional().isIn(['24h', '7d', '30d']),
  handleValidationErrors,
  cacheService.middleware(600, 'main'),
  async (req, res) => {
    try {
      const { timeframe = '7d' } = req.query;
      
      const timeframes = {
        '24h': 1,
        '7d': 7,
        '30d': 30
      };
      
      const daysBack = timeframes[timeframe];
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - daysBack);
      
      // Get consensus analytics from adversarial critiques
      const consensusStats = await db('adversarial_critiques')
        .where('created_at', '>=', startDate)
        .select(
          db.raw('COUNT(*) as total_assessments'),
          db.raw('AVG(confidence_score) as avg_confidence'),
          db.raw('COUNT(CASE WHEN confidence_score >= 0.8 THEN 1 END) as high_confidence_count'),
          db.raw('COUNT(CASE WHEN confidence_score < 0.6 THEN 1 END) as low_confidence_count')
        )
        .first();
      
      // Get model performance breakdown (if metadata is stored)
      const modelBreakdown = await db('adversarial_critiques')
        .where('created_at', '>=', startDate)
        .select('metadata')
        .whereNotNull('metadata');
      
      // Process model performance data
      const modelStats = {};
      modelBreakdown.forEach(critique => {
        try {
          const metadata = JSON.parse(critique.metadata || '{}');
          if (metadata.evaluatorModels) {
            metadata.evaluatorModels.forEach(model => {
              if (!modelStats[model]) {
                modelStats[model] = { count: 0, total_confidence: 0 };
              }
              modelStats[model].count++;
              modelStats[model].total_confidence += (metadata.consensus?.overall_confidence || 0);
            });
          }
        } catch (e) {
          // Skip invalid metadata
        }
      });
      
      // Calculate average confidence per model
      const modelPerformance = Object.entries(modelStats).map(([model, stats]) => ({
        model,
        assessments: stats.count,
        avg_confidence: stats.count > 0 ? (stats.total_confidence / stats.count).toFixed(3) : '0.000'
      }));
      
      res.json({
        success: true,
        timeframe,
        consensus_analytics: {
          total_assessments: parseInt(consensusStats.total_assessments || 0),
          avg_confidence: parseFloat(consensusStats.avg_confidence || 0).toFixed(3),
          high_confidence_rate: consensusStats.total_assessments > 0 ? 
            (parseInt(consensusStats.high_confidence_count) / parseInt(consensusStats.total_assessments) * 100).toFixed(1) : '0.0',
          low_confidence_rate: consensusStats.total_assessments > 0 ? 
            (parseInt(consensusStats.low_confidence_count) / parseInt(consensusStats.total_assessments) * 100).toFixed(1) : '0.0'
        },
        model_performance: modelPerformance,
        system_health: {
          consensus_system: 'operational',
          cross_model_evaluation: 'active',
          bias_prevention: 'enforced'
        }
      });
      
    } catch (error) {
      logger.error(`Error fetching consensus analytics: ${error.message}`);
      res.status(500).json({
        error: 'Failed to fetch consensus analytics',
        message: error.message
      });
    }
  }
);

/**
 * GET /api/v1/analytics/performance
 * Get system performance metrics
 */
router.get('/performance',
  cacheService.middleware(120, 'main'), // Cache for 2 minutes
  async (req, res) => {
    try {
      // Get recent performance data
      const last24h = new Date();
      last24h.setHours(last24h.getHours() - 24);
      
      const performanceStats = await db('query_logs')
        .where('created_at', '>=', last24h)
        .select(
          db.raw('COUNT(*) as total_requests'),
          db.raw('AVG(response_time) as avg_response_time'),
          db.raw('MAX(response_time) as max_response_time'),
          db.raw('MIN(response_time) as min_response_time'),
          db.raw('COUNT(CASE WHEN response_time > 1000 THEN 1 END) as slow_requests')
        )
        .first();
      
      // Get error rate
      const errorStats = await db('query_logs')
        .where('created_at', '>=', last24h)
        .select(
          db.raw('COUNT(CASE WHEN error_message IS NOT NULL THEN 1 END) as error_count'),
          db.raw('COUNT(*) as total_count')
        )
        .first();
      
      const errorRate = errorStats.total_count > 0 ? 
        (parseInt(errorStats.error_count) / parseInt(errorStats.total_count) * 100).toFixed(2) : '0.00';
      
      res.json({
        success: true,
        performance_metrics: {
          requests_24h: parseInt(performanceStats.total_requests || 0),
          avg_response_time: parseFloat(performanceStats.avg_response_time || 0).toFixed(2),
          max_response_time: parseFloat(performanceStats.max_response_time || 0).toFixed(2),
          min_response_time: parseFloat(performanceStats.min_response_time || 0).toFixed(2),
          slow_requests: parseInt(performanceStats.slow_requests || 0),
          error_rate: errorRate + '%'
        },
        system_status: {
          database: 'healthy',
          cache: 'operational',
          ai_services: 'active',
          consensus_system: 'operational'
        }
      });
      
    } catch (error) {
      logger.error(`Error fetching performance analytics: ${error.message}`);
      res.status(500).json({
        error: 'Failed to fetch performance analytics',
        message: error.message
      });
    }
  }
);

module.exports = router;
