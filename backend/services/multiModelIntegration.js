const OpenAI = require('openai');
const Anthropic = require('@anthropic-ai/sdk');
const logger = require('./logger');

/**
 * Multi-Model Integration Service
 * Integrates multiple AI models for specialized analysis domains
 */
class MultiModelIntegration {
  constructor() {
    // Initialize AI providers
    this.providers = {
      openai: new OpenAI({ apiKey: process.env.OPENAI_API_KEY }),
      anthropic: new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }),
      // Add more providers as needed
    };

    // Track provider availability
    this.availability = {
      openai: !!process.env.OPENAI_API_KEY,
      anthropic: !!process.env.ANTHROPIC_API_KEY,
    };

    // Define specialized analysis domains and optimal models
    this.analysisSpecializations = {
      philosophical_analysis: {
        primary: 'anthropic',
        fallback: 'openai',
        model: 'claude-3-5-sonnet-20241022',
        temperature: 0.2,
        maxTokens: 3000,
        systemPrompt: `You are a world-class philosopher specializing in consciousness studies, philosophy of mind, and analytical philosophy. Your expertise includes:
        - Rigorous logical analysis and argument structure
        - Deep knowledge of philosophical traditions and debates
        - Ability to identify subtle conceptual confusions
        - Expertise in phenomenology, functionalism, and materialism
        - Understanding of the hard problem of consciousness
        
        Provide thorough, technically precise philosophical analysis with proper citations and logical rigor.`
      },

      methodological_analysis: {
        primary: 'openai',
        fallback: 'anthropic', 
        model: 'gpt-4-turbo',
        temperature: 0.1,
        maxTokens: 2500,
        systemPrompt: `You are a methodological expert with deep knowledge of research design, statistical analysis, and empirical validation. Your specializations include:
        - Experimental design and control procedures
        - Statistical power analysis and effect sizes
        - Bias detection and confounding variables
        - Replication and reproducibility standards
        - Meta-analysis and systematic reviews
        
        Provide precise methodological critique with specific recommendations for improvement.`
      },

      empirical_analysis: {
        primary: 'openai',
        fallback: 'anthropic',
        model: 'gpt-4-turbo',
        temperature: 0.15,
        maxTokens: 2500,
        systemPrompt: `You are an empirical research specialist with expertise in evidence evaluation, data analysis, and scientific validation. Your focus areas include:
        - Evidence quality assessment and hierarchy
        - Data interpretation and statistical significance
        - Publication bias and selective reporting
        - Cross-study validation and meta-analysis
        - Experimental vs observational evidence
        
        Provide rigorous empirical analysis with attention to evidence strength and limitations.`
      },

      logical_analysis: {
        primary: 'anthropic',
        fallback: 'openai',
        model: 'claude-3-5-sonnet-20241022',
        temperature: 0.1,
        maxTokens: 2000,
        systemPrompt: `You are a logic specialist with expertise in formal and informal reasoning, argument analysis, and fallacy detection. Your capabilities include:
        - Formal logic and proof structures
        - Informal fallacy identification
        - Argument validity and soundness
        - Causal reasoning and inference
        - Consistency and contradiction detection
        
        Provide precise logical analysis with formal notation where appropriate.`
      },

      technical_analysis: {
        primary: 'openai',
        fallback: 'anthropic',
        model: 'gpt-4-turbo',
        temperature: 0.1,
        maxTokens: 3000,
        systemPrompt: `You are a technical analysis expert with deep knowledge of computational systems, algorithms, and implementation details. Your expertise covers:
        - Algorithm design and complexity analysis
        - System architecture and scalability
        - Performance optimization and bottlenecks
        - Security vulnerabilities and attack vectors
        - Code quality and maintainability
        
        Provide detailed technical analysis with specific recommendations and best practices.`
      },

      linguistic_analysis: {
        primary: 'anthropic',
        fallback: 'openai',
        model: 'claude-3-5-sonnet-20241022',
        temperature: 0.2,
        maxTokens: 2000,
        systemPrompt: `You are a linguistic analysis expert specializing in academic writing, argumentation structure, and communication clarity. Your focus includes:
        - Argument structure and flow
        - Clarity and precision of expression
        - Academic writing conventions
        - Rhetorical effectiveness
        - Ambiguity and vagueness detection
        
        Provide comprehensive linguistic analysis with suggestions for improved clarity and precision.`
      },

      historical_analysis: {
        primary: 'anthropic',
        fallback: 'openai',
        model: 'claude-3-5-sonnet-20241022',
        temperature: 0.3,
        maxTokens: 2500,
        systemPrompt: `You are a historical analysis expert with deep knowledge of intellectual history, scientific revolutions, and paradigm shifts. Your expertise includes:
        - History of ideas and conceptual development
        - Scientific revolution patterns and precedents
        - Failed theories and why they were abandoned
        - Cultural and temporal context of ideas
        - Lessons from past paradigm shifts
        
        Provide historical perspective that illuminates current debates and potential pitfalls.`
      },

      synthesis_analysis: {
        primary: 'anthropic',
        fallback: 'openai',
        model: 'claude-3-5-sonnet-20241022',
        temperature: 0.25,
        maxTokens: 3500,
        systemPrompt: `You are a synthesis expert capable of integrating multiple perspectives and analyses into coherent, comprehensive assessments. Your capabilities include:
        - Cross-domain integration and pattern recognition
        - Identifying convergent and divergent findings
        - Weighing evidence from multiple sources
        - Generating balanced, nuanced conclusions
        - Highlighting areas of uncertainty and debate
        
        Provide comprehensive synthesis that integrates multiple analytical perspectives into actionable insights.`
      }
    };

    // Model performance tracking
    this.performanceMetrics = new Map();
    this.initializePerformanceTracking();
  }

  /**
   * Initialize performance tracking for all models
   */
  initializePerformanceTracking() {
    Object.keys(this.analysisSpecializations).forEach(domain => {
      this.performanceMetrics.set(domain, {
        requests: 0,
        successes: 0,
        failures: 0,
        avgResponseTime: 0,
        avgQualityScore: 0,
        lastUsed: null
      });
    });
  }

  /**
   * Execute specialized analysis using optimal model for domain
   */
  async executeSpecializedAnalysis(domain, content, context = {}) {
    if (!this.analysisSpecializations[domain]) {
      throw new Error(`Unknown analysis domain: ${domain}`);
    }

    const spec = this.analysisSpecializations[domain];
    const startTime = Date.now();

    try {
      logger.info(`Executing ${domain} analysis using ${spec.primary} model`);

      // Try primary model first
      let result;
      try {
        result = await this.executeWithProvider(spec.primary, spec, content, context);
        result.provider = spec.primary;
        result.model = spec.model;
      } catch (primaryError) {
        logger.warn(`Primary model ${spec.primary} failed for ${domain}, trying fallback: ${primaryError.message}`);
        
        // Try fallback model
        result = await this.executeWithProvider(spec.fallback, spec, content, context);
        result.provider = spec.fallback;
        result.model = this.getModelForProvider(spec.fallback, domain);
      }

      // Track performance
      this.updatePerformanceMetrics(domain, true, Date.now() - startTime, result.qualityScore);

      return {
        domain,
        analysis: result.content,
        metadata: {
          provider: result.provider,
          model: result.model,
          responseTime: Date.now() - startTime,
          qualityScore: result.qualityScore,
          timestamp: new Date().toISOString()
        }
      };

    } catch (error) {
      this.updatePerformanceMetrics(domain, false, Date.now() - startTime, 0);
      logger.error(`Specialized analysis failed for ${domain}: ${error.message}`);
      throw error;
    }
  }

  /**
   * Execute analysis with specific provider
   */
  async executeWithProvider(provider, spec, content, context) {
    if (!this.availability[provider]) {
      throw new Error(`Provider ${provider} not available`);
    }

    const prompt = this.buildAnalysisPrompt(content, context, spec);

    switch (provider) {
      case 'openai':
        return await this.executeOpenAIAnalysis(spec, prompt);
      case 'anthropic':
        return await this.executeAnthropicAnalysis(spec, prompt);
      default:
        throw new Error(`Unknown provider: ${provider}`);
    }
  }

  /**
   * Execute analysis using OpenAI
   */
  async executeOpenAIAnalysis(spec, prompt) {
    const response = await this.providers.openai.chat.completions.create({
      model: spec.model || 'gpt-4-turbo',
      messages: [
        { role: 'system', content: spec.systemPrompt },
        { role: 'user', content: prompt }
      ],
      temperature: spec.temperature,
      max_tokens: spec.maxTokens
    });

    const content = response.choices[0].message.content;
    const qualityScore = this.assessResponseQuality(content);

    return { content, qualityScore };
  }

  /**
   * Execute analysis using Anthropic Claude
   */
  async executeAnthropicAnalysis(spec, prompt) {
    const response = await this.providers.anthropic.messages.create({
      model: spec.model || 'claude-3-5-sonnet-20241022',
      max_tokens: spec.maxTokens,
      temperature: spec.temperature,
      system: spec.systemPrompt,
      messages: [
        { role: 'user', content: prompt }
      ]
    });

    const content = response.content[0].text;
    const qualityScore = this.assessResponseQuality(content);

    return { content, qualityScore };
  }

  /**
   * Build analysis prompt with context
   */
  buildAnalysisPrompt(content, context, spec) {
    let prompt = `Please analyze the following research content:\n\n`;
    
    if (context.title) {
      prompt += `Title: ${context.title}\n`;
    }
    
    if (context.authors) {
      prompt += `Authors: ${context.authors}\n`;
    }
    
    if (context.abstract) {
      prompt += `Abstract: ${context.abstract}\n\n`;
    }

    prompt += `Content to analyze:\n${content}\n\n`;

    if (context.previousAnalyses) {
      prompt += `Previous analyses for context:\n${JSON.stringify(context.previousAnalyses, null, 2)}\n\n`;
    }

    prompt += `Please provide a comprehensive analysis focusing on your area of expertise. Structure your response with:
1. EXECUTIVE SUMMARY (key findings in 2-3 sentences)
2. DETAILED ANALYSIS (thorough examination of relevant aspects)
3. CRITICAL ISSUES (specific problems or concerns identified)
4. RECOMMENDATIONS (actionable suggestions for improvement)
5. CONFIDENCE ASSESSMENT (your confidence in the analysis and any limitations)`;

    return prompt;
  }

  /**
   * Assess response quality using heuristics
   */
  assessResponseQuality(content) {
    let score = 0.5; // Base score

    // Length assessment (optimal range)
    const length = content.length;
    if (length > 1000 && length < 4000) score += 0.1;
    else if (length < 500) score -= 0.2;

    // Structure assessment
    const hasStructure = /\d+\.\s*[A-Z]/.test(content); // Numbered sections
    if (hasStructure) score += 0.1;

    // Technical depth indicators
    const technicalTerms = [
      'methodology', 'analysis', 'evidence', 'conclusion', 'hypothesis',
      'significant', 'correlation', 'validity', 'reliability', 'bias'
    ];
    const technicalCount = technicalTerms.filter(term => 
      content.toLowerCase().includes(term)).length;
    score += Math.min(0.2, technicalCount * 0.02);

    // Specificity indicators
    const specificityPatterns = [
      /specifically/gi, /for example/gi, /in particular/gi, /such as/gi
    ];
    const specificityCount = specificityPatterns.reduce((count, pattern) => {
      const matches = content.match(pattern);
      return count + (matches ? matches.length : 0);
    }, 0);
    score += Math.min(0.1, specificityCount * 0.02);

    // Critical analysis indicators
    const criticalTerms = ['however', 'although', 'despite', 'limitation', 'weakness', 'concern'];
    const criticalCount = criticalTerms.filter(term => 
      content.toLowerCase().includes(term)).length;
    score += Math.min(0.1, criticalCount * 0.02);

    return Math.min(1.0, Math.max(0.0, score));
  }

  /**
   * Execute multi-model ensemble analysis
   */
  async executeEnsembleAnalysis(domains, content, context = {}) {
    logger.info(`Executing ensemble analysis across domains: ${domains.join(', ')}`);

    const analyses = {};
    const errors = {};

    // Execute all domain analyses in parallel
    const analysisPromises = domains.map(async (domain) => {
      try {
        const result = await this.executeSpecializedAnalysis(domain, content, context);
        return { domain, result };
      } catch (error) {
        logger.error(`Ensemble analysis failed for ${domain}: ${error.message}`);
        return { domain, error: error.message };
      }
    });

    const results = await Promise.all(analysisPromises);

    // Organize results
    results.forEach(({ domain, result, error }) => {
      if (error) {
        errors[domain] = error;
      } else {
        analyses[domain] = result;
      }
    });

    // Generate ensemble synthesis
    const synthesis = await this.generateEnsembleSynthesis(analyses, context);

    return {
      timestamp: new Date().toISOString(),
      domains: domains,
      individualAnalyses: analyses,
      ensembleSynthesis: synthesis,
      errors: Object.keys(errors).length > 0 ? errors : null,
      metadata: {
        totalDomains: domains.length,
        successfulAnalyses: Object.keys(analyses).length,
        failedAnalyses: Object.keys(errors).length,
        averageQualityScore: this.calculateAverageQuality(analyses),
        processingTime: Date.now() - Date.now() // Will be calculated properly
      }
    };
  }

  /**
   * Generate synthesis from multiple domain analyses
   */
  async generateEnsembleSynthesis(analyses, context) {
    if (Object.keys(analyses).length === 0) {
      return { synthesis: 'No successful analyses to synthesize', confidence: 0 };
    }

    const synthesisPrompt = `You are tasked with synthesizing multiple specialized analyses into a comprehensive assessment. 

INDIVIDUAL ANALYSES:
${Object.entries(analyses).map(([domain, analysis]) => `
=== ${domain.toUpperCase()} ANALYSIS ===
${analysis.analysis}
`).join('\n')}

SYNTHESIS REQUIREMENTS:
1. CONVERGENT FINDINGS: Identify where multiple analyses agree
2. DIVERGENT PERSPECTIVES: Highlight where analyses differ and why
3. INTEGRATED ASSESSMENT: Provide overall quality and validity assessment
4. CRITICAL SYNTHESIS: Identify the most important issues across all domains
5. ACTIONABLE RECOMMENDATIONS: Prioritize recommendations from all analyses
6. CONFIDENCE RATING: Assess confidence in the integrated findings (0-1 scale)

Provide a comprehensive synthesis that leverages the strengths of each specialized analysis.`;

    try {
      const synthesisResult = await this.executeSpecializedAnalysis(
        'synthesis_analysis', 
        synthesisPrompt, 
        context
      );

      return {
        synthesis: synthesisResult.analysis,
        confidence: synthesisResult.metadata.qualityScore,
        basedOnDomains: Object.keys(analyses),
        synthesisMetadata: synthesisResult.metadata
      };
    } catch (error) {
      logger.error(`Ensemble synthesis failed: ${error.message}`);
      return {
        synthesis: 'Synthesis generation failed, but individual analyses are available',
        confidence: 0,
        error: error.message
      };
    }
  }

  /**
   * Get optimal model for provider and domain
   */
  getModelForProvider(provider, domain) {
    const spec = this.analysisSpecializations[domain];
    if (spec.primary === provider) {
      return spec.model;
    }
    
    // Return default models for fallback
    switch (provider) {
      case 'openai': return 'gpt-4-turbo';
      case 'anthropic': return 'claude-3-5-sonnet-20241022';
      default: return 'unknown';
    }
  }

  /**
   * Update performance metrics for a domain
   */
  updatePerformanceMetrics(domain, success, responseTime, qualityScore) {
    const metrics = this.performanceMetrics.get(domain);
    if (!metrics) return;

    metrics.requests++;
    if (success) {
      metrics.successes++;
      metrics.avgResponseTime = (metrics.avgResponseTime * (metrics.successes - 1) + responseTime) / metrics.successes;
      metrics.avgQualityScore = (metrics.avgQualityScore * (metrics.successes - 1) + qualityScore) / metrics.successes;
    } else {
      metrics.failures++;
    }
    metrics.lastUsed = new Date().toISOString();
  }

  /**
   * Calculate average quality score across analyses
   */
  calculateAverageQuality(analyses) {
    const scores = Object.values(analyses).map(a => a.metadata.qualityScore);
    return scores.length > 0 ? scores.reduce((sum, score) => sum + score, 0) / scores.length : 0;
  }

  /**
   * Get performance metrics for all domains
   */
  getPerformanceMetrics() {
    const metrics = {};
    this.performanceMetrics.forEach((value, key) => {
      metrics[key] = { ...value };
    });
    return {
      domainMetrics: metrics,
      providerAvailability: this.availability,
      totalRequests: Object.values(metrics).reduce((sum, m) => sum + m.requests, 0),
      overallSuccessRate: this.calculateOverallSuccessRate(metrics)
    };
  }

  /**
   * Calculate overall success rate
   */
  calculateOverallSuccessRate(metrics) {
    const totals = Object.values(metrics).reduce((acc, m) => {
      acc.successes += m.successes;
      acc.requests += m.requests;
      return acc;
    }, { successes: 0, requests: 0 });

    return totals.requests > 0 ? totals.successes / totals.requests : 0;
  }

  /**
   * Get available analysis domains
   */
  getAvailableDomains() {
    return {
      domains: Object.keys(this.analysisSpecializations),
      specializations: Object.entries(this.analysisSpecializations).map(([domain, spec]) => ({
        domain,
        primaryProvider: spec.primary,
        fallbackProvider: spec.fallback,
        model: spec.model,
        description: spec.systemPrompt.split('\n')[0]
      }))
    };
  }

  /**
   * Test all provider connections
   */
  async testProviderConnections() {
    const results = {};

    for (const [provider, available] of Object.entries(this.availability)) {
      results[provider] = { available, working: false };
      
      if (!available) continue;

      try {
        const testContent = 'Test connection';
        const testSpec = {
          systemPrompt: 'You are a test assistant.',
          temperature: 0.1,
          maxTokens: 10
        };

        await this.executeWithProvider(provider, testSpec, testContent, {});
        results[provider].working = true;
        logger.info(`${provider} connection test successful`);
      } catch (error) {
        logger.error(`${provider} connection test failed: ${error.message}`);
        results[provider].error = error.message;
      }
    }

    return results;
  }
}

module.exports = MultiModelIntegration;
