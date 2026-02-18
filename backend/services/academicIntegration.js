const fs = require('fs').promises;
const path = require('path');
const logger = require('./logger');
const db = require('../database/connection');

class AcademicIntegration {
  constructor() {
    this.templates = {
      latex: {
        article: 'ieee_article_template.tex',
        conference: 'ieee_conference_template.tex',
        journal: 'elsevier_journal_template.tex',
        arxiv: 'arxiv_preprint_template.tex'
      },
      citation: {
        apa: 'apa_style.csl',
        ieee: 'ieee_style.csl',
        nature: 'nature_style.csl',
        chicago: 'chicago_style.csl'
      }
    };

    this.journalFormats = {
      'nature': {
        wordLimit: 3000,
        referenceLimit: 30,
        figureLimit: 4,
        template: 'nature_template.tex'
      },
      'science': {
        wordLimit: 2500,
        referenceLimit: 25,
        figureLimit: 4,
        template: 'science_template.tex'
      },
      'ieee': {
        wordLimit: 8000,
        referenceLimit: 50,
        figureLimit: 10,
        template: 'ieee_template.tex'
      },
      'acm': {
        wordLimit: 6000,
        referenceLimit: 40,
        figureLimit: 8,
        template: 'acm_template.tex'
      }
    };
  }

  /**
   * Export paper with defense matrix to LaTeX format
   */
  async exportToLaTeX(paperId, options = {}) {
    try {
      const {
        template = 'article',
        citationStyle = 'ieee',
        includeDefenseMatrix = true,
        journalFormat = null,
        customTemplate = null
      } = options;

      logger.info(`Exporting paper ${paperId} to LaTeX`);

      // Fetch paper and defense matrix
      const paper = await db('papers').where({ id: paperId }).first();
      if (!paper) {
        throw new Error(`Paper ${paperId} not found`);
      }

      let defenseMatrix = [];
      if (includeDefenseMatrix) {
        defenseMatrix = await db('defense_entries')
          .where({ paper_id: paperId })
          .orderBy('position', 'asc')
          .orderBy('created_at', 'asc');
      }

      // Load appropriate template
      const templateContent = customTemplate 
        ? customTemplate 
        : await this.loadLaTeXTemplate(template, journalFormat);

      // Generate LaTeX content
      const latexContent = await this.generateLaTeXContent(paper, defenseMatrix, templateContent, options);

      // Generate bibliography
      const bibliography = await this.generateBibliography(paper, citationStyle);

      return {
        mainFile: latexContent,
        bibliography: bibliography,
        metadata: {
          paperId,
          template,
          citationStyle,
          includeDefenseMatrix,
          wordCount: this.countWords(latexContent),
          generatedAt: new Date().toISOString()
        }
      };

    } catch (error) {
      logger.error(`LaTeX export failed for paper ${paperId}: ${error.message}`);
      throw error;
    }
  }

  /**
   * Generate complete LaTeX document content
   */
  async generateLaTeXContent(paper, defenseMatrix, template, options) {
    // Escape LaTeX special characters
    const escapeLatex = (text) => {
      if (!text) return '';
      return text
        .replace(/\\/g, '\\textbackslash{}')
        .replace(/[{}]/g, '\\$&')
        .replace(/[$&%#^_~]/g, '\\$&')
        .replace(/"/g, "''")
        .replace(/'/g, "'");
    };

    // Format authors
    const formatAuthors = (authors) => {
      if (!authors) return '';
      return authors.split(',').map(author => author.trim()).join(' \\and ');
    };

    // Convert defense matrix to LaTeX sections
    const formatDefenseMatrix = (defenseMatrix) => {
      if (!defenseMatrix || defenseMatrix.length === 0) return '';

      const sections = {
        'methodological': [],
        'theoretical': [],
        'empirical': [],
        'logical': [],
        'ethical': []
      };

      defenseMatrix.forEach(entry => {
        const category = entry.category || 'theoretical';
        if (sections[category]) {
          sections[category].push(entry);
        }
      });

      let latexDefense = '\n\\section{Defense Matrix}\n\n';
      latexDefense += '\\textit{This section presents systematic responses to potential critiques, strengthening the research through preemptive defense.}\n\n';

      Object.entries(sections).forEach(([category, entries]) => {
        if (entries.length > 0) {
          latexDefense += `\\subsection{${category.charAt(0).toUpperCase() + category.slice(1)} Defenses}\n\n`;
          
          entries.forEach((entry, index) => {
            latexDefense += `\\subsubsection{Defense ${index + 1}: ${escapeLatex(entry.title || 'Untitled')}}\n\n`;
            latexDefense += `${escapeLatex(entry.content)}\n\n`;
            
            if (entry.evidence) {
              latexDefense += `\\textbf{Supporting Evidence:} ${escapeLatex(entry.evidence)}\n\n`;
            }
          });
        }
      });

      return latexDefense;
    };

    // Replace template placeholders
    let content = template
      .replace(/{{TITLE}}/g, escapeLatex(paper.title))
      .replace(/{{AUTHORS}}/g, formatAuthors(paper.authors))
      .replace(/{{ABSTRACT}}/g, escapeLatex(paper.abstract))
      .replace(/{{KEYWORDS}}/g, escapeLatex(paper.keywords || ''))
      .replace(/{{CONTENT}}/g, escapeLatex(paper.content))
      .replace(/{{METHODOLOGY}}/g, escapeLatex(paper.methodology || ''))
      .replace(/{{RESULTS}}/g, escapeLatex(paper.results || ''))
      .replace(/{{DISCUSSION}}/g, escapeLatex(paper.discussion || ''))
      .replace(/{{CONCLUSION}}/g, escapeLatex(paper.conclusion || ''))
      .replace(/{{DEFENSE_MATRIX}}/g, options.includeDefenseMatrix ? formatDefenseMatrix(defenseMatrix) : '')
      .replace(/{{DATE}}/g, new Date().toLocaleDateString())
      .replace(/{{YEAR}}/g, new Date().getFullYear().toString());

    return content;
  }

  /**
   * Load LaTeX template from file or generate default
   */
  async loadLaTeXTemplate(templateType, journalFormat) {
    // Default IEEE article template
    const defaultTemplate = `\\documentclass[conference]{IEEEtran}
\\usepackage{cite}
\\usepackage{amsmath,amssymb,amsfonts}
\\usepackage{algorithmic}
\\usepackage{graphicx}
\\usepackage{textcomp}
\\usepackage{xcolor}
\\usepackage{url}
\\usepackage{hyperref}

\\begin{document}

\\title{{{TITLE}}}

\\author{
\\IEEEauthorblockN{{{AUTHORS}}}
}

\\maketitle

\\begin{abstract}
{{ABSTRACT}}
\\end{abstract}

\\begin{IEEEkeywords}
{{KEYWORDS}}
\\end{IEEEkeywords}

\\section{Introduction}
{{CONTENT}}

\\section{Methodology}
{{METHODOLOGY}}

\\section{Results}
{{RESULTS}}

\\section{Discussion}
{{DISCUSSION}}

{{DEFENSE_MATRIX}}

\\section{Conclusion}
{{CONCLUSION}}

\\section*{Acknowledgments}
This research was conducted using the Vector Database Defense Matrix (VDDM) platform for enhanced academic rigor.

\\bibliographystyle{IEEEtran}
\\bibliography{references}

\\end{document}`;

    // Journal-specific templates
    if (journalFormat) {
      switch (journalFormat.toLowerCase()) {
        case 'nature':
          return this.getNatureTemplate();
        case 'science':
          return this.getScienceTemplate();
        case 'arxiv':
          return this.getArxivTemplate();
        default:
          return defaultTemplate;
      }
    }

    return defaultTemplate;
  }

  /**
   * Generate bibliography in various formats
   */
  async generateBibliography(paper, citationStyle = 'ieee') {
    const references = paper.references || '';
    
    // Extract citations from content
    const citationPattern = /@(\w+)\{([^}]+)\}/g;
    const citations = [];
    let match;

    while ((match = citationPattern.exec(references)) !== null) {
      citations.push({
        type: match[1],
        key: match[2],
        content: match[0]
      });
    }

    // Generate BibTeX format
    let bibliography = '% Generated bibliography\n';
    bibliography += '% Citation style: ' + citationStyle + '\n\n';

    if (citations.length === 0) {
      // Generate sample entries if no citations found
      bibliography += `@article{sample2024,
  title={Sample Reference},
  author={Author, Sample},
  journal={Journal Name},
  year={2024},
  publisher={Publisher}
}

@inproceedings{conference2024,
  title={Conference Paper Title},
  author={Author, Conference},
  booktitle={Proceedings of Conference},
  year={2024},
  organization={IEEE}
}`;
    } else {
      citations.forEach(citation => {
        bibliography += citation.content + '\n\n';
      });
    }

    return bibliography;
  }

  /**
   * Export to various journal submission formats
   */
  async exportForJournal(paperId, journalName, options = {}) {
    const journalConfig = this.journalFormats[journalName.toLowerCase()];
    if (!journalConfig) {
      throw new Error(`Unsupported journal: ${journalName}`);
    }

    const exportOptions = {
      ...options,
      template: journalConfig.template,
      journalFormat: journalName,
      wordLimit: journalConfig.wordLimit,
      referenceLimit: journalConfig.referenceLimit
    };

    const latexExport = await this.exportToLaTeX(paperId, exportOptions);
    
    // Check compliance with journal requirements
    const compliance = await this.checkJournalCompliance(latexExport, journalConfig);

    return {
      ...latexExport,
      journalCompliance: compliance,
      journalRequirements: journalConfig
    };
  }

  /**
   * Check compliance with journal requirements
   */
  async checkJournalCompliance(exportData, journalConfig) {
    const wordCount = this.countWords(exportData.mainFile);
    const referenceCount = this.countReferences(exportData.bibliography);

    return {
      wordCount: {
        current: wordCount,
        limit: journalConfig.wordLimit,
        compliant: wordCount <= journalConfig.wordLimit,
        percentage: Math.round((wordCount / journalConfig.wordLimit) * 100)
      },
      references: {
        current: referenceCount,
        limit: journalConfig.referenceLimit,
        compliant: referenceCount <= journalConfig.referenceLimit,
        percentage: Math.round((referenceCount / journalConfig.referenceLimit) * 100)
      },
      overallCompliant: wordCount <= journalConfig.wordLimit && referenceCount <= journalConfig.referenceLimit
    };
  }

  /**
   * Generate submission package with all required files
   */
  async generateSubmissionPackage(paperId, journalName, options = {}) {
    const exportData = await this.exportForJournal(paperId, journalName, options);
    
    const submissionPackage = {
      mainDocument: exportData.mainFile,
      bibliography: exportData.bibliography,
      coverLetter: await this.generateCoverLetter(paperId, journalName),
      responseToReviewers: await this.generateResponseToReviewers(paperId),
      supplementaryMaterials: await this.generateSupplementaryMaterials(paperId),
      metadata: {
        ...exportData.metadata,
        journalName,
        submissionDate: new Date().toISOString(),
        compliance: exportData.journalCompliance
      }
    };

    return submissionPackage;
  }

  /**
   * Generate cover letter for journal submission
   */
  async generateCoverLetter(paperId, journalName) {
    const paper = await db('papers').where({ id: paperId }).first();
    
    const coverLetter = `Dear Editor,

We are pleased to submit our manuscript titled "${paper.title}" for consideration for publication in ${journalName}.

This research presents novel contributions to the field through:
- Rigorous methodology validated through the Vector Database Defense Matrix (VDDM) platform
- Comprehensive defense against potential critiques
- Systematic validation of research integrity and statistical claims

The manuscript has undergone extensive peer review through the VDDM collaborative platform, ensuring high academic standards and methodological rigor.

We believe this work will be of significant interest to the ${journalName} readership and contributes meaningfully to the current literature.

We confirm that this manuscript has not been published elsewhere and is not under consideration by any other journal.

Thank you for your consideration.

Sincerely,
${paper.authors || 'The Authors'}

Corresponding Author: [Please add contact information]
Email: [Please add email]
Institution: [Please add institution]`;

    return coverLetter;
  }

  /**
   * Generate response to reviewers template
   */
  async generateResponseToReviewers(paperId) {
    const defenseMatrix = await db('defense_entries')
      .where({ paper_id: paperId })
      .orderBy('category', 'asc');

    let response = `Response to Reviewers

Dear Reviewers and Editor,

We thank the reviewers for their thoughtful comments and suggestions. Below we provide detailed responses to each concern raised.

Our responses are informed by the comprehensive defense matrix developed during the research process, which systematically addresses potential critiques.

`;

    // Group defenses by category for organized responses
    const categories = {};
    defenseMatrix.forEach(entry => {
      const category = entry.category || 'general';
      if (!categories[category]) categories[category] = [];
      categories[category].push(entry);
    });

    Object.entries(categories).forEach(([category, entries]) => {
      response += `## ${category.charAt(0).toUpperCase() + category.slice(1)} Concerns\n\n`;
      
      entries.forEach((entry, index) => {
        response += `### Response ${index + 1}: ${entry.title || 'Untitled'}\n\n`;
        response += `${entry.content}\n\n`;
        if (entry.evidence) {
          response += `**Supporting Evidence:** ${entry.evidence}\n\n`;
        }
      });
    });

    response += `
We believe these responses adequately address the reviewers' concerns and strengthen the manuscript. We are happy to provide additional clarification if needed.

Thank you for your consideration.

Sincerely,
The Authors`;

    return response;
  }

  /**
   * Generate supplementary materials
   */
  async generateSupplementaryMaterials(paperId) {
    const paper = await db('papers').where({ id: paperId }).first();
    const validationResults = await db('validation_results')
      .where({ paper_id: paperId })
      .orderBy('created_at', 'desc')
      .first();

    let supplementary = `Supplementary Materials

## Research Validation Report

This manuscript has been validated using the Vector Database Defense Matrix (VDDM) platform, ensuring high standards of academic rigor.

`;

    if (validationResults) {
      const validation = JSON.parse(validationResults.validation_data);
      supplementary += `### Validation Summary
- Overall Validation Score: ${validation.overallScore}/100
- Critical Issues: ${validation.criticalIssues.length}
- Warnings: ${validation.warnings.length}
- Validation Date: ${validationResults.created_at}

### Category Scores
`;
      Object.entries(validation.validationCategories).forEach(([category, data]) => {
        supplementary += `- ${category}: ${data.score}/100\n`;
      });
    }

    supplementary += `
## Defense Matrix Summary

The research includes a comprehensive defense matrix addressing potential critiques across multiple dimensions:
- Methodological defenses
- Theoretical justifications  
- Empirical evidence
- Logical consistency
- Ethical considerations

## Data Availability

[Please add information about data availability, code repositories, and reproducibility materials]

## Conflict of Interest Statement

[Please add conflict of interest declaration]

## Funding Information

[Please add funding sources and grant numbers]
`;

    return supplementary;
  }

  /**
   * Utility functions
   */
  countWords(text) {
    if (!text) return 0;
    return text.split(/\s+/).filter(word => word.length > 0).length;
  }

  countReferences(bibliography) {
    if (!bibliography) return 0;
    return (bibliography.match(/@\w+\{/g) || []).length;
  }

  /**
   * Journal-specific templates
   */
  getNatureTemplate() {
    return `\\documentclass{nature}
\\usepackage{cite}
\\usepackage{amsmath,amssymb,amsfonts}
\\usepackage{graphicx}
\\usepackage{url}

\\title{{{TITLE}}}

\\author{{{AUTHORS}}}

\\begin{document}

\\maketitle

\\begin{abstract}
{{ABSTRACT}}
\\end{abstract}

{{CONTENT}}

{{DEFENSE_MATRIX}}

\\section*{Methods}
{{METHODOLOGY}}

\\section*{Data Availability}
Data supporting this study are available from the corresponding author upon reasonable request.

\\section*{Acknowledgments}
This research utilized the Vector Database Defense Matrix (VDDM) platform for enhanced academic rigor.

\\bibliography{references}

\\end{document}`;
  }

  getScienceTemplate() {
    return `\\documentclass[twocolumn]{article}
\\usepackage[margin=1in]{geometry}
\\usepackage{cite}
\\usepackage{amsmath,amssymb}
\\usepackage{graphicx}

\\title{{{TITLE}}}
\\author{{{AUTHORS}}}
\\date{{{DATE}}}

\\begin{document}

\\maketitle

\\begin{abstract}
{{ABSTRACT}}
\\end{abstract}

{{CONTENT}}

{{DEFENSE_MATRIX}}

\\section*{Materials and Methods}
{{METHODOLOGY}}

\\section*{Acknowledgments}
Research conducted using VDDM platform for systematic academic validation.

\\bibliographystyle{Science}
\\bibliography{references}

\\end{document}`;
  }

  getArxivTemplate() {
    return `\\documentclass{article}
\\usepackage[utf8]{inputenc}
\\usepackage{amsmath,amssymb,amsfonts}
\\usepackage{graphicx}
\\usepackage{hyperref}
\\usepackage{url}

\\title{{{TITLE}}}
\\author{{{AUTHORS}}}
\\date{{{DATE}}}

\\begin{document}

\\maketitle

\\begin{abstract}
{{ABSTRACT}}
\\end{abstract}

\\section{Introduction}
{{CONTENT}}

\\section{Methodology}
{{METHODOLOGY}}

{{DEFENSE_MATRIX}}

\\section{Conclusion}
{{CONCLUSION}}

\\section*{Acknowledgments}
This preprint was prepared using the Vector Database Defense Matrix (VDDM) platform, ensuring comprehensive validation and defense against potential critiques.

\\bibliographystyle{plain}
\\bibliography{references}

\\end{document}`;
  }
}

module.exports = AcademicIntegration;
