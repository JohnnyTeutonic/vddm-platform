const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const ResearchValidator = require('../../services/researchValidator');
const logger = require('../../services/logger');
const db = require('../../database/connection');

const router = express.Router();
const validator = new ResearchValidator();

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
 * POST /api/v1/validation/validate/:paperId
 * Run comprehensive validation on a paper
 */
router.post('/validate/:paperId',
  [
    param('paperId').isUUID().withMessage('Invalid paper ID format'),
    body('saveResults').optional().isBoolean().withMessage('saveResults must be boolean'),
    body('categories').optional().isArray().withMessage('categories must be an array'),
    body('categories.*').optional().isIn(['statistical', 'methodological', 'logical', 'citation', 'integrity'])
      .withMessage('Invalid validation category')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { paperId } = req.params;
      const { saveResults = true, categories = [] } = req.body;
      
      // Fetch paper from database
      const paper = await db('papers')
        .where({ id: paperId })
        .first();
        
      if (!paper) {
        return res.status(404).json({
          error: 'Paper not found',
          paperId
        });
      }
      
      logger.info(`Starting validation for paper ${paperId}`);
      
      // Run validation
      const validationResults = await validator.validatePaper(paper);
      
      // Filter results by requested categories if specified
      if (categories.length > 0) {
        const filteredCategories = {};
        categories.forEach(category => {
          if (validationResults.validationCategories[category]) {
            filteredCategories[category] = validationResults.validationCategories[category];
          }
        });
        validationResults.validationCategories = filteredCategories;
        
        // Recalculate scores for filtered results
        validator.calculateOverallScore(validationResults);
        validator.compileIssues(validationResults);
      }
      
      res.json({
        success: true,
        validation: validationResults,
        metadata: {
          paperId,
          categoriesRequested: categories.length > 0 ? categories : 'all',
          saved: saveResults,
          processingTime: validationResults.metadata.processingTime
        }
      });
      
    } catch (error) {
      logger.error(`Validation failed for paper ${req.params.paperId}: ${error.message}`);
      res.status(500).json({
        error: 'Validation failed',
        message: error.message,
        paperId: req.params.paperId
      });
    }
  }
);

/**
 * GET /api/v1/validation/history/:paperId
 * Get validation history for a paper
 */
router.get('/history/:paperId',
  [
    param('paperId').isUUID().withMessage('Invalid paper ID format'),
    query('limit').optional().isInt({ min: 1, max: 50 }).withMessage('Limit must be between 1 and 50')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { paperId } = req.params;
      const limit = parseInt(req.query.limit) || 10;
      
      const history = await validator.getValidationHistory(paperId, limit);
      
      res.json({
        success: true,
        paperId,
        history,
        metadata: {
          totalResults: history.length,
          limit
        }
      });
      
    } catch (error) {
      logger.error(`Error fetching validation history: ${error.message}`);
      res.status(500).json({
        error: 'Failed to fetch validation history',
        message: error.message
      });
    }
  }
);

/**
 * GET /api/v1/validation/summary/:paperId
 * Get latest validation summary for a paper
 */
router.get('/summary/:paperId',
  [
    param('paperId').isUUID().withMessage('Invalid paper ID format')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { paperId } = req.params;
      
      const latestValidation = await db('validation_results')
        .where({ paper_id: paperId })
        .orderBy('created_at', 'desc')
        .first();
        
      if (!latestValidation) {
        return res.status(404).json({
          error: 'No validation results found',
          paperId,
          message: 'Run validation first to get summary'
        });
      }
      
      const validationData = JSON.parse(latestValidation.validation_data);
      
      const summary = {
        paperId,
        overallScore: latestValidation.overall_score,
        lastValidated: latestValidation.created_at,
        criticalIssuesCount: validationData.criticalIssues.length,
        warningsCount: validationData.warnings.length,
        suggestionsCount: validationData.suggestions.length,
        categoryScores: Object.entries(validationData.validationCategories).reduce((acc, [category, data]) => {
          acc[category] = data.score;
          return acc;
        }, {}),
        topIssues: [
          ...validationData.criticalIssues.slice(0, 3),
          ...validationData.warnings.slice(0, 2)
        ]
      };
      
      res.json({
        success: true,
        summary
      });
      
    } catch (error) {
      logger.error(`Error fetching validation summary: ${error.message}`);
      res.status(500).json({
        error: 'Failed to fetch validation summary',
        message: error.message
      });
    }
  }
);

/**
 * POST /api/v1/validation/batch
 * Run validation on multiple papers
 */
router.post('/batch',
  [
    body('paperIds').isArray().withMessage('paperIds must be an array'),
    body('paperIds.*').isUUID().withMessage('All paper IDs must be valid UUIDs'),
    body('categories').optional().isArray().withMessage('categories must be an array'),
    body('maxConcurrent').optional().isInt({ min: 1, max: 3 }).withMessage('maxConcurrent must be between 1 and 3')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { paperIds, categories = [], maxConcurrent = 2 } = req.body;
      
      if (paperIds.length > 20) {
        return res.status(400).json({
          error: 'Batch size too large',
          message: 'Maximum 20 papers per batch request',
          requested: paperIds.length
        });
      }
      
      logger.info(`Starting batch validation for ${paperIds.length} papers`);
      
      const results = [];
      const errors = [];
      
      // Process papers in chunks to avoid overwhelming the system
      for (let i = 0; i < paperIds.length; i += maxConcurrent) {
        const chunk = paperIds.slice(i, i + maxConcurrent);
        
        const chunkPromises = chunk.map(async (paperId) => {
          try {
            const paper = await db('papers').where({ id: paperId }).first();
            if (!paper) {
              throw new Error(`Paper ${paperId} not found`);
            }
            
            const validationResults = await validator.validatePaper(paper);
            
            // Filter by categories if specified
            if (categories.length > 0) {
              const filteredCategories = {};
              categories.forEach(category => {
                if (validationResults.validationCategories[category]) {
                  filteredCategories[category] = validationResults.validationCategories[category];
                }
              });
              validationResults.validationCategories = filteredCategories;
              validator.calculateOverallScore(validationResults);
              validator.compileIssues(validationResults);
            }
            
            return { paperId, validation: validationResults, success: true };
            
          } catch (error) {
            logger.error(`Batch validation error for paper ${paperId}: ${error.message}`);
            return { paperId, error: error.message, success: false };
          }
        });
        
        const chunkResults = await Promise.all(chunkPromises);
        
        chunkResults.forEach(result => {
          if (result.success) {
            results.push(result);
          } else {
            errors.push(result);
          }
        });
      }
      
      res.json({
        success: true,
        results,
        errors,
        summary: {
          totalRequested: paperIds.length,
          successful: results.length,
          failed: errors.length,
          averageScore: results.length > 0 
            ? Math.round(results.reduce((sum, r) => sum + r.validation.overallScore, 0) / results.length)
            : 0,
          categories: categories.length > 0 ? categories : 'all'
        }
      });
      
    } catch (error) {
      logger.error(`Batch validation failed: ${error.message}`);
      res.status(500).json({
        error: 'Batch validation failed',
        message: error.message
      });
    }
  }
);

/**
 * GET /api/v1/validation/rules
 * Get available validation rules and categories
 */
router.get('/rules', (req, res) => {
  try {
    const rules = {
      categories: Object.keys(validator.validationRules),
      rules: validator.validationRules,
      description: {
        statistical: 'Validates statistical methods, sample sizes, effect sizes, and p-value interpretation',
        methodological: 'Checks experimental design, control groups, randomization, and bias control',
        logical: 'Identifies logical fallacies, circular reasoning, and argument structure issues',
        citation: 'Validates citation accuracy, relevance, and academic integrity',
        integrity: 'Checks for potential plagiarism, data fabrication, and ethical considerations'
      }
    };
    
    res.json({
      success: true,
      validationRules: rules
    });
    
  } catch (error) {
    logger.error(`Error fetching validation rules: ${error.message}`);
    res.status(500).json({
      error: 'Failed to fetch validation rules',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/validation/stats
 * Get validation statistics across all papers
 */
router.get('/stats', async (req, res) => {
  try {
    const stats = await db('validation_results')
      .select(
        db.raw('COUNT(*) as total_validations'),
        db.raw('AVG(overall_score) as average_score'),
        db.raw('MIN(overall_score) as min_score'),
        db.raw('MAX(overall_score) as max_score'),
        db.raw('COUNT(DISTINCT paper_id) as unique_papers')
      )
      .first();
      
    const recentValidations = await db('validation_results')
      .where('created_at', '>', db.raw("NOW() - INTERVAL '30 days'"))
      .count('* as count')
      .first();
      
    const scoreDistribution = await db('validation_results')
      .select(
        db.raw(`
          CASE 
            WHEN overall_score >= 90 THEN 'excellent'
            WHEN overall_score >= 80 THEN 'good'
            WHEN overall_score >= 70 THEN 'fair'
            WHEN overall_score >= 60 THEN 'poor'
            ELSE 'critical'
          END as score_category
        `),
        db.raw('COUNT(*) as count')
      )
      .groupBy(db.raw(`
        CASE 
          WHEN overall_score >= 90 THEN 'excellent'
          WHEN overall_score >= 80 THEN 'good'
          WHEN overall_score >= 70 THEN 'fair'
          WHEN overall_score >= 60 THEN 'poor'
          ELSE 'critical'
        END
      `));
    
    res.json({
      success: true,
      statistics: {
        ...stats,
        recent_validations: parseInt(recentValidations.count),
        score_distribution: scoreDistribution.reduce((acc, item) => {
          acc[item.score_category] = parseInt(item.count);
          return acc;
        }, {})
      }
    });
    
  } catch (error) {
    logger.error(`Error fetching validation statistics: ${error.message}`);
    res.status(500).json({
      error: 'Failed to fetch validation statistics',
      message: error.message
    });
  }
});

module.exports = router;
