// Jest setup file for VDDM Platform tests

// Set test environment variables
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-key';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/vddm_test';
process.env.REDIS_URL = 'redis://localhost:6379/1';

// Mock external services by default
jest.mock('../backend/services/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn()
}));

// Mock AI providers unless explicitly testing them
jest.mock('openai', () => {
  return jest.fn().mockImplementation(() => ({
    chat: {
      completions: {
        create: jest.fn().mockResolvedValue({
          choices: [{
            message: {
              content: JSON.stringify({
                scores: {
                  relevance: 0.8,
                  depth: 0.7,
                  accuracy: 0.9,
                  constructiveness: 0.6,
                  novelty: 0.5,
                  clarity: 0.8
                },
                reasoning: 'Mock evaluation reasoning',
                confidence: 0.8
              })
            }
          }]
        })
      }
    },
    embeddings: {
      create: jest.fn().mockResolvedValue({
        data: [{
          embedding: new Array(1536).fill(0.1)
        }]
      })
    }
  }));
});

jest.mock('@anthropic-ai/sdk', () => {
  return jest.fn().mockImplementation(() => ({
    messages: {
      create: jest.fn().mockResolvedValue({
        content: [{
          text: JSON.stringify({
            scores: {
              relevance: 0.7,
              depth: 0.8,
              accuracy: 0.8,
              constructiveness: 0.7,
              novelty: 0.6,
              clarity: 0.7
            },
            reasoning: 'Mock Claude evaluation reasoning',
            confidence: 0.75
          })
        }]
      })
    }
  }));
});

// Mock ChromaDB
jest.mock('chromadb', () => ({
  ChromaApi: jest.fn().mockImplementation(() => ({
    createCollection: jest.fn().mockResolvedValue({
      add: jest.fn(),
      query: jest.fn().mockResolvedValue({
        documents: [['Mock document']],
        distances: [[0.1]],
        metadatas: [[{ id: 'mock-id' }]]
      }),
      get: jest.fn().mockResolvedValue({
        documents: ['Mock document'],
        metadatas: [{ id: 'mock-id' }]
      })
    }),
    getCollection: jest.fn().mockResolvedValue({
      query: jest.fn().mockResolvedValue({
        documents: [['Mock document']],
        distances: [[0.1]],
        metadatas: [[{ id: 'mock-id' }]]
      })
    })
  }))
}));

// Mock Redis
jest.mock('ioredis', () => {
  const mockRedis = {
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue('OK'),
    del: jest.fn().mockResolvedValue(1),
    exists: jest.fn().mockResolvedValue(0),
    expire: jest.fn().mockResolvedValue(1),
    flushall: jest.fn().mockResolvedValue('OK'),
    quit: jest.fn().mockResolvedValue('OK'),
    on: jest.fn(),
    off: jest.fn()
  };
  
  return jest.fn().mockImplementation(() => mockRedis);
});

// Mock Socket.IO
jest.mock('socket.io', () => ({
  Server: jest.fn().mockImplementation(() => ({
    on: jest.fn(),
    emit: jest.fn(),
    to: jest.fn().mockReturnThis(),
    in: jest.fn().mockReturnThis(),
    close: jest.fn()
  }))
}));

// Global test utilities
global.testUtils = {
  // Helper to create mock user data
  createMockUser: (overrides = {}) => ({
    id: 'test-user-id',
    email: 'test@example.com',
    name: 'Test User',
    role: 'researcher',
    is_verified: true,
    created_at: new Date(),
    ...overrides
  }),

  // Helper to create mock paper data
  createMockPaper: (overrides = {}) => ({
    id: 'test-paper-id',
    title: 'Test Paper Title',
    abstract: 'Test paper abstract content',
    content: 'Test paper content',
    author_id: 'test-user-id',
    status: 'draft',
    created_at: new Date(),
    updated_at: new Date(),
    ...overrides
  }),

  // Helper to create mock defense entry
  createMockDefense: (overrides = {}) => ({
    id: 'test-defense-id',
    paper_id: 'test-paper-id',
    objection_category: 'philosophical',
    objection_text: 'Test objection text',
    response_text: 'Test response text',
    confidence_level: 0.8,
    objection_keywords: JSON.stringify(['test', 'keywords']),
    supporting_evidence: JSON.stringify([]),
    created_at: new Date(),
    updated_at: new Date(),
    ...overrides
  }),

  // Helper to create mock critique
  createMockCritique: (overrides = {}) => ({
    id: 'test-critique-id',
    criticId: 'methodologist',
    content: 'Test critique content with methodological concerns',
    provider: 'openai',
    confidence_score: 0.8,
    created_at: new Date(),
    ...overrides
  }),

  // Helper to create mock JWT token
  createMockToken: (payload = {}) => {
    const jwt = require('jsonwebtoken');
    return jwt.sign(
      { userId: 'test-user-id', email: 'test@example.com', ...payload },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
  },

  // Helper to wait for async operations
  wait: (ms = 100) => new Promise(resolve => setTimeout(resolve, ms)),

  // Helper to generate random test data
  randomString: (length = 10) => {
    const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  },

  // Helper to generate UUID
  generateUUID: () => {
    const { v4: uuidv4 } = require('uuid');
    return uuidv4();
  }
};

// Global test hooks
beforeEach(() => {
  // Clear all mocks before each test
  jest.clearAllMocks();
  
  // Reset console methods
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  // Restore console methods
  console.log.mockRestore?.();
  console.warn.mockRestore?.();
  console.error.mockRestore?.();
});

// Handle unhandled promise rejections in tests
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  // Don't exit the process in tests, just log the error
});

// Increase timeout for integration tests
jest.setTimeout(30000);

// Custom matchers
expect.extend({
  toBeValidUUID(received) {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const pass = uuidRegex.test(received);
    
    if (pass) {
      return {
        message: () => `expected ${received} not to be a valid UUID`,
        pass: true,
      };
    } else {
      return {
        message: () => `expected ${received} to be a valid UUID`,
        pass: false,
      };
    }
  },

  toBeValidEmail(received) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const pass = emailRegex.test(received);
    
    if (pass) {
      return {
        message: () => `expected ${received} not to be a valid email`,
        pass: true,
      };
    } else {
      return {
        message: () => `expected ${received} to be a valid email`,
        pass: false,
      };
    }
  },

  toBeWithinRange(received, min, max) {
    const pass = received >= min && received <= max;
    
    if (pass) {
      return {
        message: () => `expected ${received} not to be within range ${min}-${max}`,
        pass: true,
      };
    } else {
      return {
        message: () => `expected ${received} to be within range ${min}-${max}`,
        pass: false,
      };
    }
  }
});

// Export test configuration
module.exports = {
  testEnvironment: 'node',
  setupFilesAfterEnv: [__filename],
  globalSetup: undefined,
  globalTeardown: undefined
};
