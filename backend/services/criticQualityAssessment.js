const OpenAI = require('openai');
const Anthropic = require('@anthropic-ai/sdk');
const logger = require('./logger');

/**
 * Multi-LLM Consensus Quality Assessment System
 * 
 * Features:
 * - Cross-model evaluation (no self-assessment)
 * - LLM-mediated consensus building (no arbitrary weighting)
 * - Evidence-based conflict resolution
 * - Transparent reasoning trails
 * - Adaptive consensus strategies
 */
class MultiLLMConsensusAssessment {
  constructor(config = {}) {
    this.config = {
      qualityThreshold: config.qualityThreshold || 0.7,
      consensusModels: config.consensusModels || ['claude', 'gpt4', 'gemini'],
      ...config
    };
    
    // Initialize AI providers
    this.providers = {
      openai: new OpenAI({ apiKey: process.env.OPENAI_API_KEY }),
      anthropic: new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
    };
    
    // Provider availability
    this.availability = {
      openai: !!process.env.OPENAI_API_KEY,
      anthropic: !!process.env.ANTHROPIC_API_KEY
    };
    
    // Quality dimensions (no arbitrary weights)
    this.qualityDimensions = [
      'relevance', 'depth', 'accuracy', 'constructiveness', 'novelty', 'clarity'
    ];
    
    // Critic performance tracking
    this.criticPerformance = new Map();
    this.consensusHistory = new Map();
    
    this.initialize();
  }
  
  /**
   * Initialize the assessment system
   */
  async initialize() {
    try {
      logger.info('Critic Quality Assessment System initialized');
    } catch (error) {
      logger.error('Failed to initialize assessment system:', error);
      throw error;
    }
  }
  
  /**
   * Assess critique quality using multi-LLM consensus (NO SELF-EVALUATION)
   */
  async assessCritiqueQuality(critique, researchContent, context = {}) {
    try {
      const startTime = Date.now();
      
      // CRITICAL: Prevent self-evaluation
      const originalModel = critique.provider || 'openai';
      const evaluatorModels = this.selectEvaluatorModels(originalModel);
      
      logger.info(`Assessing critique from ${originalModel} using evaluators: ${evaluatorModels.join(', ')}`);
      
      // Phase 1: Individual cross-model evaluations
      const individualEvaluations = await this.getIndividualEvaluations(
        critique, researchContent, evaluatorModels, context
      );
      
      // Phase 2: LLM-mediated consensus building
      const consensus = await this.buildLLMConsensus(
        critique, individualEvaluations, context
      );
      
      // Phase 3: Update performance tracking with consensus results
      await this.updateCriticPerformance(critique.criticId, consensus, context);
      
      const assessmentTime = Date.now() - startTime;
      
      const assessment = {
        critiqueId: critique.id,
        criticId: critique.criticId,
        originalModel,
        evaluatorModels,
        individualEvaluations,
        consensus,
        assessmentTime,
        timestamp: Date.now()
      };
      
      logger.info(`Multi-LLM consensus assessment: ${consensus.overall_confidence.toFixed(3)} confidence (${assessmentTime}ms)`);
      
      return assessment;
      
    } catch (error) {
      logger.error('Multi-LLM consensus assessment failed:', error);
      throw error;
    }
  }
  
  /**
   * Select evaluator models (NEVER the same as original model or provider)
   */
  selectEvaluatorModels(originalModel) {
    const allModels = ['claude', 'gpt4', 'gemini'];
    const availableModels = allModels.filter(model => {
      if (model === 'claude') return this.availability.anthropic;
      if (model === 'gpt4') return this.availability.openai;
      if (model === 'gemini') return false; // TODO: Add Gemini integration
      return false;
    });
    
    // FIXED: Better mapping to prevent circular validation
    const providerMapping = { 
      'openai': ['gpt4', 'gpt-4', 'gpt-4-turbo'], 
      'anthropic': ['claude', 'claude-3-5-sonnet', 'claude-3-sonnet'],
      'google': ['gemini', 'gemini-pro']
    };
    
    // Determine original provider
    let originalProvider = null;
    for (const [provider, models] of Object.entries(providerMapping)) {
      if (models.includes(originalModel)) {
        originalProvider = provider;
        break;
      }
    }
    
    // Filter out models from the same provider
    const evaluators = availableModels.filter(model => {
      for (const [provider, models] of Object.entries(providerMapping)) {
        if (models.includes(model) && provider === originalProvider) {
          return false; // Exclude same provider
        }
      }
      return true;
    });
    
    if (evaluators.length === 0) {
      throw new Error(`No evaluator models available for original model: ${originalModel} (provider: ${originalProvider})`);
    }
    
    logger.info(`Selected evaluators for ${originalModel}: ${evaluators.join(', ')}`);
    return evaluators;
  }

  /**
   * Get individual evaluations from different models
   */
  async getIndividualEvaluations(critique, researchContent, evaluatorModels, context) {
    const evaluations = {};
    
    const evaluationPromises = evaluatorModels.map(async (model) => {
      try {
        const evaluation = await this.runIndividualEvaluation(
          critique, researchContent, model, context
        );
        return { model, evaluation };
      } catch (error) {
        logger.error(`Individual evaluation failed for ${model}:`, error);
        return { model, error: error.message };
      }
    });
    
    const results = await Promise.all(evaluationPromises);
    
    results.forEach(({ model, evaluation, error }) => {
      if (error) {
        evaluations[model] = { error };
      } else {
        evaluations[model] = evaluation;
      }
    });
    
    return evaluations;
  }
  
  /**
   * Run individual evaluation by a specific model
   */
  async runIndividualEvaluation(critique, researchContent, model, context) {
    const evaluationPrompt = this.buildEvaluationPrompt(critique, researchContent, context);
    
    let response;
    if (model === 'claude') {
      response = await this.providers.anthropic.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 2000,
        temperature: 0.2,
        system: 'You are an expert academic evaluator specializing in critique quality assessment.',
        messages: [{ role: 'user', content: evaluationPrompt }]
      });
      
      return JSON.parse(response.content[0].text);
    } else if (model === 'gpt4') {
      response = await this.providers.openai.chat.completions.create({
        model: 'gpt-4-turbo',
        messages: [
          { role: 'system', content: 'You are an expert academic evaluator specializing in critique quality assessment.' },
          { role: 'user', content: evaluationPrompt }
        ],
        temperature: 0.2,
        max_tokens: 2000
      });
      
      return JSON.parse(response.choices[0].message.content);
    }
    
    throw new Error(`Unsupported evaluation model: ${model}`);
  }

  /**
   * Build LLM consensus from individual evaluations
   */
  async buildLLMConsensus(critique, individualEvaluations, context) {
    // Phase 1: Build consensus attempts from multiple models
    const consensusAttempts = await this.getConsensusAttempts(critique, individualEvaluations);
    
    // Phase 2: Meta-consensus (consensus on consensus)
    const finalConsensus = await this.buildMetaConsensus(consensusAttempts, critique);
    
    // Store consensus history
    this.consensusHistory.set(critique.id, {
      individualEvaluations,
      consensusAttempts,
      finalConsensus,
      timestamp: Date.now()
    });
    
    return finalConsensus;
  }
  
  /**
   * Build evaluation prompt for individual model assessment
   */
  buildEvaluationPrompt(critique, researchContent, context) {
    return `Evaluate this academic critique using rigorous standards. Provide detailed assessment across all quality dimensions.

CRITIQUE TO EVALUATE:
"${critique.content.substring(0, 1500)}..."

ORIGINAL RESEARCH CONTEXT:
"${researchContent.substring(0, 800)}..."

RESEARCH TYPE: ${context.researchType || 'general academic'}

EVALUATION TASK:
Assess the critique across these dimensions with scores (0.0-1.0) and detailed reasoning:

1. RELEVANCE: How directly does the critique address the research's core arguments and claims?
2. DEPTH: How thorough and comprehensive is the analysis? Does it explore implications?
3. ACCURACY: Are factual claims, citations, and methodological assessments correct?
4. CONSTRUCTIVENESS: Does it offer actionable improvements alongside criticisms?
5. NOVELTY: Does it provide fresh insights or perspectives not commonly raised?
6. CLARITY: Is the critique well-structured, clear, and logically organized?

Provide your evaluation in this EXACT JSON format:
{
  "scores": {
    "relevance": 0.X,
    "depth": 0.X,
    "accuracy": 0.X,
    "constructiveness": 0.X,
    "novelty": 0.X,
    "clarity": 0.X
  },
  "reasoning": "Detailed explanation of your assessment across all dimensions...",
  "confidence": 0.X,
  "key_strengths": ["strength1", "strength2", "strength3"],
  "key_weaknesses": ["weakness1", "weakness2", "weakness3"],
  "domain_expertise_required": "high|medium|low",
  "overall_assessment": "Brief overall judgment of critique quality"
}

CRITICAL: Base scores on evidence, not impressions. Explain your reasoning thoroughly.`;
  }

  /**
   * Get consensus attempts from multiple models
   */
  async getConsensusAttempts(critique, individualEvaluations) {
    const consensusPrompt = this.buildConsensusPrompt(critique, individualEvaluations);
    
    const consensusPromises = Object.keys(individualEvaluations)
      .filter(model => !individualEvaluations[model].error)
      .map(async (model) => {
        try {
          const consensus = await this.runConsensusBuilding(consensusPrompt, model);
          return { model, consensus };
        } catch (error) {
          logger.error(`Consensus building failed for ${model}:`, error);
          return { model, error: error.message };
        }
      });
    
    const results = await Promise.all(consensusPromises);
    
    const consensusAttempts = {};
    results.forEach(({ model, consensus, error }) => {
      if (error) {
        consensusAttempts[model] = { error };
      } else {
        consensusAttempts[model] = consensus;
      }
    });
    
    return consensusAttempts;
  }
  
  /**
   * Build consensus prompt for LLM-mediated consensus
   */
  buildConsensusPrompt(critique, individualEvaluations) {
    return `You are participating in a consensus-building process to evaluate this academic critique. Analyze the individual evaluations and build evidence-based consensus.

CRITIQUE BEING EVALUATED:
"${critique.content.substring(0, 1000)}..."

INDIVIDUAL EVALUATIONS:
${JSON.stringify(individualEvaluations, null, 2)}

CONSENSUS TASK:
Analyze the individual evaluations and build a consensus assessment. Focus on:

1. AREAS OF AGREEMENT: Where do all evaluators agree?
2. AREAS OF DISAGREEMENT: Where do evaluations conflict and why?
3. RESOLUTION STRATEGY: How should conflicts be resolved based on evidence?
4. CONFIDENCE WEIGHTING: Which evaluator seems most confident/accurate for each dimension?

Provide your consensus in this EXACT format:
{
  "consensus_scores": {
    "relevance": 0.X,
    "depth": 0.X,
    "accuracy": 0.X,
    "constructiveness": 0.X,
    "novelty": 0.X,
    "clarity": 0.X
  },
  "consensus_reasoning": "Detailed explanation of how consensus was reached...",
  "agreement_areas": ["list of areas where all evaluators agreed"],
  "resolved_conflicts": [
    {
      "dimension": "accuracy",
      "conflict": "Claude rated 0.9, GPT-4 rated 0.7",
      "resolution": "Settled on 0.8 because...",
      "reasoning": "Explanation of why this resolution makes sense"
    }
  ],
  "confidence_level": 0.X,
  "minority_opinions": ["Important dissenting views that should be noted"]
}

CRITICAL: Base consensus on EVIDENCE and REASONING, not arbitrary averaging.`;
  }

  /**
   * Run consensus building with specific model
   */
  async runConsensusBuilding(consensusPrompt, model) {
    let response;
    if (model === 'claude') {
      response = await this.providers.anthropic.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 2500,
        temperature: 0.2,
        system: 'You are an expert in academic consensus building and evidence-based evaluation.',
        messages: [{ role: 'user', content: consensusPrompt }]
      });
      
      return JSON.parse(response.content[0].text);
    } else if (model === 'gpt4') {
      response = await this.providers.openai.chat.completions.create({
        model: 'gpt-4-turbo',
        messages: [
          { role: 'system', content: 'You are an expert in academic consensus building and evidence-based evaluation.' },
          { role: 'user', content: consensusPrompt }
        ],
        temperature: 0.2,
        max_tokens: 2500
      });
      
      return JSON.parse(response.choices[0].message.content);
    }
    
    throw new Error(`Unsupported consensus model: ${model}`);
  }

  /**
   * Build meta-consensus (consensus on consensus)
   */
  async buildMetaConsensus(consensusAttempts, critique) {
    const metaPrompt = `Three AI systems have independently built consensus assessments. Synthesize these into a final consensus.

CONSENSUS ATTEMPT 1:
${JSON.stringify(consensusAttempts.claude || {}, null, 2)}

CONSENSUS ATTEMPT 2:
${JSON.stringify(consensusAttempts.gpt4 || {}, null, 2)}

META-CONSENSUS TASK:
1. IDENTIFY CONVERGENCE: Where do consensus attempts agree?
2. RESOLVE REMAINING CONFLICTS: Use evidence-based reasoning
3. ASSESS CONSENSUS QUALITY: How confident should we be?

Final consensus format:
{
  "final_scores": {
    "relevance": 0.X,
    "depth": 0.X,
    "accuracy": 0.X,
    "constructiveness": 0.X,
    "novelty": 0.X,
    "clarity": 0.X
  },
  "consensus_strength": "strong|moderate|weak",
  "convergence_areas": ["areas where all agreed"],
  "final_reasoning": "Complete explanation of final consensus...",
  "overall_confidence": 0.X,
  "consensus_notes": "Any important caveats or limitations"
}`;

    // Use Claude for meta-consensus (strongest philosophical reasoning)
    const response = await this.providers.anthropic.messages.create({
      model: 'claude-3-5-sonnet-20241022',
      max_tokens: 2000,
      temperature: 0.1,
      system: 'You are an expert in meta-analysis and final consensus building.',
      messages: [{ role: 'user', content: metaPrompt }]
    });
    
    return JSON.parse(response.content[0].text);
  }

  /**
   * Update critic performance tracking with consensus results
   */
  async updateCriticPerformance(criticId, consensus, context) {
    if (!this.criticPerformance.has(criticId)) {
      this.criticPerformance.set(criticId, {
        totalCritiques: 0,
        averageScores: {},
        trendData: [],
        adaptationHistory: [],
        lastUpdated: Date.now()
      });
    }
    
    const performance = this.criticPerformance.get(criticId);
    performance.totalCritiques++;
    
    // Update rolling averages with consensus scores
    const consensusScores = consensus.final_scores || consensus.consensus_scores || {};
    for (const [metric, score] of Object.entries(consensusScores)) {
      if (!performance.averageScores[metric]) {
        performance.averageScores[metric] = score;
      } else {
        // Exponential moving average
        performance.averageScores[metric] = 
          0.9 * performance.averageScores[metric] + 0.1 * score;
      }
    }
    
    // Add to trend data
    performance.trendData.push({
      timestamp: Date.now(),
      scores: { ...consensusScores },
      consensus_strength: consensus.consensus_strength,
      confidence: consensus.overall_confidence,
      context: context.researchType || 'unknown'
    });
    
    // Keep only last 100 data points
    if (performance.trendData.length > 100) {
      performance.trendData = performance.trendData.slice(-100);
    }
    
    performance.lastUpdated = Date.now();
    
    // Check if adaptation is needed
    await this.checkAdaptationNeeded(criticId, performance);
  }
  
  /**
   * Check if critic adaptation is needed (using consensus scores)
   */
  async checkAdaptationNeeded(criticId, performance) {
    const recentScores = performance.trendData.slice(-10);
    if (recentScores.length < 5) return;
    
    // Calculate trend using consensus-based composite scores
    const avgRecentScore = recentScores.reduce((sum, data) => {
      const compositeScore = this.calculateConsensusComposite(data.scores);
      return sum + compositeScore;
    }, 0) / recentScores.length;
    
    // Also consider consensus strength and confidence
    const avgConfidence = recentScores.reduce((sum, data) => {
      return sum + (data.confidence || 0.5);
    }, 0) / recentScores.length;
    
    // Adaptation needed if performance is declining OR confidence is low
    if (avgRecentScore < this.config.qualityThreshold || avgConfidence < 0.6) {
      await this.adaptCriticStrategy(criticId, performance);
    }
  }

  /**
   * Calculate composite score from consensus results (no arbitrary weights)
   */
  calculateConsensusComposite(scores) {
    const validScores = Object.values(scores).filter(score => typeof score === 'number');
    if (validScores.length === 0) return 0;
    
    // Simple average - let consensus handle the weighting
    return validScores.reduce((sum, score) => sum + score, 0) / validScores.length;
  }
  
  /**
   * Adapt critic strategy based on performance
   */
  async adaptCriticStrategy(criticId, performance) {
    try {
      // Analyze performance patterns
      const weakestAreas = Object.entries(performance.averageScores)
        .sort((a, b) => a[1] - b[1])
        .slice(0, 3)
        .map(([metric]) => metric);
      
      // Generate adaptive strategy
      const adaptationPrompt = `Based on this critic's performance data, suggest strategy adaptations:

Critic ID: ${criticId}
Total Critiques: ${performance.totalCritiques}
Average Scores: ${JSON.stringify(performance.averageScores, null, 2)}
Weakest Areas: ${weakestAreas.join(', ')}

Provide adaptive strategy suggestions in JSON format:
{
  "adaptations": [
    {
      "area": "methodology|approach|focus|tone",
      "currentIssue": "description of current issue",
      "adaptation": "specific adaptation strategy",
      "expectedImprovement": "expected improvement description"
    }
  ],
  "priority": "high|medium|low"
}`;

      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          { role: 'system', content: 'You are an expert in adaptive AI systems and academic critique optimization.' },
          { role: 'user', content: adaptationPrompt }
        ],
        temperature: 0.3,
        max_tokens: 800
      });
      
      const adaptationStrategy = JSON.parse(response.choices[0].message.content);
      
      // Store adaptation strategy
      this.adaptiveStrategies.set(criticId, {
        strategy: adaptationStrategy,
        implementedAt: Date.now(),
        performance: { ...performance.averageScores }
      });
      
      // Add to performance history
      performance.adaptationHistory.push({
        timestamp: Date.now(),
        strategy: adaptationStrategy,
        triggerScores: { ...performance.averageScores }
      });
      
      logger.info(`Adaptive strategy generated for critic ${criticId}`);
      
      return adaptationStrategy;
      
    } catch (error) {
      logger.error('Failed to adapt critic strategy:', error);
      return null;
    }
  }
  
  /**
   * Get optimized critic configuration
   */
  getCriticOptimization(criticId) {
    const performance = this.criticPerformance.get(criticId);
    const adaptiveStrategy = this.adaptiveStrategies.get(criticId);
    
    if (!performance || !adaptiveStrategy) {
      return null;
    }
    
    return {
      criticId,
      currentPerformance: performance.averageScores,
      adaptiveStrategy: adaptiveStrategy.strategy,
      recommendations: this.generateCriticRecommendations(performance, adaptiveStrategy)
    };
  }
  
  /**
   * Generate critic recommendations
   */
  generateCriticRecommendations(performance, adaptiveStrategy) {
    const recommendations = [];
    
    // Performance-based recommendations
    for (const [metric, score] of Object.entries(performance.averageScores)) {
      if (score < this.config.qualityThreshold) {
        recommendations.push({
          type: 'performance',
          metric,
          currentScore: score,
          target: this.config.qualityThreshold,
          suggestion: this.getMetricImprovementSuggestion(metric)
        });
      }
    }
    
    // Strategy-based recommendations
    if (adaptiveStrategy.strategy.adaptations) {
      for (const adaptation of adaptiveStrategy.strategy.adaptations) {
        recommendations.push({
          type: 'strategy',
          area: adaptation.area,
          adaptation: adaptation.adaptation,
          expectedImprovement: adaptation.expectedImprovement
        });
      }
    }
    
    return recommendations;
  }
  
  /**
   * Get optimized critic configuration based on consensus performance
   */
  getCriticOptimization(criticId) {
    const performance = this.criticPerformance.get(criticId);
    const adaptiveStrategy = this.adaptiveStrategies.get(criticId);
    
    if (!performance) {
      return null;
    }
    
    return {
      criticId,
      currentPerformance: performance.averageScores,
      adaptiveStrategy: adaptiveStrategy?.strategy || null,
      consensusHistory: this.consensusHistory.has(criticId) ? 
        Array.from(this.consensusHistory.values()).slice(-5) : [],
      recommendations: this.generateConsensusBasedRecommendations(performance)
    };
  }

  /**
   * Generate recommendations based on consensus performance
   */
  generateConsensusBasedRecommendations(performance) {
    const recommendations = [];
    
    // Identify consistently weak areas from consensus
    for (const [metric, score] of Object.entries(performance.averageScores)) {
      if (score < this.config.qualityThreshold) {
        recommendations.push({
          type: 'consensus_performance',
          metric,
          currentScore: score,
          target: this.config.qualityThreshold,
          suggestion: `Improve ${metric} based on multi-LLM consensus feedback`
        });
      }
    }
    
    // Add confidence-based recommendations
    const recentTrend = performance.trendData.slice(-5);
    const avgConfidence = recentTrend.reduce((sum, data) => 
      sum + (data.confidence || 0.5), 0) / recentTrend.length;
    
    if (avgConfidence < 0.7) {
      recommendations.push({
        type: 'consensus_confidence',
        issue: 'Low consensus confidence',
        suggestion: 'Focus on areas where evaluator models consistently disagree',
        avgConfidence
      });
    }
    
    return recommendations;
  }
  
  /**
   * Get system statistics for multi-LLM consensus system
   */
  getStatistics() {
    return {
      activeCritics: this.criticPerformance.size,
      consensusHistory: this.consensusHistory.size,
      adaptiveStrategies: this.adaptiveStrategies.size,
      availableProviders: this.availability,
      systemStatus: 'multi-llm-consensus-operational'
    };
  }
}

module.exports = MultiLLMConsensusAssessment;

