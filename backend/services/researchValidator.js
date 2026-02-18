const axios = require('axios');
const logger = require('./logger');
const db = require('../database/connection');

class ResearchValidator {
  constructor() {
    this.validationRules = {
      statistical: [
        'sample_size_adequacy',
        'effect_size_reporting',
        'confidence_intervals',
        'p_value_interpretation',
        'multiple_comparisons',
        'statistical_assumptions'
      ],
      methodological: [
        'control_groups',
        'randomization',
        'blinding',
        'measurement_validity',
        'confounding_variables',
        'selection_bias'
      ],
      logical: [
        'causal_inference',
        'correlation_causation',
        'circular_reasoning',
        'false_dichotomy',
        'strawman_arguments',
        'ad_hominem'
      ],
      citation: [
        'citation_accuracy',
        'citation_relevance',
        'primary_sources',
        'citation_recency',
        'citation_bias'
      ]
    };

    // Common statistical errors to detect
    this.statisticalPatterns = {
      p_hacking: /p\s*[<>=]\s*0\.0[0-4][0-9]/gi,
      inadequate_sample: /n\s*=\s*[1-9](?![0-9])/gi,
      missing_effect_size: /significant.*(?!effect\s*size|cohen|eta|omega)/gi,
      correlation_causation: /(correlation|associated).*(?:cause|lead|result)/gi,
      cherry_picking: /(selected|chose|picked).*(?:studies|data|results)/gi
    };

    // DOI and citation patterns
    this.citationPatterns = {
      doi: /10\.\d{4,}\/[^\s]+/g,
      arxiv: /arXiv:\d{4}\.\d{4,5}/g,
      pmid: /PMID:\s*\d+/g,
      isbn: /ISBN[-\s]*(?:\d{1,5}[-\s]*){3,7}\d{1,7}/g
    };
  }

  /**
   * Comprehensive validation of a research paper
   */
  async validatePaper(paper) {
    logger.info(`Starting comprehensive validation for paper: ${paper.title}`);
    
    const validationResults = {
      paperId: paper.id,
      timestamp: new Date().toISOString(),
      overallScore: 0,
      validationCategories: {},
      criticalIssues: [],
      warnings: [],
      suggestions: [],
      metadata: {
        validationVersion: '1.0.0',
        processingTime: 0
      }
    };

    const startTime = Date.now();

    try {
      // Run all validation categories in parallel
      const [
        statisticalResults,
        methodologicalResults,
        logicalResults,
        citationResults,
        integrityResults
      ] = await Promise.all([
        this.validateStatisticalClaims(paper),
        this.validateMethodology(paper),
        this.validateLogicalStructure(paper),
        this.validateCitations(paper),
        this.checkResearchIntegrity(paper)
      ]);

      validationResults.validationCategories = {
        statistical: statisticalResults,
        methodological: methodologicalResults,
        logical: logicalResults,
        citation: citationResults,
        integrity: integrityResults
      };

      // Calculate overall score and compile issues
      this.calculateOverallScore(validationResults);
      this.compileIssues(validationResults);

      validationResults.metadata.processingTime = Date.now() - startTime;

      // Save validation results
      await this.saveValidationResults(validationResults);

      return validationResults;

    } catch (error) {
      logger.error(`Validation failed for paper ${paper.id}: ${error.message}`);
      throw error;
    }
  }

  /**
   * Validate statistical claims and methods
   */
  async validateStatisticalClaims(paper) {
    const results = {
      score: 100,
      issues: [],
      checks: []
    };

    const content = `${paper.content} ${paper.abstract} ${paper.methodology}`.toLowerCase();

    // Check for p-hacking patterns
    const pHackingMatches = content.match(this.statisticalPatterns.p_hacking);
    if (pHackingMatches && pHackingMatches.length > 3) {
      results.issues.push({
        type: 'critical',
        category: 'p_hacking',
        message: 'Potential p-hacking detected: Multiple borderline significant p-values',
        evidence: pHackingMatches.slice(0, 5),
        severity: 'high'
      });
      results.score -= 25;
    }

    // Check for adequate sample sizes
    const sampleSizeMatches = content.match(this.statisticalPatterns.inadequate_sample);
    if (sampleSizeMatches) {
      results.issues.push({
        type: 'warning',
        category: 'sample_size',
        message: 'Potentially inadequate sample sizes detected',
        evidence: sampleSizeMatches,
        severity: 'medium'
      });
      results.score -= 15;
    }

    // Check for effect size reporting
    const effectSizePresent = /effect\s*size|cohen|eta\s*squared|omega\s*squared|r\s*squared/i.test(content);
    if (!effectSizePresent && /significant/i.test(content)) {
      results.issues.push({
        type: 'warning',
        category: 'effect_size',
        message: 'Statistical significance reported without effect sizes',
        severity: 'medium'
      });
      results.score -= 10;
    }

    // Check for confidence intervals
    const confidenceIntervalsPresent = /confidence\s*interval|95%\s*ci|\[.*,.*\]/i.test(content);
    if (!confidenceIntervalsPresent && /significant/i.test(content)) {
      results.issues.push({
        type: 'suggestion',
        category: 'confidence_intervals',
        message: 'Consider reporting confidence intervals alongside significance tests',
        severity: 'low'
      });
      results.score -= 5;
    }

    // Check for correlation/causation confusion
    const correlationCausationMatches = content.match(this.statisticalPatterns.correlation_causation);
    if (correlationCausationMatches) {
      results.issues.push({
        type: 'critical',
        category: 'causal_inference',
        message: 'Potential correlation-causation confusion detected',
        evidence: correlationCausationMatches.slice(0, 3),
        severity: 'high'
      });
      results.score -= 20;
    }

    results.checks = [
      { name: 'P-hacking detection', passed: !pHackingMatches || pHackingMatches.length <= 3 },
      { name: 'Sample size adequacy', passed: !sampleSizeMatches },
      { name: 'Effect size reporting', passed: effectSizePresent },
      { name: 'Confidence intervals', passed: confidenceIntervalsPresent },
      { name: 'Causal inference', passed: !correlationCausationMatches }
    ];

    return results;
  }

  /**
   * Validate research methodology
   */
  async validateMethodology(paper) {
    const results = {
      score: 100,
      issues: [],
      checks: []
    };

    const content = `${paper.content} ${paper.methodology}`.toLowerCase();

    // Check for control groups
    const controlGroupPresent = /control\s*group|control\s*condition|placebo|comparison\s*group/i.test(content);
    if (!controlGroupPresent && /experiment/i.test(content)) {
      results.issues.push({
        type: 'critical',
        category: 'control_groups',
        message: 'Experimental study appears to lack proper control groups',
        severity: 'high'
      });
      results.score -= 30;
    }

    // Check for randomization
    const randomizationPresent = /random|randomiz|randomis/i.test(content);
    if (!randomizationPresent && /experiment|trial/i.test(content)) {
      results.issues.push({
        type: 'warning',
        category: 'randomization',
        message: 'No mention of randomization in experimental design',
        severity: 'medium'
      });
      results.score -= 15;
    }

    // Check for blinding
    const blindingPresent = /blind|mask/i.test(content);
    if (!blindingPresent && /experiment|trial/i.test(content)) {
      results.issues.push({
        type: 'suggestion',
        category: 'blinding',
        message: 'Consider implementing blinding to reduce bias',
        severity: 'low'
      });
      results.score -= 10;
    }

    // Check for confounding variables discussion
    const confoundingDiscussed = /confound|covariate|control.*variable|alternative.*explanation/i.test(content);
    if (!confoundingDiscussed) {
      results.issues.push({
        type: 'warning',
        category: 'confounding',
        message: 'Limited discussion of potential confounding variables',
        severity: 'medium'
      });
      results.score -= 15;
    }

    results.checks = [
      { name: 'Control groups', passed: controlGroupPresent },
      { name: 'Randomization', passed: randomizationPresent },
      { name: 'Blinding procedures', passed: blindingPresent },
      { name: 'Confounding variables', passed: confoundingDiscussed }
    ];

    return results;
  }

  /**
   * Validate logical structure and reasoning
   */
  async validateLogicalStructure(paper) {
    const results = {
      score: 100,
      issues: [],
      checks: []
    };

    const content = `${paper.content} ${paper.abstract}`;

    // Check for circular reasoning
    const circularReasoningPatterns = [
      /because.*therefore.*because/gi,
      /assume.*prove.*assumption/gi,
      /define.*as.*definition/gi
    ];

    circularReasoningPatterns.forEach((pattern, index) => {
      const matches = content.match(pattern);
      if (matches) {
        results.issues.push({
          type: 'critical',
          category: 'circular_reasoning',
          message: 'Potential circular reasoning detected',
          evidence: matches.slice(0, 2),
          severity: 'high'
        });
        results.score -= 15;
      }
    });

    // Check for false dichotomies
    const falseDichotomyPattern = /either.*or(?!.*other)|only.*two.*option|must.*be.*or/gi;
    const falseDichotomyMatches = content.match(falseDichotomyPattern);
    if (falseDichotomyMatches) {
      results.issues.push({
        type: 'warning',
        category: 'false_dichotomy',
        message: 'Potential false dichotomy detected',
        evidence: falseDichotomyMatches.slice(0, 3),
        severity: 'medium'
      });
      results.score -= 10;
    }

    // Check for strawman arguments
    const strawmanPattern = /critics.*claim.*(?:however|but).*never.*said|opponents.*argue.*(?:this|that).*misrepresent/gi;
    const strawmanMatches = content.match(strawmanPattern);
    if (strawmanMatches) {
      results.issues.push({
        type: 'warning',
        category: 'strawman',
        message: 'Potential strawman argument detected',
        evidence: strawmanMatches.slice(0, 2),
        severity: 'medium'
      });
      results.score -= 10;
    }

    results.checks = [
      { name: 'Circular reasoning', passed: !circularReasoningPatterns.some(p => content.match(p)) },
      { name: 'False dichotomies', passed: !falseDichotomyMatches },
      { name: 'Strawman arguments', passed: !strawmanMatches }
    ];

    return results;
  }

  /**
   * Validate citations and references
   */
  async validateCitations(paper) {
    const results = {
      score: 100,
      issues: [],
      checks: [],
      citationAnalysis: {
        totalCitations: 0,
        validDOIs: 0,
        brokenLinks: 0,
        recentCitations: 0,
        primarySources: 0
      }
    };

    const content = `${paper.content} ${paper.references || ''}`;

    // Extract citations
    const dois = content.match(this.citationPatterns.doi) || [];
    const arxivs = content.match(this.citationPatterns.arxiv) || [];
    
    results.citationAnalysis.totalCitations = dois.length + arxivs.length;

    // Validate DOIs (sample check for performance)
    const sampleDOIs = dois.slice(0, 10);
    let validDOICount = 0;
    
    for (const doi of sampleDOIs) {
      try {
        const isValid = await this.validateDOI(doi);
        if (isValid) validDOICount++;
      } catch (error) {
        // Continue with other DOIs
      }
    }

    results.citationAnalysis.validDOIs = validDOICount;

    // Check citation recency
    const currentYear = new Date().getFullYear();
    const recentYearPattern = new RegExp(`(${currentYear - 5}|${currentYear - 4}|${currentYear - 3}|${currentYear - 2}|${currentYear - 1}|${currentYear})`, 'g');
    const recentCitations = content.match(recentYearPattern) || [];
    results.citationAnalysis.recentCitations = recentCitations.length;

    // Citation quality checks
    if (results.citationAnalysis.totalCitations < 10) {
      results.issues.push({
        type: 'warning',
        category: 'citation_quantity',
        message: 'Relatively few citations for academic work',
        severity: 'medium'
      });
      results.score -= 15;
    }

    if (validDOICount < sampleDOIs.length * 0.8) {
      results.issues.push({
        type: 'critical',
        category: 'citation_validity',
        message: 'High proportion of invalid or inaccessible citations',
        severity: 'high'
      });
      results.score -= 25;
    }

    if (recentCitations.length < results.citationAnalysis.totalCitations * 0.3) {
      results.issues.push({
        type: 'suggestion',
        category: 'citation_recency',
        message: 'Consider including more recent citations',
        severity: 'low'
      });
      results.score -= 5;
    }

    results.checks = [
      { name: 'Adequate citation count', passed: results.citationAnalysis.totalCitations >= 10 },
      { name: 'Valid citations', passed: validDOICount >= sampleDOIs.length * 0.8 },
      { name: 'Recent citations', passed: recentCitations.length >= results.citationAnalysis.totalCitations * 0.3 }
    ];

    return results;
  }

  /**
   * Check research integrity and potential misconduct
   */
  async checkResearchIntegrity(paper) {
    const results = {
      score: 100,
      issues: [],
      checks: []
    };

    const content = `${paper.content} ${paper.abstract}`;

    // Check for potential plagiarism indicators
    const plagiarismIndicators = [
      /copy.*paste/gi,
      /identical.*text/gi,
      /without.*attribution/gi,
      /borrowed.*without/gi
    ];

    plagiarismIndicators.forEach(pattern => {
      const matches = content.match(pattern);
      if (matches) {
        results.issues.push({
          type: 'critical',
          category: 'plagiarism_risk',
          message: 'Potential plagiarism indicators detected',
          evidence: matches.slice(0, 2),
          severity: 'high'
        });
        results.score -= 30;
      }
    });

    // Check for data fabrication indicators
    const fabricationIndicators = [
      /perfect.*correlation/gi,
      /exactly.*significant/gi,
      /convenient.*results/gi,
      /too.*good.*to.*be.*true/gi
    ];

    fabricationIndicators.forEach(pattern => {
      const matches = content.match(pattern);
      if (matches) {
        results.issues.push({
          type: 'warning',
          category: 'fabrication_risk',
          message: 'Results appear unusually convenient - verify data integrity',
          evidence: matches.slice(0, 2),
          severity: 'medium'
        });
        results.score -= 20;
      }
    });

    // Check for ethical considerations
    const ethicsPresent = /ethics|consent|approval|institutional.*review|irb/i.test(content);
    const humanSubjects = /participant|subject|volunteer|patient/i.test(content);
    
    if (humanSubjects && !ethicsPresent) {
      results.issues.push({
        type: 'critical',
        category: 'ethics',
        message: 'Human subjects research without mention of ethical approval',
        severity: 'high'
      });
      results.score -= 25;
    }

    results.checks = [
      { name: 'Plagiarism indicators', passed: !plagiarismIndicators.some(p => content.match(p)) },
      { name: 'Data fabrication indicators', passed: !fabricationIndicators.some(p => content.match(p)) },
      { name: 'Ethical considerations', passed: !humanSubjects || ethicsPresent }
    ];

    return results;
  }

  /**
   * Validate DOI by checking if it resolves
   */
  async validateDOI(doi) {
    try {
      const response = await axios.head(`https://doi.org/${doi}`, {
        timeout: 5000,
        maxRedirects: 5
      });
      return response.status === 200;
    } catch (error) {
      return false;
    }
  }

  /**
   * Calculate overall validation score
   */
  calculateOverallScore(validationResults) {
    const categories = validationResults.validationCategories;
    const weights = {
      statistical: 0.25,
      methodological: 0.25,
      logical: 0.20,
      citation: 0.15,
      integrity: 0.15
    };

    let weightedScore = 0;
    Object.entries(weights).forEach(([category, weight]) => {
      if (categories[category]) {
        weightedScore += categories[category].score * weight;
      }
    });

    validationResults.overallScore = Math.round(weightedScore);
  }

  /**
   * Compile all issues into categorized lists
   */
  compileIssues(validationResults) {
    const categories = validationResults.validationCategories;
    
    Object.values(categories).forEach(category => {
      if (category.issues) {
        category.issues.forEach(issue => {
          switch (issue.type) {
            case 'critical':
              validationResults.criticalIssues.push(issue);
              break;
            case 'warning':
              validationResults.warnings.push(issue);
              break;
            case 'suggestion':
              validationResults.suggestions.push(issue);
              break;
          }
        });
      }
    });
  }

  /**
   * Save validation results to database
   */
  async saveValidationResults(validationResults) {
    try {
      await db('validation_results').insert({
        id: require('uuid').v4(),
        paper_id: validationResults.paperId,
        overall_score: validationResults.overallScore,
        validation_data: JSON.stringify(validationResults),
        created_at: new Date()
      });

      logger.info(`Saved validation results for paper ${validationResults.paperId}, score: ${validationResults.overallScore}`);
    } catch (error) {
      logger.error(`Failed to save validation results: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get validation history for a paper
   */
  async getValidationHistory(paperId, limit = 10) {
    const results = await db('validation_results')
      .where({ paper_id: paperId })
      .orderBy('created_at', 'desc')
      .limit(limit);

    return results.map(result => ({
      ...result,
      validation_data: JSON.parse(result.validation_data)
    }));
  }
}

module.exports = ResearchValidator;
