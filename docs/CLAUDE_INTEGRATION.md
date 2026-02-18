# Claude Integration for VDDM Platform

## Overview

The VDDM platform now supports dual AI providers for adversarial critique generation:
- **OpenAI GPT-4**: Original adversarial critics
- **Claude 3.5 Sonnet**: New philosophical and methodological critics

## Environment Configuration

Add the following to your `.env` file:

```bash
# AI Provider API Keys
OPENAI_API_KEY=your_openai_api_key_here
ANTHROPIC_API_KEY=your_anthropic_api_key_here

# AI Model Configuration
OPENAI_MODEL=gpt-4
CLAUDE_MODEL=claude-3-5-sonnet-20241022

# Feature Flags
ENABLE_CLAUDE_CRITICS=true
```

## Available Critics

### Streamlined "Fatal Five" Critics
- **The Methodological Assassin**: Ruthless methodological critique (experimental design, statistics, controls)
- **The Logical Destructor**: Formal logic demolition (argument structure, fallacies, reasoning validity)
- **The Evidence Fundamentalist**: Evidence quality critique (replication, alternative explanations, standards)
- **The Historical Skeptic**: Precedent-based skepticism (failed theories, paradigm shifts, context)
- **The Devil's Advocate**: Contrarian provocateur (opposite positions, alternative interpretations)

**Key Improvements:**
- **No overlap**: Each critic has distinct attack vectors
- **Comprehensive coverage**: Methodology, logic, evidence, history, contrarian perspectives
- **50% reduction**: From 10 redundant critics to 5 focused specialists
- **Provider flexibility**: Auto-selects OpenAI or Claude based on availability and load balancing

## Features

### Automatic Provider Detection
The system automatically detects which AI providers are available based on API keys:

```javascript
this.availableProviders = {
  openai: !!process.env.OPENAI_API_KEY,
  claude: !!process.env.ANTHROPIC_API_KEY
};
```

### Dual AI Adversarial System
When both providers are available, the system runs **10 total critics** (6 OpenAI + 4 Claude) for maximum adversarial coverage.

### Provider Testing
Test your AI provider connections:

```javascript
const engine = new AdversarialCritiqueEngine();
const results = await engine.testProviders();
console.log(results);
```

### Available Critics Query
Get information about all available critics:

```javascript
const critics = engine.getAvailableCritics();
console.log(critics.summary); // Shows provider breakdown
```

## API Changes

### Enhanced Critique Response
Critiques now include provider information:

```json
{
  "individualCritiques": {
    "philosophicalAnalyst": {
      "criticName": "The Philosophical Analyst",
      "focus": "philosophical",
      "provider": "claude",
      "model": "claude-3-5-sonnet",
      "critique": "...",
      "timestamp": "2025-01-15T10:30:00.000Z"
    }
  },
  "metadata": {
    "totalCritiques": 10,
    "openaiCritics": 6,
    "claudeCritics": 4,
    "availableProviders": {
      "openai": true,
      "claude": true
    }
  }
}
```

## Benefits of Dual AI System

### Complementary Strengths
- **OpenAI**: Excellent at creative contrarian positions and historical context
- **Claude**: Superior at philosophical analysis and logical reasoning

### Increased Attack Surface
- 10 different adversarial perspectives instead of 6
- Different AI architectures may catch different flaws
- More comprehensive coverage of potential weaknesses

### Redundancy and Reliability
- System continues working if one provider is unavailable
- Graceful degradation to single-provider mode
- Provider-specific error handling

## Installation

1. **Install Claude SDK** (already done):
   ```bash
   npm install @anthropic-ai/sdk
   ```

2. **Set environment variables**:
   ```bash
   export ANTHROPIC_API_KEY="your_key_here"
   ```

3. **Test the integration**:
   ```bash
   node -e "
   const engine = require('./services/adversarialCritiqueEngine');
   const e = new engine();
   e.testProviders().then(console.log);
   "
   ```

## Fallback Behavior

- If only OpenAI is available: Uses 6 OpenAI critics
- If only Claude is available: Uses 4 Claude critics + fallback OpenAI critics
- If neither is available: Graceful error handling

## Cost Considerations

- **OpenAI GPT-4**: ~$0.03 per 1K tokens
- **Claude 3.5 Sonnet**: ~$0.003 per 1K tokens (10x cheaper!)
- Running both providers increases total cost but provides superior adversarial coverage
- Claude critics are significantly more cost-effective

## Next Steps

1. **Set up your Anthropic API key**
2. **Test the dual AI system** with a sample paper
3. **Compare critique quality** between single and dual provider modes
4. **Monitor costs** and adjust usage as needed

The VDDM platform now provides the most comprehensive adversarial AI system available for academic research validation!
