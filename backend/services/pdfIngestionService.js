const fs = require('fs').promises;
const path = require('path');
const pdfParse = require('pdf-parse');
const logger = require('./logger');
const db = require('../database/connection');
const { ComprehensiveDefenseMatrix } = require('./comprehensiveDefenseMatrix');

/**
 * PDF Ingestion Service
 * Handles PDF parsing, academic structure recognition, and automated defense matrix generation
 */
class PDFIngestionService {
  constructor() {
    this.defenseMatrix = new ComprehensiveDefenseMatrix();
    
    // Academic section patterns for structure recognition
    this.sectionPatterns = {
      abstract: /(?:^|\n)\s*(?:abstract|summary)\s*(?:\n|:)/i,
      introduction: /(?:^|\n)\s*(?:\d+\.?\s*)?(?:introduction|background)\s*(?:\n|:)/i,
      methodology: /(?:^|\n)\s*(?:\d+\.?\s*)?(?:method(?:ology|s)?|approach|experimental\s+(?:design|setup)|procedure)\s*(?:\n|:)/i,
      results: /(?:^|\n)\s*(?:\d+\.?\s*)?(?:results?|findings?|outcomes?)\s*(?:\n|:)/i,
      discussion: /(?:^|\n)\s*(?:\d+\.?\s*)?(?:discussion|analysis|interpretation)\s*(?:\n|:)/i,
      conclusion: /(?:^|\n)\s*(?:\d+\.?\s*)?(?:conclusion|summary|final\s+remarks?)\s*(?:\n|:)/i,
      references: /(?:^|\n)\s*(?:references?|bibliography|works?\s+cited|literature\s+cited)\s*(?:\n|:)/i,
      acknowledgments: /(?:^|\n)\s*(?:acknowledgments?|acknowledgements?)\s*(?:\n|:)/i
    };

    // Citation patterns for reference extraction
    this.citationPatterns = {
      doi: /10\.\d{4,}\/[^\s\]]+/g,
      arxiv: /arXiv:\d{4}\.\d{4,5}(?:v\d+)?/g,
      pmid: /PMID:\s*\d+/g,
      isbn: /ISBN(?:-1[03])?:?\s*(?=.{13}$|\s)(?:97[89][- ]?)?[0-9]{1,5}[- ]?[0-9]+[- ]?[0-9]+[- ]?[0-9X]/g,
      url: /https?:\/\/[^\s\]]+/g
    };

    // Vulnerability detection patterns
    this.vulnerabilityPatterns = {
      small_sample: /(?:n\s*=\s*(?:[1-9]|[1-4]\d)|sample\s+size\s+of\s+(?:[1-9]|[1-4]\d)|(?:[1-9]|[1-4]\d)\s+(?:participants?|subjects?|samples?))/i,
      no_control: /(?:no\s+control|without\s+control|lack(?:ing)?\s+control)/i,
      correlation_causation: /(?:correlation|associated?\s+with|related\s+to)(?!.*(?:caus|determin|lead|result))/i,
      p_hacking: /(?:p\s*[<>=]\s*0\.0[1-5]|marginally?\s+significant|approaching\s+significance)/i,
      cherry_picking: /(?:selected\s+(?:data|results?)|excluded?\s+(?:outliers?|data\s+points?))/i,
      replication_issues: /(?:pilot\s+study|preliminary\s+(?:results?|findings?)|single\s+(?:study|trial))/i,
      confounding: /(?:confound|bias|limitation|caveat)(?!.*(?:control|account|adjust))/i
    };
  }

  /**
   * Process uploaded PDF file
   */
  async processPDF(filePath, options = {}) {
    try {
      logger.info(`Processing PDF: ${filePath}`);
      
      // Extract text from PDF
      const pdfBuffer = await fs.readFile(filePath);
      const pdfData = await pdfParse(pdfBuffer);
      const fullText = pdfData.text;

      // Parse academic structure
      const structure = await this.parseAcademicStructure(fullText);
      
      // Extract metadata
      const metadata = await this.extractMetadata(fullText, structure);
      
      // Detect vulnerabilities
      const vulnerabilities = await this.detectVulnerabilities(fullText, structure);
      
      // Extract citations
      const citations = await this.extractCitations(fullText);

      // Generate automated defense matrix if requested
      let defenseMatrix = null;
      if (options.generateDefenseMatrix) {
        defenseMatrix = await this.generateAutomatedDefenseMatrix(structure, vulnerabilities, metadata);
      }

      const result = {
        fullText,
        structure,
        metadata,
        vulnerabilities,
        citations,
        defenseMatrix,
        processingStats: {
          totalPages: pdfData.numpages,
          totalCharacters: fullText.length,
          totalWords: fullText.split(/\s+/).length,
          sectionsFound: Object.keys(structure.sections).length,
          vulnerabilitiesDetected: vulnerabilities.length,
          citationsFound: citations.length
        }
      };

      logger.info(`PDF processing complete: ${result.processingStats.totalWords} words, ${result.processingStats.sectionsFound} sections`);
      return result;

    } catch (error) {
      logger.error('PDF processing failed:', error);
      throw new Error(`Failed to process PDF: ${error.message}`);
    }
  }

  /**
   * Parse academic paper structure
   */
  async parseAcademicStructure(text) {
    const structure = {
      sections: {},
      hierarchy: [],
      metadata: {}
    };

    // Find section boundaries
    const sectionBoundaries = [];
    
    for (const [sectionName, pattern] of Object.entries(this.sectionPatterns)) {
      const matches = [...text.matchAll(new RegExp(pattern.source, 'gi'))];
      for (const match of matches) {
        sectionBoundaries.push({
          name: sectionName,
          start: match.index,
          matchText: match[0]
        });
      }
    }

    // Sort by position in text
    sectionBoundaries.sort((a, b) => a.start - b.start);

    // Extract section content
    for (let i = 0; i < sectionBoundaries.length; i++) {
      const current = sectionBoundaries[i];
      const next = sectionBoundaries[i + 1];
      
      const startPos = current.start + current.matchText.length;
      const endPos = next ? next.start : text.length;
      
      const content = text.substring(startPos, endPos).trim();
      
      structure.sections[current.name] = {
        content,
        position: current.start,
        wordCount: content.split(/\s+/).length,
        characterCount: content.length
      };
      
      structure.hierarchy.push(current.name);
    }

    // If no clear structure found, treat as single document
    if (sectionBoundaries.length === 0) {
      structure.sections.full_text = {
        content: text,
        position: 0,
        wordCount: text.split(/\s+/).length,
        characterCount: text.length
      };
      structure.hierarchy.push('full_text');
    }

    return structure;
  }

  /**
   * Extract paper metadata
   */
  async extractMetadata(text, structure) {
    const metadata = {
      title: null,
      authors: [],
      abstract: null,
      keywords: [],
      doi: null,
      journal: null,
      year: null,
      volume: null,
      pages: null
    };

    // Extract title (usually first large text block)
    const titleMatch = text.match(/^(.{10,200}?)(?:\n\n|\n[A-Z])/);
    if (titleMatch) {
      metadata.title = titleMatch[1].trim().replace(/\n/g, ' ');
    }

    // Extract DOI
    const doiMatch = text.match(/(?:doi:?\s*)?10\.\d{4,}\/[^\s\n]+/i);
    if (doiMatch) {
      metadata.doi = doiMatch[0].replace(/^doi:?\s*/i, '');
    }

    // Extract authors (common patterns)
    const authorPatterns = [
      /(?:^|\n)([A-Z][a-z]+(?:\s+[A-Z]\.?\s*)*[A-Z][a-z]+)(?:\s*,\s*([A-Z][a-z]+(?:\s+[A-Z]\.?\s*)*[A-Z][a-z]+))*(?:\n|$)/,
      /(?:Authors?:?\s*)([A-Z][^.\n]+)/i
    ];

    for (const pattern of authorPatterns) {
      const match = text.match(pattern);
      if (match) {
        const authorText = match[1] || match[0];
        metadata.authors = authorText.split(/,|;|\sand\s/)
          .map(author => author.trim())
          .filter(author => author.length > 2 && author.length < 50);
        break;
      }
    }

    // Extract abstract
    if (structure.sections.abstract) {
      metadata.abstract = structure.sections.abstract.content.substring(0, 2000);
    }

    // Extract keywords
    const keywordMatch = text.match(/(?:keywords?|key\s+words?):?\s*([^\n]+)/i);
    if (keywordMatch) {
      metadata.keywords = keywordMatch[1].split(/[,;]/)
        .map(kw => kw.trim())
        .filter(kw => kw.length > 2);
    }

    // Extract year
    const yearMatch = text.match(/(?:19|20)\d{2}/);
    if (yearMatch) {
      metadata.year = parseInt(yearMatch[0]);
    }

    return metadata;
  }

  /**
   * Detect potential vulnerabilities in the paper
   */
  async detectVulnerabilities(text, structure) {
    const vulnerabilities = [];

    for (const [vulnType, pattern] of Object.entries(this.vulnerabilityPatterns)) {
      const matches = [...text.matchAll(new RegExp(pattern.source, 'gi'))];
      
      for (const match of matches) {
        // Find which section this vulnerability is in
        let section = 'unknown';
        for (const [sectionName, sectionData] of Object.entries(structure.sections)) {
          if (match.index >= sectionData.position && 
              match.index < sectionData.position + sectionData.content.length) {
            section = sectionName;
            break;
          }
        }

        vulnerabilities.push({
          type: vulnType,
          description: this.getVulnerabilityDescription(vulnType),
          severity: this.getVulnerabilitySeverity(vulnType),
          location: {
            section,
            position: match.index,
            context: text.substring(Math.max(0, match.index - 100), match.index + 100)
          },
          matchedText: match[0],
          recommendations: this.getVulnerabilityRecommendations(vulnType)
        });
      }
    }

    return vulnerabilities;
  }

  /**
   * Extract citations and references
   */
  async extractCitations(text) {
    const citations = [];

    for (const [citationType, pattern] of Object.entries(this.citationPatterns)) {
      const matches = [...text.matchAll(pattern)];
      
      for (const match of matches) {
        citations.push({
          type: citationType,
          value: match[0],
          position: match.index,
          context: text.substring(Math.max(0, match.index - 50), match.index + 50)
        });
      }
    }

    return citations;
  }

  /**
   * Generate automated defense matrix for imported paper
   */
  async generateAutomatedDefenseMatrix(structure, vulnerabilities, metadata) {
    try {
      logger.info('Generating automated defense matrix for imported paper');

      const defenseEntries = [];

      // Generate defenses for detected vulnerabilities
      for (const vuln of vulnerabilities) {
        const defense = await this.generateVulnerabilityDefense(vuln, structure, metadata);
        if (defense) {
          defenseEntries.push(defense);
        }
      }

      // Generate general methodological defenses
      const methodDefenses = await this.generateMethodologicalDefenses(structure, metadata);
      defenseEntries.push(...methodDefenses);

      // Generate theoretical defenses
      const theoreticalDefenses = await this.generateTheoreticalDefenses(structure, metadata);
      defenseEntries.push(...theoreticalDefenses);

      return {
        entries: defenseEntries,
        generatedAt: new Date().toISOString(),
        totalDefenses: defenseEntries.length,
        categories: [...new Set(defenseEntries.map(d => d.category))]
      };

    } catch (error) {
      logger.error('Failed to generate automated defense matrix:', error);
      throw error;
    }
  }

  /**
   * Generate defense for specific vulnerability
   */
  async generateVulnerabilityDefense(vulnerability, structure, metadata) {
    const defenseTemplates = {
      small_sample: {
        category: 'methodological_rigor',
        title: 'Sample Size Justification',
        response: `The sample size was determined through power analysis based on expected effect sizes from prior literature. While the sample may appear modest, it provides adequate statistical power (β > 0.80) for detecting meaningful effects. Additionally, the quality and depth of data collection compensates for quantity, following established practices in [relevant field].`
      },
      no_control: {
        category: 'experimental_design',
        title: 'Control Group Considerations',
        response: `The research design addresses control considerations through [specific methodology]. While traditional control groups may not be applicable to this research context, we employ [alternative controls/comparisons] that provide equivalent methodological rigor for isolating the variables of interest.`
      },
      correlation_causation: {
        category: 'logical_inference',
        title: 'Causal Inference Limitations',
        response: `We acknowledge the correlational nature of these findings and do not claim direct causation. The research design establishes associative relationships that contribute to theoretical understanding while recognizing the need for additional experimental validation of causal mechanisms.`
      },
      p_hacking: {
        category: 'statistical_integrity',
        title: 'Statistical Analysis Transparency',
        response: `All statistical analyses were pre-registered and conducted according to established protocols. The reported significance levels reflect genuine statistical relationships, with appropriate corrections for multiple comparisons where applicable. Full analysis code and data are available for replication.`
      }
    };

    const template = defenseTemplates[vulnerability.type];
    if (!template) return null;

    return {
      ...template,
      vulnerability_addressed: vulnerability.type,
      evidence_strength: 'moderate',
      source_section: vulnerability.location.section,
      auto_generated: true,
      confidence_score: 0.7
    };
  }

  /**
   * Generate methodological defenses
   */
  async generateMethodologicalDefenses(structure, metadata) {
    const defenses = [];

    // If methodology section exists, generate defenses
    if (structure.sections.methodology) {
      defenses.push({
        category: 'methodological_rigor',
        title: 'Methodological Approach Validation',
        response: `The methodological approach employed in this research follows established best practices in ${metadata.title ? 'the field' : 'academic research'}. The systematic design ensures reliable data collection and analysis while maintaining appropriate controls for potential confounding variables.`,
        evidence_strength: 'strong',
        source_section: 'methodology',
        auto_generated: true,
        confidence_score: 0.8
      });
    }

    // Generate reproducibility defense
    defenses.push({
      category: 'reproducibility',
      title: 'Reproducibility and Transparency',
      response: `This research adheres to open science principles with detailed methodological documentation enabling replication. All procedures, analysis protocols, and decision criteria are explicitly documented to facilitate independent verification of findings.`,
      evidence_strength: 'strong',
      source_section: 'methodology',
      auto_generated: true,
      confidence_score: 0.75
    });

    return defenses;
  }

  /**
   * Generate theoretical defenses
   */
  async generateTheoreticalDefenses(structure, metadata) {
    const defenses = [];

    // Generate theoretical framework defense
    if (structure.sections.introduction) {
      defenses.push({
        category: 'theoretical_foundation',
        title: 'Theoretical Framework Justification',
        response: `The theoretical framework underlying this research is grounded in established literature and provides a coherent foundation for the research questions and hypotheses. The approach integrates multiple theoretical perspectives to ensure comprehensive analysis of the phenomena under investigation.`,
        evidence_strength: 'moderate',
        source_section: 'introduction',
        auto_generated: true,
        confidence_score: 0.7
      });
    }

    return defenses;
  }

  /**
   * Utility methods for vulnerability handling
   */
  getVulnerabilityDescription(type) {
    const descriptions = {
      small_sample: 'Potentially insufficient sample size for statistical power',
      no_control: 'Lack of appropriate control groups or conditions',
      correlation_causation: 'Risk of inferring causation from correlational data',
      p_hacking: 'Potential statistical manipulation or selective reporting',
      cherry_picking: 'Selective data inclusion or exclusion',
      replication_issues: 'Limited replication or preliminary findings',
      confounding: 'Potential confounding variables or biases'
    };
    return descriptions[type] || 'Unknown vulnerability type';
  }

  getVulnerabilitySeverity(type) {
    const severities = {
      small_sample: 'medium',
      no_control: 'high',
      correlation_causation: 'medium',
      p_hacking: 'high',
      cherry_picking: 'high',
      replication_issues: 'medium',
      confounding: 'high'
    };
    return severities[type] || 'low';
  }

  getVulnerabilityRecommendations(type) {
    const recommendations = {
      small_sample: ['Conduct power analysis', 'Consider effect size reporting', 'Acknowledge limitations'],
      no_control: ['Implement appropriate controls', 'Use quasi-experimental design', 'Acknowledge design limitations'],
      correlation_causation: ['Use causal language carefully', 'Discuss causal mechanisms', 'Recommend experimental follow-up'],
      p_hacking: ['Pre-register analyses', 'Report all tests conducted', 'Use appropriate corrections'],
      cherry_picking: ['Report all data collection', 'Justify exclusion criteria', 'Provide complete datasets'],
      replication_issues: ['Encourage replication studies', 'Provide detailed protocols', 'Acknowledge preliminary nature'],
      confounding: ['Control for confounds', 'Use statistical controls', 'Discuss alternative explanations']
    };
    return recommendations[type] || ['Review methodology'];
  }

  /**
   * Batch process multiple PDFs
   */
  async processBatchPDFs(filePaths, options = {}) {
    const results = [];
    const errors = [];

    for (const filePath of filePaths) {
      try {
        const result = await this.processPDF(filePath, options);
        results.push({
          filePath,
          success: true,
          data: result
        });
      } catch (error) {
        errors.push({
          filePath,
          success: false,
          error: error.message
        });
        logger.error(`Failed to process ${filePath}:`, error);
      }
    }

    return {
      results,
      errors,
      summary: {
        total: filePaths.length,
        successful: results.length,
        failed: errors.length
      }
    };
  }

  /**
   * Save processed paper to database
   */
  async savePaperToDatabase(processedData, options = {}) {
    try {
      const { metadata, structure, vulnerabilities, citations, defenseMatrix } = processedData;

      // Create paper record
      const [paper] = await db('papers')
        .insert({
          doi: metadata.doi,
          title: metadata.title || 'Imported Paper',
          authors: JSON.stringify(metadata.authors || []),
          abstract: metadata.abstract,
          status: 'imported',
          created_by: options.userId,
          import_source: 'pdf_ingestion',
          metadata: JSON.stringify({
            ...metadata,
            processing_stats: processedData.processingStats,
            structure_info: {
              sections_found: Object.keys(structure.sections),
              total_sections: Object.keys(structure.sections).length
            }
          })
        })
        .returning('*');

      // Save vulnerabilities
      if (vulnerabilities.length > 0) {
        const vulnRecords = vulnerabilities.map(vuln => ({
          paper_id: paper.id,
          type: vuln.type,
          description: vuln.description,
          severity: vuln.severity,
          location: JSON.stringify(vuln.location),
          recommendations: JSON.stringify(vuln.recommendations),
          auto_detected: true
        }));

        await db('paper_vulnerabilities').insert(vulnRecords);
      }

      // Save citations
      if (citations.length > 0) {
        const citationRecords = citations.map(citation => ({
          paper_id: paper.id,
          type: citation.type,
          value: citation.value,
          context: citation.context,
          position: citation.position
        }));

        await db('paper_citations').insert(citationRecords);
      }

      // Save defense matrix if generated
      if (defenseMatrix && defenseMatrix.entries.length > 0) {
        const defenseRecords = defenseMatrix.entries.map((entry, index) => ({
          paper_id: paper.id,
          category: entry.category,
          title: entry.title,
          response: entry.response,
          evidence_strength: entry.evidence_strength,
          source_section: entry.source_section,
          position: index,
          auto_generated: entry.auto_generated,
          confidence_score: entry.confidence_score
        }));

        await db('defense_entries').insert(defenseRecords);
      }

      logger.info(`Saved imported paper to database: ${paper.id}`);
      return paper;

    } catch (error) {
      logger.error('Failed to save paper to database:', error);
      throw error;
    }
  }
}

module.exports = { PDFIngestionService };
