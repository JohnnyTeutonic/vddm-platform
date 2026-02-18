const RealTimeCollaborationService = require('./realTimeCollaboration');
const SystematicCritiqueProcessor = require('./systematicCritiqueProcessor');
const MultiModelIntegration = require('./multiModelIntegration');
const logger = require('./logger');
const db = require('../database/connection');

/**
 * Enhanced Collaborative Refinement Service
 * Enables real-time collaborative refinement of research arguments with AI assistance
 */
class EnhancedCollaborativeRefinement {
  constructor() {
    this.collaborationService = new RealTimeCollaborationService();
    this.critiqueProcessor = new SystematicCritiqueProcessor();
    this.multiModel = new MultiModelIntegration();
    
    // Active refinement sessions
    this.activeSessions = new Map();
    
    // Refinement workflow templates
    this.refinementWorkflows = {
      consciousness_research: {
        stages: [
          'initial_draft_review',
          'philosophical_refinement',
          'methodological_strengthening',
          'empirical_validation',
          'defense_matrix_construction',
          'peer_review_preparation'
        ],
        requiredRoles: ['lead_researcher', 'philosopher', 'methodologist', 'reviewer'],
        aiAssistance: {
          enabled: true,
          models: ['philosophical_analysis', 'methodological_analysis', 'synthesis_analysis'],
          interventionTriggers: ['disagreement', 'stagnation', 'quality_threshold']
        }
      },
      
      technical_research: {
        stages: [
          'technical_review',
          'implementation_analysis',
          'performance_optimization',
          'security_assessment',
          'documentation_refinement',
          'validation_testing'
        ],
        requiredRoles: ['lead_developer', 'architect', 'security_expert', 'reviewer'],
        aiAssistance: {
          enabled: true,
          models: ['technical_analysis', 'logical_analysis', 'synthesis_analysis'],
          interventionTriggers: ['technical_disagreement', 'complexity_threshold', 'performance_concerns']
        }
      },
      
      general_academic: {
        stages: [
          'content_review',
          'argument_strengthening',
          'evidence_validation',
          'clarity_improvement',
          'citation_verification',
          'final_polish'
        ],
        requiredRoles: ['author', 'reviewer', 'editor'],
        aiAssistance: {
          enabled: true,
          models: ['logical_analysis', 'linguistic_analysis', 'empirical_analysis'],
          interventionTriggers: ['quality_concerns', 'clarity_issues', 'evidence_gaps']
        }
      }
    };

    // Collaboration patterns and conflict resolution
    this.collaborationPatterns = {
      convergent: 'Multiple participants moving toward agreement',
      divergent: 'Participants developing different perspectives',
      stagnant: 'Little progress or engagement',
      conflicted: 'Active disagreement requiring resolution',
      productive: 'Active engagement with measurable progress'
    };
  }

  /**
   * Initialize collaborative refinement session
   */
  async initializeRefinementSession(config) {
    const sessionId = `refinement_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const session = {
      id: sessionId,
      documentId: config.documentId,
      workflowType: config.workflowType || 'general_academic',
      participants: new Map(),
      currentStage: 0,
      stages: [],
      aiAssistants: new Map(),
      collaborationMetrics: {
        totalEdits: 0,
        participantContributions: {},
        qualityProgression: [],
        conflictResolutions: 0,
        aiInterventions: 0
      },
      status: 'initializing',
      createdAt: new Date().toISOString(),
      lastActivity: new Date().toISOString()
    };

    // Initialize workflow stages
    const workflow = this.refinementWorkflows[config.workflowType];
    if (!workflow) {
      throw new Error(`Unknown workflow type: ${config.workflowType}`);
    }

    session.workflow = workflow;
    session.stages = workflow.stages.map(stageName => ({
      name: stageName,
      status: 'pending',
      participants: [],
      edits: [],
      aiContributions: [],
      qualityMetrics: {},
      startTime: null,
      endTime: null
    }));

    // Initialize AI assistants if enabled
    if (workflow.aiAssistance.enabled) {
      for (const modelType of workflow.aiAssistance.models) {
        session.aiAssistants.set(modelType, {
          type: modelType,
          active: true,
          interventionCount: 0,
          lastIntervention: null,
          effectiveness: 0.5
        });
      }
    }

    this.activeSessions.set(sessionId, session);
    
    // Save to database
    await this.saveRefinementSession(session);
    
    logger.info(`Collaborative refinement session initialized: ${sessionId}`);
    return session;
  }

  /**
   * Add participant to refinement session
   */
  async addParticipant(sessionId, participant) {
    const session = this.activeSessions.get(sessionId);
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    const participantData = {
      id: participant.id,
      name: participant.name,
      role: participant.role,
      expertise: participant.expertise || [],
      joinedAt: new Date().toISOString(),
      contributions: {
        edits: 0,
        comments: 0,
        suggestions: 0,
        approvals: 0
      },
      activityScore: 0,
      qualityScore: 0.5
    };

    session.participants.set(participant.id, participantData);
    session.collaborationMetrics.participantContributions[participant.id] = {
      totalContributions: 0,
      qualityScore: 0.5,
      collaborationScore: 0.5
    };

    // Notify other participants
    await this.broadcastSessionUpdate(sessionId, {
      type: 'participant_joined',
      participant: participantData,
      timestamp: new Date().toISOString()
    });

    logger.info(`Participant ${participant.name} joined session ${sessionId}`);
    return participantData;
  }

  /**
   * Process collaborative edit with real-time refinement
   */
  async processCollaborativeEdit(sessionId, edit) {
    const session = this.activeSessions.get(sessionId);
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }

    const participant = session.participants.get(edit.participantId);
    if (!participant) {
      throw new Error(`Participant not found: ${edit.participantId}`);
    }

    // Process the edit
    const processedEdit = {
      id: `edit_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      participantId: edit.participantId,
      participantName: participant.name,
      type: edit.type, // 'insert', 'delete', 'modify', 'comment'
      content: edit.content,
      position: edit.position,
      timestamp: new Date().toISOString(),
      stage: session.currentStage,
      qualityImpact: 0,
      conflicts: []
    };

    // Add to current stage
    const currentStage = session.stages[session.currentStage];
    currentStage.edits.push(processedEdit);

    // Update participant metrics
    participant.contributions.edits++;
    session.collaborationMetrics.totalEdits++;
    session.lastActivity = new Date().toISOString();

    // Analyze edit quality and impact
    const qualityAnalysis = await this.analyzeEditQuality(processedEdit, session);
    processedEdit.qualityImpact = qualityAnalysis.impact;
    processedEdit.qualityScore = qualityAnalysis.score;

    // Check for conflicts with other recent edits
    const conflicts = this.detectEditConflicts(processedEdit, currentStage.edits);
    if (conflicts.length > 0) {
      processedEdit.conflicts = conflicts;
      await this.handleEditConflicts(sessionId, processedEdit, conflicts);
    }

    // Update collaboration pattern analysis
    const collaborationPattern = this.analyzeCollaborationPattern(session);
    
    // Trigger AI assistance if needed
    if (this.shouldTriggerAIAssistance(session, processedEdit, collaborationPattern)) {
      await this.triggerAIAssistance(sessionId, {
        trigger: 'edit_quality',
        context: processedEdit,
        pattern: collaborationPattern
      });
    }

    // Broadcast edit to all participants
    await this.broadcastSessionUpdate(sessionId, {
      type: 'edit_processed',
      edit: processedEdit,
      qualityAnalysis,
      collaborationPattern,
      timestamp: new Date().toISOString()
    });

    // Update session in database
    await this.updateRefinementSession(session);

    return processedEdit;
  }

  /**
   * Analyze edit quality and impact
   */
  async analyzeEditQuality(edit, session) {
    try {
      // Use linguistic analysis to assess edit quality
      const analysisResult = await this.multiModel.executeSpecializedAnalysis(
        'linguistic_analysis',
        edit.content,
        {
          editType: edit.type,
          sessionContext: session.workflowType,
          previousContent: this.getPreviousContent(edit, session)
        }
      );

      // Extract quality metrics from analysis
      const qualityScore = analysisResult.metadata.qualityScore;
      const impact = this.calculateEditImpact(edit, analysisResult.analysis);

      return {
        score: qualityScore,
        impact: impact,
        analysis: analysisResult.analysis,
        suggestions: this.extractSuggestions(analysisResult.analysis)
      };

    } catch (error) {
      logger.warn(`Edit quality analysis failed: ${error.message}`);
      return {
        score: 0.5,
        impact: 0.1,
        analysis: 'Quality analysis unavailable',
        suggestions: []
      };
    }
  }

  /**
   * Calculate edit impact on document quality
   */
  calculateEditImpact(edit, analysis) {
    let impact = 0.1; // Base impact

    // Analyze edit type
    switch (edit.type) {
      case 'insert':
        impact += 0.2;
        break;
      case 'modify':
        impact += 0.3;
        break;
      case 'delete':
        impact += 0.1;
        break;
      case 'comment':
        impact += 0.05;
        break;
    }

    // Analyze content length and complexity
    const contentLength = edit.content.length;
    if (contentLength > 500) impact += 0.2;
    else if (contentLength > 100) impact += 0.1;

    // Check for improvement indicators in analysis
    const improvementIndicators = [
      'improvement', 'better', 'clearer', 'stronger', 'enhanced',
      'refined', 'corrected', 'fixed', 'optimized'
    ];
    
    const analysisText = analysis.toLowerCase();
    const improvementCount = improvementIndicators.filter(indicator => 
      analysisText.includes(indicator)).length;
    
    impact += improvementCount * 0.05;

    return Math.min(1.0, impact);
  }

  /**
   * Detect conflicts between edits
   */
  detectEditConflicts(newEdit, recentEdits) {
    const conflicts = [];
    const timeWindow = 5 * 60 * 1000; // 5 minutes
    const currentTime = new Date(newEdit.timestamp).getTime();

    recentEdits.forEach(existingEdit => {
      if (existingEdit.id === newEdit.id) return;

      const editTime = new Date(existingEdit.timestamp).getTime();
      if (currentTime - editTime > timeWindow) return;

      // Check for position conflicts
      if (this.hasPositionConflict(newEdit, existingEdit)) {
        conflicts.push({
          type: 'position_conflict',
          conflictingEdit: existingEdit,
          severity: 'high'
        });
      }

      // Check for content conflicts
      if (this.hasContentConflict(newEdit, existingEdit)) {
        conflicts.push({
          type: 'content_conflict',
          conflictingEdit: existingEdit,
          severity: 'medium'
        });
      }

      // Check for intent conflicts
      if (this.hasIntentConflict(newEdit, existingEdit)) {
        conflicts.push({
          type: 'intent_conflict',
          conflictingEdit: existingEdit,
          severity: 'low'
        });
      }
    });

    return conflicts;
  }

  /**
   * Check for position-based conflicts
   */
  hasPositionConflict(edit1, edit2) {
    if (!edit1.position || !edit2.position) return false;
    
    const pos1 = edit1.position;
    const pos2 = edit2.position;
    
    // Check for overlapping ranges
    return (pos1.start <= pos2.end && pos1.end >= pos2.start);
  }

  /**
   * Check for content-based conflicts
   */
  hasContentConflict(edit1, edit2) {
    // Simple content similarity check
    const content1 = edit1.content.toLowerCase();
    const content2 = edit2.content.toLowerCase();
    
    // Check for contradictory terms
    const contradictoryPairs = [
      ['correct', 'incorrect'], ['valid', 'invalid'], ['true', 'false'],
      ['accept', 'reject'], ['include', 'exclude'], ['add', 'remove']
    ];
    
    return contradictoryPairs.some(([term1, term2]) => 
      (content1.includes(term1) && content2.includes(term2)) ||
      (content1.includes(term2) && content2.includes(term1))
    );
  }

  /**
   * Check for intent-based conflicts
   */
  hasIntentConflict(edit1, edit2) {
    // Analyze edit types for conflicting intents
    const conflictingTypes = [
      ['insert', 'delete'],
      ['modify', 'delete']
    ];
    
    return conflictingTypes.some(([type1, type2]) => 
      (edit1.type === type1 && edit2.type === type2) ||
      (edit1.type === type2 && edit2.type === type1)
    );
  }

  /**
   * Handle edit conflicts through collaborative resolution
   */
  async handleEditConflicts(sessionId, edit, conflicts) {
    const session = this.activeSessions.get(sessionId);
    
    logger.info(`Handling ${conflicts.length} conflicts for edit ${edit.id}`);

    // Create conflict resolution task
    const conflictResolution = {
      id: `conflict_${Date.now()}`,
      editId: edit.id,
      conflicts: conflicts,
      status: 'pending',
      participants: [],
      votes: {},
      resolution: null,
      createdAt: new Date().toISOString()
    };

    // Notify relevant participants
    const involvedParticipants = new Set([edit.participantId]);
    conflicts.forEach(conflict => {
      involvedParticipants.add(conflict.conflictingEdit.participantId);
    });

    // Broadcast conflict notification
    await this.broadcastSessionUpdate(sessionId, {
      type: 'conflict_detected',
      conflictResolution,
      involvedParticipants: Array.from(involvedParticipants),
      timestamp: new Date().toISOString()
    });

    // Trigger AI mediation if configured
    if (session.workflow.aiAssistance.enabled) {
      await this.triggerAIMediation(sessionId, conflictResolution);
    }

    session.collaborationMetrics.conflictResolutions++;
  }

  /**
   * Analyze collaboration pattern
   */
  analyzeCollaborationPattern(session) {
    const recentActivity = this.getRecentActivity(session, 10 * 60 * 1000); // 10 minutes
    const participantCount = session.participants.size;
    const activeParticipants = this.getActiveParticipants(session, 5 * 60 * 1000); // 5 minutes

    let pattern = 'stagnant';
    
    if (recentActivity.length === 0) {
      pattern = 'stagnant';
    } else if (recentActivity.length > participantCount * 2) {
      pattern = 'productive';
    } else if (this.hasRecentConflicts(session)) {
      pattern = 'conflicted';
    } else if (this.hasConvergentEdits(recentActivity)) {
      pattern = 'convergent';
    } else if (this.hasDivergentEdits(recentActivity)) {
      pattern = 'divergent';
    } else {
      pattern = 'productive';
    }

    return {
      pattern,
      recentActivityCount: recentActivity.length,
      activeParticipants: activeParticipants.length,
      totalParticipants: participantCount,
      qualityTrend: this.calculateQualityTrend(session),
      engagementLevel: this.calculateEngagementLevel(session)
    };
  }

  /**
   * Determine if AI assistance should be triggered
   */
  shouldTriggerAIAssistance(session, edit, collaborationPattern) {
    const workflow = session.workflow;
    if (!workflow.aiAssistance.enabled) return false;

    const triggers = workflow.aiAssistance.interventionTriggers;
    
    // Check each trigger condition
    for (const trigger of triggers) {
      switch (trigger) {
        case 'disagreement':
          if (collaborationPattern.pattern === 'conflicted') return true;
          break;
        case 'stagnation':
          if (collaborationPattern.pattern === 'stagnant') return true;
          break;
        case 'quality_threshold':
          if (edit.qualityScore < 0.6) return true;
          break;
        case 'technical_disagreement':
          if (this.hasTechnicalDisagreement(session)) return true;
          break;
        case 'complexity_threshold':
          if (this.exceedsComplexityThreshold(edit)) return true;
          break;
        case 'performance_concerns':
          if (this.hasPerformanceConcerns(edit)) return true;
          break;
        case 'quality_concerns':
          if (collaborationPattern.qualityTrend < 0) return true;
          break;
        case 'clarity_issues':
          if (this.hasClarityIssues(edit)) return true;
          break;
        case 'evidence_gaps':
          if (this.hasEvidenceGaps(edit)) return true;
          break;
      }
    }

    return false;
  }

  /**
   * Trigger AI assistance for collaborative refinement
   */
  async triggerAIAssistance(sessionId, context) {
    const session = this.activeSessions.get(sessionId);
    logger.info(`Triggering AI assistance for session ${sessionId}: ${context.trigger}`);

    try {
      // Determine appropriate AI models based on context
      const relevantModels = this.selectRelevantAIModels(session, context);
      
      // Execute AI analysis
      const aiAnalyses = {};
      for (const modelType of relevantModels) {
        const analysis = await this.multiModel.executeSpecializedAnalysis(
          modelType,
          this.buildAIAssistancePrompt(session, context),
          {
            sessionId,
            trigger: context.trigger,
            collaborationPattern: context.pattern
          }
        );
        aiAnalyses[modelType] = analysis;
      }

      // Generate AI recommendations
      const aiRecommendations = await this.generateAIRecommendations(aiAnalyses, context);

      // Update AI assistant metrics
      relevantModels.forEach(modelType => {
        const assistant = session.aiAssistants.get(modelType);
        if (assistant) {
          assistant.interventionCount++;
          assistant.lastIntervention = new Date().toISOString();
        }
      });

      session.collaborationMetrics.aiInterventions++;

      // Broadcast AI assistance to participants
      await this.broadcastSessionUpdate(sessionId, {
        type: 'ai_assistance',
        trigger: context.trigger,
        analyses: aiAnalyses,
        recommendations: aiRecommendations,
        timestamp: new Date().toISOString()
      });

      return aiRecommendations;

    } catch (error) {
      logger.error(`AI assistance failed for session ${sessionId}: ${error.message}`);
      throw error;
    }
  }

  /**
   * Select relevant AI models based on context
   */
  selectRelevantAIModels(session, context) {
    const availableModels = Array.from(session.aiAssistants.keys());
    
    // Select models based on trigger type
    switch (context.trigger) {
      case 'edit_quality':
        return ['linguistic_analysis', 'logical_analysis'];
      case 'disagreement':
        return ['synthesis_analysis', 'philosophical_analysis'];
      case 'stagnation':
        return ['synthesis_analysis'];
      case 'quality_threshold':
        return ['linguistic_analysis', 'methodological_analysis'];
      case 'technical_disagreement':
        return ['technical_analysis', 'logical_analysis'];
      default:
        return availableModels.slice(0, 2); // Default to first two models
    }
  }

  /**
   * Build AI assistance prompt
   */
  buildAIAssistancePrompt(session, context) {
    let prompt = `You are providing AI assistance for a collaborative research refinement session.

SESSION CONTEXT:
- Workflow Type: ${session.workflowType}
- Current Stage: ${session.stages[session.currentStage].name}
- Participants: ${session.participants.size}
- Total Edits: ${session.collaborationMetrics.totalEdits}

ASSISTANCE TRIGGER: ${context.trigger}

`;

    if (context.context) {
      prompt += `SPECIFIC CONTEXT:
${JSON.stringify(context.context, null, 2)}

`;
    }

    if (context.pattern) {
      prompt += `COLLABORATION PATTERN:
${JSON.stringify(context.pattern, null, 2)}

`;
    }

    prompt += `Please provide:
1. SITUATION ANALYSIS: What is happening in this collaboration?
2. SPECIFIC RECOMMENDATIONS: Actionable suggestions for improvement
3. FACILITATION GUIDANCE: How to guide the collaboration forward
4. QUALITY IMPROVEMENTS: Specific ways to enhance the research quality
5. NEXT STEPS: Concrete actions participants should take

Focus on being helpful, constructive, and specific in your recommendations.`;

    return prompt;
  }

  /**
   * Generate AI recommendations from analyses
   */
  async generateAIRecommendations(analyses, context) {
    const recommendations = {
      immediate: [],
      shortTerm: [],
      longTerm: [],
      qualityImprovements: [],
      collaborationSuggestions: []
    };

    // Extract recommendations from each analysis
    Object.entries(analyses).forEach(([modelType, analysis]) => {
      const extractedRecs = this.extractRecommendationsFromAnalysis(analysis.analysis);
      
      // Categorize recommendations
      extractedRecs.forEach(rec => {
        if (rec.includes('immediately') || rec.includes('urgent')) {
          recommendations.immediate.push({ source: modelType, recommendation: rec });
        } else if (rec.includes('next') || rec.includes('soon')) {
          recommendations.shortTerm.push({ source: modelType, recommendation: rec });
        } else if (rec.includes('quality') || rec.includes('improve')) {
          recommendations.qualityImprovements.push({ source: modelType, recommendation: rec });
        } else if (rec.includes('collaborate') || rec.includes('discuss')) {
          recommendations.collaborationSuggestions.push({ source: modelType, recommendation: rec });
        } else {
          recommendations.longTerm.push({ source: modelType, recommendation: rec });
        }
      });
    });

    return recommendations;
  }

  /**
   * Extract recommendations from analysis text
   */
  extractRecommendationsFromAnalysis(analysisText) {
    const recommendations = [];
    
    // Look for recommendation patterns
    const patterns = [
      /recommend(?:ation)?[:\s]+([^.!?]+)/gi,
      /suggest(?:ion)?[:\s]+([^.!?]+)/gi,
      /should[:\s]+([^.!?]+)/gi,
      /consider[:\s]+([^.!?]+)/gi,
      /next steps?[:\s]+([^.!?]+)/gi
    ];

    patterns.forEach(pattern => {
      let match;
      while ((match = pattern.exec(analysisText)) !== null) {
        recommendations.push(match[1].trim());
      }
    });

    return recommendations.slice(0, 10); // Limit to top 10
  }

  /**
   * Broadcast session update to all participants
   */
  async broadcastSessionUpdate(sessionId, update) {
    const session = this.activeSessions.get(sessionId);
    if (!session) return;

    // Use collaboration service to broadcast
    try {
      await this.collaborationService.broadcastToRoom(sessionId, update);
    } catch (error) {
      logger.warn(`Failed to broadcast session update: ${error.message}`);
    }
  }

  /**
   * Save refinement session to database
   */
  async saveRefinementSession(session) {
    try {
      await db('collaborative_refinement_sessions').insert({
        id: session.id,
        document_id: session.documentId,
        workflow_type: session.workflowType,
        status: session.status,
        current_stage: session.currentStage,
        participants_data: JSON.stringify(Array.from(session.participants.entries())),
        stages_data: JSON.stringify(session.stages),
        collaboration_metrics: JSON.stringify(session.collaborationMetrics),
        ai_assistants: JSON.stringify(Array.from(session.aiAssistants.entries())),
        created_at: session.createdAt,
        last_activity: session.lastActivity
      });
    } catch (error) {
      logger.error(`Failed to save refinement session: ${error.message}`);
    }
  }

  /**
   * Update refinement session in database
   */
  async updateRefinementSession(session) {
    try {
      await db('collaborative_refinement_sessions')
        .where('id', session.id)
        .update({
          status: session.status,
          current_stage: session.currentStage,
          participants_data: JSON.stringify(Array.from(session.participants.entries())),
          stages_data: JSON.stringify(session.stages),
          collaboration_metrics: JSON.stringify(session.collaborationMetrics),
          ai_assistants: JSON.stringify(Array.from(session.aiAssistants.entries())),
          last_activity: session.lastActivity
        });
    } catch (error) {
      logger.error(`Failed to update refinement session: ${error.message}`);
    }
  }

  // Helper methods for collaboration analysis
  getRecentActivity(session, timeWindow) {
    const cutoff = Date.now() - timeWindow;
    const recentEdits = [];
    
    session.stages.forEach(stage => {
      stage.edits.forEach(edit => {
        if (new Date(edit.timestamp).getTime() > cutoff) {
          recentEdits.push(edit);
        }
      });
    });
    
    return recentEdits;
  }

  getActiveParticipants(session, timeWindow) {
    const cutoff = Date.now() - timeWindow;
    const activeParticipants = [];
    
    session.participants.forEach(participant => {
      // Check if participant has recent activity
      const hasRecentActivity = session.stages.some(stage =>
        stage.edits.some(edit => 
          edit.participantId === participant.id &&
          new Date(edit.timestamp).getTime() > cutoff
        )
      );
      
      if (hasRecentActivity) {
        activeParticipants.push(participant);
      }
    });
    
    return activeParticipants;
  }

  hasRecentConflicts(session) {
    const recentEdits = this.getRecentActivity(session, 10 * 60 * 1000);
    return recentEdits.some(edit => edit.conflicts && edit.conflicts.length > 0);
  }

  hasConvergentEdits(edits) {
    // Simple heuristic: edits that build on each other
    return edits.length > 1 && edits.some(edit => edit.type === 'modify');
  }

  hasDivergentEdits(edits) {
    // Simple heuristic: edits from different participants in different areas
    const participantAreas = new Map();
    edits.forEach(edit => {
      if (!participantAreas.has(edit.participantId)) {
        participantAreas.set(edit.participantId, []);
      }
      participantAreas.get(edit.participantId).push(edit.position);
    });
    
    return participantAreas.size > 1;
  }

  calculateQualityTrend(session) {
    const recentEdits = this.getRecentActivity(session, 30 * 60 * 1000);
    if (recentEdits.length < 2) return 0;
    
    const qualityScores = recentEdits.map(edit => edit.qualityScore || 0.5);
    const firstHalf = qualityScores.slice(0, Math.floor(qualityScores.length / 2));
    const secondHalf = qualityScores.slice(Math.floor(qualityScores.length / 2));
    
    const firstAvg = firstHalf.reduce((sum, score) => sum + score, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((sum, score) => sum + score, 0) / secondHalf.length;
    
    return secondAvg - firstAvg;
  }

  calculateEngagementLevel(session) {
    const recentActivity = this.getRecentActivity(session, 15 * 60 * 1000);
    const activeParticipants = this.getActiveParticipants(session, 15 * 60 * 1000);
    
    const activityScore = Math.min(1.0, recentActivity.length / 10);
    const participationScore = activeParticipants.length / session.participants.size;
    
    return (activityScore + participationScore) / 2;
  }

  // Additional helper methods for trigger detection
  hasTechnicalDisagreement(session) {
    const recentEdits = this.getRecentActivity(session, 10 * 60 * 1000);
    return recentEdits.some(edit => 
      edit.content.toLowerCase().includes('technical') && 
      edit.conflicts && edit.conflicts.length > 0
    );
  }

  exceedsComplexityThreshold(edit) {
    const complexityIndicators = [
      'algorithm', 'implementation', 'architecture', 'performance',
      'optimization', 'scalability', 'distributed', 'concurrent'
    ];
    const content = edit.content.toLowerCase();
    return complexityIndicators.filter(indicator => content.includes(indicator)).length > 2;
  }

  hasPerformanceConcerns(edit) {
    const performanceTerms = ['slow', 'performance', 'bottleneck', 'optimization', 'latency'];
    const content = edit.content.toLowerCase();
    return performanceTerms.some(term => content.includes(term));
  }

  hasClarityIssues(edit) {
    return edit.qualityScore < 0.6 && edit.content.length > 100;
  }

  hasEvidenceGaps(edit) {
    const evidenceTerms = ['citation', 'reference', 'evidence', 'study', 'research'];
    const content = edit.content.toLowerCase();
    return content.includes('need') && evidenceTerms.some(term => content.includes(term));
  }

  /**
   * Get refinement session by ID
   */
  async getRefinementSession(sessionId) {
    // Try memory first
    if (this.activeSessions.has(sessionId)) {
      return this.activeSessions.get(sessionId);
    }

    // Try database
    try {
      const sessionData = await db('collaborative_refinement_sessions')
        .where('id', sessionId)
        .first();

      if (sessionData) {
        const session = {
          id: sessionData.id,
          documentId: sessionData.document_id,
          workflowType: sessionData.workflow_type,
          status: sessionData.status,
          currentStage: sessionData.current_stage,
          participants: new Map(JSON.parse(sessionData.participants_data)),
          stages: JSON.parse(sessionData.stages_data),
          collaborationMetrics: JSON.parse(sessionData.collaboration_metrics),
          aiAssistants: new Map(JSON.parse(sessionData.ai_assistants)),
          createdAt: sessionData.created_at,
          lastActivity: sessionData.last_activity
        };

        // Load back into memory if still active
        if (session.status === 'active') {
          this.activeSessions.set(sessionId, session);
        }

        return session;
      }
    } catch (error) {
      logger.error(`Failed to retrieve refinement session: ${error.message}`);
    }

    return null;
  }

  /**
   * Get available refinement workflows
   */
  getAvailableWorkflows() {
    return {
      workflows: Object.keys(this.refinementWorkflows),
      details: this.refinementWorkflows
    };
  }
}

module.exports = EnhancedCollaborativeRefinement;
