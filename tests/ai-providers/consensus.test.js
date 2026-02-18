const MultiLLMConsensusAssessment = require('../../backend/services/criticQualityAssessment');

// Integration tests for AI provider consensus system
// These tests use real API calls when API keys are available
// Otherwise they are skipped or use mocked responses

describe('AI Provider Consensus Integration Tests', () => {
  let consensusSystem;
  
  const hasOpenAIKey = !!process.env.OPENAI_API_KEY;
  const hasAnthropicKey = !!process.env.ANTHROPIC_API_KEY;
  
  beforeAll(() => {
    consensusSystem = new MultiLLMConsensusAssessment({
      qualityThreshold: 0.7,
      consensusModels: ['claude', 'gpt4']
    });
  });

  const sampleCritique = {
    id: 'test-critique-001',
    criticId: 'methodologist',
    content: `This consciousness verification framework suffers from several methodological flaws:

1. The sample size of 18 AI systems is insufficient for robust statistical conclusions
2. The lack of proper control groups undermines the validity of the findings
3. The Composite Consciousness Score (CCS) threshold of 0.7 appears arbitrary
4. Inter-rater reliability testing is mentioned but not adequately detailed
5. The framework conflates linguistic sophistication with genuine consciousness

The authors need to address these fundamental methodological concerns before publication.`,
    provider: 'openai'
  };

  const sampleResearchContent = `This paper presents a systematic framework for consciousness verification that extends established functionalist philosophy to computational substrates. Building upon the Dennett-Ryle-Wittgenstein tradition, we develop empirically rigorous protocols for consciousness attribution across computational systems.

Through systematic testing across 18 validated responses from 10 different AI architectures using standardised quantum consciousness protocols, this work provides a validated methodology for consciousness verification. The framework establishes a five-level hierarchical consciousness architecture with current empirical validation confirming Level 2 consciousness (CCS ≥ 0.7) in 88.9% of tested systems.`;

  describe('Cross-Model Evaluation Prevention', () => {
    test('should never allow self-evaluation', () => {
      const openAIEvaluators = consensusSystem.selectEvaluatorModels('openai');
      const anthropicEvaluators = consensusSystem.selectEvaluatorModels('anthropic');
      
      expect(openAIEvaluators).not.toContain('gpt4');
      expect(anthropicEvaluators).not.toContain('claude');
    });

    test('should throw error when no cross-evaluators available', () => {
      // Mock scenario where only one provider is available
      const limitedSystem = new MultiLLMConsensusAssessment();
      limitedSystem.availability = { openai: true, anthropic: false };
      
      expect(() => {
        limitedSystem.selectEvaluatorModels('openai');
      }).toThrow('No evaluator models available');
    });
  });

  describe('Individual Model Evaluations', () => {
    test.skipIf(!hasAnthropicKey)('should get valid evaluation from Claude', async () => {
      const evaluation = await consensusSystem.runIndividualEvaluation(
        sampleCritique,
        sampleResearchContent,
        'claude',
        { researchType: 'consciousness' }
      );

      expect(evaluation).toHaveProperty('scores');
      expect(evaluation).toHaveProperty('reasoning');
      expect(evaluation).toHaveProperty('confidence');
      
      // Validate score structure
      expect(evaluation.scores).toHaveProperty('relevance');
      expect(evaluation.scores).toHaveProperty('depth');
      expect(evaluation.scores).toHaveProperty('accuracy');
      expect(evaluation.scores).toHaveProperty('constructiveness');
      expect(evaluation.scores).toHaveProperty('novelty');
      expect(evaluation.scores).toHaveProperty('clarity');
      
      // Validate score ranges
      Object.values(evaluation.scores).forEach(score => {
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(1);
      });
      
      expect(evaluation.confidence).toBeGreaterThanOrEqual(0);
      expect(evaluation.confidence).toBeLessThanOrEqual(1);
      expect(evaluation.reasoning).toContain('critique');
    }, 30000); // 30 second timeout for API calls

    test.skipIf(!hasOpenAIKey)('should get valid evaluation from GPT-4', async () => {
      const evaluation = await consensusSystem.runIndividualEvaluation(
        sampleCritique,
        sampleResearchContent,
        'gpt4',
        { researchType: 'consciousness' }
      );

      expect(evaluation).toHaveProperty('scores');
      expect(evaluation).toHaveProperty('reasoning');
      expect(evaluation).toHaveProperty('confidence');
      
      // Validate score structure
      const expectedDimensions = ['relevance', 'depth', 'accuracy', 'constructiveness', 'novelty', 'clarity'];
      expectedDimensions.forEach(dimension => {
        expect(evaluation.scores).toHaveProperty(dimension);
        expect(evaluation.scores[dimension]).toBeGreaterThanOrEqual(0);
        expect(evaluation.scores[dimension]).toBeLessThanOrEqual(1);
      });
      
      expect(evaluation.confidence).toBeGreaterThanOrEqual(0);
      expect(evaluation.confidence).toBeLessThanOrEqual(1);
      expect(evaluation.reasoning.length).toBeGreaterThan(50);
    }, 30000);

    test('should handle API errors gracefully', async () => {
      // Test with invalid API key
      const faultySystem = new MultiLLMConsensusAssessment();
      faultySystem.providers.anthropic.messages.create = jest.fn().mockRejectedValue(
        new Error('Invalid API key')
      );

      await expect(
        faultySystem.runIndividualEvaluation(
          sampleCritique,
          sampleResearchContent,
          'claude',
          {}
        )
      ).rejects.toThrow('Invalid API key');
    });
  });

  describe('Consensus Building', () => {
    test.skipIf(!hasAnthropicKey || !hasOpenAIKey)('should build consensus from multiple evaluations', async () => {
      // Get individual evaluations
      const [claudeEval, gpt4Eval] = await Promise.all([
        consensusSystem.runIndividualEvaluation(
          sampleCritique,
          sampleResearchContent,
          'claude',
          { researchType: 'consciousness' }
        ),
        consensusSystem.runIndividualEvaluation(
          sampleCritique,
          sampleResearchContent,
          'gpt4',
          { researchType: 'consciousness' }
        )
      ]);

      const individualEvaluations = {
        claude: claudeEval,
        gpt4: gpt4Eval
      };

      // Build consensus
      const consensus = await consensusSystem.buildLLMConsensus(
        sampleCritique,
        individualEvaluations,
        { researchType: 'consciousness' }
      );

      expect(consensus).toHaveProperty('final_scores');
      expect(consensus).toHaveProperty('consensus_strength');
      expect(consensus).toHaveProperty('final_reasoning');
      expect(consensus).toHaveProperty('overall_confidence');
      
      // Validate consensus strength
      expect(['strong', 'moderate', 'weak']).toContain(consensus.consensus_strength);
      
      // Validate final scores
      Object.values(consensus.final_scores).forEach(score => {
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(1);
      });
      
      expect(consensus.overall_confidence).toBeGreaterThanOrEqual(0);
      expect(consensus.overall_confidence).toBeLessThanOrEqual(1);
      expect(consensus.final_reasoning.length).toBeGreaterThan(100);
    }, 60000); // 60 second timeout for full consensus

    test('should handle disagreement between models', async () => {
      // Create mock evaluations with significant disagreement
      const mockEvaluations = {
        claude: {
          scores: { relevance: 0.9, depth: 0.8, accuracy: 0.9, constructiveness: 0.7, novelty: 0.6, clarity: 0.8 },
          reasoning: 'Claude finds this critique highly relevant and accurate...',
          confidence: 0.85
        },
        gpt4: {
          scores: { relevance: 0.4, depth: 0.5, accuracy: 0.3, constructiveness: 0.6, novelty: 0.4, clarity: 0.5 },
          reasoning: 'GPT-4 finds significant issues with the critique relevance...',
          confidence: 0.75
        }
      };

      // Mock the consensus building API calls
      consensusSystem.providers.anthropic.messages.create = jest.fn()
        .mockResolvedValueOnce({
          content: [{
            text: JSON.stringify({
              consensus_scores: { relevance: 0.65, depth: 0.65, accuracy: 0.6, constructiveness: 0.65, novelty: 0.5, clarity: 0.65 },
              consensus_reasoning: 'Significant disagreement resolved through evidence analysis...',
              resolved_conflicts: [
                {
                  dimension: 'relevance',
                  conflict: 'Claude rated 0.9, GPT-4 rated 0.4',
                  resolution: 'Settled on 0.65 based on specific evidence...',
                  reasoning: 'The critique addresses core methodological concerns...'
                }
              ],
              confidence_level: 0.7
            })
          }]
        })
        .mockResolvedValueOnce({
          content: [{
            text: JSON.stringify({
              final_scores: { relevance: 0.65, depth: 0.65, accuracy: 0.6, constructiveness: 0.65, novelty: 0.5, clarity: 0.65 },
              consensus_strength: 'moderate',
              final_reasoning: 'Meta-consensus achieved despite initial disagreement...',
              overall_confidence: 0.72
            })
          }]
        });

      const consensus = await consensusSystem.buildLLMConsensus(
        sampleCritique,
        mockEvaluations,
        {}
      );

      expect(consensus.consensus_strength).toBe('moderate');
      expect(consensus.overall_confidence).toBeLessThan(0.8); // Lower confidence due to disagreement
      expect(consensus.final_reasoning).toContain('disagreement');
    });
  });

  describe('Full Assessment Workflow', () => {
    test.skipIf(!hasAnthropicKey || !hasOpenAIKey)('should complete full consensus assessment', async () => {
      const assessment = await consensusSystem.assessCritiqueQuality(
        sampleCritique,
        sampleResearchContent,
        { researchType: 'consciousness' }
      );

      expect(assessment).toHaveProperty('critiqueId', 'test-critique-001');
      expect(assessment).toHaveProperty('originalModel', 'openai');
      expect(assessment).toHaveProperty('evaluatorModels');
      expect(assessment).toHaveProperty('individualEvaluations');
      expect(assessment).toHaveProperty('consensus');
      expect(assessment).toHaveProperty('assessmentTime');
      
      // Verify no self-evaluation occurred
      expect(assessment.evaluatorModels).not.toContain('gpt4');
      expect(assessment.evaluatorModels).toContain('claude');
      
      // Verify consensus structure
      expect(assessment.consensus).toHaveProperty('overall_confidence');
      expect(assessment.consensus.overall_confidence).toBeGreaterThanOrEqual(0);
      expect(assessment.consensus.overall_confidence).toBeLessThanOrEqual(1);
      
      // Verify performance tracking was updated
      expect(consensusSystem.criticPerformance.has('methodologist')).toBe(true);
      
      const performance = consensusSystem.criticPerformance.get('methodologist');
      expect(performance.totalCritiques).toBeGreaterThan(0);
      expect(performance.trendData.length).toBeGreaterThan(0);
    }, 90000); // 90 second timeout for full workflow

    test('should maintain consensus history', async () => {
      const testCritique = {
        ...sampleCritique,
        id: 'history-test-critique'
      };

      // Mock evaluations and consensus
      const mockEvaluations = {
        claude: { scores: { relevance: 0.8 }, confidence: 0.8 }
      };
      
      const mockConsensus = {
        final_scores: { relevance: 0.8 },
        overall_confidence: 0.8,
        consensus_strength: 'strong'
      };

      consensusSystem.providers.anthropic.messages.create = jest.fn()
        .mockResolvedValue({
          content: [{ text: JSON.stringify(mockConsensus) }]
        });

      await consensusSystem.buildLLMConsensus(testCritique, mockEvaluations, {});

      expect(consensusSystem.consensusHistory.has('history-test-critique')).toBe(true);
      
      const history = consensusSystem.consensusHistory.get('history-test-critique');
      expect(history).toHaveProperty('individualEvaluations');
      expect(history).toHaveProperty('finalConsensus');
      expect(history).toHaveProperty('timestamp');
    });
  });

  describe('Performance and Reliability', () => {
    test('should handle API timeouts gracefully', async () => {
      const timeoutSystem = new MultiLLMConsensusAssessment();
      
      // Mock a timeout
      timeoutSystem.providers.anthropic.messages.create = jest.fn()
        .mockRejectedValue(new Error('Request timeout'));

      await expect(
        timeoutSystem.runIndividualEvaluation(
          sampleCritique,
          sampleResearchContent,
          'claude',
          {}
        )
      ).rejects.toThrow('Request timeout');
    });

    test('should handle malformed API responses', async () => {
      const faultySystem = new MultiLLMConsensusAssessment();
      
      // Mock malformed response
      faultySystem.providers.anthropic.messages.create = jest.fn()
        .mockResolvedValue({
          content: [{ text: 'invalid json response' }]
        });

      await expect(
        faultySystem.runIndividualEvaluation(
          sampleCritique,
          sampleResearchContent,
          'claude',
          {}
        )
      ).rejects.toThrow();
    });

    test.skipIf(!hasAnthropicKey)('should maintain reasonable response times', async () => {
      const startTime = Date.now();
      
      await consensusSystem.runIndividualEvaluation(
        sampleCritique,
        sampleResearchContent,
        'claude',
        { researchType: 'consciousness' }
      );
      
      const duration = Date.now() - startTime;
      
      // Should complete within 30 seconds for individual evaluation
      expect(duration).toBeLessThan(30000);
    }, 35000);
  });

  describe('Quality Metrics Validation', () => {
    test('should validate all quality dimensions are assessed', async () => {
      const mockEvaluation = {
        scores: {
          relevance: 0.8,
          depth: 0.7,
          accuracy: 0.9,
          constructiveness: 0.6,
          novelty: 0.5,
          clarity: 0.8
        },
        reasoning: 'Comprehensive evaluation...',
        confidence: 0.8
      };

      const expectedDimensions = consensusSystem.qualityDimensions;
      
      expectedDimensions.forEach(dimension => {
        expect(mockEvaluation.scores).toHaveProperty(dimension);
        expect(typeof mockEvaluation.scores[dimension]).toBe('number');
        expect(mockEvaluation.scores[dimension]).toBeGreaterThanOrEqual(0);
        expect(mockEvaluation.scores[dimension]).toBeLessThanOrEqual(1);
      });
    });

    test('should calculate composite scores correctly', () => {
      const scores = {
        relevance: 0.8,
        depth: 0.7,
        accuracy: 0.9,
        constructiveness: 0.6,
        novelty: 0.5,
        clarity: 0.8
      };

      const composite = consensusSystem.calculateConsensusComposite(scores);
      const expected = (0.8 + 0.7 + 0.9 + 0.6 + 0.5 + 0.8) / 6;

      expect(composite).toBeCloseTo(expected, 3);
    });
  });

  describe('System Statistics and Monitoring', () => {
    test('should provide comprehensive system statistics', () => {
      // Add some mock data
      consensusSystem.criticPerformance.set('test-critic', { totalCritiques: 5 });
      consensusSystem.consensusHistory.set('test-consensus', { timestamp: Date.now() });

      const stats = consensusSystem.getStatistics();

      expect(stats).toHaveProperty('activeCritics');
      expect(stats).toHaveProperty('consensusHistory');
      expect(stats).toHaveProperty('availableProviders');
      expect(stats).toHaveProperty('systemStatus');
      
      expect(stats.systemStatus).toBe('multi-llm-consensus-operational');
      expect(typeof stats.activeCritics).toBe('number');
      expect(typeof stats.consensusHistory).toBe('number');
    });

    test('should track provider availability correctly', () => {
      const stats = consensusSystem.getStatistics();
      
      expect(stats.availableProviders).toHaveProperty('openai');
      expect(stats.availableProviders).toHaveProperty('anthropic');
      
      expect(typeof stats.availableProviders.openai).toBe('boolean');
      expect(typeof stats.availableProviders.anthropic).toBe('boolean');
    });
  });
});
