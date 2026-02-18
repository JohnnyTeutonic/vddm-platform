const express = require('express');
const { body, validationResult } = require('express-validator');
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
 * POST /api/v1/ai/suggest-response
 * Generate AI-powered suggestions for defense responses
 */
router.post('/suggest-response',
  body('objection').isLength({ min: 10, max: 5000 }),
  body('currentResponse').optional().isString(),
  handleValidationErrors,
  async (req, res) => {
    try {
      const { objection, currentResponse } = req.body;
      
      // Import AI service
      const resilientAIService = require('../../services/resilientAIService');
      
      // Create prompt for response suggestions
      const prompt = `You are an expert academic defense consultant. A researcher needs help responding to this objection:

OBJECTION:
${objection}

${currentResponse ? `CURRENT DRAFT RESPONSE:\n${currentResponse}\n\n` : ''}

Generate 3 high-quality defense response suggestions. Each suggestion should:
1. Directly address the objection
2. Be evidence-based and scholarly
3. Take a different argumentative approach
4. Be 2-4 sentences long

Provide your suggestions in JSON format with the structure:
{
  "suggestions": [
    "First suggestion...",
    "Second suggestion...",
    "Third suggestion..."
  ]
}`;

      const aiResponse = await resilientAIService.generateText(prompt, {
        temperature: 0.7,
        maxTokens: 800
      });
      
      // Parse AI response
      let suggestions;
      try {
        const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          suggestions = parsed.suggestions || [];
        } else {
          // Fallback if JSON parsing fails
          suggestions = [
            'Consider addressing the methodological assumptions underlying this objection.',
            'You might strengthen your defense by citing relevant empirical evidence.',
            'Another approach would be to reframe the objection in terms of your theoretical framework.'
          ];
        }
      } catch (parseError) {
        logger.warn(`Failed to parse AI suggestions, using fallback: ${parseError.message}`);
        suggestions = [
          'Consider addressing the core assumptions of this objection systematically.',
          'You might strengthen your response by providing specific examples or evidence.',
          'Another approach would be to acknowledge the concern whilst demonstrating its limited applicability.'
        ];
      }
      
      res.json({
        success: true,
        suggestions: suggestions.slice(0, 3), // Ensure max 3 suggestions
        metadata: {
          objection_length: objection.length,
          has_current_response: !!currentResponse,
          generated_at: new Date().toISOString()
        }
      });
      
    } catch (error) {
      logger.error(`Error generating response suggestions: ${error.message}`);
      res.status(500).json({
        error: 'Failed to generate response suggestions',
        message: error.message
      });
    }
  }
);

/**
 * POST /api/v1/ai/find-evidence
 * Find relevant evidence from the defense matrix to support a response
 */
router.post('/find-evidence',
  body('objection').isLength({ min: 10, max: 5000 }),
  body('paperId').optional().isUUID(),
  handleValidationErrors,
  async (req, res) => {
    try {
      const { objection, paperId } = req.body;
      
      // Import vector database and intelligent query processor
      const vectorDatabase = require('../../services/vectorDatabase');
      const intelligentQueryProcessor = require('../../services/intelligentQueryProcessor');
      
      // Extract key concepts from the objection
      const queryProcessor = new intelligentQueryProcessor.QueryProcessor();
      const expandedQuery = await queryProcessor.expandQuery(objection);
      
      // Search the vector database for relevant defenses
      const searchResults = await vectorDatabase.semanticSearch(
        expandedQuery,
        {
          limit: 5,
          threshold: 0.7,
          paperId: paperId || null
        }
      );
      
      // Format evidence items for the response
      const evidence = searchResults.map((result, index) => ({
        id: result.id,
        title: `Defense ${index + 1}: ${result.objection_category}`,
        snippet: result.response_text.substring(0, 200) + (result.response_text.length > 200 ? '...' : ''),
        text: result.response_text,
        category: result.objection_category,
        confidence: result.confidence_level,
        similarity_score: result.similarity_score,
        citations: result.supporting_evidence || []
      }));
      
      // If no results found in vector DB, generate AI-powered suggestions
      if (evidence.length === 0) {
        logger.info('No vector DB results, generating AI suggestions');
        const resilientAIService = require('../../services/resilientAIService');
        
        const prompt = `You are an academic research assistant. Suggest relevant evidence or arguments that could support a defense against this objection:

OBJECTION:
${objection}

Provide 2-3 evidence suggestions in JSON format:
{
  "evidence": [
    {
      "title": "Evidence type or source",
      "description": "Brief description of how this evidence supports the defense"
    }
  ]
}`;
        
        try {
          const aiResponse = await resilientAIService.generateText(prompt, {
            temperature: 0.5,
            maxTokens: 500
          });
          
          const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            const aiEvidence = (parsed.evidence || []).map((item, index) => ({
              id: `ai-${index}`,
              title: item.title || 'AI-Generated Suggestion',
              snippet: item.description || '',
              text: item.description || '',
              category: 'ai_generated',
              confidence: 0.5,
              similarity_score: 0.5,
              citations: []
            }));
            
            evidence.push(...aiEvidence);
          }
        } catch (aiError) {
          logger.warn(`Failed to generate AI evidence: ${aiError.message}`);
        }
      }
      
      res.json({
        success: true,
        evidence: evidence,
        metadata: {
          total_found: evidence.length,
          search_query: expandedQuery,
          source: evidence.length > 0 && evidence[0].category !== 'ai_generated' ? 'vector_database' : 'ai_generated',
          generated_at: new Date().toISOString()
        }
      });
      
    } catch (error) {
      logger.error(`Error finding relevant evidence: ${error.message}`);
      res.status(500).json({
        error: 'Failed to find relevant evidence',
        message: error.message
      });
    }
  }
);

/**
 * POST /api/v1/ai/improve-response
 * Get AI feedback on improving a defense response
 */
router.post('/improve-response',
  body('objection').isLength({ min: 10, max: 5000 }),
  body('response').isLength({ min: 10, max: 10000 }),
  handleValidationErrors,
  async (req, res) => {
    try {
      const { objection, response } = req.body;
      
      const resilientAIService = require('../../services/resilientAIService');
      
      const prompt = `You are an expert academic editor. Review this defense response and suggest specific improvements:

OBJECTION:
${objection}

CURRENT RESPONSE:
${response}

Provide improvement suggestions in JSON format:
{
  "improvements": [
    {
      "aspect": "Clarity/Evidence/Logic/Structure",
      "current_issue": "What could be better",
      "suggestion": "Specific improvement recommendation"
    }
  ],
  "overall_feedback": "Brief summary of strengths and priorities"
}`;

      const aiResponse = await resilientAIService.generateText(prompt, {
        temperature: 0.4,
        maxTokens: 600
      });
      
      let improvements = [];
      let overallFeedback = 'Consider strengthening your arguments with additional evidence.';
      
      try {
        const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          improvements = parsed.improvements || [];
          overallFeedback = parsed.overall_feedback || overallFeedback;
        }
      } catch (parseError) {
        logger.warn(`Failed to parse improvement suggestions: ${parseError.message}`);
      }
      
      res.json({
        success: true,
        improvements: improvements,
        overall_feedback: overallFeedback,
        metadata: {
          response_length: response.length,
          generated_at: new Date().toISOString()
        }
      });
      
    } catch (error) {
      logger.error(`Error generating improvement suggestions: ${error.message}`);
      res.status(500).json({
        error: 'Failed to generate improvement suggestions',
        message: error.message
      });
    }
  }
);

module.exports = router;

