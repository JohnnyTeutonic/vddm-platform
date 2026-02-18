const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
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
 * GET /api/v1/defenses
 * Get defense matrix entries with filtering and pagination
 */
router.get('/', 
  query('paper_id').optional().isUUID(),
  query('category').optional().isIn(['philosophical', 'methodological', 'empirical', 'logical']),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('offset').optional().isInt({ min: 0 }),
  handleValidationErrors,
  cacheService.middleware(300, 'main'), // Cache for 5 minutes
  async (req, res) => {
    try {
      const { paper_id, category, limit = 20, offset = 0 } = req.query;
      
      let query = db('defense_entries')
        .select('*')
        .orderBy('created_at', 'desc')
        .limit(parseInt(limit))
        .offset(parseInt(offset));
      
      if (paper_id) {
        query = query.where('paper_id', paper_id);
      }
      
      if (category) {
        query = query.where('objection_category', category);
      }
      
      const defenses = await query;
      
      // Get total count for pagination
      let countQuery = db('defense_entries').count('* as total');
      if (paper_id) countQuery = countQuery.where('paper_id', paper_id);
      if (category) countQuery = countQuery.where('objection_category', category);
      
      const [{ total }] = await countQuery;
      
      res.json({
        success: true,
        defenses,
        pagination: {
          total: parseInt(total),
          limit: parseInt(limit),
          offset: parseInt(offset),
          hasMore: parseInt(offset) + parseInt(limit) < parseInt(total)
        }
      });
      
    } catch (error) {
      logger.error(`Error fetching defenses: ${error.message}`);
      res.status(500).json({
        error: 'Failed to fetch defense entries',
        message: error.message
      });
    }
  }
);

/**
 * GET /api/v1/defenses/:id
 * Get specific defense entry by ID
 */
router.get('/:id',
  param('id').isUUID(),
  handleValidationErrors,
  cacheService.middleware(600, 'main'), // Cache for 10 minutes
  async (req, res) => {
    try {
      const { id } = req.params;
      
      const defense = await db('defense_entries')
        .where({ id })
        .first();
      
      if (!defense) {
        return res.status(404).json({
          error: 'Defense entry not found',
          id
        });
      }
      
      // Get related entries
      const relatedEntries = await db('defense_entries')
        .whereIn('id', defense.related_entries || [])
        .select('id', 'objection_text', 'objection_category');
      
      res.json({
        success: true,
        defense: {
          ...defense,
          related_entries: relatedEntries
        }
      });
      
    } catch (error) {
      logger.error(`Error fetching defense ${req.params.id}: ${error.message}`);
      res.status(500).json({
        error: 'Failed to fetch defense entry',
        message: error.message
      });
    }
  }
);

/**
 * POST /api/v1/defenses
 * Create new defense entry
 */
router.post('/',
  body('paper_id').isUUID(),
  body('objection_category').isIn(['philosophical', 'methodological', 'empirical', 'logical']),
  body('objection_text').isLength({ min: 10, max: 5000 }),
  body('response_text').isLength({ min: 10, max: 10000 }),
  body('confidence_level').isFloat({ min: 0, max: 1 }),
  body('objection_keywords').isArray(),
  body('supporting_evidence').optional().isArray(),
  handleValidationErrors,
  async (req, res) => {
    try {
      const {
        paper_id,
        objection_category,
        objection_text,
        response_text,
        confidence_level,
        objection_keywords,
        supporting_evidence = []
      } = req.body;
      
      // Verify paper exists
      const paper = await db('papers').where({ id: paper_id }).first();
      if (!paper) {
        return res.status(404).json({
          error: 'Paper not found',
          paper_id
        });
      }
      
      const [defenseId] = await db('defense_entries').insert({
        paper_id,
        objection_category,
        objection_text,
        response_text,
        confidence_level,
        objection_keywords: JSON.stringify(objection_keywords),
        supporting_evidence: JSON.stringify(supporting_evidence),
        created_at: new Date(),
        updated_at: new Date()
      }).returning('id');
      
      logger.info(`Defense entry created: ${defenseId} for paper ${paper_id}`);
      
      res.status(201).json({
        success: true,
        defense_id: defenseId,
        message: 'Defense entry created successfully'
      });
      
    } catch (error) {
      logger.error(`Error creating defense entry: ${error.message}`);
      res.status(500).json({
        error: 'Failed to create defense entry',
        message: error.message
      });
    }
  }
);

/**
 * PUT /api/v1/defenses/:id
 * Update defense entry
 */
router.put('/:id',
  param('id').isUUID(),
  body('objection_text').optional().isLength({ min: 10, max: 5000 }),
  body('response_text').optional().isLength({ min: 10, max: 10000 }),
  body('confidence_level').optional().isFloat({ min: 0, max: 1 }),
  body('objection_keywords').optional().isArray(),
  body('supporting_evidence').optional().isArray(),
  handleValidationErrors,
  async (req, res) => {
    try {
      const { id } = req.params;
      const updates = { ...req.body, updated_at: new Date() };
      
      // Convert arrays to JSON strings
      if (updates.objection_keywords) {
        updates.objection_keywords = JSON.stringify(updates.objection_keywords);
      }
      if (updates.supporting_evidence) {
        updates.supporting_evidence = JSON.stringify(updates.supporting_evidence);
      }
      
      const updatedRows = await db('defense_entries')
        .where({ id })
        .update(updates);
      
      if (updatedRows === 0) {
        return res.status(404).json({
          error: 'Defense entry not found',
          id
        });
      }
      
      logger.info(`Defense entry updated: ${id}`);
      
      res.json({
        success: true,
        message: 'Defense entry updated successfully'
      });
      
    } catch (error) {
      logger.error(`Error updating defense ${req.params.id}: ${error.message}`);
      res.status(500).json({
        error: 'Failed to update defense entry',
        message: error.message
      });
    }
  }
);

/**
 * DELETE /api/v1/defenses/:id
 * Delete defense entry
 */
router.delete('/:id',
  param('id').isUUID(),
  handleValidationErrors,
  async (req, res) => {
    try {
      const { id } = req.params;
      
      const deletedRows = await db('defense_entries')
        .where({ id })
        .del();
      
      if (deletedRows === 0) {
        return res.status(404).json({
          error: 'Defense entry not found',
          id
        });
      }
      
      logger.info(`Defense entry deleted: ${id}`);
      
      res.json({
        success: true,
        message: 'Defense entry deleted successfully'
      });
      
    } catch (error) {
      logger.error(`Error deleting defense ${req.params.id}: ${error.message}`);
      res.status(500).json({
        error: 'Failed to delete defense entry',
        message: error.message
      });
    }
  }
);

/**
 * GET /api/v1/defenses/stats/:paper_id
 * Get defense matrix statistics for a paper
 */
router.get('/stats/:paper_id',
  param('paper_id').isUUID(),
  handleValidationErrors,
  cacheService.middleware(300, 'main'),
  async (req, res) => {
    try {
      const { paper_id } = req.params;
      
      const stats = await db('defense_entries')
        .where({ paper_id })
        .select('objection_category')
        .count('* as count')
        .avg('confidence_level as avg_confidence')
        .groupBy('objection_category');
      
      const totalDefenses = await db('defense_entries')
        .where({ paper_id })
        .count('* as total')
        .first();
      
      res.json({
        success: true,
        paper_id,
        total_defenses: parseInt(totalDefenses.total),
        category_breakdown: stats.map(stat => ({
          category: stat.objection_category,
          count: parseInt(stat.count),
          avg_confidence: parseFloat(stat.avg_confidence || 0).toFixed(3)
        }))
      });
      
    } catch (error) {
      logger.error(`Error fetching defense stats for ${req.params.paper_id}: ${error.message}`);
      res.status(500).json({
        error: 'Failed to fetch defense statistics',
        message: error.message
      });
    }
  }
);

/**
 * POST /api/v1/defenses/test
 * Test the quality and effectiveness of a defense response (Enhanced with multi-model consensus)
 */
router.post('/test',
  body('paperId').optional().isUUID(),
  body('objection').isLength({ min: 10, max: 5000 }),
  body('response').isLength({ min: 10, max: 10000 }),
  body('use_consensus').optional().isBoolean(),
  handleValidationErrors,
  async (req, res) => {
    try {
      const { paperId, objection, response, use_consensus = false } = req.body;
      
      // Get paper context if provided
      let paperContext = {};
      if (paperId) {
        const paper = await db('papers').where({ id: paperId }).first();
        if (paper) {
          paperContext = {
            title: paper.title,
            abstract: paper.abstract
          };
        }
      }

      // Import quality assessor
      const defenseQualityAssessor = require('../../services/defenseQualityAssessor');
      
      // Calculate evidence metrics
      const evidenceMetrics = defenseQualityAssessor.calculateEvidenceMetrics({ response_text: response });
      
      let assessmentResult;

      if (use_consensus) {
        // Use multi-model consensus assessment
        logger.info('Using multi-model consensus assessment');
        assessmentResult = await defenseQualityAssessor.getConsensusAssessment(
          { objection_text: objection },
          { response_text: response },
          paperContext
        );

        res.json({
          success: true,
          assessment_type: 'consensus',
          consensus: assessmentResult.consensus,
          individual_assessments: assessmentResult.individual_assessments,
          aggregated_feedback: assessmentResult.aggregated_feedback,
          evidence_metrics: evidenceMetrics,
          recommendation: assessmentResult.recommendation
        });

      } else {
        // Use single-model assessment
        const assessment = await defenseQualityAssessor.assessDefense(
          { objection_text: objection },
          { response_text: response },
          paperContext
        );

        res.json({
          success: true,
          assessment_type: 'standard',
          quality_dimensions: {
            directness: assessment.directness,
            evidence: assessment.evidence,
            logical_coherence: assessment.logical_coherence,
            completeness: assessment.completeness,
            persuasiveness: assessment.persuasiveness
          },
          overall_quality: assessment.overall_quality,
          confidence_estimate: assessment.confidence_estimate,
          strengths: assessment.strengths,
          weaknesses: assessment.weaknesses,
          remaining_concerns: assessment.remaining_concerns,
          improvement_suggestions: assessment.improvement_suggestions,
          evidence_metrics: evidenceMetrics,
          overall_assessment: assessment.overall_quality >= 0.8 ? 'Strong defense' :
                             assessment.overall_quality >= 0.6 ? 'Adequate defense' :
                             'Needs improvement'
        });
      }
      
    } catch (error) {
      logger.error(`Error testing defense response: ${error.message}`);
      res.status(500).json({
        error: 'Failed to test defense response',
        message: error.message
      });
    }
  }
);

/**
 * POST /api/v1/defenses/agentic-validation
 * Perform adversarial agentic validation (Attacker → Defender → Judge)
 */
router.post('/agentic-validation',
  body('paperId').optional().isUUID(),
  body('objection').isLength({ min: 10, max: 5000 }),
  body('response').isLength({ min: 10, max: 10000 }),
  body('validation_type').optional().isIn(['full', 'quick']),
  handleValidationErrors,
  async (req, res) => {
    try {
      const { paperId, objection, response, validation_type = 'full' } = req.body;

      // Get paper context if provided
      let paperContext = {};
      if (paperId) {
        const paper = await db('papers').where({ id: paperId }).first();
        if (paper) {
          paperContext = {
            title: paper.title,
            abstract: paper.abstract
          };
        }
      }

      // Import agentic validator
      const agenticValidator = require('../../services/agenticDefenseValidation');
      
      logger.info(`Starting ${validation_type} agentic validation`);

      let validationResult;

      if (validation_type === 'quick') {
        validationResult = await agenticValidator.quickValidate(
          { objection_text: objection },
          { response_text: response }
        );
      } else {
        validationResult = await agenticValidator.validateDefense(
          { objection_text: objection },
          { response_text: response },
          paperContext
        );
      }

      res.json({
        success: true,
        validation_type: validation_type,
        ...validationResult
      });

    } catch (error) {
      logger.error(`Agentic validation failed: ${error.message}`);
      res.status(500).json({
        error: 'Agentic validation failed',
        message: error.message
      });
    }
  }
);

/**
 * POST /api/v1/defenses/:id/assess-severity
 * Assess severity of an objection using AI
 */
router.post('/:id/assess-severity',
  param('id').isUUID(),
  handleValidationErrors,
  async (req, res) => {
    try {
      const { id } = req.params;

      // Get defense entry
      const defense = await db('defense_entries').where({ id }).first();
      
      if (!defense) {
        return res.status(404).json({
          error: 'Defense entry not found',
          id
        });
      }

      // Get paper context
      const paper = await db('papers').where({ id: defense.paper_id }).first();
      const paperContext = paper ? {
        title: paper.title,
        abstract: paper.abstract
      } : {};

      // Import quality assessor
      const defenseQualityAssessor = require('../../services/defenseQualityAssessor');
      
      const severityAssessment = await defenseQualityAssessor.assessObjectionSeverity(
        defense.objection_text,
        paperContext
      );

      // Optionally update the defense entry with assessed severity
      await db('defense_entries')
        .where({ id })
        .update({
          severity_score: severityAssessment.severity_score,
          severity_label: severityAssessment.severity_label,
          updated_at: new Date()
        });

      res.json({
        success: true,
        defense_id: id,
        ...severityAssessment
      });

    } catch (error) {
      logger.error(`Severity assessment failed: ${error.message}`);
      res.status(500).json({
        error: 'Severity assessment failed',
        message: error.message
      });
    }
  }
);

module.exports = router;
