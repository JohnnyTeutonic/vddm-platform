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
 * POST /api/v2/query/enhanced
 * Enhanced semantic search with AI query processing
 */
router.post('/enhanced', intelligentRateLimit, validateEnhancedQuery, async (req, res) => {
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
 * POST /api/v2/query/standard
 * Standard semantic search (faster, no AI processing)
 */
router.post('/standard', standardRateLimit, validateEnhancedQuery, async (req, res) => {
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

    const searchOptions = {
      limit: options.limit || 10,
      threshold: options.threshold || 0.7,
      category: options.category || null,
      paper_id: options.paper_id || null,
      includeChunks: options.includeChunks !== false,
      includeCitations: options.includeCitations || false,
      rerank: false, // Disable reranking for standard search
      diversityThreshold: options.diversityThreshold || 0.9
    };

    logger.info(`Processing standard query: "${queryText}"`);

    // Perform standard hybrid search
    const vectorResults = await vectorDatabase.hybridSearch(queryText, searchOptions);

    // Basic result enrichment (no AI processing)
    const enrichedResults = await Promise.all(
      vectorResults.map(async (result) => {
        try {
          const paperInfo = await db('papers')
            .select('id', 'title', 'doi', 'authors')
            .where('id', result.metadata.paper_id || result.enhanced_metadata?.paper_id)
            .first();

          return {
            relevance_score: result.similarity_score,
            entry_id: result.id,
            objection_summary: result.metadata.objection_text?.substring(0, 200) + '...',
            response_summary: result.metadata.response_text?.substring(0, 200) + '...',
            full_response: result.metadata.response_text,
            objection_category: result.metadata.objection_category,
            confidence_level: result.metadata.confidence_level,
            paper_info: paperInfo || null,
            collection_type: result.collection_type,
            created_at: result.metadata.created_at
          };
        } catch (error) {
          logger.warn(`Failed to enrich result ${result.id}:`, error);
          return {
            relevance_score: result.similarity_score,
            entry_id: result.id,
            objection_summary: result.metadata.objection_text?.substring(0, 200) + '...',
            response_summary: result.metadata.response_text?.substring(0, 200) + '...',
            full_response: result.metadata.response_text,
            objection_category: result.metadata.objection_category,
            paper_info: null
          };
        }
      })
    );

    const responseTime = Date.now() - startTime;

    // Generate basic suggestions
    const querySuggestions = generateFallbackSuggestions(enrichedResults, queryText);

    const response = {
      query: queryText,
      results: enrichedResults,
      total_results: enrichedResults.length,
      response_time_ms: responseTime,
      query_suggestions: querySuggestions,
      search_options: searchOptions,
      ai_enhanced: false
    };

    logger.info(`Standard query completed: ${enrichedResults.length} results in ${responseTime}ms`);
    res.json(response);

  } catch (error) {
    logger.error('Standard query processing failed:', error);
    res.status(500).json({
      error: 'Query processing failed',
      message: 'An error occurred while processing your query. Please try again.',
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * GET /api/v2/query/stats
 * Get enhanced statistics about the vector database
 */
router.get('/stats', async (req, res) => {
  try {
    const stats = await vectorDatabase.getCollectionStats();
    res.json(stats);
  } catch (error) {
    logger.error('Failed to get enhanced stats:', error);
    res.status(500).json({
      error: 'Stats unavailable',
      message: 'Unable to retrieve database statistics at this time.'
    });
  }
});

/**
 * POST /api/v2/query/batch
 * Process multiple queries in batch for efficiency
 */
router.post('/batch', intelligentRateLimit, async (req, res) => {
  try {
    const { queries, options = {} } = req.body;
    
    if (!Array.isArray(queries) || queries.length === 0 || queries.length > 10) {
      return res.status(400).json({
        error: 'Invalid batch request',
        message: 'Queries must be an array with 1-10 items'
      });
    }

    const startTime = Date.now();
    const results = [];

    // Process queries in parallel with concurrency limit
    const concurrencyLimit = 3;
    for (let i = 0; i < queries.length; i += concurrencyLimit) {
      const batch = queries.slice(i, i + concurrencyLimit);
              const batchPromises = batch.map(async (query, index) => {
        try {
          const searchOptions = { ...options, limit: options.limit || 5 };
          const vectorResults = await vectorDatabase.hybridSearch(query, searchOptions);
          
          return {
            query,
            results: vectorResults.slice(0, 3), // Limit results for batch processing
            success: true,
            index: i + index
          };
        } catch (error) {
          logger.warn(`Batch query failed for "${query}":`, error);
          return {
            query,
            results: [],
            success: false,
            error: error.message,
            index: i + index
          };
        }
      });

      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);
    }

    // Sort results by original index
    results.sort((a, b) => a.index - b.index);

    const responseTime = Date.now() - startTime;

    res.json({
      batch_results: results,
      total_queries: queries.length,
      successful_queries: results.filter(r => r.success).length,
      response_time_ms: responseTime
    });

  } catch (error) {
    logger.error('Batch query processing failed:', error);
    res.status(500).json({
      error: 'Batch processing failed',
      message: 'An error occurred while processing batch queries.'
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
