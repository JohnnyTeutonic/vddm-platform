const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const { body, query, validationResult } = require('express-validator');
const { PDFIngestionService } = require('../../services/pdfIngestionService');
const logger = require('../../services/logger');

const router = express.Router();
const pdfIngestionService = new PDFIngestionService();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../../uploads/pdfs');
    try {
      await fs.mkdir(uploadDir, { recursive: true });
      cb(null, uploadDir);
    } catch (error) {
      cb(error);
    }
  },
  filename: (req, file, cb) => {
    // Generate unique filename
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, `${uniqueSuffix}-${file.originalname}`);
  }
});

const fileFilter = (req, file, cb) => {
  if (file.mimetype === 'application/pdf') {
    cb(null, true);
  } else {
    cb(new Error('Only PDF files are allowed'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB limit
    files: 20 // Maximum 20 files per upload
  }
});

// Validation middleware
const validateIngestionOptions = [
  body('generateDefenseMatrix')
    .optional()
    .isBoolean()
    .withMessage('generateDefenseMatrix must be a boolean'),
  body('autoSave')
    .optional()
    .isBoolean()
    .withMessage('autoSave must be a boolean'),
  body('extractCitations')
    .optional()
    .isBoolean()
    .withMessage('extractCitations must be a boolean'),
  body('detectVulnerabilities')
    .optional()
    .isBoolean()
    .withMessage('detectVulnerabilities must be a boolean')
];

/**
 * POST /api/v1/pdf-ingestion/single
 * Upload and process a single PDF
 */
router.post('/single', upload.single('pdf'), validateIngestionOptions, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }

    if (!req.file) {
      return res.status(400).json({
        error: 'No PDF file uploaded',
        message: 'Please upload a PDF file'
      });
    }

    const options = {
      generateDefenseMatrix: req.body.generateDefenseMatrix === 'true',
      extractCitations: req.body.extractCitations !== 'false', // Default true
      detectVulnerabilities: req.body.detectVulnerabilities !== 'false', // Default true
      userId: req.user?.id
    };

    logger.info(`Processing single PDF: ${req.file.originalname}`);

    // Process the PDF
    const result = await pdfIngestionService.processPDF(req.file.path, options);

    // Auto-save to database if requested
    let savedPaper = null;
    if (req.body.autoSave === 'true') {
      savedPaper = await pdfIngestionService.savePaperToDatabase(result, options);
    }

    // Clean up uploaded file
    try {
      await fs.unlink(req.file.path);
    } catch (cleanupError) {
      logger.warn('Failed to cleanup uploaded file:', cleanupError);
    }

    res.json({
      message: 'PDF processed successfully',
      filename: req.file.originalname,
      processingStats: result.processingStats,
      metadata: result.metadata,
      vulnerabilities: result.vulnerabilities,
      citations: result.citations,
      defenseMatrix: result.defenseMatrix,
      savedPaper: savedPaper ? {
        id: savedPaper.id,
        title: savedPaper.title,
        doi: savedPaper.doi
      } : null
    });

  } catch (error) {
    logger.error('Single PDF processing failed:', error);
    
    // Clean up file on error
    if (req.file) {
      try {
        await fs.unlink(req.file.path);
      } catch (cleanupError) {
        logger.warn('Failed to cleanup file after error:', cleanupError);
      }
    }

    res.status(500).json({
      error: 'PDF processing failed',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/pdf-ingestion/batch
 * Upload and process multiple PDFs
 */
router.post('/batch', upload.array('pdfs', 20), validateIngestionOptions, async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        error: 'No PDF files uploaded',
        message: 'Please upload at least one PDF file'
      });
    }

    const options = {
      generateDefenseMatrix: req.body.generateDefenseMatrix === 'true',
      extractCitations: req.body.extractCitations !== 'false',
      detectVulnerabilities: req.body.detectVulnerabilities !== 'false',
      userId: req.user?.id
    };

    logger.info(`Processing batch of ${req.files.length} PDFs`);

    // Process all PDFs
    const filePaths = req.files.map(file => file.path);
    const batchResult = await pdfIngestionService.processBatchPDFs(filePaths, options);

    // Auto-save successful results if requested
    const savedPapers = [];
    if (req.body.autoSave === 'true') {
      for (const result of batchResult.results) {
        if (result.success) {
          try {
            const savedPaper = await pdfIngestionService.savePaperToDatabase(result.data, options);
            savedPapers.push({
              filename: path.basename(result.filePath),
              paperId: savedPaper.id,
              title: savedPaper.title
            });
          } catch (saveError) {
            logger.error(`Failed to save paper from ${result.filePath}:`, saveError);
          }
        }
      }
    }

    // Clean up uploaded files
    for (const file of req.files) {
      try {
        await fs.unlink(file.path);
      } catch (cleanupError) {
        logger.warn('Failed to cleanup uploaded file:', cleanupError);
      }
    }

    // Prepare response summary
    const summary = {
      totalFiles: req.files.length,
      successful: batchResult.results.length,
      failed: batchResult.errors.length,
      savedPapers: savedPapers.length
    };

    const responseData = {
      message: 'Batch PDF processing completed',
      summary,
      results: batchResult.results.map(result => ({
        filename: path.basename(result.filePath),
        success: result.success,
        processingStats: result.success ? result.data.processingStats : null,
        metadata: result.success ? result.data.metadata : null,
        vulnerabilitiesCount: result.success ? result.data.vulnerabilities.length : 0,
        citationsCount: result.success ? result.data.citations.length : 0,
        defenseMatrixGenerated: result.success ? !!result.data.defenseMatrix : false
      })),
      errors: batchResult.errors.map(error => ({
        filename: path.basename(error.filePath),
        error: error.error
      })),
      savedPapers
    };

    res.json(responseData);

  } catch (error) {
    logger.error('Batch PDF processing failed:', error);
    
    // Clean up files on error
    if (req.files) {
      for (const file of req.files) {
        try {
          await fs.unlink(file.path);
        } catch (cleanupError) {
          logger.warn('Failed to cleanup file after error:', cleanupError);
        }
      }
    }

    res.status(500).json({
      error: 'Batch PDF processing failed',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/pdf-ingestion/status/:jobId
 * Get processing status for async jobs (future enhancement)
 */
router.get('/status/:jobId', async (req, res) => {
  try {
    // Placeholder for async job status tracking
    res.json({
      jobId: req.params.jobId,
      status: 'completed',
      message: 'Async processing not yet implemented - all processing is synchronous'
    });
  } catch (error) {
    logger.error('Status check failed:', error);
    res.status(500).json({
      error: 'Status check failed',
      message: error.message
    });
  }
});

/**
 * POST /api/v1/pdf-ingestion/analyze-text
 * Analyze raw text without file upload (for testing/development)
 */
router.post('/analyze-text', [
  body('text')
    .isString()
    .isLength({ min: 100 })
    .withMessage('Text must be at least 100 characters long'),
  ...validateIngestionOptions
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        error: 'Validation failed',
        details: errors.array()
      });
    }

    const { text } = req.body;
    const options = {
      generateDefenseMatrix: req.body.generateDefenseMatrix === 'true',
      extractCitations: req.body.extractCitations !== 'false',
      detectVulnerabilities: req.body.detectVulnerabilities !== 'false'
    };

    logger.info('Analyzing raw text input');

    // Parse structure and analyze
    const structure = await pdfIngestionService.parseAcademicStructure(text);
    const metadata = await pdfIngestionService.extractMetadata(text, structure);
    const vulnerabilities = await pdfIngestionService.detectVulnerabilities(text, structure);
    const citations = await pdfIngestionService.extractCitations(text);

    let defenseMatrix = null;
    if (options.generateDefenseMatrix) {
      defenseMatrix = await pdfIngestionService.generateAutomatedDefenseMatrix(structure, vulnerabilities, metadata);
    }

    const result = {
      structure,
      metadata,
      vulnerabilities,
      citations,
      defenseMatrix,
      processingStats: {
        totalCharacters: text.length,
        totalWords: text.split(/\s+/).length,
        sectionsFound: Object.keys(structure.sections).length,
        vulnerabilitiesDetected: vulnerabilities.length,
        citationsFound: citations.length
      }
    };

    res.json({
      message: 'Text analysis completed',
      ...result
    });

  } catch (error) {
    logger.error('Text analysis failed:', error);
    res.status(500).json({
      error: 'Text analysis failed',
      message: error.message
    });
  }
});

/**
 * GET /api/v1/pdf-ingestion/supported-formats
 * Get information about supported formats and limits
 */
router.get('/supported-formats', (req, res) => {
  res.json({
    supportedFormats: ['PDF'],
    limits: {
      maxFileSize: '50MB',
      maxFilesPerBatch: 20,
      supportedMimeTypes: ['application/pdf']
    },
    features: {
      structureRecognition: true,
      vulnerabilityDetection: true,
      citationExtraction: true,
      automatedDefenseGeneration: true,
      batchProcessing: true,
      metadataExtraction: true
    },
    detectedSections: [
      'abstract',
      'introduction', 
      'methodology',
      'results',
      'discussion',
      'conclusion',
      'references',
      'acknowledgments'
    ],
    vulnerabilityTypes: [
      'small_sample',
      'no_control',
      'correlation_causation',
      'p_hacking',
      'cherry_picking',
      'replication_issues',
      'confounding'
    ]
  });
});

module.exports = router;
