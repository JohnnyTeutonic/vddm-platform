#!/usr/bin/env node

/**
 * Test script for Claude integration in VDDM Platform
 * Tests both OpenAI and Claude adversarial critics
 */

require('dotenv').config();
const AdversarialCritiqueEngine = require('./services/adversarialCritiqueEngine');

async function testClaudeIntegration() {
  console.log('🧪 Testing Claude Integration for VDDM Platform\n');
  
  try {
    // Initialize the adversarial critique engine
    const engine = new AdversarialCritiqueEngine();
    
    // Test provider availability
    console.log('📡 Testing AI Provider Connections...');
    const providerResults = await engine.testProviders();
    
    console.log('OpenAI:', providerResults.openai.working ? '✅ Working' : '❌ Failed');
    if (providerResults.openai.error) {
      console.log('   Error:', providerResults.openai.error);
    }
    
    console.log('Claude:', providerResults.claude.working ? '✅ Working' : '❌ Failed');
    if (providerResults.claude.error) {
      console.log('   Error:', providerResults.claude.error);
    }
    
    console.log('');
    
    // Get available critics
    console.log('🎭 Available Critics:');
    const critics = engine.getAvailableCritics();
    
    console.log(`Total Critics: ${critics.summary.total}`);
    console.log(`OpenAI Critics: ${critics.summary.openai}`);
    console.log(`Claude Critics: ${critics.summary.claude}`);
    console.log('');
    
    // List all critics
    critics.critics.forEach(critic => {
      const provider = critic.provider === 'claude' ? '🤖 Claude' : '🧠 OpenAI';
      console.log(`${provider} - ${critic.name} (${critic.focus})`);
    });
    
    console.log('');
    
    // Test with a sample paper
    console.log('📄 Testing with Sample Paper...');
    
    const samplePaper = {
      id: 'test-001',
      title: 'A Revolutionary Approach to Consciousness Studies',
      authors: 'Test Author',
      abstract: 'This paper presents a groundbreaking framework for understanding consciousness through computational analysis.',
      content: `
        This research proposes that consciousness can be understood through a computational framework
        that integrates neuroscience, philosophy, and artificial intelligence. Our methodology involves
        analyzing neural patterns and comparing them to AI processing systems.
        
        We collected data from 50 participants using EEG monitoring while they performed various
        cognitive tasks. The results show significant correlations between neural activity patterns
        and computational processes.
        
        Our findings suggest that consciousness emerges from complex information processing systems
        and can be replicated in artificial systems under certain conditions.
      `,
      methodology: 'EEG analysis with computational modeling',
      keyClaims: [
        'Consciousness is computational in nature',
        'Neural patterns correlate with AI processing',
        'Artificial consciousness is achievable'
      ]
    };
    
    // Run a focused critique (faster for testing)
    console.log('🔥 Running Focused Adversarial Critique...');
    
    const focusedCritique = await engine.generateFocusedCritique(samplePaper, ['methodology', 'philosophical']);
    
    console.log('✅ Critique Generation Successful!');
    console.log(`Critics Used: ${focusedCritique.metadata.criticsUsed.join(', ')}`);
    
    // Show sample critique
    if (focusedCritique.critiques.methodology) {
      console.log('\n📊 Sample Methodological Critique:');
      console.log('Critic:', focusedCritique.critiques.methodology.criticName);
      console.log('Provider:', focusedCritique.critiques.methodology.provider || 'openai');
      console.log('Preview:', focusedCritique.critiques.methodology.critique.substring(0, 200) + '...');
    }
    
    if (focusedCritique.critiques.philosophical) {
      console.log('\n🧠 Sample Philosophical Critique:');
      console.log('Critic:', focusedCritique.critiques.philosophical.criticName);
      console.log('Provider:', focusedCritique.critiques.philosophical.provider || 'openai');
      console.log('Preview:', focusedCritique.critiques.philosophical.critique.substring(0, 200) + '...');
    }
    
    console.log('\n🎉 Claude Integration Test Complete!');
    console.log('\nNext Steps:');
    console.log('1. Set ANTHROPIC_API_KEY in your .env file to enable Claude critics');
    console.log('2. Run comprehensive critiques with both AI providers');
    console.log('3. Compare critique quality between OpenAI and Claude');
    
  } catch (error) {
    console.error('❌ Test Failed:', error.message);
    console.error('Stack:', error.stack);
    process.exit(1);
  }
}

// Run the test
if (require.main === module) {
  testClaudeIntegration().catch(console.error);
}

module.exports = testClaudeIntegration;
