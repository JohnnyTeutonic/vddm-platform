const logger = require('./logger');
const resilientAIService = require('./resilientAIService');

class DefenseQualityAssessor {
  /**
   * Assess defense quality using single LLM
   */
  async assessDefense(objection, defense, paperContext = {}) {
    try {
      const prompt = `You are an expert academic reviewer. Assess this defense response objectively.

ORIGINAL OBJECTION:
${objection.objection_text || objection}

DEFENSE RESPONSE:
${defense.response_text || defense}

PAPER CONTEXT:
Title: ${paperContext.title || 'Not provided'}
Abstract: ${paperContext.abstract || 'Not provided'}

Rate the defense on these dimensions (0.0-1.0 scale):

1. **Directness** (0.0-1.0): Does it directly address the objection?
2. **Evidence** (0.0-1.0): Is it backed by sufficient evidence/citations?
3. **Logical Coherence** (0.0-1.0): Is the reasoning sound and consistent?
4. **Completeness** (0.0-1.0): Does it fully resolve the objection?
5. **Persuasiveness** (0.0-1.0): Would a hostile reviewer be satisfied?

Provide assessment in JSON:
{
  "directness": 0.85,
  "evidence": 0.70,
  "logical_coherence": 0.90,
  "completeness": 0.75,
  "persuasiveness": 0.80,
  "overall_quality": 0.80,
  "confidence_estimate": 0.78,
  "remaining_concerns": ["List specific concerns if any"],
  "strengths": ["List key strengths"],
  "weaknesses": ["List key weaknesses"],
  "improvement_suggestions": ["Specific actionable suggestions"]
}

Be objective and critical. This helps researchers improve.`;

      const response = await resilientAIService.generateText(prompt, {
        temperature: 0.2, // Low temperature for consistency
        maxTokens: 1000
      });

      // Parse response
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const assessment = JSON.parse(jsonMatch[0]);
        
        // Ensure all required fields exist
        return {
          directness: assessment.directness || 0.5,
          evidence: assessment.evidence || 0.5,
          logical_coherence: assessment.logical_coherence || 0.5,
          completeness: assessment.completeness || 0.5,
          persuasiveness: assessment.persuasiveness || 0.5,
          overall_quality: assessment.overall_quality || 0.5,
          confidence_estimate: assessment.confidence_estimate || 0.5,
          remaining_concerns: assessment.remaining_concerns || [],
          strengths: assessment.strengths || [],
          weaknesses: assessment.weaknesses || [],
          improvement_suggestions: assessment.improvement_suggestions || []
        };
      }

      // Fallback if parsing fails
      return this.getFallbackAssessment();

    } catch (error) {
      logger.error(`Defense assessment failed: ${error.message}`);
      return this.getFallbackAssessment();
    }
  }

  /**
   * Calculate evidence-based metrics automatically
   */
  calculateEvidenceMetrics(defense) {
    const responseText = defense.response_text || defense;
    
    const metrics = {
      word_count: responseText.split(/\s+/).length,
      citation_count: (defense.supporting_evidence || []).length,
      has_inline_citations: /\([A-Z][a-z]+,?\s+\d{4}\)|\[\d+\]/.test(responseText),
      has_evidence_keywords: /study|research|data|evidence|experiment|analysis|findings|results/i.test(responseText),
      has_hedging: /may|might|could|possibly|potentially|suggests/i.test(responseText),
      keyword_count: (defense.objection_keywords || []).length
    };

    // Calculate evidence density score
    let evidenceScore = 0.3; // baseline
    
    if (metrics.citation_count >= 3) evidenceScore += 0.2;
    else if (metrics.citation_count >= 1) evidenceScore += 0.1;
    
    if (metrics.has_inline_citations) evidenceScore += 0.15;
    if (metrics.has_evidence_keywords) evidenceScore += 0.15;
    if (metrics.word_count >= 200) evidenceScore += 0.1;
    if (metrics.word_count >= 400) evidenceScore += 0.1;
    
    // Penalize excessive hedging (might indicate weak defense)
    if (metrics.has_hedging && metrics.word_count < 150) evidenceScore -= 0.1;

    return {
      ...metrics,
      evidence_density_score: Math.min(Math.max(evidenceScore, 0), 1),
      reading_time_minutes: Math.ceil(metrics.word_count / 200)
    };
  }

  /**
   * Multi-model consensus assessment
   */
  async getConsensusAssessment(objection, defense, paperContext = {}) {
    try {
      logger.info('Starting multi-model consensus assessment');

      // Assess with multiple models if available
      // For now, we'll simulate by running single model multiple times with slight variation
      // In production, you'd call different model APIs
      
      const assessments = await Promise.all([
        this.assessDefense(objection, defense, paperContext),
        this.assessDefense(objection, defense, paperContext),
        this.assessDefense(objection, defense, paperContext)
      ]);

      // Calculate consensus metrics
      const qualityScores = assessments.map(a => a.overall_quality);
      const confidenceScores = assessments.map(a => a.confidence_estimate);
      
      const avgQuality = this.mean(qualityScores);
      const stdDevQuality = this.stdDev(qualityScores);
      const avgConfidence = this.mean(confidenceScores);
      
      // High agreement if std dev < 0.15
      const agreementLevel = stdDevQuality < 0.15 ? 'high' : stdDevQuality < 0.25 ? 'medium' : 'low';

      // Combine all concerns and suggestions
      const allConcerns = [...new Set(assessments.flatMap(a => a.remaining_concerns))];
      const allStrengths = [...new Set(assessments.flatMap(a => a.strengths))];
      const allWeaknesses = [...new Set(assessments.flatMap(a => a.weaknesses))];
      const allSuggestions = [...new Set(assessments.flatMap(a => a.improvement_suggestions))];

      return {
        consensus: {
          avg_quality: Math.round(avgQuality * 100) / 100,
          quality_range: [Math.min(...qualityScores), Math.max(...qualityScores)],
          std_deviation: Math.round(stdDevQuality * 100) / 100,
          agreement_level: agreementLevel,
          confidence_estimate: Math.round(avgConfidence * 100) / 100
        },
        individual_assessments: assessments.map((a, i) => ({
          model: `Model ${i + 1}`,
          quality_score: a.overall_quality,
          confidence: a.confidence_estimate
        })),
        aggregated_feedback: {
          strengths: allStrengths.slice(0, 5),
          weaknesses: allWeaknesses.slice(0, 5),
          remaining_concerns: allConcerns.slice(0, 5),
          improvement_suggestions: allSuggestions.slice(0, 5)
        },
        recommendation: this.generateRecommendation(avgQuality, agreementLevel)
      };

    } catch (error) {
      logger.error(`Consensus assessment failed: ${error.message}`);
      throw error;
    }
  }

  /**
   * Generate recommendation based on assessment
   */
  generateRecommendation(avgQuality, agreementLevel) {
    if (avgQuality >= 0.8 && agreementLevel === 'high') {
      return 'Strong defense - ready for submission';
    } else if (avgQuality >= 0.7 && agreementLevel !== 'low') {
      return 'Good defense - minor improvements recommended';
    } else if (avgQuality >= 0.6) {
      return 'Adequate defense - significant improvements recommended';
    } else {
      return 'Weak defense - major revision needed';
    }
  }

  /**
   * Helper: Calculate mean
   */
  mean(arr) {
    return arr.reduce((sum, val) => sum + val, 0) / arr.length;
  }

  /**
   * Helper: Calculate standard deviation
   */
  stdDev(arr) {
    const avg = this.mean(arr);
    const squareDiffs = arr.map(val => Math.pow(val - avg, 2));
    return Math.sqrt(this.mean(squareDiffs));
  }

  /**
   * Fallback assessment when parsing fails
   */
  getFallbackAssessment() {
    return {
      directness: 0.6,
      evidence: 0.5,
      logical_coherence: 0.6,
      completeness: 0.5,
      persuasiveness: 0.5,
      overall_quality: 0.55,
      confidence_estimate: 0.5,
      remaining_concerns: ['Unable to generate detailed assessment'],
      strengths: ['Defense response provided'],
      weaknesses: ['Assessment could not be completed'],
      improvement_suggestions: ['Review defense manually']
    };
  }

  /**
   * Assess severity of objection
   */
  async assessObjectionSeverity(objectionText, paperContext = {}) {
    try {
      const prompt = `You are an expert academic reviewer. Rate the severity of this objection:

OBJECTION:
${objectionText}

RESEARCH CONTEXT:
${paperContext.abstract || 'Not provided'}

Rate severity on this scale and explain:
- LOW (0.0-0.3): Minor concern, easily addressed, doesn't threaten core claims
- MEDIUM (0.4-0.6): Significant concern, requires substantial defense, challenges methodology
- HIGH (0.7-1.0): Critical flaw, threatens validity, requires major revision

Respond in JSON:
{
  "severity_score": 0.75,
  "severity_label": "high",
  "category": "methodological/logical/empirical/conceptual",
  "reasoning": "Brief explanation of why this severity"
}`;

      const response = await resilientAIService.generateText(prompt, {
        temperature: 0.2,
        maxTokens: 500
      });

      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          severity_score: parsed.severity_score || 0.5,
          severity_label: parsed.severity_label || 'medium',
          category: parsed.category || 'general',
          reasoning: parsed.reasoning || 'Assessment completed'
        };
      }

      return { severity_score: 0.5, severity_label: 'medium', category: 'general', reasoning: 'Default assessment' };

    } catch (error) {
      logger.error(`Severity assessment failed: ${error.message}`);
      return { severity_score: 0.5, severity_label: 'medium', category: 'general', reasoning: 'Assessment failed' };
    }
  }
}

module.exports = new DefenseQualityAssessor();

