const MultiLLMConsensusAssessment = require('../../backend/services/criticQualityAssessment');

// Mock dependencies
jest.mock('openai');
jest.mock('@anthropic-ai/sdk');
jest.mock('../../backend/services/logger');

const mockOpenAI = {
  chat: {
    completions: {
      create: jest.fn()
    }
  }
};

const mockAnthropic = {
  messages: {
    create: jest.fn()
  }
};

// Mock environment variables
process.env.OPENAI_API_KEY = 'test-openai-key';
process.env.ANTHROPIC_API_KEY = 'test-anthropic-key';

describe('MultiLLMConsensusAssessment', () => {
  let assessmentSystem;
  let mockCritique;
  let mockResearchContent;

  beforeEach(() => {
    jest.clearAllMocks();
    
    assessmentSystem = new MultiLLMConsensusAssessment({
      qualityThreshold: 0.7,
      consensusModels: ['claude', 'gpt4']
    });

    // Override providers with mocks
    assessmentSystem.providers = {
      openai: mockOpenAI,
      anthropic: mockAnthropic
    };

    mockCritique = {
      id: 'critique-123',
      criticId: 'methodologist',
      content: 'This research lacks proper statistical controls and the sample size is insufficient for the conclusions drawn.',
      provider: 'openai'
    };

    mockResearchContent = 'A consciousness verification framework that extends functionalist philosophy...';
  });

  describe('Constructor', () => {
    test('should initialize with correct default configuration', () => {
      const system = new MultiLLMConsensusAssessment();
      
      expect(system.config.qualityThreshold).toBe(0.7);
      expect(system.config.consensusModels).toEqual(['claude', 'gpt4', 'gemini']);
      expect(system.qualityDimensions).toEqual([
        'relevance', 'depth', 'accuracy', 'constructiveness', 'novelty', 'clarity'
      ]);
    });

    test('should initialize with custom configuration', () => {
      const customConfig = {
        qualityThreshold: 0.8,
        consensusModels: ['claude', 'gpt4']
      };
      
      const system = new MultiLLMConsensusAssessment(customConfig);
      
      expect(system.config.qualityThreshold).toBe(0.8);
      expect(system.config.consensusModels).toEqual(['claude', 'gpt4']);
    });
  });

  describe('selectEvaluatorModels', () => {
    test('should exclude the original model from evaluators', () => {
      const evaluators = assessmentSystem.selectEvaluatorModels('openai');
      
      expect(evaluators).not.toContain('gpt4');
      expect(evaluators).toContain('claude');
    });

    test('should exclude Claude when original model is Anthropic', () => {
      const evaluators = assessmentSystem.selectEvaluatorModels('anthropic');
      
      expect(evaluators).not.toContain('claude');
      expect(evaluators).toContain('gpt4');
    });

    test('should throw error when no evaluators available', () => {
      // Mock no available providers
      assessmentSystem.availability = {
        openai: false,
        anthropic: false
      };

      expect(() => {
        assessmentSystem.selectEvaluatorModels('openai');
      }).toThrow('No evaluator models available');
    });
  });

  describe('runIndividualEvaluation', () => {
    test('should call Claude API for claude model', async () => {
      const mockResponse = {
        content: [{
          text: JSON.stringify({
            scores: {
              relevance: 0.8,
              depth: 0.7,
              accuracy: 0.9,
              constructiveness: 0.6,
              novelty: 0.5,
              clarity: 0.8
            },
            reasoning: 'The critique demonstrates strong accuracy and relevance...',
            confidence: 0.85
          })
        }]
      };

      mockAnthropic.messages.create.mockResolvedValue(mockResponse);

      const result = await assessmentSystem.runIndividualEvaluation(
        mockCritique,
        mockResearchContent,
        'claude',
        { researchType: 'consciousness' }
      );

      expect(mockAnthropic.messages.create).toHaveBeenCalledWith({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 2000,
        temperature: 0.2,
        system: 'You are an expert academic evaluator specializing in critique quality assessment.',
        messages: [{ role: 'user', content: expect.stringContaining('Evaluate this academic critique') }]
      });

      expect(result.scores.relevance).toBe(0.8);
      expect(result.confidence).toBe(0.85);
    });

    test('should call OpenAI API for gpt4 model', async () => {
      const mockResponse = {
        choices: [{
          message: {
            content: JSON.stringify({
              scores: {
                relevance: 0.7,
                depth: 0.8,
                accuracy: 0.6,
                constructiveness: 0.9,
                novelty: 0.7,
                clarity: 0.8
              },
              reasoning: 'The critique shows good constructiveness but lacks accuracy...',
              confidence: 0.75
            })
          }
        }]
      };

      mockOpenAI.chat.completions.create.mockResolvedValue(mockResponse);

      const result = await assessmentSystem.runIndividualEvaluation(
        mockCritique,
        mockResearchContent,
        'gpt4',
        { researchType: 'consciousness' }
      );

      expect(mockOpenAI.chat.completions.create).toHaveBeenCalledWith({
        model: 'gpt-4-turbo',
        messages: [
          { role: 'system', content: 'You are an expert academic evaluator specializing in critique quality assessment.' },
          { role: 'user', content: expect.stringContaining('Evaluate this academic critique') }
        ],
        temperature: 0.2,
        max_tokens: 2000
      });

      expect(result.scores.relevance).toBe(0.7);
      expect(result.confidence).toBe(0.75);
    });

    test('should throw error for unsupported model', async () => {
      await expect(
        assessmentSystem.runIndividualEvaluation(
          mockCritique,
          mockResearchContent,
          'unsupported-model',
          {}
        )
      ).rejects.toThrow('Unsupported evaluation model: unsupported-model');
    });
  });

  describe('buildEvaluationPrompt', () => {
    test('should generate comprehensive evaluation prompt', () => {
      const context = { researchType: 'consciousness' };
      const prompt = assessmentSystem.buildEvaluationPrompt(
        mockCritique,
        mockResearchContent,
        context
      );

      expect(prompt).toContain('Evaluate this academic critique');
      expect(prompt).toContain('RELEVANCE:');
      expect(prompt).toContain('DEPTH:');
      expect(prompt).toContain('ACCURACY:');
      expect(prompt).toContain('CONSTRUCTIVENESS:');
      expect(prompt).toContain('NOVELTY:');
      expect(prompt).toContain('CLARITY:');
      expect(prompt).toContain('consciousness');
      expect(prompt).toContain(mockCritique.content.substring(0, 1500));
    });
  });

  describe('assessCritiqueQuality', () => {
    test('should complete full consensus assessment workflow', async () => {
      // Mock individual evaluations
      const mockIndividualEvaluations = {
        claude: {
          scores: { relevance: 0.8, depth: 0.7, accuracy: 0.9, constructiveness: 0.6, novelty: 0.5, clarity: 0.8 },
          reasoning: 'Claude evaluation...',
          confidence: 0.85
        },
        gpt4: {
          scores: { relevance: 0.7, depth: 0.8, accuracy: 0.8, constructiveness: 0.7, novelty: 0.6, clarity: 0.7 },
          reasoning: 'GPT-4 evaluation...',
          confidence: 0.80
        }
      };

      // Mock consensus building
      const mockConsensus = {
        consensus_scores: { relevance: 0.75, depth: 0.75, accuracy: 0.85, constructiveness: 0.65, novelty: 0.55, clarity: 0.75 },
        consensus_reasoning: 'Consensus reached through evidence-based analysis...',
        confidence_level: 0.82
      };

      // Mock meta-consensus
      const mockMetaConsensus = {
        final_scores: { relevance: 0.75, depth: 0.75, accuracy: 0.85, constructiveness: 0.65, novelty: 0.55, clarity: 0.75 },
        consensus_strength: 'strong',
        final_reasoning: 'Meta-consensus confirms strong agreement...',
        overall_confidence: 0.83
      };

      // Mock API responses
      mockAnthropic.messages.create
        .mockResolvedValueOnce({
          content: [{ text: JSON.stringify(mockIndividualEvaluations.claude) }]
        })
        .mockResolvedValueOnce({
          content: [{ text: JSON.stringify(mockConsensus) }]
        })
        .mockResolvedValueOnce({
          content: [{ text: JSON.stringify(mockMetaConsensus) }]
        });

      mockOpenAI.chat.completions.create
        .mockResolvedValueOnce({
          choices: [{ message: { content: JSON.stringify(mockIndividualEvaluations.gpt4) } }]
        })
        .mockResolvedValueOnce({
          choices: [{ message: { content: JSON.stringify(mockConsensus) } }]
        });

      const result = await assessmentSystem.assessCritiqueQuality(
        mockCritique,
        mockResearchContent,
        { researchType: 'consciousness' }
      );

      expect(result.critiqueId).toBe('critique-123');
      expect(result.originalModel).toBe('openai');
      expect(result.evaluatorModels).toContain('claude');
      expect(result.consensus.overall_confidence).toBe(0.83);
      expect(result.consensus.consensus_strength).toBe('strong');
    });

    test('should prevent self-evaluation', async () => {
      // Ensure that the original model is never included in evaluators
      const result = await assessmentSystem.assessCritiqueQuality(
        { ...mockCritique, provider: 'anthropic' },
        mockResearchContent,
        {}
      );

      expect(result.evaluatorModels).not.toContain('claude');
    });
  });

  describe('calculateConsensusComposite', () => {
    test('should calculate average of all valid scores', () => {
      const scores = {
        relevance: 0.8,
        depth: 0.7,
        accuracy: 0.9,
        constructiveness: 0.6,
        novelty: 0.5,
        clarity: 0.8
      };

      const composite = assessmentSystem.calculateConsensusComposite(scores);
      const expected = (0.8 + 0.7 + 0.9 + 0.6 + 0.5 + 0.8) / 6;

      expect(composite).toBeCloseTo(expected, 3);
    });

    test('should handle empty scores object', () => {
      const composite = assessmentSystem.calculateConsensusComposite({});
      expect(composite).toBe(0);
    });

    test('should ignore non-numeric values', () => {
      const scores = {
        relevance: 0.8,
        depth: 'invalid',
        accuracy: 0.9,
        constructiveness: null,
        novelty: 0.5
      };

      const composite = assessmentSystem.calculateConsensusComposite(scores);
      const expected = (0.8 + 0.9 + 0.5) / 3;

      expect(composite).toBeCloseTo(expected, 3);
    });
  });

  describe('updateCriticPerformance', () => {
    test('should initialize new critic performance tracking', async () => {
      const mockConsensus = {
        final_scores: { relevance: 0.8, depth: 0.7, accuracy: 0.9 },
        overall_confidence: 0.85,
        consensus_strength: 'strong'
      };

      await assessmentSystem.updateCriticPerformance('new-critic', mockConsensus, {});

      const performance = assessmentSystem.criticPerformance.get('new-critic');
      
      expect(performance.totalCritiques).toBe(1);
      expect(performance.averageScores.relevance).toBe(0.8);
      expect(performance.trendData).toHaveLength(1);
      expect(performance.trendData[0].consensus_strength).toBe('strong');
    });

    test('should update existing critic performance with exponential moving average', async () => {
      // Initialize with first critique
      const firstConsensus = {
        final_scores: { relevance: 0.8, depth: 0.7 },
        overall_confidence: 0.8,
        consensus_strength: 'strong'
      };

      await assessmentSystem.updateCriticPerformance('existing-critic', firstConsensus, {});

      // Add second critique
      const secondConsensus = {
        final_scores: { relevance: 0.6, depth: 0.9 },
        overall_confidence: 0.7,
        consensus_strength: 'moderate'
      };

      await assessmentSystem.updateCriticPerformance('existing-critic', secondConsensus, {});

      const performance = assessmentSystem.criticPerformance.get('existing-critic');
      
      expect(performance.totalCritiques).toBe(2);
      // Exponential moving average: 0.9 * 0.8 + 0.1 * 0.6 = 0.78
      expect(performance.averageScores.relevance).toBeCloseTo(0.78, 2);
      // Exponential moving average: 0.9 * 0.7 + 0.1 * 0.9 = 0.72
      expect(performance.averageScores.depth).toBeCloseTo(0.72, 2);
      expect(performance.trendData).toHaveLength(2);
    });
  });

  describe('getStatistics', () => {
    test('should return comprehensive system statistics', () => {
      // Add some mock data
      assessmentSystem.criticPerformance.set('critic1', { totalCritiques: 5 });
      assessmentSystem.criticPerformance.set('critic2', { totalCritiques: 3 });
      assessmentSystem.consensusHistory.set('consensus1', { timestamp: Date.now() });

      const stats = assessmentSystem.getStatistics();

      expect(stats.activeCritics).toBe(2);
      expect(stats.consensusHistory).toBe(1);
      expect(stats.systemStatus).toBe('multi-llm-consensus-operational');
      expect(stats.availableProviders).toEqual({
        openai: true,
        anthropic: true
      });
    });
  });

  describe('Error Handling', () => {
    test('should handle API failures gracefully', async () => {
      mockAnthropic.messages.create.mockRejectedValue(new Error('API Error'));

      await expect(
        assessmentSystem.runIndividualEvaluation(
          mockCritique,
          mockResearchContent,
          'claude',
          {}
        )
      ).rejects.toThrow('API Error');
    });

    test('should handle JSON parsing errors', async () => {
      mockAnthropic.messages.create.mockResolvedValue({
        content: [{ text: 'invalid json' }]
      });

      await expect(
        assessmentSystem.runIndividualEvaluation(
          mockCritique,
          mockResearchContent,
          'claude',
          {}
        )
      ).rejects.toThrow();
    });
  });

  describe('Integration Tests', () => {
    test('should maintain consensus history correctly', async () => {
      const mockEvaluations = {
        claude: { scores: { relevance: 0.8 }, confidence: 0.8 }
      };

      const mockConsensus = {
        final_scores: { relevance: 0.8 },
        overall_confidence: 0.8
      };

      // Mock successful API calls
      mockAnthropic.messages.create.mockResolvedValue({
        content: [{ text: JSON.stringify(mockEvaluations.claude) }]
      });

      mockAnthropic.messages.create.mockResolvedValue({
        content: [{ text: JSON.stringify(mockConsensus) }]
      });

      await assessmentSystem.buildLLMConsensus(mockCritique, mockEvaluations, {});

      expect(assessmentSystem.consensusHistory.has(mockCritique.id)).toBe(true);
      
      const history = assessmentSystem.consensusHistory.get(mockCritique.id);
      expect(history.individualEvaluations).toEqual(mockEvaluations);
      expect(history.finalConsensus).toEqual(mockConsensus);
      expect(history.timestamp).toBeDefined();
    });
  });
});

describe('MultiLLMConsensusAssessment Performance', () => {
  test('should complete assessment within reasonable time', async () => {
    const assessmentSystem = new MultiLLMConsensusAssessment();
    
    // Mock fast API responses
    const mockResponse = {
      content: [{ text: JSON.stringify({ scores: { relevance: 0.8 }, confidence: 0.8 }) }]
    };
    
    assessmentSystem.providers.anthropic.messages.create = jest.fn().mockResolvedValue(mockResponse);
    
    const startTime = Date.now();
    
    await assessmentSystem.runIndividualEvaluation(
      { id: 'test', content: 'test critique', provider: 'openai' },
      'test research',
      'claude',
      {}
    );
    
    const duration = Date.now() - startTime;
    expect(duration).toBeLessThan(1000); // Should complete within 1 second with mocked APIs
  });
});
