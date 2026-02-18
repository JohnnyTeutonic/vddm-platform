const SystematicCritiqueProcessor = require('./systematicCritiqueProcessor');
const MultiModelIntegration = require('./multiModelIntegration');
const AdversarialCritiqueEngine = require('./adversarialCritiqueEngine');
const logger = require('./logger');
const db = require('../database/connection');

/**
 * Comprehensive Defense Matrix Service
 * Creates comprehensive defense matrices that anticipate rather than react to criticism
 */
class ComprehensiveDefenseMatrix {
  constructor() {
    this.critiqueProcessor = new SystematicCritiqueProcessor();
    this.multiModel = new MultiModelIntegration();
    this.adversarialEngine = new AdversarialCritiqueEngine();
    
    // Defense matrix templates by research domain
    this.defenseTemplates = {
      consciousness_research: {
        categories: [
          'philosophical_foundations',
          'methodological_rigor', 
          'empirical_evidence',
          'logical_consistency',
          'conceptual_clarity',
          'precedent_analysis',
          'alternative_explanations',
          'practical_implications'
        ],
        anticipatedCriticisms: [
          'hard_problem_objection',
          'chinese_room_argument',
          'zombie_argument',
          'biological_chauvinism',
          'methodological_inadequacy',
          'circular_reasoning',
          'anthropomorphism',
          'substrate_independence_denial'
        ],
        evidenceRequirements: {
          empirical: 0.4,
          logical: 0.3,
          precedent: 0.2,
          theoretical: 0.1
        }
      },
      
      technical_research: {
        categories: [
          'technical_accuracy',
          'implementation_details',
          'performance_analysis',
          'security_considerations',
          'scalability_assessment',
          'comparative_analysis',
          'validation_methodology',
          'practical_deployment'
        ],
        anticipatedCriticisms: [
          'performance_inadequacy',
          'security_vulnerabilities',
          'scalability_limitations',
          'implementation_complexity',
          'resource_requirements',
          'compatibility_issues',
          'maintenance_burden',
          'cost_effectiveness'
        ],
        evidenceRequirements: {
          empirical: 0.5,
          technical: 0.3,
          comparative: 0.1,
          theoretical: 0.1
        }
      },
      
      general_academic: {
        categories: [
          'literature_foundation',
          'methodological_soundness',
          'evidence_quality',
          'analytical_rigor',
          'theoretical_contribution',
          'practical_significance',
          'limitations_acknowledgment',
          'future_directions'
        ],
        anticipatedCriticisms: [
          'insufficient_literature_review',
          'methodological_flaws',
          'weak_evidence_base',
          'overgeneralization',
          'statistical_inadequacy',
          'bias_concerns',
          'replication_issues',
          'limited_significance'
        ],
        evidenceRequirements: {
          empirical: 0.4,
          methodological: 0.3,
          theoretical: 0.2,
          comparative: 0.1
        }
      }
    };

    // Criticism prediction models
    this.criticismPredictors = {
      philosophical: {
        patterns: [
          /consciousness.*hard problem/gi,
          /qualia.*subjective experience/gi,
          /functionalism.*multiple realizability/gi,
          /materialism.*reductionism/gi,
          /dualism.*mind.*body/gi
        ],
        commonObjections: [
          'explanatory_gap',
          'hard_problem_persistence',
          'qualia_irreducibility',
          'zombie_conceivability',
          'knowledge_argument'
        ]
      },
      
      methodological: {
        patterns: [
          /sample size.*power analysis/gi,
          /control.*randomization/gi,
          /bias.*confounding/gi,
          /validity.*reliability/gi,
          /replication.*reproducibility/gi
        ],
        commonObjections: [
          'inadequate_sample_size',
          'selection_bias',
          'confounding_variables',
          'measurement_error',
          'statistical_assumptions'
        ]
      },
      
      empirical: {
        patterns: [
          /evidence.*insufficient/gi,
          /data.*quality/gi,
          /correlation.*causation/gi,
          /generalizability.*external validity/gi,
          /effect size.*practical significance/gi
        ],
        commonObjections: [
          'weak_evidence_base',
          'cherry_picking',
          'publication_bias',
          'correlation_causation_confusion',
          'limited_generalizability'
        ]
      }
    };
  }

  /**
   * Generate comprehensive defense matrix for research
   */
  async generateDefenseMatrix(research, options = {}) {
    logger.info(`Generating comprehensive defense matrix for: ${research.title}`);
    
    const matrixId = `defense_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const template = this.defenseTemplates[options.domain] || this.defenseTemplates.general_academic;
    
    const defenseMatrix = {
      id: matrixId,
      researchId: research.id,
      title: research.title,
      domain: options.domain || 'general_academic',
      generatedAt: new Date().toISOString(),
      version: '1.0.0',
      status: 'generating',
      
      // Core defense structure
      categories: {},
      anticipatedCriticisms: {},
      evidenceBase: {},
      crossReferences: {},
      
      // Quality metrics
      coverage: {
        philosophical: 0,
        methodological: 0,
        empirical: 0,
        logical: 0
      },
      robustness: {
        overall: 0,
        byCategory: {},
        weakestPoints: [],
        strongestPoints: []
      },
      
      // Generation metadata
      metadata: {
        generationMethod: 'comprehensive_anticipatory',
        aiModelsUsed: [],
        iterationsCompleted: 0,
        totalDefenses: 0,
        evidenceCount: 0,
        crossReferenceCount: 0
      }
    };

    try {
      // Phase 1: Systematic criticism prediction
      logger.info('Phase 1: Predicting potential criticisms');
      const predictedCriticisms = await this.predictPotentialCriticisms(research, template);
      defenseMatrix.anticipatedCriticisms = predictedCriticisms;

      // Phase 2: Multi-domain adversarial analysis
      logger.info('Phase 2: Conducting multi-domain adversarial analysis');
      const adversarialAnalysis = await this.conductAdversarialAnalysis(research, template);
      
      // Phase 3: Defense construction for each category
      logger.info('Phase 3: Constructing defenses by category');
      for (const category of template.categories) {
        defenseMatrix.categories[category] = await this.constructCategoryDefense(
          research, 
          category, 
          predictedCriticisms,
          adversarialAnalysis,
          template
        );
      }

      // Phase 4: Evidence integration and validation
      logger.info('Phase 4: Integrating evidence base');
      defenseMatrix.evidenceBase = await this.buildEvidenceBase(research, defenseMatrix.categories);

      // Phase 5: Cross-reference network construction
      logger.info('Phase 5: Building cross-reference network');
      defenseMatrix.crossReferences = await this.buildCrossReferenceNetwork(defenseMatrix.categories);

      // Phase 6: Quality assessment and optimization
      logger.info('Phase 6: Assessing defense quality');
      await this.assessDefenseQuality(defenseMatrix);

      // Phase 7: Iterative refinement
      logger.info('Phase 7: Refining defense matrix');
      await this.refineDefenseMatrix(defenseMatrix, research);

      defenseMatrix.status = 'completed';
      defenseMatrix.completedAt = new Date().toISOString();

      // Save defense matrix
      await this.saveDefenseMatrix(defenseMatrix);

      logger.info(`Defense matrix generation completed: ${matrixId}`);
      return defenseMatrix;

    } catch (error) {
      logger.error(`Defense matrix generation failed: ${error.message}`);
      defenseMatrix.status = 'failed';
      defenseMatrix.error = error.message;
      throw error;
    }
  }

  /**
   * Predict potential criticisms using AI analysis
   */
  async predictPotentialCriticisms(research, template) {
    const predictions = {};
    
    // Use multiple AI models to predict criticisms
    const predictionPrompt = `Analyze this research and predict the most likely criticisms it will face:

RESEARCH TITLE: ${research.title}
ABSTRACT: ${research.abstract || 'Not provided'}
CONTENT: ${research.content?.substring(0, 3000) || 'Not provided'}
METHODOLOGY: ${research.methodology || 'Not specified'}

DOMAIN: ${template.categories.join(', ')}

For each potential criticism, provide:
1. CRITICISM TYPE: The category of criticism
2. SPECIFIC OBJECTION: Exact criticism likely to be raised
3. SEVERITY: High/Medium/Low impact on research validity
4. LIKELIHOOD: High/Medium/Low probability of being raised
5. EVIDENCE REQUIRED: What evidence would counter this criticism
6. COMMON SOURCES: Who typically raises this type of criticism

Focus on the most damaging and likely criticisms that could undermine the research.`;

    try {
      // Use ensemble analysis for comprehensive prediction
      const domains = ['philosophical_analysis', 'methodological_analysis', 'empirical_analysis'];
      const predictionAnalysis = await this.multiModel.executeEnsembleAnalysis(
        domains,
        predictionPrompt,
        { title: research.title, domain: template }
      );

      // Extract structured predictions from analysis
      predictions.predicted = this.extractCriticismPredictions(predictionAnalysis);
      
      // Add template-based anticipated criticisms
      predictions.templateBased = template.anticipatedCriticisms.map(criticism => ({
        type: criticism,
        severity: 'medium',
        likelihood: 'medium',
        source: 'template'
      }));

      // Combine and prioritize
      predictions.prioritized = this.prioritizeCriticisms([
        ...predictions.predicted,
        ...predictions.templateBased
      ]);

      return predictions;

    } catch (error) {
      logger.warn(`Criticism prediction failed: ${error.message}`);
      return {
        predicted: [],
        templateBased: template.anticipatedCriticisms.map(c => ({ type: c, severity: 'medium' })),
        prioritized: template.anticipatedCriticisms.map(c => ({ type: c, severity: 'medium' }))
      };
    }
  }

  /**
   * Conduct comprehensive adversarial analysis
   */
  async conductAdversarialAnalysis(research, template) {
    logger.info('Conducting comprehensive adversarial analysis');

    try {
      // Use systematic critique processor for thorough analysis
      const systematicCritique = await this.critiqueProcessor.processSystematicCritique(
        research,
        research.domain || 'general_academic'
      );

      // Use adversarial engine for additional attacks
      const adversarialCritique = await this.adversarialEngine.generateComprehensiveCritique(research);

      // Combine analyses
      return {
        systematic: systematicCritique,
        adversarial: adversarialCritique,
        combinedInsights: this.combineAdversarialInsights(systematicCritique, adversarialCritique),
        vulnerabilities: this.identifyKeyVulnerabilities(systematicCritique, adversarialCritique),
        strengthAreas: this.identifyStrengthAreas(systematicCritique, adversarialCritique)
      };

    } catch (error) {
      logger.warn(`Adversarial analysis failed: ${error.message}`);
      return {
        systematic: null,
        adversarial: null,
        combinedInsights: [],
        vulnerabilities: [],
        strengthAreas: []
      };
    }
  }

  /**
   * Construct defense for specific category
   */
  async constructCategoryDefense(research, category, predictions, adversarialAnalysis, template) {
    logger.info(`Constructing defense for category: ${category}`);

    const categoryDefense = {
      category,
      defenses: [],
      evidenceSupport: [],
      crossReferences: [],
      qualityScore: 0,
      coverage: 0,
      lastUpdated: new Date().toISOString()
    };

    try {
      // Get category-specific criticisms
      const categoryPredictions = predictions.prioritized.filter(p => 
        this.isCategoryRelevant(p.type, category)
      );

      // Get category-specific adversarial insights
      const categoryInsights = this.getCategoryInsights(adversarialAnalysis, category);

      // Generate defenses for each predicted criticism
      for (const prediction of categoryPredictions.slice(0, 10)) { // Limit to top 10
        const defense = await this.generateSpecificDefense(
          research,
          prediction,
          category,
          categoryInsights
        );
        
        if (defense) {
          categoryDefense.defenses.push(defense);
        }
      }

      // Generate proactive defenses for category
      const proactiveDefenses = await this.generateProactiveDefenses(
        research,
        category,
        template,
        categoryInsights
      );
      
      categoryDefense.defenses.push(...proactiveDefenses);

      // Calculate category metrics
      categoryDefense.qualityScore = this.calculateCategoryQuality(categoryDefense);
      categoryDefense.coverage = this.calculateCategoryCoverage(categoryDefense, categoryPredictions);

      return categoryDefense;

    } catch (error) {
      logger.error(`Category defense construction failed for ${category}: ${error.message}`);
      return categoryDefense;
    }
  }

  /**
   * Generate specific defense for a predicted criticism
   */
  async generateSpecificDefense(research, prediction, category, insights) {
    const defensePrompt = `Generate a comprehensive defense against this specific criticism:

RESEARCH CONTEXT:
Title: ${research.title}
Category: ${category}

PREDICTED CRITICISM:
Type: ${prediction.type}
Severity: ${prediction.severity}
Likelihood: ${prediction.likelihood}
Specific Objection: ${prediction.objection || 'General objection in this category'}

ADDITIONAL CONTEXT:
${insights.slice(0, 3).map(insight => `- ${insight}`).join('\n')}

Generate a defense that includes:
1. DIRECT RESPONSE: Address the criticism head-on
2. SUPPORTING EVIDENCE: Cite specific evidence that counters the criticism
3. METHODOLOGICAL JUSTIFICATION: Explain why the approach is sound
4. PRECEDENT SUPPORT: Reference similar successful approaches
5. LIMITATION ACKNOWLEDGMENT: Acknowledge any valid concerns while maintaining position
6. ALTERNATIVE PERSPECTIVE: Provide alternative interpretation of the evidence

Make the defense comprehensive, evidence-based, and academically rigorous.`;

    try {
      const defenseAnalysis = await this.multiModel.executeSpecializedAnalysis(
        this.selectDefenseModel(category),
        defensePrompt,
        {
          researchTitle: research.title,
          category,
          criticismType: prediction.type
        }
      );

      return {
        id: `defense_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        criticismType: prediction.type,
        criticismSeverity: prediction.severity,
        defenseText: defenseAnalysis.analysis,
        evidenceSupport: this.extractEvidenceFromDefense(defenseAnalysis.analysis),
        qualityScore: defenseAnalysis.metadata.qualityScore,
        generatedBy: defenseAnalysis.metadata.provider,
        timestamp: new Date().toISOString()
      };

    } catch (error) {
      logger.warn(`Specific defense generation failed: ${error.message}`);
      return null;
    }
  }

  /**
   * Generate proactive defenses for category
   */
  async generateProactiveDefenses(research, category, template, insights) {
    const proactivePrompt = `Generate proactive defenses for the ${category} category that anticipate unstated criticisms:

RESEARCH: ${research.title}
CATEGORY: ${category}
DOMAIN: ${template.categories.join(', ')}

INSIGHTS FROM ANALYSIS:
${insights.slice(0, 5).map(insight => `- ${insight}`).join('\n')}

Generate 3-5 proactive defenses that:
1. Address potential weaknesses before they're raised
2. Strengthen the overall argument in this category
3. Provide comprehensive coverage of the topic
4. Include supporting evidence and reasoning
5. Acknowledge limitations while maintaining strength

Focus on defenses that critics haven't thought of yet but might discover.`;

    try {
      const proactiveAnalysis = await this.multiModel.executeSpecializedAnalysis(
        this.selectDefenseModel(category),
        proactivePrompt,
        {
          researchTitle: research.title,
          category,
          proactive: true
        }
      );

      // Extract multiple defenses from the analysis
      return this.extractProactiveDefenses(proactiveAnalysis.analysis, category);

    } catch (error) {
      logger.warn(`Proactive defense generation failed: ${error.message}`);
      return [];
    }
  }

  /**
   * Build comprehensive evidence base
   */
  async buildEvidenceBase(research, categories) {
    logger.info('Building comprehensive evidence base');

    const evidenceBase = {
      empirical: [],
      theoretical: [],
      methodological: [],
      precedent: [],
      comparative: [],
      totalEvidence: 0,
      qualityScore: 0
    };

    try {
      // Extract evidence from all category defenses
      Object.values(categories).forEach(category => {
        category.defenses.forEach(defense => {
          if (defense.evidenceSupport) {
            defense.evidenceSupport.forEach(evidence => {
              const evidenceType = this.classifyEvidence(evidence);
              if (evidenceBase[evidenceType]) {
                evidenceBase[evidenceType].push({
                  ...evidence,
                  sourceCategory: category.category,
                  sourceDefense: defense.id
                });
              }
            });
          }
        });
      });

      // Deduplicate evidence
      Object.keys(evidenceBase).forEach(type => {
        if (Array.isArray(evidenceBase[type])) {
          evidenceBase[type] = this.deduplicateEvidence(evidenceBase[type]);
        }
      });

      // Calculate metrics
      evidenceBase.totalEvidence = Object.values(evidenceBase)
        .filter(Array.isArray)
        .reduce((sum, arr) => sum + arr.length, 0);
      
      evidenceBase.qualityScore = this.calculateEvidenceQuality(evidenceBase);

      return evidenceBase;

    } catch (error) {
      logger.error(`Evidence base construction failed: ${error.message}`);
      return evidenceBase;
    }
  }

  /**
   * Build cross-reference network between defenses
   */
  async buildCrossReferenceNetwork(categories) {
    logger.info('Building cross-reference network');

    const crossReferences = {
      connections: [],
      clusters: [],
      centralDefenses: [],
      isolatedDefenses: []
    };

    try {
      const allDefenses = [];
      Object.values(categories).forEach(category => {
        category.defenses.forEach(defense => {
          allDefenses.push({
            ...defense,
            category: category.category
          });
        });
      });

      // Find connections between defenses
      for (let i = 0; i < allDefenses.length; i++) {
        for (let j = i + 1; j < allDefenses.length; j++) {
          const connection = this.findDefenseConnection(allDefenses[i], allDefenses[j]);
          if (connection) {
            crossReferences.connections.push(connection);
          }
        }
      }

      // Identify clusters and central defenses
      crossReferences.clusters = this.identifyDefenseClusters(crossReferences.connections);
      crossReferences.centralDefenses = this.identifyCentralDefenses(crossReferences.connections);
      crossReferences.isolatedDefenses = this.identifyIsolatedDefenses(allDefenses, crossReferences.connections);

      return crossReferences;

    } catch (error) {
      logger.error(`Cross-reference network construction failed: ${error.message}`);
      return crossReferences;
    }
  }

  /**
   * Assess overall defense quality
   */
  async assessDefenseQuality(defenseMatrix) {
    logger.info('Assessing defense matrix quality');

    try {
      // Calculate coverage metrics
      const totalPredictions = defenseMatrix.anticipatedCriticisms.prioritized.length;
      const addressedPredictions = this.countAddressedCriticisms(defenseMatrix);
      
      defenseMatrix.coverage.overall = totalPredictions > 0 ? addressedPredictions / totalPredictions : 0;

      // Calculate category-specific coverage
      Object.entries(defenseMatrix.categories).forEach(([category, categoryData]) => {
        defenseMatrix.coverage[category] = categoryData.coverage;
      });

      // Calculate robustness metrics
      const categoryQualities = Object.values(defenseMatrix.categories).map(c => c.qualityScore);
      defenseMatrix.robustness.overall = categoryQualities.reduce((sum, q) => sum + q, 0) / categoryQualities.length;

      Object.entries(defenseMatrix.categories).forEach(([category, categoryData]) => {
        defenseMatrix.robustness.byCategory[category] = categoryData.qualityScore;
      });

      // Identify strongest and weakest points
      const sortedCategories = Object.entries(defenseMatrix.robustness.byCategory)
        .sort(([,a], [,b]) => b - a);
      
      defenseMatrix.robustness.strongestPoints = sortedCategories.slice(0, 3).map(([cat, score]) => ({
        category: cat,
        score,
        reason: this.getStrengthReason(defenseMatrix.categories[cat])
      }));

      defenseMatrix.robustness.weakestPoints = sortedCategories.slice(-3).map(([cat, score]) => ({
        category: cat,
        score,
        reason: this.getWeaknessReason(defenseMatrix.categories[cat])
      }));

      // Update metadata
      defenseMatrix.metadata.totalDefenses = Object.values(defenseMatrix.categories)
        .reduce((sum, cat) => sum + cat.defenses.length, 0);
      
      defenseMatrix.metadata.evidenceCount = defenseMatrix.evidenceBase.totalEvidence;
      defenseMatrix.metadata.crossReferenceCount = defenseMatrix.crossReferences.connections.length;

    } catch (error) {
      logger.error(`Defense quality assessment failed: ${error.message}`);
    }
  }

  /**
   * Refine defense matrix through iterative improvement
   */
  async refineDefenseMatrix(defenseMatrix, research) {
    logger.info('Refining defense matrix through iterative improvement');

    const maxIterations = 3;
    let iteration = 0;

    try {
      while (iteration < maxIterations) {
        iteration++;
        logger.info(`Refinement iteration ${iteration}/${maxIterations}`);

        // Identify areas needing improvement
        const improvementAreas = this.identifyImprovementAreas(defenseMatrix);
        
        if (improvementAreas.length === 0) {
          logger.info('No improvement areas identified, refinement complete');
          break;
        }

        // Apply improvements
        let improved = false;
        for (const area of improvementAreas.slice(0, 3)) { // Limit to top 3 areas
          const improvement = await this.applyImprovement(defenseMatrix, area, research);
          if (improvement) {
            improved = true;
          }
        }

        if (!improved) {
          logger.info('No improvements applied, refinement complete');
          break;
        }

        // Re-assess quality
        await this.assessDefenseQuality(defenseMatrix);
        defenseMatrix.metadata.iterationsCompleted = iteration;
      }

    } catch (error) {
      logger.error(`Defense matrix refinement failed: ${error.message}`);
    }
  }

  // Helper methods for defense matrix construction

  selectDefenseModel(category) {
    const modelMapping = {
      philosophical_foundations: 'philosophical_analysis',
      methodological_rigor: 'methodological_analysis',
      empirical_evidence: 'empirical_analysis',
      logical_consistency: 'logical_analysis',
      technical_accuracy: 'technical_analysis',
      conceptual_clarity: 'linguistic_analysis'
    };

    return modelMapping[category] || 'synthesis_analysis';
  }

  extractCriticismPredictions(analysisResult) {
    // Extract structured predictions from AI analysis
    const predictions = [];
    
    if (analysisResult.individualAnalyses) {
      Object.values(analysisResult.individualAnalyses).forEach(analysis => {
        const extracted = this.parseAnalysisForPredictions(analysis.analysis);
        predictions.push(...extracted);
      });
    }

    return predictions.slice(0, 20); // Limit to top 20 predictions
  }

  parseAnalysisForPredictions(analysisText) {
    const predictions = [];
    
    // Look for criticism patterns in the analysis
    const criticismPatterns = [
      /criticism[:\s]+([^.!?]+)/gi,
      /objection[:\s]+([^.!?]+)/gi,
      /weakness[:\s]+([^.!?]+)/gi,
      /problem[:\s]+([^.!?]+)/gi,
      /flaw[:\s]+([^.!?]+)/gi
    ];

    criticismPatterns.forEach(pattern => {
      let match;
      while ((match = pattern.exec(analysisText)) !== null) {
        predictions.push({
          type: 'predicted',
          objection: match[1].trim(),
          severity: this.assessCriticismSeverity(match[1]),
          likelihood: 'medium',
          source: 'ai_analysis'
        });
      }
    });

    return predictions.slice(0, 10);
  }

  assessCriticismSeverity(criticismText) {
    const highSeverityTerms = ['fatal', 'critical', 'fundamental', 'invalid', 'false'];
    const lowSeverityTerms = ['minor', 'small', 'slight', 'trivial'];
    
    const text = criticismText.toLowerCase();
    
    if (highSeverityTerms.some(term => text.includes(term))) {
      return 'high';
    } else if (lowSeverityTerms.some(term => text.includes(term))) {
      return 'low';
    }
    
    return 'medium';
  }

  prioritizeCriticisms(criticisms) {
    // Sort by severity and likelihood
    const severityWeight = { high: 3, medium: 2, low: 1 };
    const likelihoodWeight = { high: 3, medium: 2, low: 1 };
    
    return criticisms.sort((a, b) => {
      const scoreA = (severityWeight[a.severity] || 2) * (likelihoodWeight[a.likelihood] || 2);
      const scoreB = (severityWeight[b.severity] || 2) * (likelihoodWeight[b.likelihood] || 2);
      return scoreB - scoreA;
    });
  }

  isCategoryRelevant(criticismType, category) {
    const relevanceMapping = {
      philosophical_foundations: ['hard_problem', 'explanatory_gap', 'zombie_argument', 'chinese_room'],
      methodological_rigor: ['sample_size', 'bias', 'validity', 'reliability', 'control'],
      empirical_evidence: ['evidence', 'data', 'correlation', 'causation', 'generalizability'],
      logical_consistency: ['fallacy', 'circular', 'contradiction', 'invalid', 'reasoning'],
      technical_accuracy: ['performance', 'security', 'implementation', 'scalability']
    };

    const relevantTerms = relevanceMapping[category] || [];
    return relevantTerms.some(term => criticismType.toLowerCase().includes(term));
  }

  getCategoryInsights(adversarialAnalysis, category) {
    const insights = [];
    
    if (adversarialAnalysis.combinedInsights) {
      insights.push(...adversarialAnalysis.combinedInsights.filter(insight =>
        this.isCategoryRelevant(insight, category)
      ));
    }

    if (adversarialAnalysis.vulnerabilities) {
      insights.push(...adversarialAnalysis.vulnerabilities.filter(vuln =>
        this.isCategoryRelevant(vuln, category)
      ));
    }

    return insights.slice(0, 10);
  }

  extractEvidenceFromDefense(defenseText) {
    const evidence = [];
    
    // Look for evidence patterns
    const evidencePatterns = [
      /study.*shows?.*([^.!?]+)/gi,
      /research.*demonstrates?.*([^.!?]+)/gi,
      /evidence.*suggests?.*([^.!?]+)/gi,
      /data.*indicates?.*([^.!?]+)/gi,
      /analysis.*reveals?.*([^.!?]+)/gi
    ];

    evidencePatterns.forEach(pattern => {
      let match;
      while ((match = pattern.exec(defenseText)) !== null) {
        evidence.push({
          type: 'empirical',
          description: match[1].trim(),
          strength: 'medium',
          source: 'defense_text'
        });
      }
    });

    return evidence.slice(0, 5);
  }

  extractProactiveDefenses(analysisText, category) {
    const defenses = [];
    
    // Split analysis into potential defense sections
    const sections = analysisText.split(/\d+\./);
    
    sections.forEach((section, index) => {
      if (section.trim().length > 100) { // Minimum defense length
        defenses.push({
          id: `proactive_${Date.now()}_${index}`,
          criticismType: 'proactive',
          criticismSeverity: 'medium',
          defenseText: section.trim(),
          evidenceSupport: this.extractEvidenceFromDefense(section),
          qualityScore: this.assessDefenseQuality(section),
          generatedBy: 'proactive_generation',
          timestamp: new Date().toISOString()
        });
      }
    });

    return defenses.slice(0, 5);
  }

  classifyEvidence(evidence) {
    const text = evidence.description?.toLowerCase() || '';
    
    if (text.includes('study') || text.includes('experiment') || text.includes('data')) {
      return 'empirical';
    } else if (text.includes('theory') || text.includes('model') || text.includes('framework')) {
      return 'theoretical';
    } else if (text.includes('method') || text.includes('procedure') || text.includes('protocol')) {
      return 'methodological';
    } else if (text.includes('previous') || text.includes('prior') || text.includes('established')) {
      return 'precedent';
    } else if (text.includes('compared') || text.includes('versus') || text.includes('relative')) {
      return 'comparative';
    }
    
    return 'theoretical'; // Default classification
  }

  deduplicateEvidence(evidenceArray) {
    const seen = new Set();
    return evidenceArray.filter(evidence => {
      const key = evidence.description?.substring(0, 100);
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }

  calculateEvidenceQuality(evidenceBase) {
    const weights = { empirical: 0.4, theoretical: 0.2, methodological: 0.2, precedent: 0.1, comparative: 0.1 };
    let totalScore = 0;
    let totalWeight = 0;

    Object.entries(weights).forEach(([type, weight]) => {
      if (evidenceBase[type] && evidenceBase[type].length > 0) {
        const typeScore = evidenceBase[type].reduce((sum, evidence) => {
          const strengthScore = { high: 1, medium: 0.7, low: 0.4 };
          return sum + (strengthScore[evidence.strength] || 0.5);
        }, 0) / evidenceBase[type].length;
        
        totalScore += typeScore * weight;
        totalWeight += weight;
      }
    });

    return totalWeight > 0 ? totalScore / totalWeight : 0.5;
  }

  calculateCategoryQuality(categoryDefense) {
    if (categoryDefense.defenses.length === 0) return 0;
    
    const avgQuality = categoryDefense.defenses.reduce((sum, defense) => 
      sum + (defense.qualityScore || 0.5), 0) / categoryDefense.defenses.length;
    
    const evidenceBonus = Math.min(0.2, categoryDefense.defenses.length * 0.02);
    
    return Math.min(1.0, avgQuality + evidenceBonus);
  }

  calculateCategoryCoverage(categoryDefense, predictions) {
    if (predictions.length === 0) return 1.0;
    
    const addressedTypes = new Set(categoryDefense.defenses.map(d => d.criticismType));
    const predictionTypes = new Set(predictions.map(p => p.type));
    
    const intersection = new Set([...addressedTypes].filter(x => predictionTypes.has(x)));
    
    return intersection.size / predictionTypes.size;
  }

  // Additional helper methods...
  combineAdversarialInsights(systematic, adversarial) {
    const insights = [];
    
    if (systematic?.finalSynthesis?.summary?.weaknesses) {
      insights.push(...systematic.finalSynthesis.summary.weaknesses);
    }
    
    if (adversarial?.individualCritiques) {
      Object.values(adversarial.individualCritiques).forEach(critique => {
        // Extract key insights from critique text
        const extracted = this.extractInsightsFromText(critique.critique);
        insights.push(...extracted);
      });
    }
    
    return insights.slice(0, 20);
  }

  identifyKeyVulnerabilities(systematic, adversarial) {
    const vulnerabilities = [];
    
    if (systematic?.phases) {
      systematic.phases.forEach(phase => {
        if (phase.issues) {
          vulnerabilities.push(...phase.issues.filter(issue => issue.type === 'critical'));
        }
      });
    }
    
    return vulnerabilities.slice(0, 10);
  }

  identifyStrengthAreas(systematic, adversarial) {
    const strengths = [];
    
    if (systematic?.finalSynthesis?.summary?.strengths) {
      strengths.push(...systematic.finalSynthesis.summary.strengths);
    }
    
    return strengths.slice(0, 10);
  }

  extractInsightsFromText(text) {
    const insights = [];
    const insightPatterns = [
      /weakness[:\s]+([^.!?]+)/gi,
      /problem[:\s]+([^.!?]+)/gi,
      /issue[:\s]+([^.!?]+)/gi,
      /concern[:\s]+([^.!?]+)/gi
    ];

    insightPatterns.forEach(pattern => {
      let match;
      while ((match = pattern.exec(text)) !== null) {
        insights.push(match[1].trim());
      }
    });

    return insights.slice(0, 5);
  }

  findDefenseConnection(defense1, defense2) {
    // Simple connection detection based on shared concepts
    const text1 = defense1.defenseText.toLowerCase();
    const text2 = defense2.defenseText.toLowerCase();
    
    const sharedConcepts = this.findSharedConcepts(text1, text2);
    
    if (sharedConcepts.length > 2) {
      return {
        defense1Id: defense1.id,
        defense2Id: defense2.id,
        connectionType: 'conceptual',
        strength: sharedConcepts.length / 10,
        sharedConcepts
      };
    }
    
    return null;
  }

  findSharedConcepts(text1, text2) {
    const concepts = [
      'consciousness', 'methodology', 'evidence', 'theory', 'analysis',
      'validity', 'reliability', 'bias', 'correlation', 'causation'
    ];
    
    return concepts.filter(concept => 
      text1.includes(concept) && text2.includes(concept)
    );
  }

  identifyDefenseClusters(connections) {
    // Simple clustering based on connection density
    const clusters = [];
    const processed = new Set();
    
    connections.forEach(connection => {
      if (!processed.has(connection.defense1Id) && !processed.has(connection.defense2Id)) {
        const cluster = {
          id: `cluster_${clusters.length}`,
          defenses: [connection.defense1Id, connection.defense2Id],
          connections: [connection]
        };
        
        clusters.push(cluster);
        processed.add(connection.defense1Id);
        processed.add(connection.defense2Id);
      }
    });
    
    return clusters;
  }

  identifyCentralDefenses(connections) {
    const connectionCounts = {};
    
    connections.forEach(connection => {
      connectionCounts[connection.defense1Id] = (connectionCounts[connection.defense1Id] || 0) + 1;
      connectionCounts[connection.defense2Id] = (connectionCounts[connection.defense2Id] || 0) + 1;
    });
    
    return Object.entries(connectionCounts)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 5)
      .map(([defenseId, count]) => ({ defenseId, connectionCount: count }));
  }

  identifyIsolatedDefenses(allDefenses, connections) {
    const connectedDefenses = new Set();
    
    connections.forEach(connection => {
      connectedDefenses.add(connection.defense1Id);
      connectedDefenses.add(connection.defense2Id);
    });
    
    return allDefenses
      .filter(defense => !connectedDefenses.has(defense.id))
      .map(defense => ({ defenseId: defense.id, category: defense.category }));
  }

  countAddressedCriticisms(defenseMatrix) {
    const addressedTypes = new Set();
    
    Object.values(defenseMatrix.categories).forEach(category => {
      category.defenses.forEach(defense => {
        addressedTypes.add(defense.criticismType);
      });
    });
    
    return addressedTypes.size;
  }

  getStrengthReason(categoryData) {
    if (categoryData.defenses.length > 5) {
      return 'Comprehensive defense coverage';
    } else if (categoryData.qualityScore > 0.8) {
      return 'High-quality defenses';
    } else {
      return 'Well-structured arguments';
    }
  }

  getWeaknessReason(categoryData) {
    if (categoryData.defenses.length < 2) {
      return 'Insufficient defense coverage';
    } else if (categoryData.qualityScore < 0.5) {
      return 'Low-quality defenses';
    } else {
      return 'Limited evidence support';
    }
  }

  identifyImprovementAreas(defenseMatrix) {
    const areas = [];
    
    // Check coverage gaps
    if (defenseMatrix.coverage.overall < 0.8) {
      areas.push({
        type: 'coverage',
        priority: 'high',
        description: 'Insufficient criticism coverage'
      });
    }
    
    // Check quality issues
    Object.entries(defenseMatrix.robustness.byCategory).forEach(([category, score]) => {
      if (score < 0.6) {
        areas.push({
          type: 'quality',
          category,
          priority: 'medium',
          description: `Low quality in ${category}`
        });
      }
    });
    
    // Check evidence gaps
    if (defenseMatrix.evidenceBase.qualityScore < 0.7) {
      areas.push({
        type: 'evidence',
        priority: 'high',
        description: 'Insufficient evidence support'
      });
    }
    
    return areas.sort((a, b) => {
      const priorityOrder = { high: 3, medium: 2, low: 1 };
      return priorityOrder[b.priority] - priorityOrder[a.priority];
    });
  }

  async applyImprovement(defenseMatrix, area, research) {
    logger.info(`Applying improvement for: ${area.type} - ${area.description}`);
    
    try {
      switch (area.type) {
        case 'coverage':
          return await this.improveCoverage(defenseMatrix, research);
        case 'quality':
          return await this.improveQuality(defenseMatrix, area.category, research);
        case 'evidence':
          return await this.improveEvidence(defenseMatrix, research);
        default:
          return false;
      }
    } catch (error) {
      logger.error(`Improvement application failed: ${error.message}`);
      return false;
    }
  }

  async improveCoverage(defenseMatrix, research) {
    // Identify uncovered criticisms and generate defenses
    const uncoveredCriticisms = this.findUncoveredCriticisms(defenseMatrix);
    
    if (uncoveredCriticisms.length > 0) {
      const newDefense = await this.generateSpecificDefense(
        research,
        uncoveredCriticisms[0],
        'general',
        []
      );
      
      if (newDefense) {
        // Add to appropriate category
        const category = this.selectBestCategory(uncoveredCriticisms[0], defenseMatrix);
        defenseMatrix.categories[category].defenses.push(newDefense);
        return true;
      }
    }
    
    return false;
  }

  async improveQuality(defenseMatrix, categoryName, research) {
    const category = defenseMatrix.categories[categoryName];
    if (!category || category.defenses.length === 0) return false;
    
    // Find lowest quality defense and improve it
    const lowestQualityDefense = category.defenses.reduce((min, defense) => 
      defense.qualityScore < min.qualityScore ? defense : min
    );
    
    // Generate improved version
    const improvedDefense = await this.generateSpecificDefense(
      research,
      { type: lowestQualityDefense.criticismType, severity: 'high' },
      categoryName,
      []
    );
    
    if (improvedDefense && improvedDefense.qualityScore > lowestQualityDefense.qualityScore) {
      // Replace the low-quality defense
      const index = category.defenses.findIndex(d => d.id === lowestQualityDefense.id);
      category.defenses[index] = improvedDefense;
      return true;
    }
    
    return false;
  }

  async improveEvidence(defenseMatrix, research) {
    // Add more evidence to defenses with weak evidence support
    const weakDefenses = [];
    
    Object.values(defenseMatrix.categories).forEach(category => {
      category.defenses.forEach(defense => {
        if (!defense.evidenceSupport || defense.evidenceSupport.length < 2) {
          weakDefenses.push(defense);
        }
      });
    });
    
    if (weakDefenses.length > 0) {
      const targetDefense = weakDefenses[0];
      const additionalEvidence = await this.generateAdditionalEvidence(targetDefense, research);
      
      if (additionalEvidence.length > 0) {
        targetDefense.evidenceSupport = targetDefense.evidenceSupport || [];
        targetDefense.evidenceSupport.push(...additionalEvidence);
        return true;
      }
    }
    
    return false;
  }

  findUncoveredCriticisms(defenseMatrix) {
    const addressedTypes = new Set();
    
    Object.values(defenseMatrix.categories).forEach(category => {
      category.defenses.forEach(defense => {
        addressedTypes.add(defense.criticismType);
      });
    });
    
    return defenseMatrix.anticipatedCriticisms.prioritized.filter(criticism => 
      !addressedTypes.has(criticism.type)
    );
  }

  selectBestCategory(criticism, defenseMatrix) {
    // Select category with most relevance to criticism type
    const categories = Object.keys(defenseMatrix.categories);
    
    for (const category of categories) {
      if (this.isCategoryRelevant(criticism.type, category)) {
        return category;
      }
    }
    
    return categories[0]; // Default to first category
  }

  async generateAdditionalEvidence(defense, research) {
    const evidencePrompt = `Generate additional evidence to support this defense:

DEFENSE: ${defense.defenseText}
RESEARCH CONTEXT: ${research.title}

Provide 2-3 additional pieces of evidence that:
1. Support the defense argument
2. Come from credible sources
3. Are specific and verifiable
4. Strengthen the overall position

Format each piece of evidence clearly with source information.`;

    try {
      const evidenceAnalysis = await this.multiModel.executeSpecializedAnalysis(
        'empirical_analysis',
        evidencePrompt,
        { defenseId: defense.id }
      );

      return this.extractEvidenceFromDefense(evidenceAnalysis.analysis);
    } catch (error) {
      logger.warn(`Additional evidence generation failed: ${error.message}`);
      return [];
    }
  }

  /**
   * Save defense matrix to database
   */
  async saveDefenseMatrix(defenseMatrix) {
    try {
      await db('comprehensive_defense_matrices').insert({
        id: defenseMatrix.id,
        research_id: defenseMatrix.researchId,
        title: defenseMatrix.title,
        domain: defenseMatrix.domain,
        status: defenseMatrix.status,
        version: defenseMatrix.version,
        categories_data: JSON.stringify(defenseMatrix.categories),
        anticipated_criticisms: JSON.stringify(defenseMatrix.anticipatedCriticisms),
        evidence_base: JSON.stringify(defenseMatrix.evidenceBase),
        cross_references: JSON.stringify(defenseMatrix.crossReferences),
        coverage_metrics: JSON.stringify(defenseMatrix.coverage),
        robustness_metrics: JSON.stringify(defenseMatrix.robustness),
        metadata: JSON.stringify(defenseMatrix.metadata),
        created_at: defenseMatrix.generatedAt,
        completed_at: defenseMatrix.completedAt
      });

      logger.info(`Defense matrix saved: ${defenseMatrix.id}`);
    } catch (error) {
      logger.error(`Failed to save defense matrix: ${error.message}`);
    }
  }

  /**
   * Get defense matrix by ID
   */
  async getDefenseMatrix(matrixId) {
    try {
      const matrixData = await db('comprehensive_defense_matrices')
        .where('id', matrixId)
        .first();

      if (matrixData) {
        return {
          id: matrixData.id,
          researchId: matrixData.research_id,
          title: matrixData.title,
          domain: matrixData.domain,
          status: matrixData.status,
          version: matrixData.version,
          categories: JSON.parse(matrixData.categories_data),
          anticipatedCriticisms: JSON.parse(matrixData.anticipated_criticisms),
          evidenceBase: JSON.parse(matrixData.evidence_base),
          crossReferences: JSON.parse(matrixData.cross_references),
          coverage: JSON.parse(matrixData.coverage_metrics),
          robustness: JSON.parse(matrixData.robustness_metrics),
          metadata: JSON.parse(matrixData.metadata),
          generatedAt: matrixData.created_at,
          completedAt: matrixData.completed_at
        };
      }
    } catch (error) {
      logger.error(`Failed to retrieve defense matrix: ${error.message}`);
    }

    return null;
  }
}

module.exports = ComprehensiveDefenseMatrix;
