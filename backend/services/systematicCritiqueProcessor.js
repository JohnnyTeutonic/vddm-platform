const AdversarialCritiqueEngine = require('./adversarialCritiqueEngine');
const ResearchValidator = require('./researchValidator');
const RealTimeCollaborationService = require('./realTimeCollaboration');
const logger = require('./logger');
const db = require('../database/connection');

/**
 * Systematic Critique Processor - Orchestrates comprehensive critique workflows
 * Implements systematic rather than ad-hoc critique processes
 */
class SystematicCritiqueProcessor {
  constructor() {
    this.adversarialEngine = new AdversarialCritiqueEngine();
    this.validator = new ResearchValidator();
    this.collaborationService = new RealTimeCollaborationService();
    
    // Define systematic critique workflows
    this.critiqueWorkflows = {
      consciousness_research: {
        phases: [
          'philosophical_analysis',
          'methodological_review', 
          'empirical_validation',
          'logical_consistency',
          'defense_matrix_construction',
          'peer_review_simulation'
        ],
        requiredCritics: ['philosopher', 'methodologist', 'empiricist', 'logicalDestructor'],
        minimumIterations: 3,
        maximumIterations: 8,  // CRITICAL: Prevent infinite loops
        convergenceThreshold: 0.95
      },
      
      technical_research: {
        phases: [
          'technical_accuracy',
          'implementation_review',
          'performance_analysis', 
          'security_assessment',
          'scalability_evaluation',
          'documentation_review'
        ],
        requiredCritics: ['methodologist', 'empiricist', 'devilsAdvocate'],
        minimumIterations: 2,
        maximumIterations: 6,  // CRITICAL: Prevent infinite loops
        convergenceThreshold: 0.90
      },
      
      general_academic: {
        phases: [
          'literature_review',
          'methodology_assessment',
          'evidence_evaluation',
          'logical_analysis',
          'reproducibility_check'
        ],
        requiredCritics: ['methodologist', 'empiricist', 'philosopher'],
        minimumIterations: 2,
        maximumIterations: 5,  // CRITICAL: Prevent infinite loops
        convergenceThreshold: 0.85
      }
    };
  }

  /**
   * Execute systematic critique process for a research submission
   */
  async processSystematicCritique(submission, workflowType = 'general_academic') {
    logger.info(`Starting systematic critique process for: ${submission.title}`);
    
    const workflow = this.critiqueWorkflows[workflowType];
    if (!workflow) {
      throw new Error(`Unknown workflow type: ${workflowType}`);
    }

    const critiqueSession = {
      id: `systematic_${Date.now()}`,
      submissionId: submission.id,
      workflowType,
      startTime: new Date().toISOString(),
      phases: [],
      currentPhase: 0,
      status: 'in_progress',
      convergenceScore: 0,
      iterations: 0
    };

    // CRITICAL: Add global timeout protection (30 minutes max)
    const GLOBAL_TIMEOUT = 30 * 60 * 1000; // 30 minutes
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => {
        reject(new Error(`Systematic critique timed out after ${GLOBAL_TIMEOUT / 1000} seconds`));
      }, GLOBAL_TIMEOUT);
    });

    try {
      // Race the critique process against global timeout
      const critiqueProcess = async () => {
        // Execute each phase systematically
        for (let phaseIndex = 0; phaseIndex < workflow.phases.length; phaseIndex++) {
          const phaseName = workflow.phases[phaseIndex];
          critiqueSession.currentPhase = phaseIndex;
          
          logger.info(`Executing phase ${phaseIndex + 1}/${workflow.phases.length}: ${phaseName}`);
          
          const phaseResult = await this.executePhase(
            submission, 
            phaseName, 
            workflow,
            critiqueSession
          );
          
          critiqueSession.phases.push(phaseResult);
          
          // Check if we need to iterate based on convergence (FIXED: Added maximum iteration limit)
          if (phaseResult.convergenceScore < workflow.convergenceThreshold && 
              critiqueSession.iterations < workflow.minimumIterations &&
              critiqueSession.iterations < workflow.maximumIterations) {
            logger.info(`Phase ${phaseName} requires iteration (score: ${phaseResult.convergenceScore}, iteration: ${critiqueSession.iterations}/${workflow.maximumIterations})`);
            await this.iteratePhase(submission, phaseName, workflow, critiqueSession);
          } else if (critiqueSession.iterations >= workflow.maximumIterations) {
            logger.warn(`Phase ${phaseName} reached maximum iterations (${workflow.maximumIterations}) without convergence. Proceeding anyway.`);
          }
        }

        // Final synthesis and validation
        const finalSynthesis = await this.generateFinalSynthesis(critiqueSession, submission);
        critiqueSession.finalSynthesis = finalSynthesis;
        critiqueSession.status = 'completed';
        critiqueSession.endTime = new Date().toISOString();

        // Save systematic critique results
        await this.saveCritiqueSession(critiqueSession);

        return critiqueSession;
      };

      // Execute with global timeout protection
      return await Promise.race([critiqueProcess(), timeoutPromise]);

    } catch (error) {
      logger.error(`Systematic critique failed: ${error.message}`);
      critiqueSession.status = 'failed';
      critiqueSession.error = error.message;
      throw error;
    }
  }

  /**
   * Execute a specific critique phase
   */
  async executePhase(submission, phaseName, workflow, session) {
    const phaseStart = Date.now();
    
    const phaseResult = {
      name: phaseName,
      startTime: new Date().toISOString(),
      critiques: {},
      validationResults: null,
      convergenceScore: 0,
      issues: [],
      recommendations: [],
      status: 'in_progress'
    };

    try {
      // Get phase-specific critics
      const phaseCritics = this.getPhaseCritics(phaseName, workflow.requiredCritics);
      
      // Run critics in parallel for efficiency
      const critiquePromises = phaseCritics.map(async (criticType) => {
        const critique = await this.adversarialEngine.runSingleCritic(
          this.adversarialEngine.critics[criticType] || this.adversarialEngine.claudeCritics[criticType],
          submission
        );
        return { criticType, critique };
      });

      const critiqueResults = await Promise.all(critiquePromises);
      
      // Organize critique results
      critiqueResults.forEach(({ criticType, critique }) => {
        phaseResult.critiques[criticType] = critique;
      });

      // Run validation if applicable
      if (this.shouldValidatePhase(phaseName)) {
        phaseResult.validationResults = await this.validator.validatePaper(submission);
      }

      // Calculate phase convergence score
      phaseResult.convergenceScore = this.calculatePhaseConvergence(phaseResult);
      
      // Extract issues and recommendations
      this.extractPhaseInsights(phaseResult);
      
      phaseResult.status = 'completed';
      phaseResult.duration = Date.now() - phaseStart;
      phaseResult.endTime = new Date().toISOString();

      return phaseResult;

    } catch (error) {
      logger.error(`Phase ${phaseName} execution failed: ${error.message}`);
      phaseResult.status = 'failed';
      phaseResult.error = error.message;
      throw error;
    }
  }

  /**
   * Iterate a phase that didn't meet convergence threshold
   */
  async iteratePhase(submission, phaseName, workflow, session) {
    logger.info(`Iterating phase: ${phaseName}`);
    
    // Update submission with previous phase insights
    const enhancedSubmission = this.enhanceSubmissionWithInsights(submission, session);
    
    // Re-execute phase with enhanced context
    const iteratedResult = await this.executePhase(
      enhancedSubmission, 
      phaseName, 
      workflow, 
      session
    );
    
    // Update the phase result with iteration data
    const originalPhase = session.phases[session.phases.length - 1];
    originalPhase.iterations = originalPhase.iterations || [];
    originalPhase.iterations.push(iteratedResult);
    originalPhase.convergenceScore = Math.max(
      originalPhase.convergenceScore, 
      iteratedResult.convergenceScore
    );
    
    session.iterations++;
  }

  /**
   * Get critics appropriate for a specific phase
   */
  getPhaseCritics(phaseName, availableCritics) {
    const phaseMapping = {
      philosophical_analysis: ['philosopher', 'philosophicalAnalyst', 'socraticQuestioner'],
      methodological_review: ['methodologist', 'methodologicalPurist'],
      empirical_validation: ['empiricist', 'evidentialSkeptic'],
      logical_consistency: ['logicalDestructor', 'philosopher'],
      technical_accuracy: ['methodologist', 'empiricist'],
      implementation_review: ['methodologist', 'devilsAdvocate'],
      performance_analysis: ['empiricist', 'methodologist'],
      security_assessment: ['devilsAdvocate', 'methodologist'],
      literature_review: ['historian', 'empiricist'],
      reproducibility_check: ['methodologist', 'empiricist']
    };

    const phaseCritics = phaseMapping[phaseName] || availableCritics;
    return phaseCritics.filter(critic => availableCritics.includes(critic));
  }

  /**
   * Determine if a phase should include validation
   */
  shouldValidatePhase(phaseName) {
    const validationPhases = [
      'methodological_review',
      'empirical_validation', 
      'technical_accuracy',
      'reproducibility_check'
    ];
    return validationPhases.includes(phaseName);
  }

  /**
   * Calculate convergence score for a phase
   */
  calculatePhaseConvergence(phaseResult) {
    const critiques = Object.values(phaseResult.critiques);
    if (critiques.length === 0) return 0;

    // Analyze critique consistency and completeness
    let totalScore = 0;
    let scoreCount = 0;

    critiques.forEach(critique => {
      // Score based on critique thoroughness and specificity
      const thoroughnessScore = this.scoreCritiqueThoroughness(critique.critique);
      const specificityScore = this.scoreCritiqueSpecificity(critique.critique);
      
      totalScore += (thoroughnessScore + specificityScore) / 2;
      scoreCount++;
    });

    // Factor in validation results if available
    if (phaseResult.validationResults) {
      totalScore += phaseResult.validationResults.overallScore / 100;
      scoreCount++;
    }

    return scoreCount > 0 ? totalScore / scoreCount : 0;
  }

  /**
   * Score critique thoroughness
   */
  scoreCritiqueThoroughness(critiqueText) {
    const text = critiqueText.toLowerCase();
    let score = 0.5; // Base score

    // Check for comprehensive analysis indicators
    const thoroughnessIndicators = [
      'executive summary',
      'major flaws',
      'detailed critique', 
      'fatal weaknesses',
      'recommended rejection',
      'evidence',
      'methodology',
      'assumptions',
      'limitations'
    ];

    thoroughnessIndicators.forEach(indicator => {
      if (text.includes(indicator)) score += 0.05;
    });

    // Penalize very short critiques
    if (critiqueText.length < 500) score -= 0.2;
    if (critiqueText.length > 1500) score += 0.1;

    return Math.min(1.0, Math.max(0.0, score));
  }

  /**
   * Score critique specificity
   */
  scoreCritiqueSpecificity(critiqueText) {
    const text = critiqueText.toLowerCase();
    let score = 0.5; // Base score

    // Check for specific technical terms and references
    const specificityIndicators = [
      'sample size',
      'statistical power',
      'confidence interval',
      'effect size',
      'p-value',
      'methodology',
      'control group',
      'bias',
      'validity',
      'reliability',
      'citation',
      'reference'
    ];

    specificityIndicators.forEach(indicator => {
      if (text.includes(indicator)) score += 0.03;
    });

    // Check for specific examples and evidence
    const examplePatterns = [
      /for example/gi,
      /specifically/gi,
      /in particular/gi,
      /such as/gi,
      /namely/gi
    ];

    examplePatterns.forEach(pattern => {
      const matches = text.match(pattern);
      if (matches) score += matches.length * 0.02;
    });

    return Math.min(1.0, Math.max(0.0, score));
  }

  /**
   * Extract insights from phase results
   */
  extractPhaseInsights(phaseResult) {
    const allCritiques = Object.values(phaseResult.critiques);
    
    // Extract common issues across critics
    const issuePatterns = [
      /critical.*issue|major.*problem|serious.*flaw/gi,
      /insufficient.*evidence|weak.*evidence|lack.*evidence/gi,
      /methodological.*problem|design.*flaw|sampling.*bias/gi,
      /logical.*fallacy|circular.*reasoning|invalid.*argument/gi
    ];

    allCritiques.forEach(critique => {
      issuePatterns.forEach((pattern, index) => {
        const matches = critique.critique.match(pattern);
        if (matches) {
          const issueTypes = ['critical', 'evidence', 'methodological', 'logical'];
          phaseResult.issues.push({
            type: issueTypes[index],
            source: critique.criticName,
            evidence: matches.slice(0, 3)
          });
        }
      });
    });

    // Extract recommendations
    const recommendationPatterns = [
      /recommend.*|suggest.*|should.*|must.*|need to.*/gi,
      /improvement.*|better.*|alternative.*/gi
    ];

    allCritiques.forEach(critique => {
      recommendationPatterns.forEach(pattern => {
        const matches = critique.critique.match(pattern);
        if (matches) {
          phaseResult.recommendations.push(...matches.slice(0, 2).map(match => ({
            source: critique.criticName,
            recommendation: match.trim()
          })));
        }
      });
    });
  }

  /**
   * Enhance submission with insights from previous phases
   */
  enhanceSubmissionWithInsights(submission, session) {
    const insights = session.phases.reduce((acc, phase) => {
      acc.issues.push(...phase.issues);
      acc.recommendations.push(...phase.recommendations);
      return acc;
    }, { issues: [], recommendations: [] });

    return {
      ...submission,
      previousInsights: insights,
      iterationContext: `This submission has undergone ${session.iterations} iterations of systematic critique.`
    };
  }

  /**
   * Generate final synthesis of systematic critique
   */
  async generateFinalSynthesis(session, submission) {
    logger.info('Generating final systematic critique synthesis');

    const allPhases = session.phases;
    const allIssues = allPhases.reduce((acc, phase) => acc.concat(phase.issues), []);
    const allRecommendations = allPhases.reduce((acc, phase) => acc.concat(phase.recommendations), []);

    // Calculate overall metrics
    const overallConvergence = allPhases.reduce((sum, phase) => sum + phase.convergenceScore, 0) / allPhases.length;
    const criticalIssueCount = allIssues.filter(issue => issue.type === 'critical').length;
    const totalPhases = allPhases.length;
    const completedPhases = allPhases.filter(phase => phase.status === 'completed').length;

    // Determine overall assessment
    let overallAssessment = 'acceptable';
    if (criticalIssueCount > 3 || overallConvergence < 0.7) {
      overallAssessment = 'requires_major_revision';
    } else if (criticalIssueCount > 1 || overallConvergence < 0.85) {
      overallAssessment = 'requires_minor_revision';
    } else if (overallConvergence > 0.95) {
      overallAssessment = 'excellent';
    }

    return {
      overallAssessment,
      convergenceScore: overallConvergence,
      phasesCompleted: `${completedPhases}/${totalPhases}`,
      criticalIssues: criticalIssueCount,
      totalIssues: allIssues.length,
      totalRecommendations: allRecommendations.length,
      iterations: session.iterations,
      processingTime: new Date(session.endTime) - new Date(session.startTime),
      
      summary: {
        strengths: this.identifyStrengths(allPhases),
        weaknesses: this.identifyWeaknesses(allIssues),
        recommendations: this.prioritizeRecommendations(allRecommendations),
        nextSteps: this.generateNextSteps(overallAssessment, allIssues)
      },

      qualityMetrics: {
        systematicCoverage: completedPhases / totalPhases,
        critiqueDepth: this.calculateCritiqueDepth(allPhases),
        evidenceQuality: this.assessEvidenceQuality(allPhases),
        methodologicalRigor: this.assessMethodologicalRigor(allPhases)
      }
    };
  }

  /**
   * Identify research strengths from critique phases
   */
  identifyStrengths(phases) {
    const strengths = [];
    
    phases.forEach(phase => {
      if (phase.convergenceScore > 0.9) {
        strengths.push(`Strong performance in ${phase.name} (score: ${phase.convergenceScore.toFixed(2)})`);
      }
    });

    return strengths.length > 0 ? strengths : ['Systematic critique process completed successfully'];
  }

  /**
   * Identify key weaknesses from issues
   */
  identifyWeaknesses(issues) {
    const weaknessByType = issues.reduce((acc, issue) => {
      acc[issue.type] = (acc[issue.type] || 0) + 1;
      return acc;
    }, {});

    return Object.entries(weaknessByType)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 5)
      .map(([type, count]) => `${type} issues: ${count}`);
  }

  /**
   * Prioritize recommendations by frequency and source
   */
  prioritizeRecommendations(recommendations) {
    const recCounts = recommendations.reduce((acc, rec) => {
      const key = rec.recommendation.substring(0, 100);
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});

    return Object.entries(recCounts)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 10)
      .map(([rec, count]) => `${rec}... (mentioned ${count} times)`);
  }

  /**
   * Generate next steps based on assessment
   */
  generateNextSteps(assessment, issues) {
    const steps = [];

    switch (assessment) {
      case 'excellent':
        steps.push('Proceed to publication submission');
        steps.push('Consider sharing methodology as best practice');
        break;
      case 'acceptable':
        steps.push('Address minor recommendations');
        steps.push('Prepare for peer review');
        break;
      case 'requires_minor_revision':
        steps.push('Address identified methodological concerns');
        steps.push('Strengthen evidence base');
        steps.push('Re-run targeted critique phases');
        break;
      case 'requires_major_revision':
        steps.push('Fundamental revision required');
        steps.push('Address critical issues before re-submission');
        steps.push('Consider additional research or data collection');
        break;
    }

    return steps;
  }

  /**
   * Calculate overall critique depth metric
   */
  calculateCritiqueDepth(phases) {
    const totalCritiques = phases.reduce((sum, phase) => sum + Object.keys(phase.critiques).length, 0);
    const avgCritiqueLength = phases.reduce((sum, phase) => {
      const phaseLength = Object.values(phase.critiques).reduce((pSum, critique) => 
        pSum + critique.critique.length, 0);
      return sum + phaseLength;
    }, 0) / Math.max(totalCritiques, 1);

    return Math.min(1.0, avgCritiqueLength / 2000); // Normalize to 0-1 scale
  }

  /**
   * Assess evidence quality across phases
   */
  assessEvidenceQuality(phases) {
    const evidencePhases = phases.filter(phase => 
      ['empirical_validation', 'evidence_evaluation'].includes(phase.name));
    
    if (evidencePhases.length === 0) return 0.5;

    return evidencePhases.reduce((sum, phase) => sum + phase.convergenceScore, 0) / evidencePhases.length;
  }

  /**
   * Assess methodological rigor across phases
   */
  assessMethodologicalRigor(phases) {
    const methodPhases = phases.filter(phase => 
      ['methodological_review', 'methodology_assessment'].includes(phase.name));
    
    if (methodPhases.length === 0) return 0.5;

    return methodPhases.reduce((sum, phase) => sum + phase.convergenceScore, 0) / methodPhases.length;
  }

  /**
   * Save critique session to database
   */
  async saveCritiqueSession(session) {
    try {
      await db('systematic_critique_sessions').insert({
        id: session.id,
        submission_id: session.submissionId,
        workflow_type: session.workflowType,
        status: session.status,
        convergence_score: session.convergenceScore,
        iterations: session.iterations,
        phases_data: JSON.stringify(session.phases),
        final_synthesis: JSON.stringify(session.finalSynthesis),
        created_at: session.startTime,
        completed_at: session.endTime
      });

      logger.info(`Systematic critique session saved: ${session.id}`);
    } catch (error) {
      logger.error(`Failed to save critique session: ${error.message}`);
    }
  }

  /**
   * Get systematic critique session by ID
   */
  async getCritiqueSession(sessionId) {
    try {
      const session = await db('systematic_critique_sessions')
        .where('id', sessionId)
        .first();

      if (session) {
        session.phases = JSON.parse(session.phases_data);
        session.finalSynthesis = JSON.parse(session.final_synthesis);
        delete session.phases_data;
      }

      return session;
    } catch (error) {
      logger.error(`Failed to retrieve critique session: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get available systematic critique workflows
   */
  getAvailableWorkflows() {
    return {
      workflows: Object.keys(this.critiqueWorkflows),
      details: this.critiqueWorkflows
    };
  }
}

module.exports = SystematicCritiqueProcessor;
