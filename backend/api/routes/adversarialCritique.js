const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const AdversarialCritiqueEngine = require('../../services/adversarialCritiqueEngine');
const logger = require('../../services/logger');
const db = require('../../database/connection');
const ValidationService = require('../../services/validationService');
const TransactionManager = require('../../services/transactionManager'); // ADDED
const cacheService = require('../../services/cacheService');
const { validateCritiqueRequest, validateBatchRequest } = require('../middleware/requestValidation');

const router = express.Router();
const critiqueEngine = new AdversarialCritiqueEngine();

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
 * GET /api/v1/critique/critics
 * Get available critic types and their descriptions
 */
router.get('/critics', (req, res) => {
  try {
    const critics = critiqueEngine.getAvailableCritics();
    res.json({
      success: true,
      critics,
      totalCritics: critics.length
    });
  } catch (error) {
    logger.error(`Error fetching critics: ${error.message}`);
    res.status(500).json({
      error: 'Failed to fetch available critics',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/critique/comprehensive/:paperId
 * Generate comprehensive adversarial critique for a paper
 */
router.post('/comprehensive/:paperId',
  validateCritiqueRequest,
  cacheService.middleware(600, 'ai'), // Cache for 10 minutes
  async (req, res) => {
    try {
      const { paperId } = req.params;
      const { includeDefenseMatrix = true, saveResults = true } = req.body;
      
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
      
      // Fetch defense matrix if requested
      if (includeDefenseMatrix) {
        const defenseEntries = await db('defense_entries')
          .where({ paper_id: paperId })
          .orderBy('created_at', 'desc');
          
        paper.defenseMatrix = defenseEntries;
      }
      
      logger.info(`Generating comprehensive critique for paper ${paperId}`);
      
      // Generate the critique
      const critique = await critiqueEngine.generateComprehensiveCritique(paper);
      
      // Validate AI response
      try {
        ValidationService.validateAIResponse(critique, 'critique');
      } catch (validationError) {
        logger.error(`AI response validation failed: ${validationError.message}`);
        return res.status(500).json({
          error: 'Invalid AI response format',
          message: 'The AI service returned an invalid response format'
        });
      }
      
      // NEW: Assess critique quality using ML pipeline with circuit breaker
      const mlPipeline = req.app.locals.enterpriseServices?.mlPipeline;
      const aiCircuitBreakers = req.app.locals.reliabilityServices?.aiCircuitBreakers;
      
      if (mlPipeline && aiCircuitBreakers) {
        try {
          const qualityAssessment = await aiCircuitBreakers.openai.call(
            () => mlPipeline.assessCritiqueQuality(
              critique,
              paper.content || paper.abstract,
              { paperId, criticType: 'comprehensive' }
            ),
            'ML Pipeline'
          );
          critique.qualityAssessment = qualityAssessment;
          
          logger.info(`Critique quality assessed: ${qualityAssessment.compositeScore.toFixed(3)}`);
        } catch (error) {
          if (error.circuitBreakerOpen) {
            logger.warn('ML Pipeline circuit breaker is open, skipping quality assessment');
          } else {
            logger.error('Failed to assess critique quality:', error);
          }
        }
      }
      
      // Save results to database if requested (USING TRANSACTIONS)
      if (saveResults) {
        await TransactionManager.executeSingle(async (trx) => {
          return await trx('adversarial_critiques').insert({
            id: require('uuid').v4(),
            paper_id: paperId,
            critique_type: 'comprehensive',
            critique_data: JSON.stringify(ValidationService.sanitizeInput(critique)),
            created_at: new Date(),
            created_by: req.user?.id || null
          });
        });
      }
      
      res.json({
        success: true,
        critique,
        metadata: {
          paperId,
          includeDefenseMatrix,
          saved: saveResults,
          processingTime: Date.now() - req.startTime
        }
      });
      
    } catch (error) {
      logger.error(`Comprehensive critique generation failed: ${error.message}`);
      res.status(500).json({
        error: 'Failed to generate comprehensive critique',
        message: error.message,
        paperId: req.params.paperId
      });
    }
  }
);

/**
 * POST /api/v1/critique/targeted/:paperId
 * Generate targeted critique focusing on specific aspects
 */
router.post('/targeted/:paperId',
  validateCritiqueRequest,
  cacheService.middleware(600, 'ai'), // Cache for 10 minutes
  async (req, res) => {
    try {
      const { paperId } = req.params;
      const { focusAreas, saveResults = true } = req.body;
      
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
      
      // Fetch defense matrix
      const defenseEntries = await db('defense_entries')
        .where({ paper_id: paperId })
        .orderBy('created_at', 'desc');
        
      paper.defenseMatrix = defenseEntries;
      
      logger.info(`Generating targeted critique for paper ${paperId}, focus: ${focusAreas.join(', ')}`);
      
      // Generate the targeted critique
      const critique = await critiqueEngine.generateTargetedCritique(paper, focusAreas);
      
      // Save results to database if requested
      if (saveResults) {
        await db('adversarial_critiques').insert({
          id: require('uuid').v4(),
          paper_id: paperId,
          critique_type: 'targeted',
          focus_areas: JSON.stringify(focusAreas),
          critique_data: JSON.stringify(critique),
          created_at: new Date(),
          created_by: req.user?.id || null
        });
      }
      
      res.json({
        success: true,
        critique,
        metadata: {
          paperId,
          focusAreas,
          saved: saveResults
        }
      });
      
    } catch (error) {
      logger.error(`Targeted critique generation failed: ${error.message}`);
      res.status(500).json({
        error: 'Failed to generate targeted critique',
        message: error.message,
        paperId: req.params.paperId,
        focusAreas: req.body.focusAreas
      });
    }
  }
);

/**
 * GET /api/v1/critique/history/:paperId
 * Get critique history for a paper
 */
router.get('/history/:paperId',
  [
    param('paperId').isUUID().withMessage('Invalid paper ID format'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
    query('offset').optional().isInt({ min: 0 }).withMessage('Offset must be non-negative')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { paperId } = req.params;
      const limit = parseInt(req.query.limit) || 20;
      const offset = parseInt(req.query.offset) || 0;
      
      const critiques = await db('adversarial_critiques')
        .where({ paper_id: paperId })
        .orderBy('created_at', 'desc')
        .limit(limit)
        .offset(offset);
        
      const total = await db('adversarial_critiques')
        .where({ paper_id: paperId })
        .count('* as count')
        .first();
        
      res.json({
        success: true,
        critiques: critiques.map(c => ({
          ...c,
          critique_data: JSON.parse(c.critique_data),
          focus_areas: c.focus_areas ? JSON.parse(c.focus_areas) : null
        })),
        pagination: {
          total: parseInt(total.count),
          limit,
          offset,
          hasMore: offset + limit < parseInt(total.count)
        }
      });
      
    } catch (error) {
      logger.error(`Error fetching critique history: ${error.message}`);
      res.status(500).json({
        error: 'Failed to fetch critique history',
        message: error.message
      });
    }
  }
);

/**
 * POST /api/v1/critique/batch
 * Generate critiques for multiple papers
 */
router.post('/batch',
  validateBatchRequest,
  async (req, res) => {
    try {
      const { paperIds, critiqueType, focusAreas = [], maxConcurrent = 3 } = req.body;
      
      // Batch size validation is now handled in middleware
      
      logger.info(`Starting batch critique for ${paperIds.length} papers`);
      
      const results = [];
      const errors = [];
      
      // Process papers in chunks to avoid overwhelming the API
      for (let i = 0; i < paperIds.length; i += maxConcurrent) {
        const chunk = paperIds.slice(i, i + maxConcurrent);
        
        const chunkPromises = chunk.map(async (paperId) => {
          try {
            const paper = await db('papers').where({ id: paperId }).first();
            if (!paper) {
              throw new Error(`Paper ${paperId} not found`);
            }
            
            const defenseEntries = await db('defense_entries')
              .where({ paper_id: paperId })
              .orderBy('created_at', 'desc');
            paper.defenseMatrix = defenseEntries;
            
            let critique;
            if (critiqueType === 'comprehensive') {
              critique = await critiqueEngine.generateComprehensiveCritique(paper);
            } else {
              critique = await critiqueEngine.generateTargetedCritique(paper, focusAreas);
            }
            
            // Save to database
            await db('adversarial_critiques').insert({
              id: require('uuid').v4(),
              paper_id: paperId,
              critique_type: critiqueType,
              focus_areas: focusAreas.length > 0 ? JSON.stringify(focusAreas) : null,
              critique_data: JSON.stringify(critique),
              created_at: new Date(),
              created_by: req.user?.id || null
            });
            
            return { paperId, critique, success: true };
            
          } catch (error) {
            logger.error(`Batch critique error for paper ${paperId}: ${error.message}`);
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
          critiqueType,
          focusAreas: focusAreas.length > 0 ? focusAreas : null
        }
      });
      
    } catch (error) {
      logger.error(`Batch critique failed: ${error.message}`);
      res.status(500).json({
        error: 'Batch critique failed',
        message: error.message
      });
    }
  }
);

module.exports = router;
