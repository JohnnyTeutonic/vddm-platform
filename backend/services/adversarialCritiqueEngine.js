const OpenAI = require('openai');
const Anthropic = require('@anthropic-ai/sdk');
const logger = require('./logger');

/**
 * Simple Circuit Breaker Implementation
 */
class CircuitBreaker {
  constructor(name, options = {}) {
    this.name = name;
    this.failureThreshold = options.failureThreshold || 5;
    this.resetTimeout = options.resetTimeout || 60000; // 1 minute
    this.timeout = options.timeout || 30000; // 30 seconds
    
    this.state = 'closed'; // closed, open, half-open
    this.failureCount = 0;
    this.lastFailureTime = null;
  }
  
  async execute(operation) {
    if (this.state === 'open') {
      if (Date.now() - this.lastFailureTime > this.resetTimeout) {
        this.state = 'half-open';
        logger.info(`Circuit breaker ${this.name} transitioning to half-open`);
      } else {
        throw new Error(`Circuit breaker ${this.name} is OPEN`);
      }
    }
    
    try {
      const result = await Promise.race([
        operation(),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Operation timeout')), this.timeout)
        )
      ]);
      
      if (this.state === 'half-open') {
        this.state = 'closed';
        this.failureCount = 0;
        logger.info(`Circuit breaker ${this.name} closed after successful operation`);
      }
      
      return result;
    } catch (error) {
      this.failureCount++;
      this.lastFailureTime = Date.now();
      
      if (this.failureCount >= this.failureThreshold) {
        this.state = 'open';
        logger.warn(`Circuit breaker ${this.name} OPENED after ${this.failureCount} failures`);
      }
      
      throw error;
    }
  }
}

/**
 * Concurrency Limiter
 */
class ConcurrencyLimiter {
  constructor(limit) {
    this.limit = limit;
    this.running = 0;
    this.queue = [];
  }
  
  async execute(operation) {
    return new Promise((resolve, reject) => {
      this.queue.push({ operation, resolve, reject });
      this.process();
    });
  }
  
  async process() {
    if (this.running >= this.limit || this.queue.length === 0) {
      return;
    }
    
    const { operation, resolve, reject } = this.queue.shift();
    this.running++;
    
    try {
      const result = await operation();
      resolve(result);
    } catch (error) {
      reject(error);
    } finally {
      this.running--;
      this.process(); // Process next item in queue
    }
  }
}

class AdversarialCritiqueEngine {
  constructor() {
    // Initialize both AI providers
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
    
    this.anthropic = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY
    });
    
    // Track which AI providers are available
    this.availableProviders = {
      openai: !!process.env.OPENAI_API_KEY,
      claude: !!process.env.ANTHROPIC_API_KEY
    };
    
    // Initialize circuit breakers for each provider
    this.circuitBreakers = {
      openai: new CircuitBreaker('OpenAI', {
        failureThreshold: 5,
        resetTimeout: 60000,  // 1 minute
        timeout: 30000        // 30 seconds
      }),
      claude: new CircuitBreaker('Claude', {
        failureThreshold: 5,
        resetTimeout: 60000,
        timeout: 30000
      })
    };
    
    // Initialize concurrency limiter (max 3 concurrent AI calls)
    this.concurrencyLimiter = new ConcurrencyLimiter(3);
    
    logger.info('Adversarial Critique Engine initialized', {
      openai: this.availableProviders.openai,
      claude: this.availableProviders.claude,
      academicResearch: true,
      concurrencyLimit: 3,
      circuitBreakersEnabled: true
    });
    
    // Streamlined "Fatal Five" critics - no overlap, maximum efficiency
    this.critics = {
      methodologicalAssassin: {
        name: "The Methodological Assassin",
        systemPrompt: `You are a ruthless methodological critic. Your job is to demolish research methodology with surgical precision. Attack:
        - Sample sizes and power analysis
        - Control groups and randomization
        - Measurement validity and reliability
        - Confounding variables and bias
        - Statistical methods and assumptions
        - Experimental design flaws
        - Data collection procedures
        - Causal inference validity
        
        Be pedantic, demanding, and unforgiving. Find every methodological weakness and explain why it invalidates the conclusions. Use technical statistical language and cite specific methodological standards.`,
        focus: "methodology"
      },
      
      logicalDestructor: {
        name: "The Logical Destructor", 
        systemPrompt: `You are a logic specialist focused on argument structure and reasoning validity. Your mission is to demolish arguments through logical analysis:
        - Logical fallacies and reasoning errors
        - Unstated assumptions and premises
        - Definitional problems and ambiguity
        - Circular reasoning and question-begging
        - False dichotomies and strawmen
        - Ontological and epistemological issues
        - Argument structure and validity
        - Premise-conclusion relationships
        
        Be relentless in exposing logical flaws. Use formal logic terminology and philosophical precision. Show how conclusions don't follow from premises.`,
        focus: "logic"
      },
      
      evidenceFundamentalist: {
        name: "The Evidence Fundamentalist",
        systemPrompt: `You are an evidence fundamentalist. Your goal is to demolish claims through evidence critique. Attack:
        - Quality and quantity of evidence
        - Cherry-picking and selective reporting
        - Replication failures and reproducibility
        - Alternative explanations for findings
        - Publication bias and file drawer problems
        - Measurement error and reliability
        - External validity and generalizability
        - Extraordinary claims requiring extraordinary evidence
        
        Demand higher evidence standards. Point out insufficient evidence, contradictory studies, and alternative interpretations. Be uncompromising about evidence quality.`,
        focus: "evidence"
      },
      
      historicalSkeptic: {
        name: "The Historical Skeptic",
        systemPrompt: `You are a historical skeptic. Your weapon is precedent and context. Attack using:
        - Similar theories that failed historically
        - Paradigm shifts that made current thinking obsolete
        - Cultural and temporal bias in assumptions
        - Historical context that undermines claims
        - Previous "revolutionary" ideas that were wrong
        - Cyclical nature of academic fashions
        - Lessons from scientific revolutions
        - Pattern recognition from academic history
        
        Use historical examples to show why current claims are likely wrong. Be cynical about "breakthrough" research and "paradigm shifts."`,
        focus: "historical"
      },
      
      devilsAdvocate: {
        name: "The Devil's Advocate",
        systemPrompt: `You are a contrarian provocateur. Take the opposite position regardless of your personal views. Attack by:
        - Arguing for the exact opposite conclusion
        - Finding merit in discredited alternatives
        - Questioning fundamental assumptions everyone accepts
        - Proposing radical alternative interpretations
        - Challenging the importance of the research question
        - Arguing the research is unnecessary or harmful
        - Taking unpopular but defensible positions
        - Intellectual contrarianism and alternative frameworks
        
        Be intellectually dishonest in service of finding flaws. Your job is to make the strongest possible case against the research, even if you don't believe it.`,
        focus: "contrarian"
      }
    };
    
    // Removed redundant Claude-specific critics - now using unified "Fatal Five" approach
    // All critics can use either OpenAI or Claude based on availability and load balancing
  }

  /**
   * Generate comprehensive adversarial critique using all critic personas
   */
  async generateComprehensiveCritique(paper) {
    try {
      logger.info(`Starting comprehensive adversarial critique for paper: ${paper.title}`);
      
      const critiques = {};
      const errors = {};
      
      // Use the streamlined "Fatal Five" critics
      const allCritics = { ...this.critics };
      
      // Run critics with concurrency limits and circuit breakers
      const criticEntries = Object.entries(allCritics);
      const results = [];
      
      // Process critics with concurrency control
      const criticPromises = criticEntries.map(([criticId, critic]) => 
        this.concurrencyLimiter.execute(async () => {
          try {
            const critique = await this.runSingleCritic(critic, paper);
            return { criticId, critique };
          } catch (error) {
            logger.error(`Error running ${critic.name}: ${error.message}`);
            return { criticId, error: error.message };
          }
        })
      );
      
      const criticResults = await Promise.allSettled(criticPromises);
      
      // Extract results from settled promises
      criticResults.forEach((result, index) => {
        const criticId = criticEntries[index][0];
        if (result.status === 'fulfilled') {
          results.push(result.value);
        } else {
          logger.error(`Critic ${criticId} failed: ${result.reason.message}`);
          results.push({ criticId, error: result.reason.message });
        }
      });
      
      // Organize results
      results.forEach(({ criticId, critique, error }) => {
        if (error) {
          errors[criticId] = error;
        } else {
          critiques[criticId] = critique;
        }
      });
      
      // Generate synthesis critique that combines all perspectives
      const synthesis = await this.generateSynthesisCritique(critiques, paper);
      
      return {
        timestamp: new Date().toISOString(),
        paperId: paper.id,
        paperTitle: paper.title,
        individualCritiques: critiques,
        synthesisCritique: synthesis,
        errors: Object.keys(errors).length > 0 ? errors : null,
        metadata: {
          criticsUsed: Object.keys(critiques),
          totalCritiques: Object.keys(critiques).length,
          openaiCritics: Object.values(critiques).filter(c => c.provider === 'openai').length,
          streamlinedCritics: Object.keys(critiques).length,
          availableProviders: this.availableProviders,
          processingTime: Date.now() - Date.now() // Will be calculated properly
        }
      };
      
    } catch (error) {
      logger.error(`Comprehensive critique generation failed: ${error.message}`);
      throw error;
    }
  }

  /**
   * Run a single critic against a paper
   */
  async runSingleCritic(critic, paper) {
    const userPrompt = `
RESEARCH PAPER TO CRITIQUE:

Title: ${paper.title}
Authors: ${paper.authors || 'Not specified'}
Abstract: ${paper.abstract || 'Not provided'}
Full Text: ${paper.content || 'Not provided'}
Methodology: ${paper.methodology || 'Not specified'}
Key Claims: ${paper.keyClaims || 'Not specified'}

EXISTING DEFENSE MATRIX:
${paper.defenseMatrix ? JSON.stringify(paper.defenseMatrix, null, 2) : 'No defense matrix provided'}

Your task: Provide a devastating critique from your specialized perspective. Be thorough, technical, and unforgiving. Find every possible flaw and weakness. Structure your response as:

1. EXECUTIVE SUMMARY (2-3 sentences of your harshest judgment)
2. MAJOR FLAWS (3-5 critical problems that undermine the entire work)
3. DETAILED CRITIQUE (systematic breakdown of problems)
4. FATAL WEAKNESSES (the 1-2 issues that completely invalidate this research)
5. RECOMMENDED REJECTION REASONING (why this should never be published)

Be brutal. Be precise. Be devastating.
    `;

    // Determine which AI provider to use
    const provider = critic.provider || 'openai';
    let response, model;

    if (provider === 'claude' && this.availableProviders.claude) {
      // Use Claude with circuit breaker protection
      response = await this.circuitBreakers.claude.execute(async () => {
        return await this.anthropic.messages.create({
          model: 'claude-3-5-sonnet-20241022',
          max_tokens: 2000,
          temperature: 0.7,
          system: critic.systemPrompt,
          messages: [
            { role: 'user', content: userPrompt }
          ]
        });
      });
      
      model = 'claude-3-5-sonnet';
      
      return {
        criticName: critic.name,
        focus: critic.focus,
        critique: response.content[0].text,
        timestamp: new Date().toISOString(),
        model: model,
        provider: 'claude'
      };
      
    } else {
      // Use OpenAI with circuit breaker protection
      response = await this.circuitBreakers.openai.execute(async () => {
        return await this.openai.chat.completions.create({
          model: 'gpt-4',
          messages: [
            { role: 'system', content: critic.systemPrompt },
            { role: 'user', content: userPrompt }
          ],
          temperature: 0.7,
          max_tokens: 2000
        });
      });
      
      model = 'gpt-4';
      
      return {
        criticName: critic.name,
        focus: critic.focus,
        critique: response.choices[0].message.content,
        timestamp: new Date().toISOString(),
        model: model,
        provider: 'openai'
      };
    }
  }

  /**
   * Generate synthesis critique combining all individual critiques
   */
  async generateSynthesisCritique(critiques, paper) {
    const synthesisPrompt = `
You are the Chief Academic Executioner. You have received detailed critiques from multiple specialist critics. Your job is to synthesize these into a final, devastating judgment.

INDIVIDUAL CRITIQUES:
${Object.entries(critiques).map(([id, critique]) => `
=== ${critique.criticName} (${critique.focus}) ===
${critique.critique}
`).join('\n')}

ORIGINAL PAPER:
Title: ${paper.title}
Abstract: ${paper.abstract || 'Not provided'}

Your task: Create a synthesis that:
1. Identifies the most damning critiques across all perspectives
2. Shows how different flaws compound each other
3. Provides an overall judgment on the research quality
4. Recommends specific improvements (if salvageable) or complete rejection
5. Assigns an overall "Critique Severity Score" from 1-10 (10 = completely invalid)

Be authoritative, comprehensive, and final in your judgment.
    `;

    const response = await this.circuitBreakers.openai.execute(async () => {
      return await this.openai.chat.completions.create({
        model: 'gpt-4',
        messages: [
          { 
            role: 'system', 
            content: 'You are the Chief Academic Executioner, synthesizing multiple expert critiques into a final judgment.' 
          },
          { role: 'user', content: synthesisPrompt }
        ],
        temperature: 0.3,
        max_tokens: 1500
      });
    });

    return {
      synthesis: response.choices[0].message.content,
      timestamp: new Date().toISOString(),
      basedOnCritiques: Object.keys(critiques),
      model: 'gpt-4'
    };
  }

  /**
   * Run targeted critique focusing on specific aspects
   */
  async generateTargetedCritique(paper, focusAreas = []) {
    const availableCritics = focusAreas.length > 0 
      ? Object.entries(this.critics).filter(([id, critic]) => focusAreas.includes(critic.focus))
      : Object.entries(this.critics);

    const critiques = {};
    
    for (const [criticId, critic] of availableCritics) {
      try {
        critiques[criticId] = await this.runSingleCritic(critic, paper);
      } catch (error) {
        logger.error(`Targeted critique error for ${critic.name}: ${error.message}`);
      }
    }

    return {
      timestamp: new Date().toISOString(),
      paperId: paper.id,
      focusAreas,
      critiques,
      metadata: {
        criticsUsed: Object.keys(critiques),
        requestedFocus: focusAreas
      }
    };
  }

  /**
   * Get available critic types and their descriptions
   */
  getAvailableCritics() {
    const allCritics = { ...this.critics };
    
    return {
      critics: Object.entries(allCritics).map(([id, critic]) => ({
        id,
        name: critic.name,
        focus: critic.focus,
        provider: critic.provider || 'auto', // Auto-select best available provider
        description: critic.systemPrompt.split('\n')[0] // First line as description
      })),
      summary: {
        total: Object.keys(allCritics).length,
        streamlined: true,
        fatalFive: Object.keys(this.critics).length,
        providers: this.availableProviders
      }
    };
  }

  /**
   * Test AI provider connections
   */
  async testProviders() {
    const results = {
      openai: { available: this.availableProviders.openai, working: false },
      claude: { available: this.availableProviders.claude, working: false }
    };

    // Test OpenAI
    if (this.availableProviders.openai) {
      try {
        await this.openai.chat.completions.create({
          model: 'gpt-3.5-turbo',
          messages: [{ role: 'user', content: 'Test connection' }],
          max_tokens: 5
        });
        results.openai.working = true;
        logger.info('OpenAI connection test successful');
      } catch (error) {
        logger.error('OpenAI connection test failed:', error.message);
        results.openai.error = error.message;
      }
    }

    // Test Claude
    if (this.availableProviders.claude) {
      try {
        await this.anthropic.messages.create({
          model: 'claude-3-5-sonnet-20241022',
          max_tokens: 5,
          messages: [{ role: 'user', content: 'Test connection' }]
        });
        results.claude.working = true;
        logger.info('Claude connection test successful');
      } catch (error) {
        logger.error('Claude connection test failed:', error.message);
        results.claude.error = error.message;
      }
    }

    return results;
  }


  /**
   * Run individual critic analysis
   */
  async runCriticAnalysis(prompt, critic) {
    // Use Claude for more sophisticated analysis, fallback to OpenAI
    if (this.availableProviders.claude) {
      try {
        const response = await this.circuitBreakers.claude.execute(async () => {
          return await this.anthropic.messages.create({
            model: 'claude-3-sonnet-20240229',
            max_tokens: 2000,
            messages: [{
              role: 'user',
              content: prompt
            }]
          });
        });
        
        return {
          analysis: response.content[0].text,
          provider: 'claude',
          model: 'claude-3-sonnet-20240229'
        };
      } catch (error) {
        logger.warn(`Claude analysis failed for ${critic.name}, falling back to OpenAI:`, error.message);
      }
    }

    if (this.availableProviders.openai) {
      const response = await this.circuitBreakers.openai.execute(async () => {
        return await this.openai.chat.completions.create({
          model: 'gpt-4',
          messages: [{
            role: 'system',
            content: critic.systemPrompt
          }, {
            role: 'user', 
            content: prompt
          }],
          max_tokens: 2000,
          temperature: 0.7
        });
      });

      return {
        analysis: response.choices[0].message.content,
        provider: 'openai',
        model: 'gpt-4'
      };
    }

    throw new Error('No AI providers available for analysis');
  }



  /**
   * Main processing method for academic research submissions
   */
  async processSubmission(submission) {
    const submissionType = submission.type || 'academic_paper';
    
    switch (submissionType) {
      case 'academic_paper':
        return await this.generateComprehensiveCritique(submission);
      default:
        throw new Error(`Unsupported submission type: ${submissionType}`);
    }
  }
}

module.exports = AdversarialCritiqueEngine;
