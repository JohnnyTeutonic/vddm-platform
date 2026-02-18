# VDDM Platform Scripts

This directory contains utility scripts for managing the VDDM platform.

## Research Framework Import

### Quick Start

```bash
# Import sample research framework (for testing)
node import-research-framework.js

# Import your own research from JSON template
cp research-template.json my-research.json
# Edit my-research.json with your research details
node import-research-framework.js my-research.json
```

### For Your Own Research

1. **Use JSON Template (Recommended)**:
   - Copy `research-template.json` to a new file
   - Edit the paper metadata (title, authors, abstract, DOI)
   - Replace the sample defenses with your own objections and responses
   - Run: `node import-research-framework.js your-file.json`

2. **Customize Script Directly**:
   - Copy `import-research-framework.js` to a new file
   - Edit the `sampleDefenses` and `paperTemplate` sections
   - Run your customized script

### JSON Template Structure

```json
{
  "paper": {
    "doi": "your-doi",
    "title": "Your Research Title",
    "authors": [{"name": "Your Name", "email": "your@email.com"}],
    "abstract": "Your research abstract...",
    "status": "published"
  },
  "defenses": [
    {
      "objection_category": "methodological|theoretical|empirical|practical",
      "objection_keywords": ["keyword1", "keyword2"],
      "objection_text": "The objection statement...",
      "response_text": "Your response to the objection...",
      "confidence_level": 0.85,
      "supporting_evidence": [
        {
          "type": "empirical|theoretical|methodological|statistical",
          "citation": "Supporting citation",
          "relevance_score": 0.90
        }
      ]
    }
  ]
}
```

### Defense Categories

- **methodological**: Objections about research methods, sample sizes, validity
- **theoretical**: Objections about theoretical foundations, frameworks
- **empirical**: Objections about data, evidence, results
- **practical**: Objections about implementation, applicability

### Tips for Creating Defenses

1. **Anticipate Real Objections**: Think about what critics would actually say
2. **Use Strong Evidence**: Include citations and empirical support
3. **Be Specific**: Avoid vague responses; provide concrete details
4. **Cover All Angles**: Include methodological, theoretical, and empirical defenses
5. **Set Realistic Confidence**: Use 0.8-0.95 for strong defenses, 0.6-0.8 for moderate

### Example Usage

```bash
# Create your research file
cp research-template.json consciousness-study.json

# Edit with your research details
nano consciousness-study.json

# Import into VDDM platform
node import-research-framework.js consciousness-study.json
```

This will create a complete research framework in the VDDM platform with:
- Your paper metadata
- Defense entries for anticipated objections
- Vector embeddings for semantic search
- Full integration with the adversarial testing system
