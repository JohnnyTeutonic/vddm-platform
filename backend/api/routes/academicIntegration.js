const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const AcademicIntegration = require('../../services/academicIntegration');
const logger = require('../../services/logger');
const db = require('../../database/connection');

const router = express.Router();
const academicIntegration = new AcademicIntegration();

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
 * POST /api/v1/academic/export/latex/:paperId
 * Export paper to LaTeX format
 */
router.post('/export/latex/:paperId',
  [
    param('paperId').isUUID().withMessage('Invalid paper ID format'),
    body('template').optional().isIn(['article', 'conference', 'journal', 'arxiv'])
      .withMessage('Invalid template type'),
    body('citationStyle').optional().isIn(['apa', 'ieee', 'nature', 'chicago'])
      .withMessage('Invalid citation style'),
    body('includeDefenseMatrix').optional().isBoolean()
      .withMessage('includeDefenseMatrix must be boolean'),
    body('journalFormat').optional().isString()
      .withMessage('journalFormat must be string'),
    body('customTemplate').optional().isString()
      .withMessage('customTemplate must be string')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { paperId } = req.params;
      const options = req.body;
      
      // Verify paper exists
      const paper = await db('papers').where({ id: paperId }).first();
      if (!paper) {
        return res.status(404).json({
          error: 'Paper not found',
          paperId
        });
      }
      
      logger.info(`Exporting paper ${paperId} to LaTeX`);
      
      const latexExport = await academicIntegration.exportToLaTeX(paperId, options);
      
      res.json({
        success: true,
        export: latexExport,
        downloadInfo: {
          mainFile: 'main.tex',
          bibliographyFile: 'references.bib',
          suggestedFilename: `${paper.title.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase()}.tex`
        }
      });
      
    } catch (error) {
      logger.error(`LaTeX export failed for paper ${req.params.paperId}: ${error.message}`);
      res.status(500).json({
        error: 'LaTeX export failed',
        message: error.message,
        paperId: req.params.paperId
      });
    }
  }
);

/**
 * POST /api/v1/academic/export/journal/:paperId
 * Export paper formatted for specific journal
 */
router.post('/export/journal/:paperId',
  [
    param('paperId').isUUID().withMessage('Invalid paper ID format'),
    body('journalName').notEmpty().withMessage('Journal name is required'),
    body('includeDefenseMatrix').optional().isBoolean()
      .withMessage('includeDefenseMatrix must be boolean'),
    body('checkCompliance').optional().isBoolean()
      .withMessage('checkCompliance must be boolean')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { paperId } = req.params;
      const { journalName, includeDefenseMatrix = true, checkCompliance = true } = req.body;
      
      // Verify paper exists
      const paper = await db('papers').where({ id: paperId }).first();
      if (!paper) {
        return res.status(404).json({
          error: 'Paper not found',
          paperId
        });
      }
      
      logger.info(`Exporting paper ${paperId} for journal: ${journalName}`);
      
      const journalExport = await academicIntegration.exportForJournal(
        paperId, 
        journalName, 
        { includeDefenseMatrix, checkCompliance }
      );
      
      res.json({
        success: true,
        export: journalExport,
        journal: journalName,
        complianceCheck: journalExport.journalCompliance,
        recommendations: journalExport.journalCompliance.overallCompliant 
          ? ['Manuscript meets journal requirements']
          : [
              !journalExport.journalCompliance.wordCount.compliant 
                ? `Reduce word count by ${journalExport.journalCompliance.wordCount.current - journalExport.journalCompliance.wordCount.limit} words`
                : null,
              !journalExport.journalCompliance.references.compliant
                ? `Reduce references by ${journalExport.journalCompliance.references.current - journalExport.journalCompliance.references.limit}`
                : null
            ].filter(Boolean)
      });
      
    } catch (error) {
      logger.error(`Journal export failed for paper ${req.params.paperId}: ${error.message}`);
      res.status(500).json({
        error: 'Journal export failed',
        message: error.message,
        paperId: req.params.paperId,
        journal: req.body.journalName
      });
    }
  }
);

/**
 * POST /api/v1/academic/submission-package/:paperId
 * Generate complete submission package for journal
 */
router.post('/submission-package/:paperId',
  [
    param('paperId').isUUID().withMessage('Invalid paper ID format'),
    body('journalName').notEmpty().withMessage('Journal name is required'),
    body('includeDefenseMatrix').optional().isBoolean()
      .withMessage('includeDefenseMatrix must be boolean'),
    body('includeCoverLetter').optional().isBoolean()
      .withMessage('includeCoverLetter must be boolean'),
    body('includeResponseToReviewers').optional().isBoolean()
      .withMessage('includeResponseToReviewers must be boolean')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { paperId } = req.params;
      const { 
        journalName, 
        includeDefenseMatrix = true,
        includeCoverLetter = true,
        includeResponseToReviewers = true
      } = req.body;
      
      // Verify paper exists
      const paper = await db('papers').where({ id: paperId }).first();
      if (!paper) {
        return res.status(404).json({
          error: 'Paper not found',
          paperId
        });
      }
      
      logger.info(`Generating submission package for paper ${paperId}, journal: ${journalName}`);
      
      const submissionPackage = await academicIntegration.generateSubmissionPackage(
        paperId, 
        journalName, 
        { 
          includeDefenseMatrix,
          includeCoverLetter,
          includeResponseToReviewers
        }
      );
      
      res.json({
        success: true,
        submissionPackage,
        packageContents: {
          mainDocument: 'main.tex',
          bibliography: 'references.bib',
          coverLetter: includeCoverLetter ? 'cover_letter.txt' : null,
          responseToReviewers: includeResponseToReviewers ? 'response_to_reviewers.md' : null,
          supplementaryMaterials: 'supplementary_materials.md'
        },
        journal: journalName,
        compliance: submissionPackage.metadata.compliance
      });
      
    } catch (error) {
      logger.error(`Submission package generation failed: ${error.message}`);
      res.status(500).json({
        error: 'Submission package generation failed',
        message: error.message,
        paperId: req.params.paperId,
        journal: req.body.journalName
      });
    }
  }
);

/**
 * GET /api/v1/academic/journals
 * Get list of supported journals and their requirements
 */
router.get('/journals', (req, res) => {
  try {
    const journals = Object.entries(academicIntegration.journalFormats).map(([name, config]) => ({
      name,
      displayName: name.charAt(0).toUpperCase() + name.slice(1),
      requirements: {
        wordLimit: config.wordLimit,
        referenceLimit: config.referenceLimit,
        figureLimit: config.figureLimit
      },
      template: config.template
    }));
    
    res.json({
      success: true,
      journals,
      totalJournals: journals.length,
      supportedFormats: ['LaTeX', 'PDF', 'Word (via LaTeX conversion)']
    });
    
  } catch (error) {
    logger.error(`Error fetching journal list: ${error.message}`);
    res.status(500).json({
      error: 'Failed to fetch journal list',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/academic/templates
 * Get available LaTeX templates and citation styles
 */
router.get('/templates', (req, res) => {
  try {
    const templates = {
      latex: Object.keys(academicIntegration.templates.latex),
      citation: Object.keys(academicIntegration.templates.citation),
      journals: Object.keys(academicIntegration.journalFormats)
    };
    
    res.json({
      success: true,
      templates,
      description: {
        latex: 'Available LaTeX document templates',
        citation: 'Supported citation styles',
        journals: 'Journal-specific formatting templates'
      }
    });
    
  } catch (error) {
    logger.error(`Error fetching templates: ${error.message}`);
    res.status(500).json({
      error: 'Failed to fetch templates',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/academic/compliance-check/:paperId
 * Check paper compliance with journal requirements
 */
router.post('/compliance-check/:paperId',
  [
    param('paperId').isUUID().withMessage('Invalid paper ID format'),
    body('journalName').notEmpty().withMessage('Journal name is required')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { paperId } = req.params;
      const { journalName } = req.body;
      
      // Verify paper exists
      const paper = await db('papers').where({ id: paperId }).first();
      if (!paper) {
        return res.status(404).json({
          error: 'Paper not found',
          paperId
        });
      }
      
      const journalConfig = academicIntegration.journalFormats[journalName.toLowerCase()];
      if (!journalConfig) {
        return res.status(400).json({
          error: 'Unsupported journal',
          journalName,
          supportedJournals: Object.keys(academicIntegration.journalFormats)
        });
      }
      
      // Generate export to check compliance
      const exportData = await academicIntegration.exportToLaTeX(paperId, { journalFormat: journalName });
      const compliance = await academicIntegration.checkJournalCompliance(exportData, journalConfig);
      
      res.json({
        success: true,
        paperId,
        journal: journalName,
        compliance,
        requirements: journalConfig,
        recommendations: compliance.overallCompliant 
          ? ['Paper meets all journal requirements']
          : [
              !compliance.wordCount.compliant 
                ? `Reduce content by ${compliance.wordCount.current - compliance.wordCount.limit} words (currently ${compliance.wordCount.percentage}% of limit)`
                : null,
              !compliance.references.compliant
                ? `Reduce references by ${compliance.references.current - compliance.references.limit} (currently ${compliance.references.percentage}% of limit)`
                : null
            ].filter(Boolean)
      });
      
    } catch (error) {
      logger.error(`Compliance check failed: ${error.message}`);
      res.status(500).json({
        error: 'Compliance check failed',
        message: error.message,
        paperId: req.params.paperId,
        journal: req.body.journalName
      });
    }
  }
);

/**
 * POST /api/v1/academic/batch-export
 * Export multiple papers in batch
 */
router.post('/batch-export',
  [
    body('paperIds').isArray().withMessage('paperIds must be an array'),
    body('paperIds.*').isUUID().withMessage('All paper IDs must be valid UUIDs'),
    body('exportFormat').isIn(['latex', 'journal']).withMessage('Invalid export format'),
    body('journalName').optional().isString().withMessage('journalName must be string'),
    body('template').optional().isString().withMessage('template must be string'),
    body('maxConcurrent').optional().isInt({ min: 1, max: 3 }).withMessage('maxConcurrent must be between 1 and 3')
  ],
  handleValidationErrors,
  async (req, res) => {
    try {
      const { 
        paperIds, 
        exportFormat, 
        journalName, 
        template = 'article',
        maxConcurrent = 2 
      } = req.body;
      
      if (paperIds.length > 10) {
        return res.status(400).json({
          error: 'Batch size too large',
          message: 'Maximum 10 papers per batch export',
          requested: paperIds.length
        });
      }
      
      if (exportFormat === 'journal' && !journalName) {
        return res.status(400).json({
          error: 'Journal name required for journal export format'
        });
      }
      
      logger.info(`Starting batch export for ${paperIds.length} papers`);
      
      const results = [];
      const errors = [];
      
      // Process papers in chunks
      for (let i = 0; i < paperIds.length; i += maxConcurrent) {
        const chunk = paperIds.slice(i, i + maxConcurrent);
        
        const chunkPromises = chunk.map(async (paperId) => {
          try {
            const paper = await db('papers').where({ id: paperId }).first();
            if (!paper) {
              throw new Error(`Paper ${paperId} not found`);
            }
            
            let exportData;
            if (exportFormat === 'latex') {
              exportData = await academicIntegration.exportToLaTeX(paperId, { template });
            } else {
              exportData = await academicIntegration.exportForJournal(paperId, journalName);
            }
            
            return { 
              paperId, 
              paperTitle: paper.title,
              export: exportData, 
              success: true 
            };
            
          } catch (error) {
            logger.error(`Batch export error for paper ${paperId}: ${error.message}`);
            return { 
              paperId, 
              error: error.message, 
              success: false 
            };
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
          exportFormat,
          journalName: exportFormat === 'journal' ? journalName : null,
          template: exportFormat === 'latex' ? template : null
        }
      });
      
    } catch (error) {
      logger.error(`Batch export failed: ${error.message}`);
      res.status(500).json({
        error: 'Batch export failed',
        message: error.message
      });
    }
  }
);

module.exports = router;
