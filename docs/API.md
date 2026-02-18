# VDDM Platform API Documentation

## Overview

The VDDM Platform provides a comprehensive RESTful API for semantic search across academic defense matrices, adversarial critique generation, and multi-LLM consensus assessment. This document covers all core endpoints with complete bulletproof security integration.

**Base URL**: `http://localhost:3001/api/v1` (development)

## 🔒 **BULLETPROOF SECURITY**

All API endpoints include enterprise-grade security features:
- **JWT Authentication**: 64+ character secret requirement with automatic validation
- **Memory-Safe Rate Limiting**: Automatic cleanup preventing DoS attacks
- **Input Sanitization**: DOMPurify + jsdom XSS protection on all user input
- **Circuit Breakers**: AI service protection with 30s timeouts and 3-concurrent limits
- **Transaction Management**: Atomic database operations with automatic rollback

## Authentication

Most endpoints require authentication via JWT tokens:

```http
Authorization: Bearer <your-jwt-token>
```

Public endpoints (no authentication required):
- `POST /query` - Search defense matrices
- `GET /query/suggestions` - Get query suggestions  
- `GET /query/analytics` - Public analytics

## Core Endpoints

### 🔍 Query Defense Matrices

#### Search Defense Matrices
```http
POST /api/v1/query
```

**Request Body:**
```json
{
  "query": "substrate bias consciousness",
  "options": {
    "limit": 10,
    "threshold": 0.7,
    "category": "philosophical",
    "paper_id": "uuid-optional"
  }
}
```

**Response:**
```json
{
  "query": "substrate bias consciousness",
  "results": [
    {
      "relevance_score": 0.94,
      "entry_id": "uuid",
      "objection_summary": "Critics argue biological substrate is necessary...",
      "response_summary": "Substrate independence principle with empirical validation...",
      "full_response": "The substrate bias objection commits the fundamental error...",
      "objection_category": "philosophical",
      "confidence_level": 0.95,
      "supporting_evidence": [...],
      "paper_info": {
        "id": "uuid",
        "title": "Consciousness Verification Framework",
        "doi": "10.5555/example",
        "authors": [...]
      }
    }
  ],
  "total_results": 5,
  "response_time_ms": 156,
  "query_suggestions": ["biological chauvinism", "duck typing methodology"]
}
```

#### Get Query Suggestions
```http
GET /api/v1/query/suggestions?category=philosophical&limit=10
```

**Response:**
```json
{
  "suggestions": [
    {
      "query": "substrate bias consciousness",
      "frequency": 45
    }
  ],
  "category": "philosophical"
}
```

### 🧠 **ADVERSARIAL CRITIQUE ENGINE**

Deploy specialized AI critics to systematically attack research papers and generate comprehensive critiques with multi-LLM consensus assessment.

#### Get Available Critics
```http
GET /api/v1/critique/critics
```

**Response:**
```json
{
  "success": true,
  "critics": [
    {
      "id": "methodological_assassin",
      "name": "Methodological Assassin",
      "focus": "Sample sizes, controls, experimental design flaws",
      "description": "Ruthlessly examines experimental methodology for statistical power, confounds, and design flaws."
    },
    {
      "id": "logical_destructor",
      "name": "Logical Destructor", 
      "focus": "Argument structure, logical fallacies, reasoning gaps",
      "description": "Systematically dismantles logical structure and identifies reasoning failures."
    },
    {
      "id": "evidence_fundamentalist",
      "name": "Evidence Fundamentalist",
      "focus": "Data quality, replication, evidence strength",
      "description": "Demands bulletproof evidence and exposes data quality issues."
    },
    {
      "id": "historical_skeptic",
      "name": "Historical Skeptic",
      "focus": "Precedents, context, prior work integration",
      "description": "Challenges historical accuracy and contextual understanding."
    },
    {
      "id": "devils_advocate",
      "name": "Devil's Advocate",
      "focus": "Contrarian positions, alternative explanations",
      "description": "Presents strongest possible counterarguments and alternative interpretations."
    }
  ],
  "totalCritics": 5
}
```

#### Generate Comprehensive Critique
```http
POST /api/v1/critique/comprehensive/:paperId
```

**Request Body:**
```json
{
  "includeDefenseMatrix": true,
  "saveResults": true
}
```

**Response:**
```json
{
  "success": true,
  "critique": {
    "critiques": {
      "methodological_assassin": {
        "summary": "Severe methodological flaws detected...",
        "severity": "high",
        "evidence": [...],
        "recommendations": [...]
      },
      "logical_destructor": {
        "summary": "Multiple logical fallacies identified...",
        "severity": "medium", 
        "evidence": [...],
        "recommendations": [...]
      }
    },
    "synthesis": {
      "overall_assessment": "The paper suffers from significant methodological and logical issues...",
      "critical_weaknesses": [...],
      "recommendations": [...],
      "confidence": 0.87
    },
    "consensus": {
      "evaluatorModels": ["claude", "gpt-4", "gemini"],
      "final_scores": {
        "relevance": 0.92,
        "depth": 0.85,
        "accuracy": 0.90,
        "constructiveness": 0.78,
        "novelty": 0.82,
        "clarity": 0.88
      },
      "overall_confidence": 0.86,
      "consensus_strength": "strong",
      "final_reasoning": "Multi-model consensus indicates strong methodological critique with high confidence...",
      "resolved_conflicts": [...]
    }
  },
  "metadata": {
    "timestamp": "2025-01-XX",
    "processing_time_ms": 8420,
    "models_used": ["claude", "gpt-4", "gemini"],
    "circuit_breaker_triggers": 0,
    "transaction_id": "uuid"
  }
}
```

#### Generate Targeted Critique
```http
POST /api/v1/critique/targeted/:paperId
```

**Request Body:**
```json
{
  "focusAreas": ["methodology", "logic"],
  "saveResults": true
}
```

**Response:**
```json
{
  "success": true,
  "critique": {
    "targeted_analysis": {
      "methodology": {
        "findings": "Sample size insufficient for claimed statistical power...",
        "severity": "high",
        "recommendations": [...]
      },
      "logic": {
        "findings": "Argument contains affirming the consequent fallacy...",
        "severity": "medium",
        "recommendations": [...]
      }
    },
    "consensus": {
      "evaluatorModels": ["claude", "gpt-4"],
      "final_scores": {...},
      "overall_confidence": 0.83
    }
  },
  "metadata": {...}
}
```

#### Get Critique History
```http
GET /api/v1/critique/history/:paperId
```

**Response:**
```json
{
  "paperId": "uuid",
  "critiques": [
    {
      "id": "uuid",
      "type": "comprehensive",
      "timestamp": "2025-01-XX",
      "consensus": {
        "overall_confidence": 0.86,
        "consensus_strength": "strong",
        "final_scores": {...}
      },
      "evaluatorModels": ["claude", "gpt-4", "gemini"]
    }
  ],
  "consensus_assessments": 5,
  "avg_confidence": 0.84
}
```

### 📄 Papers Management

#### List Papers
```http
GET /api/v1/papers?page=1&limit=20&status=published&search=consciousness
```

**Response:**
```json
{
  "papers": [
    {
      "id": "uuid",
      "doi": "10.5555/consciousness-framework",
      "title": "Consciousness Verification Framework",
      "authors": [...],
      "abstract": "This paper presents...",
      "total_defenses": 63,
      "status": "published",
      "created_at": "2025-01-01T00:00:00Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "pages": 1
  }
}
```

#### Get Paper Details
```http
GET /api/v1/papers/{id}
```

#### Create Paper
```http
POST /api/v1/papers
```

**Request Body:**
```json
{
  "doi": "10.5555/my-paper",
  "title": "My Research Framework",
  "authors": [
    {
      "name": "Jonathan Reich",
      "email": "jonathan@example.com",
      "orcid": "0000-0000-0000-0000"
    }
  ],
  "abstract": "This paper presents..."
}
```

### 🛡️ Defense Entries

#### Get Defense Entries
```http
GET /api/v1/defenses/{paper_id}?category=philosophical&limit=20
```

#### Create Defense Entry
```http
POST /api/v1/defenses
```

**Request Body:**
```json
{
  "paper_id": "uuid",
  "objection_category": "philosophical",
  "objection_keywords": ["substrate", "bias", "biological"],
  "objection_text": "Consciousness requires biological substrate...",
  "response_text": "The substrate bias objection commits...",
  "confidence_level": 0.95,
  "supporting_evidence": [
    {
      "type": "logical",
      "citation": "Multiple realizability principle (Putnam, 1967)",
      "relevance_score": 0.92
    }
  ]
}
```

### 📊 Analytics

#### Get Query Analytics
```http
GET /api/v1/query/analytics?timeframe=7d
```

**Response:**
```json
{
  "timeframe": "7d",
  "total_queries": 1247,
  "avg_response_time_ms": 156,
  "avg_results_count": 4.2,
  "avg_relevance_score": 0.87,
  "top_categories": [
    {
      "category": "philosophical",
      "count": 523
    }
  ]
}
```

## 🆕 Advanced Features API

### ⚔️ Adversarial Critique Engine

#### Generate Comprehensive Critique
```http
POST /api/v1/critique/comprehensive/{paperId}
```

**Request Body:**
```json
{
  "includeDefenseMatrix": true,
  "saveResults": true
}
```

**Response:**
```json
{
  "success": true,
  "critique": {
    "paperId": "uuid",
    "timestamp": "2025-01-01T00:00:00Z",
    "individualCritiques": {
      "methodologist": {
        "criticName": "The Methodologist",
        "focus": "methodology",
        "critique": "EXECUTIVE SUMMARY: This research suffers from fundamental methodological flaws..."
      },
      "philosopher": {
        "criticName": "The Philosopher", 
        "focus": "logic",
        "critique": "EXECUTIVE SUMMARY: The logical structure contains multiple fallacies..."
      }
    },
    "synthesisCritique": {
      "synthesis": "FINAL JUDGMENT: This research demonstrates critical weaknesses...",
      "basedOnCritiques": ["methodologist", "philosopher", "empiricist"]
    }
  }
}
```

#### Generate Targeted Critique
```http
POST /api/v1/critique/targeted/{paperId}
```

**Request Body:**
```json
{
  "focusAreas": ["methodology", "logic"],
  "saveResults": true
}
```

#### Get Available Critics
```http
GET /api/v1/critique/critics
```

**Response:**
```json
{
  "success": true,
  "critics": [
    {
      "id": "methodologist",
      "name": "The Methodologist",
      "focus": "methodology",
      "description": "Ruthless methodological critic attacking experimental design"
    }
  ]
}
```

### 🛡️ Research Validation

#### Validate Paper
```http
POST /api/v1/validation/validate/{paperId}
```

**Request Body:**
```json
{
  "saveResults": true,
  "categories": ["statistical", "methodological", "logical", "citation", "integrity"]
}
```

**Response:**
```json
{
  "success": true,
  "validation": {
    "paperId": "uuid",
    "overallScore": 85,
    "validationCategories": {
      "statistical": {
        "score": 90,
        "issues": [
          {
            "type": "warning",
            "category": "sample_size",
            "message": "Potentially inadequate sample sizes detected",
            "severity": "medium"
          }
        ]
      }
    },
    "criticalIssues": [],
    "warnings": [],
    "suggestions": []
  }
}
```

#### Get Validation Summary
```http
GET /api/v1/validation/summary/{paperId}
```

#### Get Validation Statistics
```http
GET /api/v1/validation/stats
```

### 📄 Academic Integration

#### Export to LaTeX
```http
POST /api/v1/academic/export/latex/{paperId}
```

**Request Body:**
```json
{
  "template": "article",
  "citationStyle": "ieee", 
  "includeDefenseMatrix": true,
  "journalFormat": "nature"
}
```

**Response:**
```json
{
  "success": true,
  "export": {
    "mainFile": "\\documentclass{article}...",
    "bibliography": "@article{sample2024,...}",
    "metadata": {
      "wordCount": 3500,
      "generatedAt": "2025-01-01T00:00:00Z"
    }
  }
}
```

#### Export for Journal
```http
POST /api/v1/academic/export/journal/{paperId}
```

**Request Body:**
```json
{
  "journalName": "nature",
  "includeDefenseMatrix": true,
  "checkCompliance": true
}
```

#### Generate Submission Package
```http
POST /api/v1/academic/submission-package/{paperId}
```

**Request Body:**
```json
{
  "journalName": "nature",
  "includeDefenseMatrix": true,
  "includeCoverLetter": true,
  "includeResponseToReviewers": true
}
```

#### Check Journal Compliance
```http
POST /api/v1/academic/compliance-check/{paperId}
```

**Request Body:**
```json
{
  "journalName": "nature"
}
```

**Response:**
```json
{
  "success": true,
  "compliance": {
    "wordCount": {
      "current": 2800,
      "limit": 3000,
      "compliant": true,
      "percentage": 93
    },
    "references": {
      "current": 25,
      "limit": 30,
      "compliant": true,
      "percentage": 83
    },
    "overallCompliant": true
  }
}
```

#### Get Supported Journals
```http
GET /api/v1/academic/journals
```

### 🔄 Real-Time Collaboration

#### WebSocket Connection
```
ws://localhost:3001/ws/collaborative-editor
```

**Connection Message:**
```json
{
  "type": "join_session",
  "paperId": "uuid",
  "userId": "uuid", 
  "userName": "Jonathan Reich",
  "authToken": "jwt-token"
}
```

**Real-time Events:**
- `session_joined` - Successfully joined editing session
- `user_joined` - Another user joined the session
- `user_left` - User left the session
- `operation_applied` - Text operation applied
- `cursor_updated` - User cursor position changed
- `defense_entry_added` - New defense entry created
- `defense_entry_updated` - Defense entry modified
- `defense_entry_deleted` - Defense entry removed

## Error Handling

All endpoints return consistent error responses:

```json
{
  "error": "Validation failed",
  "message": "Query must be between 3 and 500 characters",
  "timestamp": "2025-01-01T00:00:00Z",
  "details": [...]
}
```

**HTTP Status Codes:**
- `200` - Success
- `201` - Created
- `400` - Bad Request (validation errors)
- `401` - Unauthorized
- `403` - Forbidden
- `404` - Not Found
- `429` - Rate Limited
- `500` - Internal Server Error

## Rate Limits

- **General API**: 100 requests per 15 minutes per IP
- **Query Endpoint**: 30 requests per minute per IP
- **Authenticated Users**: Higher limits based on subscription

Rate limit headers:
```http
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1640995200
```

## Examples

### JavaScript/Node.js
```javascript
const response = await fetch('http://localhost:3001/api/v1/query', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    query: 'substrate bias consciousness',
    options: {
      limit: 5,
      threshold: 0.8
    }
  })
});

const data = await response.json();
console.log(data.results);
```

### Python
```python
import requests

response = requests.post('http://localhost:3001/api/v1/query', 
  json={
    'query': 'substrate bias consciousness',
    'options': {
      'limit': 5,
      'threshold': 0.8
    }
  }
)

results = response.json()['results']
for result in results:
    print(f"Score: {result['relevance_score']:.3f}")
    print(f"Response: {result['response_summary']}")
```

### cURL
```bash
curl -X POST http://localhost:3001/api/v1/query \
  -H "Content-Type: application/json" \
  -d '{
    "query": "substrate bias consciousness",
    "options": {
      "limit": 5,
      "threshold": 0.8,
      "category": "philosophical"
    }
  }'
```

## Webhooks (Future)

The platform will support webhooks for real-time notifications:

- New defense entries added
- Papers published
- High-frequency queries detected
- System maintenance notifications

## SDK Libraries (Planned)

Official SDKs will be available for:
- **JavaScript/TypeScript** - `@vddm/sdk-js`
- **Python** - `vddm-python`
- **R** - `vddm.r`
- **Julia** - `VDDM.jl`

## 🔒 **BULLETPROOF SECURITY & ERROR HANDLING**

### Memory-Safe Rate Limiting

All endpoints include advanced rate limiting with automatic memory cleanup:
- **Default**: 1000 requests/hour per user
- **AI-Enhanced queries**: 100 requests/hour per user (with circuit breaker protection)
- **Burst**: Up to 50 requests/minute with exponential backoff
- **Memory Cleanup**: Automatic cleanup every 60 seconds to prevent memory leaks

Rate limit headers include security metrics:
```http
X-RateLimit-Limit: 1000
X-RateLimit-Remaining: 999
X-RateLimit-Reset: 1640995200
X-RateLimit-Memory-Usage: 245KB
X-RateLimit-Cleanup-Count: 12
```

### Circuit Breaker Protection

AI service endpoints include circuit breaker protection:
```http
X-Circuit-Breaker-State: closed
X-Circuit-Breaker-Failures: 0
X-Circuit-Breaker-Success-Rate: 98.5%
X-Concurrency-Limit: 3
X-Active-Requests: 1
```

### Input Sanitization

All user input is automatically sanitized using DOMPurify + jsdom:
- **XSS Protection**: Malicious scripts removed
- **HTML Sanitization**: Safe HTML tags preserved, dangerous content stripped
- **Content Validation**: Structure and format validation
- **Fallback Protection**: Enhanced regex sanitization if DOMPurify unavailable

### Transaction Management

Database operations use atomic transactions:
```http
X-Transaction-ID: uuid-transaction-id
X-Transaction-State: committed
X-Rollback-Available: true
```

### Enhanced Error Response with Security Metadata
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid query parameter",
    "details": {...},
    "security": {
      "sanitization_applied": true,
      "blocked_content": ["<script>", "javascript:"],
      "rate_limit_exceeded": false,
      "circuit_breaker_triggered": false
    }
  }
}
```

### Security Headers

All responses include comprehensive security headers:
```http
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
X-XSS-Protection: 1; mode=block
Content-Security-Policy: default-src 'self'
Strict-Transport-Security: max-age=31536000
X-VDDM-Security-Version: 2.0
```

---

For complete technical specifications and bulletproof security architecture, see [SPECIFICATION.md](./SPECIFICATION.md).
