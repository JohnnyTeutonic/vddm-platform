const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const db = require('../../database/connection');
const logger = require('../../services/logger');

const router = express.Router();

// Validation middleware
const validatePaper = [
  body('doi')
    .isString()
    .matches(/^10\.\d{4,}\/\S+$/)
    .withMessage('Invalid DOI format'),
  body('title')
    .isString()
    .isLength({ min: 10, max: 500 })
    .withMessage('Title must be between 10 and 500 characters')
    .trim(),
  body('authors')
    .isArray({ min: 1 })
    .withMessage('At least one author is required'),
  body('authors.*.name')
    .isString()
    .isLength({ min: 2, max: 100 })
    .withMessage('Author name must be between 2 and 100 characters'),
  body('authors.*.email')
    .optional()
    .isEmail()
    .withMessage('Invalid email format'),
  body('authors.*.orcid')
    .optional()
    .matches(/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/)
    .withMessage('Invalid ORCID format'),
  body('abstract')
    .optional()
    .isString()
    .isLength({ max: 5000 })
    .withMessage('Abstract must not exceed 5000 characters')
];

const validatePaperUpdate = [
  body('title')
    .optional()
    .isString()
    .isLength({ min: 10, max: 500 })
    .withMessage('Title must be between 10 and 500 characters')
    .trim(),
  body('authors')
    .optional()
    .isArray({ min: 1 })
    .withMessage('At least one author is required'),
  body('abstract')
    .optional()
    .isString()
    .isLength({ max: 5000 })
    .withMessage('Abstract must not exceed 5000 characters'),
  body('status')
    .optional()
    .isIn(['draft', 'published', 'archived'])
    .withMessage('Invalid status')
];

/**
 * POST /api/v1/papers
 * Create a new paper
 */
router.post('/', validatePaper, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const { doi, title, authors, abstract } = req.body;
    const userId = req.user?.id; // From auth middleware

    // Check if DOI already exists
    const existingPaper = await db('papers').where('doi', doi).first();
    if (existingPaper) {
      return res.status(409).json({
        error: 'DOI already exists',
        message: 'A paper with this DOI already exists in the system'
      });
    }

    // Create paper
    const [paper] = await db('papers')
      .insert({
        doi,
        title,
        authors: JSON.stringify(authors),
        abstract,
        created_by: userId,
        status: 'draft'
      })
      .returning('*');

    logger.info(`Created new paper: ${paper.id} (DOI: ${doi})`);

    res.status(201).json({
      message: 'Paper created successfully',
      paper: {
        id: paper.id,
        doi: paper.doi,
        title: paper.title,
        authors: paper.authors,
        abstract: paper.abstract,
        status: paper.status,
        created_at: paper.created_at
      }
    });

  } catch (error) {
    logger.error('Failed to create paper:', error);
    res.status(500).json({
      error: 'Failed to create paper',
      message: 'An error occurred while creating the paper'
    });
  }
});

/**
 * GET /api/v1/papers
 * Get papers with pagination and filtering
 */
router.get('/', async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      status,
      author,
      search,
      sort = 'created_at',
      order = 'desc'
    } = req.query;

    const offset = (parseInt(page) - 1) * parseInt(limit);
    const maxLimit = Math.min(parseInt(limit), 100);

    let query = db('papers').select(
      'id',
      'doi',
      'title',
      'authors',
      'abstract',
      'total_defenses',
      'coverage_categories',
      'status',
      'created_at',
      'updated_at'
    );

    // Apply filters
    if (status) {
      query = query.where('status', status);
    }

    if (author) {
      query = query.whereRaw('authors::text ILIKE ?', [`%${author}%`]);
    }

    if (search) {
      query = query.where(function() {
        this.whereRaw('title ILIKE ?', [`%${search}%`])
            .orWhereRaw('abstract ILIKE ?', [`%${search}%`])
            .orWhereRaw('doi ILIKE ?', [`%${search}%`]);
      });
    }

    // Apply sorting
    const validSortFields = ['created_at', 'updated_at', 'title', 'total_defenses'];
    const sortField = validSortFields.includes(sort) ? sort : 'created_at';
    const sortOrder = ['asc', 'desc'].includes(order) ? order : 'desc';
    
    query = query.orderBy(sortField, sortOrder);

    // Get total count for pagination
    const totalQuery = query.clone().clearSelect().count('* as count');
    const [{ count: totalCount }] = await totalQuery;

    // Apply pagination
    const papers = await query.limit(maxLimit).offset(offset);

    res.json({
      papers,
      pagination: {
        page: parseInt(page),
        limit: maxLimit,
        total: parseInt(totalCount),
        pages: Math.ceil(totalCount / maxLimit)
      },
      filters: {
        status,
        author,
        search,
        sort: sortField,
        order: sortOrder
      }
    });

  } catch (error) {
    logger.error('Failed to get papers:', error);
    res.status(500).json({
      error: 'Failed to retrieve papers',
      message: 'An error occurred while retrieving papers'
    });
  }
});

/**
 * GET /api/v1/papers/:id
 * Get a specific paper by ID
 */
router.get('/:id', [
  param('id').isUUID().withMessage('Invalid paper ID format')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const { id } = req.params;

    const paper = await db('papers')
      .select('*')
      .where('id', id)
      .first();

    if (!paper) {
      return res.status(404).json({
        error: 'Paper not found',
        message: 'No paper found with the specified ID'
      });
    }

    // Get defense entries count by category
    const defenseStats = await db('defense_entries')
      .select('objection_category')
      .count('* as count')
      .where('paper_id', id)
      .groupBy('objection_category');

    const response = {
      ...paper,
      defense_stats: defenseStats.reduce((acc, stat) => {
        acc[stat.objection_category] = parseInt(stat.count);
        return acc;
      }, {})
    };

    res.json(response);

  } catch (error) {
    logger.error('Failed to get paper:', error);
    res.status(500).json({
      error: 'Failed to retrieve paper',
      message: 'An error occurred while retrieving the paper'
    });
  }
});

/**
 * PUT /api/v1/papers/:id
 * Update a paper
 */
router.put('/:id', [
  param('id').isUUID().withMessage('Invalid paper ID format'),
  ...validatePaperUpdate
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const { id } = req.params;
    const updates = req.body;
    const userId = req.user?.id;

    // Check if paper exists and user has permission
    const paper = await db('papers').where('id', id).first();
    if (!paper) {
      return res.status(404).json({
        error: 'Paper not found',
        message: 'No paper found with the specified ID'
      });
    }

    // Check ownership (or admin role)
    if (paper.created_by !== userId && req.user?.role !== 'admin') {
      return res.status(403).json({
        error: 'Access denied',
        message: 'You do not have permission to update this paper'
      });
    }

    // Prepare update data
    const updateData = {};
    if (updates.title) updateData.title = updates.title;
    if (updates.authors) updateData.authors = JSON.stringify(updates.authors);
    if (updates.abstract !== undefined) updateData.abstract = updates.abstract;
    if (updates.status) updateData.status = updates.status;
    
    updateData.updated_at = new Date();

    // Update paper
    const [updatedPaper] = await db('papers')
      .where('id', id)
      .update(updateData)
      .returning('*');

    logger.info(`Updated paper: ${id}`);

    res.json({
      message: 'Paper updated successfully',
      paper: updatedPaper
    });

  } catch (error) {
    logger.error('Failed to update paper:', error);
    res.status(500).json({
      error: 'Failed to update paper',
      message: 'An error occurred while updating the paper'
    });
  }
});

/**
 * DELETE /api/v1/papers/:id
 * Delete a paper (soft delete by changing status)
 */
router.delete('/:id', [
  param('id').isUUID().withMessage('Invalid paper ID format')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const { id } = req.params;
    const userId = req.user?.id;

    // Check if paper exists and user has permission
    const paper = await db('papers').where('id', id).first();
    if (!paper) {
      return res.status(404).json({
        error: 'Paper not found',
        message: 'No paper found with the specified ID'
      });
    }

    // Check ownership (or admin role)
    if (paper.created_by !== userId && req.user?.role !== 'admin') {
      return res.status(403).json({
        error: 'Access denied',
        message: 'You do not have permission to delete this paper'
      });
    }

    // Soft delete by changing status
    await db('papers')
      .where('id', id)
      .update({
        status: 'archived',
        updated_at: new Date()
      });

    logger.info(`Archived paper: ${id}`);

    res.json({
      message: 'Paper archived successfully'
    });

  } catch (error) {
    logger.error('Failed to archive paper:', error);
    res.status(500).json({
      error: 'Failed to archive paper',
      message: 'An error occurred while archiving the paper'
    });
  }
});

/**
 * GET /api/v1/papers/:id/stats
 * Get detailed statistics for a paper
 */
router.get('/:id/stats', [
  param('id').isUUID().withMessage('Invalid paper ID format')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const { id } = req.params;

    // Check if paper exists
    const paper = await db('papers').where('id', id).first();
    if (!paper) {
      return res.status(404).json({
        error: 'Paper not found',
        message: 'No paper found with the specified ID'
      });
    }

    // Get defense statistics
    const defenseStats = await db('defense_entries')
      .select(
        'objection_category',
        db.raw('COUNT(*) as count'),
        db.raw('AVG(confidence_level) as avg_confidence'),
        db.raw('MIN(confidence_level) as min_confidence'),
        db.raw('MAX(confidence_level) as max_confidence')
      )
      .where('paper_id', id)
      .groupBy('objection_category');

    // Get query statistics
    const queryStats = await db('query_logs')
      .select(
        db.raw('COUNT(*) as total_queries'),
        db.raw('AVG(response_time_ms) as avg_response_time'),
        db.raw('AVG(results_count) as avg_results'),
        db.raw('AVG(avg_relevance_score) as avg_relevance')
      )
      .where('paper_id', id)
      .first();

    // Get recent query trends (last 30 days)
    const queryTrends = await db('query_logs')
      .select(
        db.raw('DATE(created_at) as date'),
        db.raw('COUNT(*) as queries')
      )
      .where('paper_id', id)
      .where('created_at', '>', db.raw("NOW() - INTERVAL '30 days'"))
      .groupBy(db.raw('DATE(created_at)'))
      .orderBy('date', 'desc')
      .limit(30);

    res.json({
      paper_id: id,
      defense_statistics: defenseStats.map(stat => ({
        category: stat.objection_category,
        count: parseInt(stat.count),
        avg_confidence: Math.round(stat.avg_confidence * 100) / 100,
        min_confidence: stat.min_confidence,
        max_confidence: stat.max_confidence
      })),
      query_statistics: {
        total_queries: parseInt(queryStats.total_queries) || 0,
        avg_response_time_ms: Math.round(queryStats.avg_response_time) || 0,
        avg_results_count: Math.round(queryStats.avg_results * 10) / 10 || 0,
        avg_relevance_score: Math.round(queryStats.avg_relevance * 100) / 100 || 0
      },
      query_trends: queryTrends.map(trend => ({
        date: trend.date,
        queries: parseInt(trend.queries)
      }))
    });

  } catch (error) {
    logger.error('Failed to get paper stats:', error);
    res.status(500).json({
      error: 'Failed to retrieve statistics',
      message: 'An error occurred while retrieving paper statistics'
    });
  }
});

/**
 * POST /api/v1/papers/:id/vulnerability-scan
 * Perform comprehensive vulnerability assessment on paper
 */
router.post('/:id/vulnerability-scan', [
  param('id').isUUID().withMessage('Invalid paper ID format'),
  body('scan_type').optional().isIn(['full', 'quick']).withMessage('Invalid scan type')
], async (req, res) => {
  try {
    const { id } = req.params;
    const { scan_type = 'full' } = req.body;

    // Get paper
    const paper = await db('papers').where({ id }).first();
    
    if (!paper) {
      return res.status(404).json({
        error: 'Paper not found',
        paper_id: id
      });
    }

    logger.info(`Starting ${scan_type} vulnerability scan for paper: ${id}`);

    // Import vulnerability scanner
    const vulnerabilityScanner = require('../../services/paperVulnerabilityScanner');
    
    // Perform scan
    const scanResult = scan_type === 'quick' 
      ? await vulnerabilityScanner.quickScan(paper)
      : await vulnerabilityScanner.scanPaper(paper);

    // Store scan results in database (optional)
    await db('paper_scans').insert({
      paper_id: id,
      scan_type: scan_type,
      vulnerability_score: scanResult.baseline_vulnerability_score,
      total_vulnerabilities: scanResult.total_vulnerabilities || 0,
      scan_results: JSON.stringify(scanResult),
      created_at: new Date()
    }).catch(err => {
      // Silently fail if table doesn't exist yet
      logger.warn(`Could not store scan results: ${err.message}`);
    });

    logger.info(`Vulnerability scan complete for paper: ${id}`);

    res.json({
      success: true,
      ...scanResult
    });

  } catch (error) {
    logger.error('Vulnerability scan failed:', error);
    res.status(500).json({
      error: 'Vulnerability scan failed',
      message: error.message
    });
  }
});

module.exports = router;
