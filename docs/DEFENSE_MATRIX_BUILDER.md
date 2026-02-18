# Defence Matrix Builder - Complete User Guide

## Overview

The Defence Matrix Builder is the primary workflow interface for the VDDM Platform. It provides a complete end-to-end process for systematically hardening your research through adversarial AI testing and comprehensive defence response creation.

## Workflow Stages

### 1. Adversarial Analysis
**Purpose**: Deploy specialised AI critics to systematically identify vulnerabilities in your research.

**Features**:
- **Two Analysis Modes**:
  - **Comprehensive**: All five critics analyse your entire paper
  - **Targeted**: Select specific critics for focused analysis
  
- **The "Fatal Five" Critics**:
  1. **Methodological Assassin**: Attacks experimental design, sample sizes, statistical validity
  2. **Logical Destructor**: Dismantles argument structure, identifies fallacies and reasoning gaps
  3. **Evidence Fundamentalist**: Demands bulletproof evidence, challenges data quality
  4. **Historical Skeptic**: Questions precedents, context, and prior work citations
  5. **Devil's Advocate**: Presents strongest possible counterarguments
  
- **Real-Time Progress Tracking**:
  - See which critic is currently analysing
  - Monitor overall completion percentage
  - View status of each critic (pending, running, completed, error)

**How to Use**:
1. Navigate to the "Adversarial Analysis" tab in the Builder
2. Choose Comprehensive or Targeted mode
3. Select which critics to deploy (or use "Select All")
4. Click "Run Critique"
5. Wait for analysis to complete (typically 2-5 minutes for comprehensive)

### 2. Review & Triage Objections
**Purpose**: Organise, prioritise, and understand the objections identified by AI critics.

**Features**:
- **Smart Filtering**:
  - Search by keyword across all objections
  - Filter by category (philosophical, methodological, empirical, logical)
  - Filter by severity (high, medium, low)
  
- **Objection Cards**:
  - Visual severity indicators (colour-coded)
  - Category badges
  - Timestamp tracking
  - Expandable detail view
  
- **Statistics Dashboard**:
  - Total objections count
  - Breakdown by severity level
  - Quick visual assessment of vulnerability surface

**How to Use**:
1. Navigate to the "Review Critiques" tab
2. Use search and filters to find specific objections
3. Click on objection cards to expand and view full text
4. Click "Create Defence" to address an objection
5. Click "Dismiss" for objections you've determined are not relevant

### 3. Create Defence Responses
**Purpose**: Craft comprehensive, well-evidenced defence responses to objections.

**Features**:

#### Main Editor
- **Category Selection**: Classify your defence (philosophical, methodological, empirical, logical)
- **Objection Display**: View the objection you're addressing (persists whilst editing)
- **Response Text Area**: Rich text editor for crafting your defence
- **Keyword System**: Tag defences for better organisation and searchability
- **Citation Management**:
  - Add multiple citations
  - Select citation type (empirical, logical, precedent, theoretical)
  - Format: "Author, Year, Title" or full citation string
- **Confidence Slider**: Rate your confidence in the defence (0-100%)

#### AI Assistant Panel (Right Side)
Three assistance modes:

1. **Suggestions Tab**:
   - Generate AI-powered response suggestions
   - Copy suggestions to clipboard
   - Insert suggestions directly into your response
   - Context-aware based on the objection

2. **Evidence Tab**:
   - Find relevant evidence from your existing defence matrix
   - Click evidence items to insert into response
   - Semantic search powered

3. **Improve Tab** (Coming Soon):
   - Get AI feedback on your current response
   - Identify weaknesses in your defence
   - Get suggestions for strengthening arguments

**How to Use**:
1. Navigate to the "Create Defences" tab
2. Select the objection category
3. Enter or review the objection text
4. Write your defence response in the text area
5. Use the AI Assistant for help:
   - Click "Generate Suggestions" for response ideas
   - Click "Find Evidence" to retrieve relevant citations
6. Add keywords for organisation
7. Add supporting citations and evidence
8. Set your confidence level
9. Click "Test Response" to validate quality (optional)
10. Click "Save Defence" to add to your matrix

### 4. Test & Validate
**Purpose**: Assess the quality and effectiveness of your defence responses before finalisation.

**Features** (Current):
- **Response Quality Testing**: AI-powered assessment of defence effectiveness
- **Quality Score**: 0-100% rating with detailed feedback

**Features** (Coming Soon):
- Counter-critique generation
- Weakness identification
- Comparative analysis with successful defences
- Automated improvement suggestions

**How to Use**:
1. Complete your defence response
2. Click "Test Response" button
3. Review quality score and feedback
4. Iterate and improve based on feedback
5. Re-test until satisfied
6. Save to defence matrix

## Key Benefits

### Systematic Coverage
- No objection goes unaddressed
- Comprehensive vulnerability assessment
- Organised by category and severity

### Efficiency
- AI-powered assistance speeds up defence creation
- Semantic search finds relevant evidence instantly
- Batch processing of multiple objections

### Quality Assurance
- Test defences before publication
- Evidence-based responses
- Confidence tracking

### Collaboration
- Real-time updates via WebSocket
- Version history (via defence matrix versioning)
- Audit trail of all changes

## Best Practices

### For Initial Analysis
1. **Start with Comprehensive Mode**: Get full vulnerability assessment on first run
2. **Review ALL objections**: Don't dismiss without careful consideration
3. **Prioritise by Severity**: Address high-severity objections first
4. **Use Filters Strategically**: Group by category to batch similar responses

### For Defence Creation
1. **Be Specific**: Directly address the objection, don't be vague
2. **Cite Evidence**: Always back up claims with citations
3. **Use AI Assistance**: Let AI help with initial drafts, then refine
4. **Test Before Saving**: Use quality testing to validate effectiveness
5. **Set Realistic Confidence**: Honest confidence levels help identify weak defences

### For Iteration
1. **Run Targeted Analyses**: After addressing objections, run targeted re-analysis
2. **Update Existing Defences**: Use the defence matrix to update as research evolves
3. **Build Coverage Over Time**: Each session strengthens your defence matrix
4. **Track Patterns**: Notice recurring objections to identify systemic issues

## Integration with Defence Matrix

All defences created in the Builder are automatically:
- **Vectorised**: Embedded for semantic search
- **Indexed**: Added to defence matrix database
- **Versioned**: Changes tracked with full history
- **Searchable**: Available via platform search interface
- **Exportable**: Included in LaTeX/PDF exports

## API Access

For programmatic access to the Builder workflow:

```javascript
// Run critique
POST /api/v1/critique/comprehensive/{paperId}

// Get critique results
GET /api/v1/papers/{paperId}/critiques

// Create defence
POST /api/v1/defences

// Test defence quality
POST /api/v1/defences/test
```

See `docs/API.md` for full documentation.

## Keyboard Shortcuts

**Builder Navigation**:
- `Ctrl/Cmd + 1`: Adversarial Analysis tab
- `Ctrl/Cmd + 2`: Review Critiques tab
- `Ctrl/Cmd + 3`: Create Defences tab
- `Ctrl/Cmd + 4`: Validate tab

**Defence Editor**:
- `Ctrl/Cmd + S`: Save defence
- `Ctrl/Cmd + T`: Test response
- `Ctrl/Cmd + K`: Focus keyword input
- `Ctrl/Cmd + E`: Toggle AI Assistant

## Troubleshooting

### "No critics available"
- Check that OpenAI API key is configured
- Verify resilient AI service is running
- Check backend logs for AI service errors

### "Critique generation failed"
- Ensure paper content is accessible
- Check AI service circuit breaker status
- Verify API rate limits not exceeded

### "Can't save defence"
- Check database connection
- Verify required fields (objection, response) are filled
- Check browser console for error messages

### "AI Assistant not working"
- Verify OpenAI API key has sufficient credits
- Check that embeddings are generated for defence matrix
- Ensure vector database (ChromaDB) is running

## Support

For issues or questions:
- Check logs: `docker-compose logs -f backend`
- Review API documentation: `docs/API.md`
- GitHub Issues: [Link to repo issues]
- Email: jonathanreich100@gmail.com

---

**The Defence Matrix Builder provides a systematic, efficient workflow for transforming academic vulnerability into comprehensive defensibility.**

