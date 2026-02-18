const logger = require('./logger');
const db = require('../database/connection');
const EventEmitter = require('events');

/**
 * Feedback Integration Service
 * Collects, analyzes, and integrates user feedback to improve AI critique quality
 */
class FeedbackIntegration extends EventEmitter {
  constructor(options = {}) {
    super();
    
    this.feedbackTypes = {
      critique_quality: {
        scale: [1, 5],
        dimensions: ['relevance', 'depth', 'accuracy', 'creativity']
      },
      response_helpfulness: {
        scale: [1, 5],
        dimensions: ['clarity', 'completeness', 'actionability']
      },
      overall_satisfaction: {
        scale: [1, 5],
        dimensions: ['effectiveness', 'efficiency', 'usability']
      }
    };
    
    // Learning parameters
    this.minFeedbackForLearning = options.minFeedbackForLearning || 10;
    this.learningDecayFactor = options.learningDecayFactor || 0.95;
    this.adaptationThreshold = options.adaptationThreshold || 3.5;
    
    // Feedback processing queue
    this.processingQueue = [];
    this.processing = false;
    
    // Performance tracking
    this.metrics = {
      feedback_collected: 0,
      improvements_made: 0,
      avg_satisfaction: 0,
      learning_cycles: 0
    };
    
    this.initializeFeedbackSystem();
  }
  
  /**
   * Initialize feedback system
   */
  async initializeFeedbackSystem() {
    try {
      // Load existing feedback patterns
      await this.loadFeedbackPatterns();
      
      // Start periodic learning cycle
      this.startLearningCycle();
      
      logger.info('Feedback integration system initialized');
    } catch (error) {
      logger.error(`Failed to initialize feedback system: ${error.message}`);
    }
  }
  
  /**
   * Submit user feedback
   */
  async submitFeedback(feedbackData) {
    try {
      // Validate feedback data
      this.validateFeedbackData(feedbackData);
      
      // Store feedback
      const feedbackId = await this.storeFeedback(feedbackData);
      
      // Queue for processing
      this.queueFeedbackProcessing(feedbackId, feedbackData);
      
      // Update metrics
      this.updateMetrics(feedbackData);
      
      // Emit feedback received event
      this.emit('feedbackReceived', {
        feedbackId,
        type: feedbackData.type,
        score: feedbackData.score,
        userId: feedbackData.userId
      });
      
      logger.info(`Feedback submitted: ${feedbackId} (${feedbackData.type})`);
      
      return {
        success: true,
        feedbackId,
        message: 'Feedback submitted successfully'
      };
      
    } catch (error) {
      logger.error(`Failed to submit feedback: ${error.message}`);
      throw error;
    }
  }
  
  /**
   * Validate feedback data
   */
  validateFeedbackData(feedbackData) {
    const requiredFields = ['type', 'score', 'userId'];
    
    for (const field of requiredFields) {
      if (!feedbackData[field]) {
        throw new Error(`Missing required field: ${field}`);
      }
    }
    
    if (!this.feedbackTypes[feedbackData.type]) {
      throw new Error(`Invalid feedback type: ${feedbackData.type}`);
    }
    
    const typeConfig = this.feedbackTypes[feedbackData.type];
    const [minScore, maxScore] = typeConfig.scale;
    
    if (feedbackData.score < minScore || feedbackData.score > maxScore) {
      throw new Error(`Score must be between ${minScore} and ${maxScore}`);
    }
    
    // Validate dimensions if provided
    if (feedbackData.dimensions) {
      for (const [dimension, score] of Object.entries(feedbackData.dimensions)) {
        if (!typeConfig.dimensions.includes(dimension)) {
          throw new Error(`Invalid dimension: ${dimension}`);
        }
        if (score < minScore || score > maxScore) {
          throw new Error(`Dimension score for ${dimension} must be between ${minScore} and ${maxScore}`);
        }
      }
    }
  }
  
  /**
   * Store feedback in database
   */
  async storeFeedback(feedbackData) {
    const feedbackId = require('uuid').v4();
    
    await db('user_feedback').insert({
      id: feedbackId,
      user_id: feedbackData.userId,
      feedback_type: feedbackData.type,
      overall_score: feedbackData.score,
      dimension_scores: feedbackData.dimensions ? JSON.stringify(feedbackData.dimensions) : null,
      context_data: feedbackData.context ? JSON.stringify(feedbackData.context) : null,
      comments: feedbackData.comments || null,
      session_id: feedbackData.sessionId || null,
      matrix_id: feedbackData.matrixId || null,
      entry_id: feedbackData.entryId || null,
      created_at: new Date(),
      processed: false
    });
    
    return feedbackId;
  }
  
  /**
   * Queue feedback for processing
   */
  queueFeedbackProcessing(feedbackId, feedbackData) {
    this.processingQueue.push({
      feedbackId,
      data: feedbackData,
      timestamp: Date.now()
    });
    
    // Start processing if not already running
    if (!this.processing) {
      setImmediate(() => this.processFeedbackQueue());
    }
  }
  
  /**
   * Process feedback queue
   */
  async processFeedbackQueue() {
    if (this.processing || this.processingQueue.length === 0) {
      return;
    }
    
    this.processing = true;
    
    try {
      while (this.processingQueue.length > 0) {
        const queueItem = this.processingQueue.shift();
        
        try {
          await this.processSingleFeedback(queueItem);
        } catch (error) {
          logger.error(`Failed to process feedback ${queueItem.feedbackId}: ${error.message}`);
        }
        
        // Small delay to prevent overwhelming the system
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    } finally {
      this.processing = false;
    }
  }
  
  /**
   * Process individual feedback item
   */
  async processSingleFeedback(queueItem) {
    const { feedbackId, data } = queueItem;
    
    // Analyze feedback patterns
    const patterns = await this.analyzeFeedbackPatterns(data);
    
    // Update learning models
    if (patterns.needsLearning) {
      await this.updateLearningModels(patterns);
    }
    
    // Generate improvement suggestions
    const improvements = await this.generateImprovementSuggestions(data, patterns);
    
    // Store analysis results
    await this.storeAnalysisResults(feedbackId, patterns, improvements);
    
    // Mark as processed
    await db('user_feedback')
      .where('id', feedbackId)
      .update({ 
        processed: true,
        processed_at: new Date()
      });
    
    // Emit processing complete event
    this.emit('feedbackProcessed', {
      feedbackId,
      patterns,
      improvements: improvements.length
    });
  }
  
  /**
   * Analyze feedback patterns
   */
  async analyzeFeedbackPatterns(feedbackData) {
    const patterns = {
      needsLearning: false,
      trends: {},
      anomalies: [],
      correlations: {},
      recommendations: []
    };
    
    try {
      // Get recent similar feedback
      const recentFeedback = await db('user_feedback')
        .where('feedback_type', feedbackData.type)
        .where('created_at', '>', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000))
        .select('*');
      
      if (recentFeedback.length < 3) {
        return patterns; // Not enough data for meaningful analysis
      }
      
      // Calculate trends
      const scores = recentFeedback.map(fb => fb.overall_score);
      patterns.trends.average_score = scores.reduce((a, b) => a + b, 0) / scores.length;
      patterns.trends.trend_direction = this.calculateTrend(scores);
      patterns.trends.volatility = this.calculateVolatility(scores);
      
      // Detect anomalies
      if (Math.abs(feedbackData.score - patterns.trends.average_score) > 1.5) {
        patterns.anomalies.push({
          type: 'score_outlier',
          value: feedbackData.score,
          expected: patterns.trends.average_score
        });
      }
      
      // Analyze dimension correlations
      if (feedbackData.dimensions) {
        patterns.correlations = await this.analyzeDimensionCorrelations(feedbackData, recentFeedback);
      }
      
      // Determine if learning is needed
      patterns.needsLearning = (
        patterns.trends.average_score < this.adaptationThreshold ||
        patterns.anomalies.length > 0 ||
        Object.keys(patterns.correlations).length > 0
      );
      
      // Generate recommendations
      patterns.recommendations = this.generateRecommendations(patterns);
      
    } catch (error) {
      logger.error(`Failed to analyze feedback patterns: ${error.message}`);
    }
    
    return patterns;
  }
  
  /**
   * Update learning models based on feedback
   */
  async updateLearningModels(patterns) {
    try {
      // Get current model parameters
      const currentModels = await this.getCurrentLearningModels();
      
      // Apply learning updates
      const updatedModels = this.applyLearningUpdates(currentModels, patterns);
      
      // Store updated models
      await this.storeLearningModels(updatedModels);
      
      this.metrics.improvements_made++;
      
      logger.info('Learning models updated based on feedback patterns');
      
      this.emit('modelsUpdated', {
        patterns,
        models: updatedModels.length
      });
      
    } catch (error) {
      logger.error(`Failed to update learning models: ${error.message}`);
    }
  }
  
  /**
   * Generate improvement suggestions
   */
  async generateImprovementSuggestions(feedbackData, patterns) {
    const suggestions = [];
    
    try {
      // Low score suggestions
      if (feedbackData.score < this.adaptationThreshold) {
        suggestions.push({
          type: 'quality_improvement',
          priority: 'high',
          suggestion: 'Consider adjusting AI model parameters for better response quality',
          specific_area: feedbackData.type,
          evidence: `Score ${feedbackData.score} below threshold ${this.adaptationThreshold}`
        });
      }
      
      // Dimension-specific suggestions
      if (feedbackData.dimensions) {
        for (const [dimension, score] of Object.entries(feedbackData.dimensions)) {
          if (score < this.adaptationThreshold) {
            suggestions.push({
              type: 'dimension_improvement',
              priority: 'medium',
              suggestion: `Improve ${dimension} in AI responses`,
              specific_area: dimension,
              evidence: `Dimension score ${score} below threshold`
            });
          }
        }
      }
      
      // Pattern-based suggestions
      if (patterns.trends.trend_direction === 'declining') {
        suggestions.push({
          type: 'trend_reversal',
          priority: 'high',
          suggestion: 'Investigate declining satisfaction trend',
          specific_area: 'overall_quality',
          evidence: 'Declining trend in recent feedback'
        });
      }
      
      // Volatility suggestions
      if (patterns.trends.volatility > 1.0) {
        suggestions.push({
          type: 'consistency_improvement',
          priority: 'medium',
          suggestion: 'Improve consistency in AI response quality',
          specific_area: 'stability',
          evidence: `High volatility: ${patterns.trends.volatility}`
        });
      }
      
    } catch (error) {
      logger.error(`Failed to generate improvement suggestions: ${error.message}`);
    }
    
    return suggestions;
  }
  
  /**
   * Store analysis results
   */
  async storeAnalysisResults(feedbackId, patterns, improvements) {
    try {
      await db('feedback_analysis').insert({
        id: require('uuid').v4(),
        feedback_id: feedbackId,
        pattern_analysis: JSON.stringify(patterns),
        improvement_suggestions: JSON.stringify(improvements),
        needs_learning: patterns.needsLearning,
        created_at: new Date()
      });
    } catch (error) {
      logger.error(`Failed to store analysis results: ${error.message}`);
    }
  }
  
  /**
   * Calculate trend direction
   */
  calculateTrend(scores) {
    if (scores.length < 2) return 'insufficient_data';
    
    const recent = scores.slice(-5); // Last 5 scores
    const older = scores.slice(-10, -5); // Previous 5 scores
    
    if (older.length === 0) return 'insufficient_data';
    
    const recentAvg = recent.reduce((a, b) => a + b, 0) / recent.length;
    const olderAvg = older.reduce((a, b) => a + b, 0) / older.length;
    
    const difference = recentAvg - olderAvg;
    
    if (Math.abs(difference) < 0.2) return 'stable';
    return difference > 0 ? 'improving' : 'declining';
  }
  
  /**
   * Calculate volatility (standard deviation)
   */
  calculateVolatility(scores) {
    if (scores.length < 2) return 0;
    
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    const variance = scores.reduce((sum, score) => sum + Math.pow(score - mean, 2), 0) / scores.length;
    
    return Math.sqrt(variance);
  }
  
  /**
   * Analyze dimension correlations
   */
  async analyzeDimensionCorrelations(feedbackData, recentFeedback) {
    const correlations = {};
    
    try {
      const dimensions = Object.keys(feedbackData.dimensions);
      
      for (const dimension of dimensions) {
        const dimensionScores = recentFeedback
          .map(fb => fb.dimension_scores ? JSON.parse(fb.dimension_scores)[dimension] : null)
          .filter(score => score !== null);
        
        if (dimensionScores.length > 3) {
          const overallScores = recentFeedback
            .filter(fb => fb.dimension_scores && JSON.parse(fb.dimension_scores)[dimension])
            .map(fb => fb.overall_score);
          
          const correlation = this.calculateCorrelation(dimensionScores, overallScores);
          
          if (Math.abs(correlation) > 0.5) {
            correlations[dimension] = {
              correlation,
              strength: Math.abs(correlation) > 0.7 ? 'strong' : 'moderate'
            };
          }
        }
      }
    } catch (error) {
      logger.warn(`Failed to analyze dimension correlations: ${error.message}`);
    }
    
    return correlations;
  }
  
  /**
   * Calculate Pearson correlation coefficient
   */
  calculateCorrelation(x, y) {
    if (x.length !== y.length || x.length === 0) return 0;
    
    const n = x.length;
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
    const sumX2 = x.reduce((sum, xi) => sum + xi * xi, 0);
    const sumY2 = y.reduce((sum, yi) => sum + yi * yi, 0);
    
    const numerator = n * sumXY - sumX * sumY;
    const denominator = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
    
    return denominator === 0 ? 0 : numerator / denominator;
  }
  
  /**
   * Generate recommendations based on patterns
   */
  generateRecommendations(patterns) {
    const recommendations = [];
    
    if (patterns.trends.average_score < 3.0) {
      recommendations.push('Consider reviewing AI model parameters');
    }
    
    if (patterns.trends.volatility > 1.2) {
      recommendations.push('Improve response consistency');
    }
    
    if (patterns.trends.trend_direction === 'declining') {
      recommendations.push('Investigate recent changes affecting satisfaction');
    }
    
    return recommendations;
  }
  
  /**
   * Get current learning models
   */
  async getCurrentLearningModels() {
    try {
      const models = await db('learning_models')
        .select('*')
        .orderBy('updated_at', 'desc');
      
      return models;
    } catch (error) {
      logger.warn('No existing learning models found, starting fresh');
      return [];
    }
  }
  
  /**
   * Apply learning updates
   */
  applyLearningUpdates(currentModels, patterns) {
    // This is a simplified learning update mechanism
    // In production, this would involve more sophisticated ML model updates
    
    const updatedModels = currentModels.map(model => ({
      ...model,
      parameters: this.adjustModelParameters(JSON.parse(model.parameters), patterns),
      updated_at: new Date()
    }));
    
    return updatedModels;
  }
  
  /**
   * Adjust model parameters based on feedback
   */
  adjustModelParameters(parameters, patterns) {
    const adjusted = { ...parameters };
    
    // Simple parameter adjustments based on patterns
    if (patterns.trends.average_score < this.adaptationThreshold) {
      // Increase model creativity/depth if scores are low
      adjusted.temperature = Math.min((adjusted.temperature || 0.7) + 0.1, 1.0);
      adjusted.max_tokens = Math.min((adjusted.max_tokens || 2000) + 200, 4000);
    }
    
    if (patterns.trends.volatility > 1.0) {
      // Reduce volatility by making model more conservative
      adjusted.temperature = Math.max((adjusted.temperature || 0.7) - 0.05, 0.3);
    }
    
    return adjusted;
  }
  
  /**
   * Store updated learning models
   */
  async storeLearningModels(models) {
    try {
      for (const model of models) {
        await db('learning_models')
          .insert({
            id: model.id || require('uuid').v4(),
            model_type: model.model_type || 'feedback_adaptive',
            parameters: JSON.stringify(model.parameters),
            version: (model.version || 0) + 1,
            created_at: model.created_at || new Date(),
            updated_at: new Date()
          })
          .onConflict('id')
          .merge(['parameters', 'version', 'updated_at']);
      }
    } catch (error) {
      logger.error(`Failed to store learning models: ${error.message}`);
    }
  }
  
  /**
   * Load existing feedback patterns
   */
  async loadFeedbackPatterns() {
    try {
      // Load recent feedback summary
      const summary = await this.getFeedbackSummary(30); // Last 30 days
      
      this.metrics.avg_satisfaction = summary.average_score || 0;
      this.metrics.feedback_collected = summary.total_feedback || 0;
      
      logger.info(`Loaded feedback patterns: ${this.metrics.feedback_collected} feedback items, avg satisfaction ${this.metrics.avg_satisfaction}`);
      
    } catch (error) {
      logger.warn('No existing feedback patterns found');
    }
  }
  
  /**
   * Start periodic learning cycle
   */
  startLearningCycle() {
    // Run learning cycle every hour
    setInterval(async () => {
      try {
        await this.runLearningCycle();
        this.metrics.learning_cycles++;
      } catch (error) {
        logger.error(`Learning cycle failed: ${error.message}`);
      }
    }, 60 * 60 * 1000); // 1 hour
  }
  
  /**
   * Run learning cycle
   */
  async runLearningCycle() {
    logger.info('Starting learning cycle');
    
    // Get unprocessed feedback
    const unprocessed = await db('user_feedback')
      .where('processed', false)
      .select('*');
    
    if (unprocessed.length === 0) {
      return;
    }
    
    // Process in batches
    const batchSize = 10;
    for (let i = 0; i < unprocessed.length; i += batchSize) {
      const batch = unprocessed.slice(i, i + batchSize);
      
      for (const feedback of batch) {
        this.queueFeedbackProcessing(feedback.id, {
          type: feedback.feedback_type,
          score: feedback.overall_score,
          userId: feedback.user_id,
          dimensions: feedback.dimension_scores ? JSON.parse(feedback.dimension_scores) : null,
          context: feedback.context_data ? JSON.parse(feedback.context_data) : null,
          comments: feedback.comments,
          sessionId: feedback.session_id,
          matrixId: feedback.matrix_id,
          entryId: feedback.entry_id
        });
      }
    }
    
    // Process the queue
    await this.processFeedbackQueue();
    
    logger.info(`Learning cycle completed: processed ${unprocessed.length} feedback items`);
  }
  
  /**
   * Get feedback summary
   */
  async getFeedbackSummary(days = 30) {
    const cutoffDate = new Date(Date.now() - (days * 24 * 60 * 60 * 1000));
    
    const summary = await db('user_feedback')
      .where('created_at', '>', cutoffDate)
      .select([
        db.raw('COUNT(*) as total_feedback'),
        db.raw('AVG(overall_score) as average_score'),
        db.raw('MIN(overall_score) as min_score'),
        db.raw('MAX(overall_score) as max_score')
      ])
      .first();
    
    const byType = await db('user_feedback')
      .where('created_at', '>', cutoffDate)
      .select('feedback_type')
      .avg('overall_score as avg_score')
      .count('* as count')
      .groupBy('feedback_type');
    
    return {
      ...summary,
      by_type: byType.reduce((acc, type) => {
        acc[type.feedback_type] = {
          count: parseInt(type.count),
          average_score: parseFloat(type.avg_score)
        };
        return acc;
      }, {})
    };
  }
  
  /**
   * Update metrics
   */
  updateMetrics(feedbackData) {
    this.metrics.feedback_collected++;
    
    // Update rolling average
    const newAvg = (this.metrics.avg_satisfaction * (this.metrics.feedback_collected - 1) + feedbackData.score) / this.metrics.feedback_collected;
    this.metrics.avg_satisfaction = Math.round(newAvg * 100) / 100;
  }
  
  /**
   * Get feedback metrics
   */
  getMetrics() {
    return {
      ...this.metrics,
      queue_size: this.processingQueue.length,
      processing: this.processing
    };
  }
}

module.exports = FeedbackIntegration;
