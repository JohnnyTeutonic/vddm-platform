const request = require('supertest');
const app = require('../../backend/api/server');
const db = require('../../backend/database/connection');

// Mock external services
jest.mock('../../backend/services/adversarialCritiqueEngine');
jest.mock('../../backend/services/criticQualityAssessment');
jest.mock('../../backend/services/enhancedVectorDatabase');

describe('API Integration Tests', () => {
  let authToken;
  let testUserId;
  let testPaperId;

  beforeAll(async () => {
    // Setup test database
    await db.migrate.latest();
    await db.seed.run();
  });

  afterAll(async () => {
    // Cleanup
    await db.destroy();
  });

  beforeEach(async () => {
    // Create test user and get auth token
    const registerResponse = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'test@example.com',
        password: 'TestPassword123',
        name: 'Test User',
        institution: 'Test University'
      });

    expect(registerResponse.status).toBe(201);
    authToken = registerResponse.body.token;
    testUserId = registerResponse.body.user.id;
  });

  afterEach(async () => {
    // Clean up test data
    await db('users').where('email', 'test@example.com').del();
    if (testPaperId) {
      await db('papers').where('id', testPaperId).del();
    }
  });

  describe('Authentication Endpoints', () => {
    describe('POST /api/v1/auth/register', () => {
      test('should register new user successfully', async () => {
        const response = await request(app)
          .post('/api/v1/auth/register')
          .send({
            email: 'newuser@example.com',
            password: 'NewPassword123',
            name: 'New User',
            institution: 'New University'
          });

        expect(response.status).toBe(201);
        expect(response.body.success).toBe(true);
        expect(response.body.user.email).toBe('newuser@example.com');
        expect(response.body.token).toBeDefined();

        // Cleanup
        await db('users').where('email', 'newuser@example.com').del();
      });

      test('should reject duplicate email registration', async () => {
        const userData = {
          email: 'duplicate@example.com',
          password: 'Password123',
          name: 'Duplicate User'
        };

        // First registration
        await request(app)
          .post('/api/v1/auth/register')
          .send(userData);

        // Second registration with same email
        const response = await request(app)
          .post('/api/v1/auth/register')
          .send(userData);

        expect(response.status).toBe(409);
        expect(response.body.error).toBe('User already exists');

        // Cleanup
        await db('users').where('email', 'duplicate@example.com').del();
      });

      test('should validate password requirements', async () => {
        const response = await request(app)
          .post('/api/v1/auth/register')
          .send({
            email: 'weakpass@example.com',
            password: 'weak',
            name: 'Weak Password User'
          });

        expect(response.status).toBe(400);
        expect(response.body.error).toBe('Validation failed');
      });
    });

    describe('POST /api/v1/auth/login', () => {
      test('should login with valid credentials', async () => {
        const response = await request(app)
          .post('/api/v1/auth/login')
          .send({
            email: 'test@example.com',
            password: 'TestPassword123'
          });

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.token).toBeDefined();
        expect(response.body.user.email).toBe('test@example.com');
      });

      test('should reject invalid credentials', async () => {
        const response = await request(app)
          .post('/api/v1/auth/login')
          .send({
            email: 'test@example.com',
            password: 'WrongPassword'
          });

        expect(response.status).toBe(401);
        expect(response.body.error).toBe('Invalid credentials');
      });
    });

    describe('GET /api/v1/auth/profile', () => {
      test('should return user profile with valid token', async () => {
        const response = await request(app)
          .get('/api/v1/auth/profile')
          .set('Authorization', `Bearer ${authToken}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.user.email).toBe('test@example.com');
        expect(response.body.user.statistics).toBeDefined();
      });

      test('should reject request without token', async () => {
        const response = await request(app)
          .get('/api/v1/auth/profile');

        expect(response.status).toBe(401);
        expect(response.body.error).toBe('No token provided');
      });

      test('should reject request with invalid token', async () => {
        const response = await request(app)
          .get('/api/v1/auth/profile')
          .set('Authorization', 'Bearer invalid-token');

        expect(response.status).toBe(401);
        expect(response.body.error).toBe('Invalid token');
      });
    });
  });

  describe('Papers Endpoints', () => {
    beforeEach(async () => {
      // Create test paper
      const [paperId] = await db('papers').insert({
        title: 'Test Paper',
        abstract: 'This is a test paper abstract.',
        content: 'Test paper content.',
        author_id: testUserId,
        status: 'draft',
        created_at: new Date(),
        updated_at: new Date()
      }).returning('id');
      
      testPaperId = paperId;
    });

    describe('GET /api/v1/papers', () => {
      test('should return papers list', async () => {
        const response = await request(app)
          .get('/api/v1/papers')
          .set('Authorization', `Bearer ${authToken}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.papers).toBeInstanceOf(Array);
        expect(response.body.papers.length).toBeGreaterThan(0);
      });

      test('should support pagination', async () => {
        const response = await request(app)
          .get('/api/v1/papers?limit=1&offset=0')
          .set('Authorization', `Bearer ${authToken}`);

        expect(response.status).toBe(200);
        expect(response.body.pagination.limit).toBe(1);
        expect(response.body.pagination.offset).toBe(0);
      });
    });

    describe('GET /api/v1/papers/:id', () => {
      test('should return specific paper', async () => {
        const response = await request(app)
          .get(`/api/v1/papers/${testPaperId}`)
          .set('Authorization', `Bearer ${authToken}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.paper.title).toBe('Test Paper');
      });

      test('should return 404 for non-existent paper', async () => {
        const fakeId = '123e4567-e89b-12d3-a456-426614174000';
        const response = await request(app)
          .get(`/api/v1/papers/${fakeId}`)
          .set('Authorization', `Bearer ${authToken}`);

        expect(response.status).toBe(404);
        expect(response.body.error).toBe('Paper not found');
      });
    });

    describe('POST /api/v1/papers', () => {
      test('should create new paper', async () => {
        const paperData = {
          title: 'New Test Paper',
          abstract: 'New test paper abstract',
          content: 'New test paper content'
        };

        const response = await request(app)
          .post('/api/v1/papers')
          .set('Authorization', `Bearer ${authToken}`)
          .send(paperData);

        expect(response.status).toBe(201);
        expect(response.body.success).toBe(true);
        expect(response.body.paper_id).toBeDefined();

        // Cleanup
        await db('papers').where('id', response.body.paper_id).del();
      });

      test('should validate required fields', async () => {
        const response = await request(app)
          .post('/api/v1/papers')
          .set('Authorization', `Bearer ${authToken}`)
          .send({
            title: 'Title Only'
            // Missing abstract and content
          });

        expect(response.status).toBe(400);
        expect(response.body.error).toBe('Validation failed');
      });
    });
  });

  describe('Defense Matrix Endpoints', () => {
    let testDefenseId;

    beforeEach(async () => {
      // Create test paper first
      const [paperId] = await db('papers').insert({
        title: 'Defense Test Paper',
        abstract: 'Test paper for defense matrix.',
        author_id: testUserId,
        created_at: new Date(),
        updated_at: new Date()
      }).returning('id');
      
      testPaperId = paperId;

      // Create test defense entry
      const [defenseId] = await db('defense_entries').insert({
        paper_id: testPaperId,
        objection_category: 'philosophical',
        objection_text: 'This research assumes consciousness without proper justification.',
        response_text: 'The framework explicitly addresses this through functionalist grounding...',
        confidence_level: 0.85,
        objection_keywords: JSON.stringify(['consciousness', 'justification']),
        created_at: new Date(),
        updated_at: new Date()
      }).returning('id');

      testDefenseId = defenseId;
    });

    afterEach(async () => {
      if (testDefenseId) {
        await db('defense_entries').where('id', testDefenseId).del();
      }
    });

    describe('GET /api/v1/defenses', () => {
      test('should return defense entries', async () => {
        const response = await request(app)
          .get(`/api/v1/defenses?paper_id=${testPaperId}`)
          .set('Authorization', `Bearer ${authToken}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.defenses).toBeInstanceOf(Array);
        expect(response.body.defenses.length).toBeGreaterThan(0);
      });

      test('should filter by category', async () => {
        const response = await request(app)
          .get(`/api/v1/defenses?paper_id=${testPaperId}&category=philosophical`)
          .set('Authorization', `Bearer ${authToken}`);

        expect(response.status).toBe(200);
        expect(response.body.defenses.every(d => d.objection_category === 'philosophical')).toBe(true);
      });
    });

    describe('POST /api/v1/defenses', () => {
      test('should create new defense entry', async () => {
        const defenseData = {
          paper_id: testPaperId,
          objection_category: 'methodological',
          objection_text: 'The sample size is insufficient for statistical significance.',
          response_text: 'Our power analysis demonstrates adequate sample size...',
          confidence_level: 0.9,
          objection_keywords: ['sample size', 'statistics'],
          supporting_evidence: [
            {
              type: 'empirical',
              citation: 'Cohen, J. (1988). Statistical Power Analysis',
              relevance_score: 0.95
            }
          ]
        };

        const response = await request(app)
          .post('/api/v1/defenses')
          .set('Authorization', `Bearer ${authToken}`)
          .send(defenseData);

        expect(response.status).toBe(201);
        expect(response.body.success).toBe(true);
        expect(response.body.defense_id).toBeDefined();

        // Cleanup
        await db('defense_entries').where('id', response.body.defense_id).del();
      });

      test('should validate paper exists', async () => {
        const fakeId = '123e4567-e89b-12d3-a456-426614174000';
        const defenseData = {
          paper_id: fakeId,
          objection_category: 'philosophical',
          objection_text: 'Test objection',
          response_text: 'Test response',
          confidence_level: 0.8,
          objection_keywords: ['test']
        };

        const response = await request(app)
          .post('/api/v1/defenses')
          .set('Authorization', `Bearer ${authToken}`)
          .send(defenseData);

        expect(response.status).toBe(404);
        expect(response.body.error).toBe('Paper not found');
      });
    });

    describe('GET /api/v1/defenses/stats/:paper_id', () => {
      test('should return defense statistics', async () => {
        const response = await request(app)
          .get(`/api/v1/defenses/stats/${testPaperId}`)
          .set('Authorization', `Bearer ${authToken}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.total_defenses).toBeGreaterThan(0);
        expect(response.body.category_breakdown).toBeInstanceOf(Array);
      });
    });
  });

  describe('Analytics Endpoints', () => {
    describe('GET /api/v1/analytics/platform', () => {
      test('should return platform analytics', async () => {
        const response = await request(app)
          .get('/api/v1/analytics/platform')
          .set('Authorization', `Bearer ${authToken}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.platform_stats).toBeDefined();
        expect(response.body.platform_stats.total_papers).toBeDefined();
        expect(response.body.platform_stats.total_defenses).toBeDefined();
      });

      test('should support timeframe filtering', async () => {
        const response = await request(app)
          .get('/api/v1/analytics/platform?timeframe=7d')
          .set('Authorization', `Bearer ${authToken}`);

        expect(response.status).toBe(200);
        expect(response.body.timeframe).toBe('7d');
      });
    });

    describe('GET /api/v1/analytics/consensus', () => {
      test('should return consensus analytics', async () => {
        const response = await request(app)
          .get('/api/v1/analytics/consensus')
          .set('Authorization', `Bearer ${authToken}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.consensus_analytics).toBeDefined();
        expect(response.body.system_health).toBeDefined();
        expect(response.body.system_health.consensus_system).toBe('operational');
      });
    });

    describe('GET /api/v1/analytics/performance', () => {
      test('should return performance metrics', async () => {
        const response = await request(app)
          .get('/api/v1/analytics/performance')
          .set('Authorization', `Bearer ${authToken}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.performance_metrics).toBeDefined();
        expect(response.body.system_status).toBeDefined();
        expect(response.body.system_status.consensus_system).toBe('operational');
      });
    });
  });

  describe('Error Handling', () => {
    test('should handle 404 for non-existent routes', async () => {
      const response = await request(app)
        .get('/api/v1/non-existent-route')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Not Found');
      expect(response.body.availableEndpoints).toBeDefined();
    });

    test('should handle malformed JSON', async () => {
      const response = await request(app)
        .post('/api/v1/papers')
        .set('Authorization', `Bearer ${authToken}`)
        .set('Content-Type', 'application/json')
        .send('{ invalid json }');

      expect(response.status).toBe(400);
    });

    test('should handle database connection errors gracefully', async () => {
      // Temporarily close database connection
      await db.destroy();

      const response = await request(app)
        .get('/api/v1/papers')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(503);
      expect(response.body.error).toBe('Service Unavailable');

      // Reconnect for cleanup
      // Note: In real tests, you'd want to mock this rather than actually breaking the DB
    });
  });

  describe('Rate Limiting', () => {
    test('should enforce rate limits on auth endpoints', async () => {
      const requests = [];
      
      // Make 6 rapid login attempts (limit is 5 per 15 minutes)
      for (let i = 0; i < 6; i++) {
        requests.push(
          request(app)
            .post('/api/v1/auth/login')
            .send({
              email: 'test@example.com',
              password: 'wrong-password'
            })
        );
      }

      const responses = await Promise.all(requests);
      
      // First 5 should be 401 (invalid credentials)
      expect(responses.slice(0, 5).every(r => r.status === 401)).toBe(true);
      
      // 6th should be 429 (rate limited)
      expect(responses[5].status).toBe(429);
      expect(responses[5].body.error).toBe('Too many authentication attempts');
    });
  });

  describe('Security Headers', () => {
    test('should include security headers in responses', async () => {
      const response = await request(app)
        .get('/api/v1/health');

      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-frame-options']).toBe('DENY');
      expect(response.headers['x-xss-protection']).toBe('1; mode=block');
    });
  });

  describe('CORS', () => {
    test('should handle CORS preflight requests', async () => {
      const response = await request(app)
        .options('/api/v1/papers')
        .set('Origin', 'http://localhost:3000')
        .set('Access-Control-Request-Method', 'POST');

      expect(response.status).toBe(200);
      expect(response.headers['access-control-allow-origin']).toBeDefined();
      expect(response.headers['access-control-allow-methods']).toBeDefined();
    });
  });
});
