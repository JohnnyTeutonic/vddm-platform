const logger = require('./logger');
const resilientAIService = require('./resilientAIService');

class AgenticDefenseValidation {
  /**
   * Full adversarial validation: Attacker → Defender → Judge
   */
  async validateDefense(objection, defense, paperContext = {}) {
    try {
      logger.info('Starting agentic defense validation');

      // Phase 1: Attacker tries to break the defense
      const attackPhase = await this.attackerPhase(objection, defense, paperContext);
      
      // Phase 2: Defender assesses robustness
      const defensePhase = await this.defenderPhase(objection, defense, attackPhase.counter_arguments, paperContext);
      
      // Phase 3: Judge provides final verdict
      const judgePhase = await this.judgePhase(objection, defense, attackPhase, defensePhase, paperContext);

      return {
        validation_id: this.generateValidationId(),
        timestamp: new Date().toISOString(),
        phases: {
          attack: attackPhase,
          defense: defensePhase,
          judgment: judgePhase
        },
        final_verdict: {
          robustness_score: judgePhase.robustness_score,
          confidence_estimate: judgePhase.confidence_estimate,
          verdict: judgePhase.verdict,
          recommendation: judgePhase.recommendation
        },
        dialogue_summary: this.summarizeDialogue(attackPhase, defensePhase, judgePhase)
      };

    } catch (error) {
      logger.error(`Agentic validation failed: ${error.message}`);
      throw error;
    }
  }

  /**
   * Phase 1: Attacker attempts to break the defense
   */
  async attackerPhase(objection, defense, paperContext) {
    const prompt = `You are a hostile academic reviewer. Your goal: Find weaknesses in this defense response.

ORIGINAL OBJECTION:
${objection.objection_text || objection}

RESEARCHER'S DEFENSE:
${defense.response_text || defense}

PAPER CONTEXT:
${paperContext.abstract || 'Not provided'}

Your task: Generate 3-5 strong counterarguments that challenge this defense. Be aggressive but intellectually honest.

For each counterargument:
1. Identify a specific weakness in the defense
2. Explain why it's problematic
3. Rate how damaging it is (0.0-1.0)

Respond in JSON:
{
  "counter_arguments": [
    {
      "argument": "Specific counterargument",
      "weakness_identified": "What part of the defense fails",
      "damage_score": 0.75,
      "reasoning": "Why this matters"
    }
  ],
  "overall_assessment": "Summary of defense's vulnerabilities",
  "attack_strength": 0.70
}

Be a fierce but fair critic.`;

    try {
      const response = await resilientAIService.generateText(prompt, {
        temperature: 0.5,
        maxTokens: 1200
      });

      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          counter_arguments: parsed.counter_arguments || [],
          overall_assessment: parsed.overall_assessment || 'Assessment not provided',
          attack_strength: parsed.attack_strength || 0.5,
          attacker_role: 'Hostile Reviewer'
        };
      }

      return this.getFallbackAttack();

    } catch (error) {
      logger.error(`Attacker phase failed: ${error.message}`);
      return this.getFallbackAttack();
    }
  }

  /**
   * Phase 2: Defender evaluates if defense can withstand attacks
   */
  async defenderPhase(objection, defense, counterArguments, paperContext) {
    const attackSummary = Array.isArray(counterArguments) 
      ? counterArguments.map(ca => ca.argument || ca).join('\n- ')
      : 'No specific attacks generated';

    const prompt = `You are defending this research response against hostile criticism.

ORIGINAL OBJECTION:
${objection.objection_text || objection}

YOUR DEFENSE:
${defense.response_text || defense}

HOSTILE REVIEWER'S COUNTERATTACKS:
- ${attackSummary}

Your task: Honestly assess whether your defense withstands these attacks.

For each counterattack:
1. Can your defense address it? (yes/no/partially)
2. How strong is your counter-defense? (0.0-1.0)
3. What additional evidence/argument would strengthen it?

Respond in JSON:
{
  "counterattack_analysis": [
    {
      "attack": "The counterattack",
      "can_address": "yes/no/partially",
      "counter_strength": 0.65,
      "needed_improvement": "What would make defense stronger"
    }
  ],
  "overall_robustness": 0.70,
  "defense_verdict": "honest assessment of defense strength",
  "weakest_point": "The defense's weakest aspect"
}

Be honest - this helps the researcher improve.`;

    try {
      const response = await resilientAIService.generateText(prompt, {
        temperature: 0.3,
        maxTokens: 1200
      });

      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          counterattack_analysis: parsed.counterattack_analysis || [],
          overall_robustness: parsed.overall_robustness || 0.6,
          defense_verdict: parsed.defense_verdict || 'Assessment not provided',
          weakest_point: parsed.weakest_point || 'Not identified',
          defender_role: 'Defense Evaluator'
        };
      }

      return this.getFallbackDefense();

    } catch (error) {
      logger.error(`Defender phase failed: ${error.message}`);
      return this.getFallbackDefense();
    }
  }

  /**
   * Phase 3: Impartial judge provides final verdict
   */
  async judgePhase(objection, defense, attackPhase, defensePhase, paperContext) {
    const prompt = `You are an impartial academic judge evaluating this defense through adversarial testing.

ORIGINAL OBJECTION:
${objection.objection_text || objection}

RESEARCHER'S DEFENSE:
${defense.response_text || defense}

ATTACKER'S ASSESSMENT:
${attackPhase.overall_assessment}
Attack Strength: ${attackPhase.attack_strength}

DEFENDER'S ASSESSMENT:
${defensePhase.defense_verdict}
Defense Robustness: ${defensePhase.overall_robustness}

Your task: Provide final impartial verdict.

Consider:
1. Does the defense address the original objection effectively?
2. How well does it withstand hostile criticism?
3. What's the confidence level a critical reviewer would accept it?
4. What's the primary remaining vulnerability?

Respond in JSON:
{
  "robustness_score": 0.75,
  "confidence_estimate": 0.70,
  "verdict": "concise overall assessment",
  "primary_strength": "What the defense does well",
  "primary_weakness": "What most needs improvement",
  "recommendation": "ready/needs-minor-revision/needs-major-revision",
  "reasoning": "Explanation of verdict"
}

Be balanced and objective.`;

    try {
      const response = await resilientAIService.generateText(prompt, {
        temperature: 0.2,
        maxTokens: 1000
      });

      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          robustness_score: parsed.robustness_score || 0.65,
          confidence_estimate: parsed.confidence_estimate || 0.60,
          verdict: parsed.verdict || 'Verdict not provided',
          primary_strength: parsed.primary_strength || 'Not identified',
          primary_weakness: parsed.primary_weakness || 'Not identified',
          recommendation: parsed.recommendation || 'needs-review',
          reasoning: parsed.reasoning || 'Assessment completed',
          judge_role: 'Impartial Judge'
        };
      }

      return this.getFallbackJudgment();

    } catch (error) {
      logger.error(`Judge phase failed: ${error.message}`);
      return this.getFallbackJudgment();
    }
  }

  /**
   * Quick validation (single-pass, faster)
   */
  async quickValidate(objection, defense) {
    try {
      const prompt = `You are an expert reviewer. Quickly assess this defense's robustness:

OBJECTION: ${objection.objection_text || objection}
DEFENSE: ${defense.response_text || defense}

Rate 0-100 and provide brief feedback on:
1. Strength
2. Main weakness
3. Confidence estimate

JSON response:
{
  "robustness_score": 75,
  "main_strength": "...",
  "main_weakness": "...",
  "confidence_estimate": 70
}`;

      const response = await resilientAIService.generateText(prompt, {
        temperature: 0.3,
        maxTokens: 500
      });

      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }

      return {
        robustness_score: 65,
        main_strength: 'Defense provided',
        main_weakness: 'Quick assessment incomplete',
        confidence_estimate: 60
      };

    } catch (error) {
      logger.error(`Quick validation failed: ${error.message}`);
      throw error;
    }
  }

  /**
   * Summarize the adversarial dialogue
   */
  summarizeDialogue(attackPhase, defensePhase, judgePhase) {
    return {
      attacker_found: attackPhase.counter_arguments?.length || 0,
      defender_robustness: defensePhase.overall_robustness || 0.6,
      judge_confidence: judgePhase.confidence_estimate || 0.6,
      final_recommendation: judgePhase.recommendation || 'needs-review',
      key_insight: judgePhase.reasoning || 'Validation completed'
    };
  }

  /**
   * Generate validation ID
   */
  generateValidationId() {
    return `validation_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Fallback responses
   */
  getFallbackAttack() {
    return {
      counter_arguments: [{
        argument: 'Defense requires additional empirical support',
        weakness_identified: 'Limited citation of evidence',
        damage_score: 0.5,
        reasoning: 'Standard academic expectation'
      }],
      overall_assessment: 'Defense assessment incomplete',
      attack_strength: 0.5,
      attacker_role: 'Hostile Reviewer'
    };
  }

  getFallbackDefense() {
    return {
      counterattack_analysis: [],
      overall_robustness: 0.6,
      defense_verdict: 'Defensive assessment incomplete',
      weakest_point: 'Unable to identify specific weakness',
      defender_role: 'Defense Evaluator'
    };
  }

  getFallbackJudgment() {
    return {
      robustness_score: 0.65,
      confidence_estimate: 0.60,
      verdict: 'Standard defense requiring review',
      primary_strength: 'Response addresses objection',
      primary_weakness: 'Could be strengthened with additional evidence',
      recommendation: 'needs-minor-revision',
      reasoning: 'Standard assessment applied',
      judge_role: 'Impartial Judge'
    };
  }
}

module.exports = new AgenticDefenseValidation();

