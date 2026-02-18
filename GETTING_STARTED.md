# Getting Started with VDDM Platform

## 🚀 **BULLETPROOF** Quick Start Guide

This guide will help you set up and run the Vector Database Defense Matrix (VDDM) Platform with enterprise-grade security on your local machine.

## 🔐 **SECURITY REQUIREMENTS**

**CRITICAL SECURITY NOTE**: The VDDM platform now includes bulletproof security features that require proper configuration:

### **MANDATORY Environment Variables**
- **`JWT_SECRET`**: MUST be 64+ characters (the platform will refuse to start with shorter secrets)
- **`VDDM_API_KEY`**: Platform API key (auto-generated if not provided)

### **Security Features Enabled by Default**
- ✅ **Memory-Safe Rate Limiting**: Automatic cleanup prevents DoS attacks
- ✅ **Input Sanitization**: DOMPurify + jsdom XSS protection
- ✅ **Circuit Breakers**: AI service protection (30s timeouts, 3 concurrent max)
- ✅ **Atomic Transactions**: Database operations with automatic rollback
- ✅ **Connection Pooling**: 2-20 database connections with monitoring

## Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js 18+** - [Download here](https://nodejs.org/)
- **Docker & Docker Compose** - [Download here](https://docs.docker.com/get-docker/)
- **Git** - [Download here](https://git-scm.com/)
- **OpenAI API Key** - [Get one here](https://platform.openai.com/api-keys)
- **Secure Password Generator** - For creating 64+ character JWT secrets

## Step 1: Clone and Setup

```bash
# Navigate to your projects directory
cd /path/to/your/projects

# If you haven't already cloned, clone the repository
git clone <your-repo-url>
cd vddm-platform

# Run the automated setup script
./scripts/setup.sh
```

The setup script will:
- ✅ Check system requirements
- ✅ Create environment configuration
- ✅ Install all dependencies (backend + frontend)
- ✅ Start databases (PostgreSQL, ChromaDB, Redis)
- ✅ Run database migrations (including new adversarial critique and validation tables)
- ✅ Create startup scripts
- ✅ Initialize WebSocket server for real-time collaboration

## Step 2: Configure Security & API Keys

**CRITICAL**: The platform requires secure configuration for bulletproof operation.

### **Generate Secure JWT Secret (MANDATORY)**

```bash
# Generate a secure 64+ character JWT secret
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Copy the generated secret (should be 128 characters).

### **Configure Environment Variables**

1. Open the `.env` file in the root directory
2. Configure BOTH the OpenAI API key AND the secure JWT secret:

```bash
# Edit the .env file
nano .env

# Or use your preferred editor
code .env
```

Update these critical security settings:
```bash
# OpenAI API key for embeddings
OPENAI_API_KEY=sk-your-actual-openai-api-key-here

# MANDATORY: 64+ character JWT secret (WILL FAIL TO START WITHOUT THIS)
JWT_SECRET=your-128-character-hex-secret-generated-above

# Platform API key (optional - will auto-generate if not provided)
VDDM_API_KEY=your-platform-api-key-here
```

**WARNING**: The platform will refuse to start if JWT_SECRET is less than 64 characters. This is a security requirement.

## Step 3: Import Sample Data

Import sample research framework data to test the platform:

```bash
# Import sample research framework
node scripts/import-research-framework.js

# OR import your own research from JSON template
cp scripts/research-template.json my-research.json
# Edit my-research.json with your research details
node scripts/import-research-framework.js my-research.json
```

This will create:
- ✅ A sample paper with research framework
- ✅ Defense entries with objections and responses  
- ✅ Vector embeddings for semantic search
- ✅ Test data for queries

## Step 4: Start the Development Environment

```bash
# Start all services (databases + backend + frontend)
./start-dev.sh
```

This will start:
- 🗄️ **PostgreSQL** (port 5432)
- 🔍 **ChromaDB** (port 8000) 
- 🔄 **Redis** (port 6379)
- 🖥️ **Backend API** (port 3001)
- 🌐 **Frontend App** (port 3000)
- 🔄 **WebSocket Server** (ws://localhost:3001/ws/collaborative-editor)

## Step 5: Validate Security Configuration

**CRITICAL**: Verify that all security features are properly configured:

```bash
# Run the security validation script
cd vddm-platform
node scripts/security-validation.js
```

**Expected Output:**
```
Starting VDDM Security Validation Script...

--- Testing JWT Secret Security ---
PASS: JWTManager correctly requires JWT_SECRET
PASS: JWTManager correctly enforces minimum secret length  
PASS: JWTManager can sign and verify tokens securely

--- Testing API Key Security ---
PASS: API Key Auth correctly handles missing VDDM_API_KEY config
PASS: API Key Auth correctly rejects invalid API keys
PASS: API Key Auth successfully authenticates valid API keys

--- Testing Input Sanitization ---
PASS: sanitizeText successfully strips malicious HTML
PASS: sanitizeHTML correctly preserves safe HTML tags
PASS: sanitizeInput recursively sanitizes mixed objects

--- Security Validation Script Finished ---
```

**If any tests FAIL**:
- ❌ JWT Secret tests failing: Your JWT_SECRET is less than 64 characters
- ❌ API Key tests failing: Check your VDDM_API_KEY configuration
- ❌ Sanitization tests failing: DOMPurify installation may be incomplete

## Step 6: Access the Platform

Open your browser and navigate to:

**🌐 Frontend Application**: http://localhost:3000
**🔧 Backend API**: http://localhost:3001/health
**📊 ChromaDB**: http://localhost:8000/api/v1/heartbeat

### Platform Navigation
- **Home** (`/`) - Landing page with platform overview
- **Search** (`/search`) - Semantic search interface for defence matrix
- **Papers** (`/papers`) - Browse and manage research papers
- **Builder** (`/builder/:paperId`) - Complete defence matrix builder workflow
- **About** (`/about`) - Learn about VDDM methodology

## Step 7: Test **BULLETPROOF** Platform Features

### 🛠️ Defense Matrix Builder Workflow (NEW!)
The Defence Matrix Builder provides a complete end-to-end workflow for systematically hardening your research:

1. **Navigate to the Builder**: Go to http://localhost:3000/builder/{paper-id}
2. **Run Adversarial Analysis**:
   - Select Comprehensive (all critics) or Targeted mode (specific critics)
   - Choose from the "Fatal Five" AI critics
   - Click "Run Critique" and watch real-time progress
   - Each critic attacks your research from a specialised perspective
3. **Review & Triage Objections**:
   - Filter objections by category, severity, or search terms
   - View detailed critique text and metadata
   - Prioritise which objections to address first
4. **Create Defence Responses**:
   - Click "Create Defence" on any objection
   - Use the interactive editor with:
     - Objection category selection
     - Rich text defence response area
     - Keyword tagging system
     - Citation and evidence tracking
     - Confidence level slider
   - Get AI assistance with:
     - Response suggestions based on objection
     - Relevant evidence from existing defence matrix
     - Quality improvement recommendations (coming soon)
5. **Test & Validate**:
   - Test your defence response quality before saving
   - Get AI feedback on effectiveness
   - Iterate and improve your defences
6. **Save & Deploy**:
   - Save completed defences to your matrix
   - Defences become searchable via semantic search
   - Build comprehensive coverage over time

### 🔍 Test Secure Search Functionality
1. Go to http://localhost:3000/search
2. Try these sample queries (all input is automatically sanitised):
   - `"substrate bias consciousness"`
   - `"hard problem qualia"`
   - `"duck typing methodology"`
   - `"deterministic pattern matching"`
   - Try malicious input: `<script>alert('xss')</script>consciousness` (will be safely sanitised)

You should see relevant defence responses with confidence scores and security validation!

### 🤖 Test **AI Circuit Breaker** Adversarial Critique Engine
1. Navigate to the critique section
2. Select a paper and click **"Run Comprehensive Critique"**
3. Watch the real-time progress as **5 specialized AI critics** attack the research:
   - **Methodological Assassin** (protected by 30s timeout)
   - **Logical Destructor** (max 3 concurrent requests)
   - **Evidence Fundamentalist** (with circuit breaker protection)
   - **Historical Skeptic** (atomic transaction safety)
   - **Devil's Advocate** (memory-safe processing)
4. Review the **multi-LLM consensus** assessment with quality metrics

### 🛡️ Test Research Validation
1. Go to the validation section
2. Run validation on a paper to check:
   - Statistical methodology
   - Logical consistency
   - Citation accuracy
   - Research integrity
3. Review the detailed validation report with scores and recommendations

### 🔄 Test Real-Time Collaboration
1. Open the same paper in multiple browser tabs
2. Edit defense entries in one tab
3. Watch real-time updates appear in other tabs
4. Test cursor tracking and conflict resolution

### 📄 Test Academic Integration
1. Navigate to the export section
2. Export a paper to LaTeX format
3. Try different journal templates (Nature, Science, IEEE)
4. Generate a complete submission package with cover letter

## Development Workflow

### Daily Development

```bash
# Start development environment
./start-dev.sh

# Stop development environment  
./stop-dev.sh

# View logs
docker-compose logs -f

# Restart just the backend
cd backend && npm run dev

# Restart just the frontend
cd frontend && npm start
```

### Database Management

```bash
# Run migrations
cd backend && npm run migrate

# Rollback migrations
cd backend && npm run migrate:rollback

# Reset database and reimport data
docker-compose down -v
docker-compose up -d postgres chromadb redis
cd backend && npm run migrate
node scripts/import-research-framework.js
```

### Adding Your Own Research Framework

```bash
# Option 1: Use JSON template (Recommended)
cp scripts/research-template.json my-research.json
nano my-research.json  # Edit with your research details
node scripts/import-research-framework.js my-research.json

# Option 2: Customize the script directly
cp scripts/import-research-framework.js scripts/import-my-framework.js
nano scripts/import-my-framework.js  # Edit the sample data section
node scripts/import-my-framework.js
```

## API Usage Examples

### Search Defense Matrices

```bash
# Search via API
curl -X POST http://localhost:3001/api/v1/query \
  -H "Content-Type: application/json" \
  -d '{
    "query": "substrate bias consciousness",
    "options": {
      "limit": 5,
      "threshold": 0.7,
      "category": "philosophical"
    }
  }'
```

### 🆕 Adversarial Critique Engine

```bash
# Generate comprehensive critique
curl -X POST http://localhost:3001/api/v1/critique/comprehensive/{paper-id} \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer your-jwt-token" \
  -d '{
    "includeDefenseMatrix": true,
    "saveResults": true
  }'

# Generate targeted critique
curl -X POST http://localhost:3001/api/v1/critique/targeted/{paper-id} \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer your-jwt-token" \
  -d '{
    "focusAreas": ["methodology", "logic"],
    "saveResults": true
  }'

# Get available critics
curl http://localhost:3001/api/v1/critique/critics \
  -H "Authorization: Bearer your-jwt-token"
```

### 🆕 Research Validation

```bash
# Validate paper
curl -X POST http://localhost:3001/api/v1/validation/validate/{paper-id} \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer your-jwt-token" \
  -d '{
    "saveResults": true,
    "categories": ["statistical", "methodological", "logical"]
  }'

# Get validation summary
curl http://localhost:3001/api/v1/validation/summary/{paper-id} \
  -H "Authorization: Bearer your-jwt-token"

# Check journal compliance
curl -X POST http://localhost:3001/api/v1/academic/compliance-check/{paper-id} \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer your-jwt-token" \
  -d '{
    "journalName": "nature"
  }'
```

### 🆕 Academic Integration

```bash
# Export to LaTeX
curl -X POST http://localhost:3001/api/v1/academic/export/latex/{paper-id} \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer your-jwt-token" \
  -d '{
    "template": "article",
    "citationStyle": "ieee",
    "includeDefenseMatrix": true
  }'

# Generate submission package
curl -X POST http://localhost:3001/api/v1/academic/submission-package/{paper-id} \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer your-jwt-token" \
  -d '{
    "journalName": "nature",
    "includeDefenseMatrix": true,
    "includeCoverLetter": true
  }'

# Get supported journals
curl http://localhost:3001/api/v1/academic/journals \
  -H "Authorization: Bearer your-jwt-token"
```

### 🆕 AI Assistant APIs

```bash
# Generate response suggestions
curl -X POST http://localhost:3001/api/v1/ai/suggest-response \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer your-jwt-token" \
  -d '{
    "objection": "Your research lacks empirical evidence for claim X",
    "currentResponse": "We believe the theoretical framework supports..."
  }'

# Find relevant evidence from defence matrix
curl -X POST http://localhost:3001/api/v1/ai/find-evidence \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer your-jwt-token" \
  -d '{
    "objection": "The methodology has sampling bias issues",
    "paperId": "your-paper-uuid"
  }'

# Test defence response quality
curl -X POST http://localhost:3001/api/v1/defenses/test \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer your-jwt-token" \
  -d '{
    "objection": "Your statistical analysis is flawed",
    "response": "Our analysis follows established best practices..."
  }'
```

### Get Papers

```bash
# List all papers
curl http://localhost:3001/api/v1/papers

# Get specific paper
curl http://localhost:3001/api/v1/papers/{paper-id}
```

## Troubleshooting

### Common Issues

**🔴 "Database connection failed"**
```bash
# Ensure Docker is running
docker info

# Restart databases
docker-compose down
docker-compose up -d postgres chromadb redis
```

**🔴 "OpenAI API error"**
- Check your API key in `.env`
- Ensure you have credits in your OpenAI account
- Verify the key has access to embeddings API

**🔴 "Port already in use"**
```bash
# Check what's using the port
lsof -i :3000  # or :3001, :5432, etc.

# Kill the process or change ports in docker-compose.yml
```

**🔴 "ChromaDB connection failed"**
```bash
# Check ChromaDB status
curl http://localhost:8000/api/v1/heartbeat

# Restart ChromaDB
docker-compose restart chromadb
```

### Logs and Debugging

```bash
# View all logs
docker-compose logs -f

# View specific service logs
docker-compose logs -f backend
docker-compose logs -f postgres
docker-compose logs -f chromadb

# Backend application logs
tail -f backend/logs/combined.log

# Enable debug mode
export DEBUG=vddm:*
npm run dev
```

## Production Deployment

### Environment Setup

1. **Create production environment file**:
```bash
cp .env .env.production
```

2. **Update production settings**:
```bash
NODE_ENV=production
DATABASE_URL=postgresql://user:pass@host:port/db
CHROMA_URL=https://your-chroma-instance.com
FRONTEND_URL=https://your-domain.com
```

### Docker Production Build

```bash
# Build production images
docker-compose -f docker-compose.yml -f docker-compose.prod.yml build

# Deploy with production config
docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

### Health Checks

Monitor these endpoints:
- **Backend**: `/health`
- **Database**: Check connection in logs
- **ChromaDB**: `/api/v1/heartbeat`

## Platform Features Overview

### Complete User Interface
The VDDM Platform now includes a fully functional, production-ready user interface:

1. **Navigation**:
   - Professional header with responsive mobile menu
   - Footer with platform information and quick links
   - Consistent design across all pages

2. **Core Pages**:
   - **Home** - Landing page with platform overview
   - **Papers** - Browse, search, and manage research papers
   - **Search** - Semantic search interface for defence matrix
   - **Builder** - Complete defence matrix builder workflow
   - **About** - Comprehensive platform documentation
   - **404** - Professional error handling

3. **Builder Workflow**:
   - Adversarial analysis with "Fatal Five" critics
   - Objection triage with filtering and search
   - Interactive defence editor with AI assistance
   - Quality testing before finalisation

4. **AI-Powered Features**:
   - Response suggestions based on objections
   - Evidence retrieval from defence matrix
   - Quality assessment and improvement recommendations

### NEW: LLM-Based Objective Assessment

The VDDM Platform now includes advanced LLM-based assessment to eliminate researcher bias and provide objective quality metrics:

#### 1. **Initial Vulnerability Scanning**
When you upload a paper, run an automated vulnerability assessment:

```bash
# Full vulnerability scan (recommended)
curl -X POST http://localhost:3001/api/v1/papers/{paper_id}/vulnerability-scan \
  -H "Content-Type: application/json" \
  -d '{"scan_type": "full"}'

# Quick scan (faster, less thorough)
curl -X POST http://localhost:3001/api/v1/papers/{paper_id}/vulnerability-scan \
  -H "Content-Type: application/json" \
  -d '{"scan_type": "quick"}'
```

**What you get:**
- Baseline vulnerability score (0-100)
- Severity distribution (critical/significant/minor objections)
- Consensus areas (flagged by 3+ critics)
- Top 10 critical weaknesses

**Example Response:**
```json
{
  "baseline_vulnerability_score": 73,
  "total_vulnerabilities": 45,
  "severity_distribution": {
    "high": 8,
    "medium": 22,
    "low": 15
  },
  "consensus_areas": [
    {
      "objection": "Sample size justification unclear",
      "count": 5,
      "critics": ["Methodological Assassin", "Evidence Fundamentalist", ...]
    }
  ]
}
```

#### 2. **Multi-Model Consensus Assessment**
Test your defence responses with multiple AI models for objective quality assessment:

```bash
# Test with consensus (recommended for final review)
curl -X POST http://localhost:3001/api/v1/defenses/test \
  -H "Content-Type: application/json" \
  -d '{
    "paperId": "your-paper-uuid",
    "objection": "Your sample size is too small to support these conclusions",
    "response": "Your comprehensive defence response here...",
    "use_consensus": true
  }'
```

**What you get:**
- Average quality score from 3 AI models
- Agreement level (high/medium/low)
- Aggregated strengths and weaknesses
- Specific improvement suggestions
- Evidence metrics (citation count, keyword density)

**Example Response:**
```json
{
  "assessment_type": "consensus",
  "consensus": {
    "avg_quality": 0.78,
    "agreement_level": "high",
    "confidence_estimate": 0.76
  },
  "individual_assessments": [
    {"model": "Model 1", "quality_score": 0.78},
    {"model": "Model 2", "quality_score": 0.82},
    {"model": "Model 3", "quality_score": 0.75}
  ],
  "aggregated_feedback": {
    "strengths": ["Direct response", "Well-cited"],
    "remaining_concerns": ["Could strengthen with additional empirical data"]
  },
  "recommendation": "Good defense - minor improvements recommended"
}
```

#### 3. **Agentic Adversarial Validation**
Put your defence through rigorous adversarial testing:

```bash
# Full agentic validation (Attacker → Defender → Judge)
curl -X POST http://localhost:3001/api/v1/defenses/agentic-validation \
  -H "Content-Type: application/json" \
  -d '{
    "paperId": "your-paper-uuid",
    "objection": "The methodology lacks proper controls",
    "response": "Your defence response here...",
    "validation_type": "full"
  }'
```

**What you get:**
- **Phase 1 (Attacker)**: 3-5 counterarguments from hostile reviewer
- **Phase 2 (Defender)**: Assessment of defence robustness
- **Phase 3 (Judge)**: Impartial final verdict
- Robustness score (0-100)
- Confidence estimate
- Primary strength and weakness
- Actionable recommendation

**Example Response:**
```json
{
  "validation_type": "full",
  "final_verdict": {
    "robustness_score": 0.75,
    "confidence_estimate": 0.70,
    "verdict": "Defense is solid but could be strengthened",
    "recommendation": "needs-minor-revision"
  },
  "phases": {
    "attack": {
      "counter_arguments": [
        {
          "argument": "No discussion of alternative explanations",
          "damage_score": 0.75
        }
      ]
    },
    "judgment": {
      "primary_strength": "Well-structured logical response",
      "primary_weakness": "Limited engagement with alternatives"
    }
  }
}
```

#### 4. **Automated Severity Assessment**
Let AI assess the severity of objections:

```bash
curl -X POST http://localhost:3001/api/v1/defenses/{defense_id}/assess-severity \
  -H "Content-Type: application/json"
```

**What you get:**
- Severity score (0.0-1.0)
- Severity label (low/medium/high)
- Category (methodological/logical/empirical/conceptual)
- Reasoning explanation

### Why Use LLM-Based Assessment?

**Problem with researcher self-assessment:**
- Confirmation bias
- Overconfidence in own work
- Subjective quality judgments

**Solution: Multi-LLM objective assessment:**
✅ No researcher bias - external AI evaluation
✅ Consensus from multiple models increases reliability
✅ Quantitative metrics enable comparison
✅ Adversarial testing identifies hidden weaknesses
✅ Evidence-based metrics (citations, keywords, structure)

**Recommended Workflow:**
1. **Upload paper** → Run initial vulnerability scan
2. **Review vulnerabilities** → Prioritize high-severity objections
3. **Draft defences** → Use AI assistant for suggestions
4. **Test defences** → Use consensus assessment
5. **Strengthen weak defences** → Run agentic validation on critical responses
6. **Final review** → Verify all high-severity objections addressed

## Next Steps

### Expanding the Platform

1. **Add Your Research Framework**:
   - Create import script for your defence matrix
   - Add paper metadata and defence entries
   - Test semantic search functionality

2. **Customize the Interface**:
   - Modify React components in `frontend/src/pages/` and `frontend/src/components/`
   - Add new search filters or result displays
   - Integrate with your existing academic workflow

3. **Scale for Production**:
   - Set up proper authentication
   - Configure email notifications
   - Add monitoring and analytics
   - Deploy to cloud infrastructure

### Integration with Academic Workflow

1. **Journal Integration**: Modify API to accept paper submissions
2. **Citation Management**: Add BibTeX export functionality  
3. **Collaboration Tools**: Enable multi-author defense matrices
4. **Analytics Dashboard**: Track query patterns and effectiveness

## Support

### Documentation
- **API Documentation**: See `docs/api.md`
- **Database Schema**: See `docs/database.md`
- **Architecture Overview**: See `README.md`

### Getting Help
- Check the logs first: `docker-compose logs -f`
- Review this guide for common solutions
- Check GitHub issues for known problems

---

**🎉 Congratulations! You now have a fully functional VDDM Platform running locally.**

**Ready to revolutionize academic publishing with your defense matrices!**
