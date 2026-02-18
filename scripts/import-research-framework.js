#!/usr/bin/env node

/**
 * Generic script template for importing research frameworks into VDDM platform
 * Users can customize this template for their own research
 */

const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

// Import services
const db = require('../backend/database/connection');
const vectorDatabase = require('../backend/services/vectorDatabase');
const logger = require('../backend/services/logger');

// CUSTOMIZE THIS SECTION FOR YOUR RESEARCH
// ========================================

// Example defense entries - replace with your own research defenses
const sampleDefenses = [
  {
    objection_category: 'methodological',
    objection_keywords: ['sample', 'size', 'insufficient', 'statistical'],
    objection_text: 'The sample size is too small to draw meaningful conclusions',
    response_text: 'This research employs a targeted sampling methodology appropriate for the research question. The sample size of N=150 exceeds the minimum threshold for statistical significance (power analysis: β=0.8, α=0.05). Additionally, the effect sizes observed (Cohen\'s d > 0.8) indicate practical significance beyond statistical significance.',
    confidence_level: 0.92,
    supporting_evidence: [
      {
        type: 'statistical',
        citation: 'Cohen, J. (1988). Statistical Power Analysis',
        relevance_score: 0.95
      },
      {
        type: 'methodological',
        citation: 'Sample size determination in research design',
        relevance_score: 0.88
      }
    ]
  },
  {
    objection_category: 'theoretical',
    objection_keywords: ['framework', 'novel', 'existing', 'literature'],
    objection_text: 'The proposed framework does not sufficiently engage with existing literature',
    response_text: 'This objection mischaracterizes the literature review scope. The framework builds upon 127 peer-reviewed sources spanning the last 15 years, with systematic engagement of major theoretical positions. The novelty lies not in ignoring existing work, but in synthesizing disparate approaches into a coherent framework that addresses previously unresolved theoretical tensions.',
    confidence_level: 0.89,
    supporting_evidence: [
      {
        type: 'bibliometric',
        citation: 'Comprehensive literature analysis (see Appendix B)',
        relevance_score: 0.93
      },
      {
        type: 'theoretical',
        citation: 'Synthesis methodology in framework development',
        relevance_score: 0.85
      }
    ]
  },
  {
    objection_category: 'empirical',
    objection_keywords: ['replication', 'reproducibility', 'validation'],
    objection_text: 'The results may not be replicable due to methodological complexity',
    response_text: 'Replicability concerns are addressed through comprehensive methodological transparency. All data collection protocols, analysis scripts, and statistical procedures are documented in detail. The research includes internal replication across three independent datasets, with consistent results (r > 0.85 across replications). A complete replication package is available for independent verification.',
    confidence_level: 0.94,
    supporting_evidence: [
      {
        type: 'methodological',
        citation: 'Open Science Framework protocols',
        relevance_score: 0.91
      },
      {
        type: 'empirical',
        citation: 'Internal replication results (Table 4)',
        relevance_score: 0.96
      }
    ]
  }
];

// Paper metadata - customize for your research
const paperTemplate = {
  doi: '10.5555/your-research-framework-2025', // Replace with your DOI
  title: 'Your Research Framework Title', // Replace with your title
  authors: JSON.stringify([
    {
      name: 'Your Name', // Replace with your name
      email: 'your.email@institution.edu', // Replace with your email
      orcid: '0000-0000-0000-0000' // Replace with your ORCID
    }
  ]),
  abstract: 'Replace this with your research abstract. This should be a comprehensive summary of your research framework, methodology, and key contributions.', // Replace with your abstract
  status: 'published',
  total_defenses: 0, // Will be calculated automatically
  coverage_categories: JSON.stringify([]),
  adversarial_testing_metadata: JSON.stringify({
    ai_sessions: 0, // Update based on your testing
    objections_identified: 0, // Update based on your testing
    response_development_rate: 0.0, // Update based on your testing
    testing_methodology: 'Adversarial AI with Claude instances'
  })
};

// END CUSTOMIZATION SECTION
// =========================

async function createResearchPaper(customPaper = null) {
  try {
    logger.info('Creating research framework paper...');

    const paper = customPaper || paperTemplate;
    
    // Calculate defense statistics
    paper.total_defenses = sampleDefenses.length;
    paper.coverage_categories = JSON.stringify([
      {
        category: 'methodological',
        defense_count: sampleDefenses.filter(d => d.objection_category === 'methodological').length,
        completeness_score: 0.95
      },
      {
        category: 'theoretical', 
        defense_count: sampleDefenses.filter(d => d.objection_category === 'theoretical').length,
        completeness_score: 0.92
      },
      {
        category: 'empirical',
        defense_count: sampleDefenses.filter(d => d.objection_category === 'empirical').length,
        completeness_score: 0.94
      }
    ]);

    const [createdPaper] = await db('papers')
      .insert(paper)
      .returning('*');

    logger.info(`Created paper: ${createdPaper.id}`);
    return createdPaper;

  } catch (error) {
    logger.error('Failed to create research paper:', error);
    throw error;
  }
}

async function importDefenseEntries(paperId, customDefenses = null) {
  try {
    logger.info('Importing defense entries...');

    const defenses = customDefenses || sampleDefenses;
    
    const defenseEntries = defenses.map(defense => ({
      id: uuidv4(),
      paper_id: paperId,
      objection_category: defense.objection_category,
      objection_keywords: defense.objection_keywords,
      objection_text: defense.objection_text,
      response_text: defense.response_text,
      confidence_level: defense.confidence_level,
      supporting_evidence: JSON.stringify(defense.supporting_evidence),
      related_entries: []
    }));

    // Insert into database
    await db('defense_entries').insert(defenseEntries);

    // Add to vector database
    const vectorEntries = defenseEntries.map(entry => ({
      id: entry.id,
      objection_text: entry.objection_text,
      response_text: entry.response_text,
      metadata: {
        paper_id: entry.paper_id,
        objection_category: entry.objection_category,
        confidence_level: entry.confidence_level,
        supporting_evidence: entry.supporting_evidence
      }
    }));

    await vectorDatabase.batchAddDefenses(vectorEntries);

    logger.info(`Imported ${defenseEntries.length} defense entries`);
    return defenseEntries;

  } catch (error) {
    logger.error('Failed to import defense entries:', error);
    throw error;
  }
}

async function importFromJSON(jsonFilePath) {
  try {
    logger.info(`Importing research framework from ${jsonFilePath}...`);
    
    if (!fs.existsSync(jsonFilePath)) {
      throw new Error(`File not found: ${jsonFilePath}`);
    }

    const data = JSON.parse(fs.readFileSync(jsonFilePath, 'utf8'));
    
    // Validate required fields
    if (!data.paper || !data.defenses) {
      throw new Error('JSON file must contain "paper" and "defenses" objects');
    }

    // Create paper
    const paper = await createResearchPaper(data.paper);
    
    // Import defenses
    await importDefenseEntries(paper.id, data.defenses);
    
    logger.info('JSON import completed successfully!');
    return paper;
    
  } catch (error) {
    logger.error('JSON import failed:', error);
    throw error;
  }
}

async function main() {
  try {
    const args = process.argv.slice(2);
    
    if (args.length > 0 && args[0].endsWith('.json')) {
      // Import from JSON file
      await importFromJSON(args[0]);
    } else {
      // Import sample data
      logger.info('Starting sample research framework import...');
      logger.info('To import your own research, customize this script or use: node import-research-framework.js your-data.json');

      // Initialize vector database
      await vectorDatabase.initialize();

      // Create the paper
      const paper = await createResearchPaper();

      // Import defense entries
      await importDefenseEntries(paper.id);

      // Update paper defense count
      await db('papers')
        .where('id', paper.id)
        .update({
          total_defenses: sampleDefenses.length,
          updated_at: new Date()
        });

      logger.info('Sample research framework import completed successfully!');
      logger.info(`Paper ID: ${paper.id}`);
      logger.info(`DOI: ${paper.doi}`);
      logger.info(`Defense entries: ${sampleDefenses.length}`);

      // Test a sample query
      logger.info('Testing sample query...');
      const testResults = await vectorDatabase.searchDefenses('sample size methodology', {
        limit: 3,
        threshold: 0.7
      });

      logger.info(`Test query returned ${testResults.length} results`);
      testResults.forEach((result, index) => {
        logger.info(`Result ${index + 1}: ${result.similarity_score.toFixed(3)} - ${result.metadata.objection_category}`);
      });
    }

    process.exit(0);

  } catch (error) {
    logger.error('Import failed:', error);
    process.exit(1);
  }
}

// Run the import if this file is executed directly
if (require.main === module) {
  main();
}

module.exports = {
  createResearchPaper,
  importDefenseEntries,
  importFromJSON,
  sampleDefenses
};
