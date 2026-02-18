const express = require('express');
const { body, query, validationResult } = require('express-validator');
const rateLimit = require('express-rate-limit');
const vectorDatabase = require('../../services/vectorDatabase');
const intelligentQueryProcessor = require('../../services/intelligentQueryProcessor');
const db = require('../../database/connection');
const logger = require('../../services/logger');

const router = express.Router();

// Enhanced rate limiting with different tiers
const standardRateLimit = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 30, // 30 queries per minute
  message: {
    error: 'Rate limit exceeded',
    message: 'Too many queries from this IP, please try again later.',
    retryAfter: 60
  }
});

const intelligentRateLimit = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 10, // 10 AI-enhanced queries per minute (more expensive)
  message: {
    error: 'AI query rate limit exceeded',
    message: 'Too many AI-enhanced queries from this IP, please try again later.',
    retryAfter: 60
  }
});

// Enhanced validation middleware
const validateEnhancedQuery = [
  body('query')
    .isString()
    .isLength({ min: 3, max: 1000 })
    .withMessage('Query must be between 3 and 1000 characters')
    .trim(),
  body('options.limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  body('options.threshold')
    .optional()
    .isFloat({ min: 0, max: 1 })
    .withMessage('Threshold must be between 0 and 1'),
  body('options.category')
    .optional()
    .isIn(['philosophical', 'methodological', 'empirical', 'logical', 'conceptual'])
    .withMessage('Invalid category'),
  body('options.includeChunks')
    .optional()
    .isBoolean()
    .withMessage('includeChunks must be boolean'),
  body('options.includeCitations')
    .optional()
    .isBoolean()
    .withMessage('includeCitations must be boolean'),
  body('options.useAI')
    .optional()
    .isBoolean()
    .withMessage('useAI must be boolean'),
  body('options.explainResults')
    .optional()
    .isBoolean()
    .withMessage('explainResults must be boolean')
];

/**
 * POST /api/v1/query
 * Enhanced semantic search with AI query processing
 */
router.post('/', intelligentRateLimit, validateEnhancedQuery, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const { query: queryText, options = {} } = req.body;
    const startTime = Date.now();

    // Set default options
    const searchOptions = {
      limit: options.limit || 10,
      threshold: options.threshold || 0.7,
      category: options.category || null,
      paper_id: options.paper_id || null,
      includeChunks: options.includeChunks !== false,
      includeCitations: options.includeCitations || false,
      useAI: options.useAI !== false,
      explainResults: options.explainResults || false,
      rerank: options.rerank !== false,
      diversityThreshold: options.diversityThreshold || 0.9
    };

    logger.info(`Processing enhanced query: "${queryText}" with AI: ${searchOptions.useAI}`);

    let processedQuery = queryText;
    let queryAnalysis = null;
    let searchStrategy = null;

    // AI-enhanced query processing
    if (searchOptions.useAI) {
      try {
        const queryProcessing = await intelligentQueryProcessor.processQuery(queryText);
        processedQuery = queryProcessing.processed_query;
        queryAnalysis = queryProcessing.query_analysis;
        searchStrategy = queryProcessing.search_strategy;
        
        // Update search options based on AI analysis
        Object.assign(searchOptions, searchStrategy.parameters);
      } catch (aiError) {
        logger.warn('AI query processing failed, using standard search:', aiError);
      }
    }

    // Perform enhanced hybrid search
    const vectorResults = await vectorDatabase.hybridSearch(processedQuery, searchOptions);

    // Enrich results with database metadata
    const enrichedResults = await Promise.all(
      vectorResults.map(async (result) => {
        try {
          const paperInfo = await db('papers')
            .select('id', 'title', 'doi', 'authors', 'publication_date', 'journal')
            .where('id', result.metadata.paper_id || result.enhanced_metadata?.paper_id)
            .first();

          return {
            relevance_score: result.similarity_score,
            entry_id: result.id,
            objection_summary: result.metadata.objection_text?.substring(0, 300) + '...',
            response_summary: result.metadata.response_text?.substring(0, 300) + '...',
            full_response: result.metadata.response_text,
            objection_category: result.metadata.objection_category,
            confidence_level: result.metadata.confidence_level,
            supporting_evidence: result.metadata.supporting_evidence || [],
            paper_info: paperInfo || null,
            collection_type: result.collection_type,
            enhanced_metadata: result.enhanced_metadata,
            created_at: result.metadata.created_at
          };
        } catch (error) {
          logger.warn(`Failed to enrich result ${result.id}:`, error);
          return {
            relevance_score: result.similarity_score,
            entry_id: result.id,
            objection_summary: result.metadata.objection_text?.substring(0, 300) + '...',
            response_summary: result.metadata.response_text?.substring(0, 300) + '...',
            full_response: result.metadata.response_text,
            objection_category: result.metadata.objection_category,
            confidence_level: result.metadata.confidence_level,
            collection_type: result.collection_type,
            paper_info: null
          };
        }
      })
    );

    const responseTime = Date.now() - startTime;

    // Generate AI explanation if requested
    let resultExplanation = null;
    if (searchOptions.explainResults && searchOptions.useAI) {
      try {
        resultExplanation = await intelligentQueryProcessor.explainResults(queryText, enrichedResults);
      } catch (explainError) {
        logger.warn('Result explanation failed:', explainError);
      }
    }

    // Generate intelligent query suggestions
    let querySuggestions = [];
    if (searchOptions.useAI) {
      try {
        querySuggestions = await intelligentQueryProcessor.generateQuerySuggestions(queryText, enrichedResults);
      } catch (suggestionError) {
        logger.warn('Query suggestion generation failed:', suggestionError);
        querySuggestions = generateFallbackSuggestions(enrichedResults, queryText);
      }
    } else {
      querySuggestions = generateFallbackSuggestions(enrichedResults, queryText);
    }

    // Log enhanced query for analytics
    try {
      await db('query_logs').insert({
        query_text: queryText,
        processed_query: processedQuery,
        results_count: enrichedResults.length,
        response_time_ms: responseTime,
        avg_relevance_score: enrichedResults.length > 0 
          ? enrichedResults.reduce((sum, r) => sum + r.relevance_score, 0) / enrichedResults.length 
          : 0,
        used_ai_processing: searchOptions.useAI,
        query_analysis: queryAnalysis,
        search_strategy: searchStrategy,
        paper_id: searchOptions.paper_id || null,
        ip_address: req.ip,
        user_agent: req.get('User-Agent'),
        filters_applied: searchOptions
      });
    } catch (logError) {
      logger.warn('Failed to log enhanced query:', logError);
    }

    const response = {
      query: queryText,
      processed_query: processedQuery,
      results: enrichedResults,
      total_results: enrichedResults.length,
      response_time_ms: responseTime,
      query_analysis: queryAnalysis,
      search_strategy: searchStrategy,
      result_explanation: resultExplanation,
      query_suggestions: querySuggestions,
      search_options: searchOptions,
      ai_enhanced: searchOptions.useAI
    };

    logger.info(`Enhanced query completed: ${enrichedResults.length} results in ${responseTime}ms (AI: ${searchOptions.useAI})`);
    res.json(response);

  } catch (error) {
    logger.error('Enhanced query processing failed:', error);
    res.status(500).json({
      error: 'Enhanced query processing failed',
      message: 'An error occurred while processing your enhanced query. Please try again.',
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * GET /api/v1/query/suggestions
 * Get query suggestions based on popular searches
 */
router.get('/suggestions', async (req, res) => {
  try {
    const { category, limit = 10 } = req.query;

    let query = db('query_logs')
      .select('query_text')
      .count('* as frequency')
      .where('created_at', '>', db.raw("NOW() - INTERVAL '30 days'"))
      .groupBy('query_text')
      .orderBy('frequency', 'desc')
      .limit(parseInt(limit));

    if (category) {
      query = query.whereRaw("filters_applied->>'category' = ?", [category]);
    }

    const suggestions = await query;

    res.json({
      suggestions: suggestions.map(s => ({
        query: s.query_text,
        frequency: parseInt(s.frequency)
      })),
      category: category || 'all'
    });

  } catch (error) {
    logger.error('Failed to get query suggestions:', error);
    res.status(500).json({
      error: 'Failed to get suggestions',
      message: 'Unable to retrieve query suggestions at this time.'
    });
  }
});

/**
 * GET /api/v1/query/analytics
 * Get query analytics (public aggregate data)
 */
router.get('/analytics', async (req, res) => {
  try {
    const { timeframe = '7d' } = req.query;
    
    let interval;
    switch (timeframe) {
      case '24h': interval = '24 hours'; break;
      case '7d': interval = '7 days'; break;
      case '30d': interval = '30 days'; break;
      default: interval = '7 days';
    }

    const analytics = await db('query_logs')
      .select(
        db.raw('COUNT(*) as total_queries'),
        db.raw('AVG(response_time_ms) as avg_response_time'),
        db.raw('AVG(results_count) as avg_results_count'),
        db.raw('AVG(avg_relevance_score) as avg_relevance_score')
      )
      .where('created_at', '>', db.raw(`NOW() - INTERVAL '${interval}'`))
      .first();

    const topCategories = await db('query_logs')
      .select(db.raw("filters_applied->>'category' as category"))
      .count('* as count')
      .where('created_at', '>', db.raw(`NOW() - INTERVAL '${interval}'`))
      .whereNotNull(db.raw("filters_applied->>'category'"))
      .groupBy(db.raw("filters_applied->>'category'"))
      .orderBy('count', 'desc')
      .limit(5);

    res.json({
      timeframe,
      total_queries: parseInt(analytics.total_queries) || 0,
      avg_response_time_ms: Math.round(analytics.avg_response_time) || 0,
      avg_results_count: Math.round(analytics.avg_results_count * 10) / 10 || 0,
      avg_relevance_score: Math.round(analytics.avg_relevance_score * 100) / 100 || 0,
      top_categories: topCategories.map(c => ({
        category: c.category,
        count: parseInt(c.count)
      }))
    });

  } catch (error) {
    logger.error('Failed to get query analytics:', error);
    res.status(500).json({
      error: 'Analytics unavailable',
      message: 'Unable to retrieve analytics at this time.'
    });
  }
});

// Helper function for fallback suggestions
function generateFallbackSuggestions(results, originalQuery) {
  const suggestions = new Set();
  
  // Extract keywords from high-relevance results
  results
    .filter(r => r.relevance_score > 0.8)
    .slice(0, 3)
    .forEach(result => {
      if (result.objection_category) {
        suggestions.add(`${result.objection_category} objections`);
      }
      
      // Extract key terms
      const words = (result.objection_summary || '')
        .toLowerCase()
        .split(/\W+/)
        .filter(word => word.length > 4 && !commonWords.includes(word));
      
      words.slice(0, 2).forEach(word => suggestions.add(word));
    });

  // Add category-based suggestions
  const categories = ['philosophical', 'methodological', 'empirical', 'logical'];
  categories.forEach(cat => {
    if (!originalQuery.toLowerCase().includes(cat)) {
      suggestions.add(`${originalQuery} ${cat} perspective`);
    }
  });

  return Array.from(suggestions).slice(0, 6);
}

// Common words to filter out
const commonWords = [
  'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with',
  'by', 'from', 'up', 'about', 'into', 'through', 'during', 'before',
  'after', 'above', 'below', 'between', 'among', 'this', 'that', 'these',
  'those', 'what', 'which', 'who', 'when', 'where', 'why', 'how', 'consciousness',
  'objection', 'response', 'argument', 'theory', 'problem'
];

module.exports = router;