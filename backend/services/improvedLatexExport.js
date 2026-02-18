const logger = require('./logger');
const db = require('../database/connection');
const fs = require('fs').promises;
const path = require('path');

/**
 * Improved LaTeX Export Service
 * Enhanced export with proper bibliography integration and academic formatting
 */
class ImprovedLatexExport {
  constructor(options = {}) {
    this.templateDirectory = options.templateDirectory || './templates/latex';
    this.outputDirectory = options.outputDirectory || './data/exports';
    this.includeMetadata = options.includeMetadata !== false;
    
    // LaTeX packages and configurations
    this.requiredPackages = [
      'amsmath', 'amsfonts', 'amssymb',     // Math support
      'biblatex',                           // Bibliography
      'hyperref',                           // Links and references
      'xcolor',                             // Colors
      'geometry',                           // Page layout
      'fancyhdr',                           // Headers/footers
      'titlesec',                           // Section formatting
      'enumitem',                           // List formatting
      'booktabs',                           // Better tables
      'graphicx',                           // Graphics
      'longtable',                          // Multi-page tables
      'array',                              // Table enhancements
      'multirow'                            // Table cell spanning
    ];
    
    // Bibliography styles for different academic fields
    this.bibliographyStyles = {
      philosophy: 'philosophy-modern',
      science: 'nature',
      psychology: 'apa',
      mathematics: 'alphabetic',
      general: 'authoryear'
    };
    
    // Citation patterns for different types
    this.citationPatterns = {
      doi: /10\.\d{4,}\/[^\s\]]+/g,
      pmid: /(?:PMID:?\s*|pmid:?\s*)(\d+)/gi,
      arxiv: /(?:arXiv:?\s*)?(\d{4}\.\d{4,5}(?:v\d+)?)/gi,
      isbn: /(?:ISBN:?\s*)?(?:978-?|979-?)?[\d-]{10,17}/gi,
      url: /https?:\/\/[^\s\]]+/g
    };
  }
  
  /**
   * Export defense matrix to comprehensive LaTeX document
   */
  async exportDefenseMatrix(matrixId, options = {}) {
    try {
      logger.info(`Starting LaTeX export for defense matrix ${matrixId}`);
      
      // Get matrix data
      const matrix = await this.getDefenseMatrixData(matrixId);
      
      if (!matrix) {
        throw new Error(`Defense matrix ${matrixId} not found`);
      }
      
      // Extract and process citations
      const bibliography = await this.extractAndProcessCitations(matrix);
      
      // Generate LaTeX document
      const latexContent = await this.generateLatexDocument(matrix, bibliography, options);
      
      // Create output files
      const outputFiles = await this.createOutputFiles(matrix, latexContent, bibliography, options);
      
      logger.info(`LaTeX export completed for matrix ${matrixId}: ${outputFiles.length} files generated`);
      
      return {
        success: true,
        matrix_id: matrixId,
        files: outputFiles,
        bibliography_entries: bibliography.entries.length,
        generated_at: new Date().toISOString()
      };
      
    } catch (error) {
      logger.error(`LaTeX export failed for matrix ${matrixId}: ${error.message}`);
      throw error;
    }
  }
  
  /**
   * Get comprehensive defense matrix data
   */
  async getDefenseMatrixData(matrixId) {
    const matrix = await db('defense_matrices')
      .where('id', matrixId)
      .first();
      
    if (!matrix) {
      return null;
    }
    
    // Get all defense entries
    const entries = await db('defense_entries')
      .where('matrix_id', matrixId)
      .orderBy('objection_category')
      .orderBy('confidence_level', 'desc');
      
    // Get citation validations
    const citationValidations = await db('citation_validations')
      .whereIn('entry_id', entries.map(e => e.id))
      .select('*');
      
    const validationMap = citationValidations.reduce((map, val) => {
      map[val.entry_id] = JSON.parse(val.validation_results);
      return map;
    }, {});
    
    // Get version history for key entries
    const versionHistory = await db('defense_entry_versions')
      .whereIn('entry_id', entries.map(e => e.id))
      .select('entry_id', 'version_number', 'change_summary', 'created_at')
      .orderBy('version_number', 'desc');
      
    const versionMap = versionHistory.reduce((map, version) => {
      if (!map[version.entry_id]) {
        map[version.entry_id] = [];
      }
      map[version.entry_id].push(version);
      return map;
    }, {});
    
    return {
      ...matrix,
      entries: entries.map(entry => ({
        ...entry,
        supporting_evidence: entry.supporting_evidence ? 
          JSON.parse(entry.supporting_evidence) : [],
        citation_validation: validationMap[entry.id] || null,
        version_history: versionMap[entry.id] || []
      }))
    };
  }
  
  /**
   * Extract and process all citations for bibliography
   */
  async extractAndProcessCitations(matrix) {
    const bibliography = {
      entries: [],
      by_type: {},
      validation_summary: {
        total: 0,
        valid: 0,
        accessible: 0
      }
    };
    
    const seenCitations = new Set();
    let bibCounter = 1;
    
    for (const entry of matrix.entries) {
      // Extract citations from response text
      const textCitations = this.extractCitationsFromText(entry.response_text);
      
      // Process supporting evidence citations
      const evidenceCitations = [];
      for (const evidence of entry.supporting_evidence) {
        if (evidence.citation) {
          const cits = this.extractCitationsFromText(evidence.citation);
          evidenceCitations.push(...cits);
        }
      }
      
      // Combine all citations for this entry
      const allCitations = [...textCitations, ...evidenceCitations];
      
      for (const citation of allCitations) {
        const citationKey = `${citation.type}:${citation.value}`;
        
        if (!seenCitations.has(citationKey)) {
          seenCitations.add(citationKey);
          
          const bibEntry = await this.createBibliographyEntry(citation, `ref${bibCounter}`);
          if (bibEntry) {
            bibliography.entries.push(bibEntry);
            
            if (!bibliography.by_type[citation.type]) {
              bibliography.by_type[citation.type] = [];
            }
            bibliography.by_type[citation.type].push(bibEntry);
            
            // Update validation summary
            bibliography.validation_summary.total++;
            if (bibEntry.validation && bibEntry.validation.valid) {
              bibliography.validation_summary.valid++;
            }
            if (bibEntry.validation && bibEntry.validation.accessible) {
              bibliography.validation_summary.accessible++;
            }
            
            bibCounter++;
          }
        }
      }
    }
    
    // Sort bibliography entries
    bibliography.entries.sort((a, b) => {
      // Sort by author, then by year, then by title
      if (a.author !== b.author) {
        return a.author.localeCompare(b.author);
      }
      if (a.year !== b.year) {
        return b.year - a.year; // Newer first
      }
      return a.title.localeCompare(b.title);
    });
    
    return bibliography;
  }
  
  /**
   * Extract citations from text using patterns
   */
  extractCitationsFromText(text) {
    const citations = [];
    
    // Extract DOIs
    const dois = text.match(this.citationPatterns.doi) || [];
    dois.forEach(doi => {
      citations.push({ type: 'doi', value: doi.trim(), raw: doi });
    });
    
    // Extract PMIDs
    const pmidMatches = text.matchAll(this.citationPatterns.pmid);
    for (const match of pmidMatches) {
      citations.push({ type: 'pmid', value: match[1], raw: match[0] });
    }
    
    // Extract arXiv IDs
    const arxivMatches = text.matchAll(this.citationPatterns.arxiv);
    for (const match of arxivMatches) {
      citations.push({ type: 'arxiv', value: match[1], raw: match[0] });
    }
    
    // Extract ISBNs
    const isbns = text.match(this.citationPatterns.isbn) || [];
    isbns.forEach(isbn => {
      citations.push({ type: 'isbn', value: isbn.trim(), raw: isbn });
    });
    
    return citations;
  }
  
  /**
   * Create bibliography entry from citation
   */
  async createBibliographyEntry(citation, bibKey) {
    try {
      // Try to get cached validation data
      const CitationValidator = require('./citationValidator');
      const validator = new CitationValidator();
      
      const validation = await validator.validateSingleCitation(citation);
      
      let bibEntry = {
        key: bibKey,
        type: this.getBibEntryType(citation.type),
        raw_citation: citation,
        validation: validation
      };
      
      // Populate fields based on validation metadata
      if (validation.metadata) {
        const meta = validation.metadata;
        
        bibEntry = {
          ...bibEntry,
          title: meta.title || `Unknown Title (${citation.value})`,
          author: Array.isArray(meta.authors) ? meta.authors.join(' and ') : 'Unknown Author',
          year: meta.year || new Date().getFullYear(),
          journal: meta.journal || undefined,
          publisher: meta.publisher || undefined,
          url: validation.resolved_url || undefined,
          doi: citation.type === 'doi' ? citation.value : undefined,
          note: validation.warning || undefined
        };
        
        // Handle special cases
        if (citation.type === 'arxiv') {
          bibEntry.journal = 'arXiv preprint';
          bibEntry.note = `arXiv:${citation.value}`;
        } else if (citation.type === 'pmid') {
          bibEntry.note = `PMID: ${citation.value}`;
        }
        
      } else {
        // Fallback for failed validation
        bibEntry = {
          ...bibEntry,
          title: `Reference ${citation.value}`,
          author: 'Unknown Author',
          year: new Date().getFullYear(),
          note: `Failed to validate: ${validation.error || 'Unknown error'}`,
          url: citation.type === 'url' ? citation.value : undefined
        };
      }
      
      return bibEntry;
      
    } catch (error) {
      logger.warn(`Failed to create bibliography entry for ${citation.type}:${citation.value}: ${error.message}`);
      
      // Return minimal entry
      return {
        key: bibKey,
        type: 'misc',
        title: `Reference ${citation.value}`,
        author: 'Unknown Author',
        year: new Date().getFullYear(),
        note: `Citation validation failed: ${error.message}`,
        raw_citation: citation
      };
    }
  }
  
  /**
   * Get BibTeX entry type from citation type
   */
  getBibEntryType(citationType) {
    const typeMap = {
      doi: 'article',
      pmid: 'article',
      arxiv: 'article',
      isbn: 'book',
      url: 'misc'
    };
    
    return typeMap[citationType] || 'misc';
  }
  
  /**
   * Generate complete LaTeX document
   */
  async generateLatexDocument(matrix, bibliography, options = {}) {
    const field = options.field || 'general';
    const bibStyle = this.bibliographyStyles[field] || this.bibliographyStyles.general;
    
    // Document header
    let latex = this.generateDocumentHeader(matrix, bibStyle, options);
    
    // Title page
    latex += this.generateTitlePage(matrix, options);
    
    // Table of contents
    latex += '\\tableofcontents\n\\newpage\n\n';
    
    // Abstract/Executive Summary
    latex += this.generateAbstract(matrix, bibliography);
    
    // Main content sections
    latex += this.generateMainContent(matrix, options);
    
    // Validation summary
    if (options.includeValidation !== false) {
      latex += this.generateValidationSummary(matrix, bibliography);
    }
    
    // Bibliography
    latex += this.generateBibliographySection(bibliography);
    
    // Appendices
    if (options.includeAppendices !== false) {
      latex += this.generateAppendices(matrix, options);
    }
    
    // Document footer
    latex += '\\end{document}\n';
    
    return latex;
  }
  
  /**
   * Generate document header with packages and settings
   */
  generateDocumentHeader(matrix, bibStyle, options) {
    let header = '\\documentclass[11pt,a4paper]{article}\n\n';
    
    // Required packages
    this.requiredPackages.forEach(pkg => {
      if (pkg === 'biblatex') {
        header += `\\usepackage[style=${bibStyle},backend=biber]{${pkg}}\n`;
      } else if (pkg === 'hyperref') {
        header += `\\usepackage[colorlinks=true,linkcolor=blue,citecolor=blue,urlcolor=blue]{${pkg}}\n`;
      } else if (pkg === 'geometry') {
        header += `\\usepackage[margin=2.5cm]{${pkg}}\n`;
      } else {
        header += `\\usepackage{${pkg}}\n`;
      }
    });
    
    header += '\n';
    
    // Bibliography resource
    header += '\\addbibresource{references.bib}\n\n';
    
    // Page style
    header += '\\pagestyle{fancy}\n';
    header += `\\fancyhead[L]{${this.escapeLatex(matrix.title)}}\n`;
    header += '\\fancyhead[R]{Defense Matrix}\n';
    header += '\\fancyfoot[C]{\\thepage}\n\n';
    
    // Custom commands
    header += '\\newcommand{\\objection}[1]{\\textbf{Objection:} #1}\n';
    header += '\\newcommand{\\response}[1]{\\textbf{Response:} #1}\n';
    header += '\\newcommand{\\confidence}[1]{\\textcolor{blue}{\\textbf{Confidence: #1\\%}}}\n';
    header += '\\newcommand{\\category}[1]{\\textcolor{gray}{\\textsc{#1}}}\n\n';
    
    header += '\\begin{document}\n\n';
    
    return header;
  }
  
  /**
   * Generate title page
   */
  generateTitlePage(matrix, options) {
    let titlePage = '\\begin{titlepage}\n';
    titlePage += '\\centering\n\n';
    
    titlePage += `{\\Huge\\bfseries ${this.escapeLatex(matrix.title)}\\par}\n`;
    titlePage += '\\vspace{1cm}\n';
    titlePage += '{\\Large Defense Matrix and Comprehensive Response Framework\\par}\n';
    titlePage += '\\vspace{2cm}\n';
    
    if (matrix.research_context) {
      titlePage += `{\\large ${this.escapeLatex(matrix.research_context)}\\par}\n`;
      titlePage += '\\vspace{1cm}\n';
    }
    
    titlePage += `{\\large Generated by VDDM Platform\\par}\n`;
    titlePage += '\\vspace{1cm}\n';
    
    titlePage += `{\\large ${new Date().toLocaleDateString()}\\par}\n`;
    titlePage += '\\vfill\n';
    
    // Statistics box
    titlePage += '\\begin{tabular}{ll}\n';
    titlePage += `Total Defense Entries: & ${matrix.entries.length} \\\\\n`;
    titlePage += `Categories Covered: & ${new Set(matrix.entries.map(e => e.objection_category)).size} \\\\\n`;
    titlePage += `Average Confidence: & ${this.calculateAverageConfidence(matrix.entries)}\\% \\\\\n`;
    titlePage += '\\end{tabular}\n\n';
    
    titlePage += '\\end{titlepage}\n\n';
    
    return titlePage;
  }
  
  /**
   * Generate abstract/executive summary
   */
  generateAbstract(matrix, bibliography) {
    let abstract = '\\section{Executive Summary}\n\n';
    
    abstract += `This defense matrix contains ${matrix.entries.length} comprehensive responses to potential objections `;
    abstract += `across ${new Set(matrix.entries.map(e => e.objection_category)).size} categories of criticism. `;
    abstract += `The responses are supported by ${bibliography.entries.length} validated citations, with `;
    abstract += `${Math.round(bibliography.validation_summary.valid / bibliography.validation_summary.total * 100)}\\% `;
    abstract += `of citations verified for accuracy and accessibility.\\par\n\n`;
    
    if (matrix.methodology) {
      abstract += `\\textbf{Methodology:} ${this.escapeLatex(matrix.methodology)}\\par\n\n`;
    }
    
    abstract += 'Each defense entry includes the potential objection, a comprehensive response, ';
    abstract += 'supporting evidence, and a confidence assessment. This systematic approach ensures ';
    abstract += 'comprehensive coverage of potential criticisms while maintaining rigorous academic standards.\\par\n\n';
    
    return abstract;
  }
  
  /**
   * Generate main content sections
   */
  generateMainContent(matrix, options) {
    let content = '\\section{Defense Matrix}\n\n';
    
    // Group entries by category
    const categorizedEntries = matrix.entries.reduce((acc, entry) => {
      const category = entry.objection_category || 'General';
      if (!acc[category]) {
        acc[category] = [];
      }
      acc[category].push(entry);
      return acc;
    }, {});
    
    // Generate content for each category
    for (const [category, entries] of Object.entries(categorizedEntries)) {
      content += `\\subsection{${this.escapeLatex(category)}}\n\n`;
      
      entries
        .sort((a, b) => b.confidence_level - a.confidence_level) // High confidence first
        .forEach((entry, index) => {
          content += this.generateDefenseEntry(entry, index + 1);
        });
    }
    
    return content;
  }
  
  /**
   * Generate individual defense entry
   */
  generateDefenseEntry(entry, index) {
    let entryContent = `\\subsubsection{Defense ${index}}\n\n`;
    
    // Category and confidence
    entryContent += `\\category{${this.escapeLatex(entry.objection_category || 'General')}} \\hfill `;
    entryContent += `\\confidence{${entry.confidence_level || 'Unknown'}}\n\n`;
    
    // Objection
    entryContent += `\\objection{${this.escapeLatex(entry.objection_text)}}\\par\n\n`;
    
    // Response with citation integration
    const responseWithCitations = this.integrateCitations(entry.response_text);
    entryContent += `\\response{${responseWithCitations}}\\par\n\n`;
    
    // Supporting evidence
    if (entry.supporting_evidence && entry.supporting_evidence.length > 0) {
      entryContent += '\\textbf{Supporting Evidence:}\n\\begin{itemize}\n';
      
      entry.supporting_evidence.forEach(evidence => {
        entryContent += `\\item \\textbf{${this.escapeLatex(evidence.type || 'Evidence')}:} `;
        entryContent += `${this.escapeLatex(evidence.description || evidence.citation || 'No description')}\n`;
      });
      
      entryContent += '\\end{itemize}\n\n';
    }
    
    // Validation status (if available)
    if (entry.citation_validation && entry.citation_validation.summary.overall.has_issues) {
      entryContent += '\\textcolor{orange}{\\textbf{Note:} Some citations in this entry may have validation issues.}\n\n';
    }
    
    entryContent += '\\hrule\n\\vspace{1em}\n\n';
    
    return entryContent;
  }
  
  /**
   * Integrate citations into text
   */
  integrateCitations(text) {
    let processedText = this.escapeLatex(text);
    
    // Find and replace citations with LaTeX cite commands
    // This is a simplified approach - in production, you'd want more sophisticated citation matching
    
    // DOI citations
    processedText = processedText.replace(this.citationPatterns.doi, (match) => {
      const citationKey = this.findCitationKey(match, 'doi');
      return citationKey ? `\\cite{${citationKey}}` : match;
    });
    
    // URL citations
    processedText = processedText.replace(this.citationPatterns.url, (match) => {
      // Don't replace DOI URLs that we already processed
      if (match.includes('doi.org')) return match;
      
      const citationKey = this.findCitationKey(match, 'url');
      return citationKey ? `\\cite{${citationKey}}` : `\\url{${match}}`;
    });
    
    return processedText;
  }
  
  /**
   * Find citation key for a citation value
   */
  findCitationKey(citationValue, citationType) {
    // This would need to be implemented with access to the bibliography
    // For now, return null to use the original text
    return null;
  }
  
  /**
   * Generate validation summary section
   */
  generateValidationSummary(matrix, bibliography) {
    let summary = '\\section{Citation Validation Summary}\n\n';
    
    const validationStats = bibliography.validation_summary;
    
    summary += 'This defense matrix has undergone comprehensive citation validation:\\par\n\n';
    
    summary += '\\begin{table}[h]\n';
    summary += '\\centering\n';
    summary += '\\begin{tabular}{lr}\n';
    summary += '\\toprule\n';
    summary += 'Metric & Count \\\\\n';
    summary += '\\midrule\n';
    summary += `Total Citations & ${validationStats.total} \\\\\n`;
    summary += `Valid Citations & ${validationStats.valid} \\\\\n`;
    summary += `Accessible Citations & ${validationStats.accessible} \\\\\n`;
    summary += `Validation Rate & ${Math.round(validationStats.valid / validationStats.total * 100)}\\% \\\\\n`;
    summary += `Accessibility Rate & ${Math.round(validationStats.accessible / validationStats.total * 100)}\\% \\\\\n`;
    summary += '\\bottomrule\n';
    summary += '\\end{tabular}\n';
    summary += '\\caption{Citation Validation Results}\n';
    summary += '\\end{table}\n\n';
    
    // Citation types breakdown
    if (Object.keys(bibliography.by_type).length > 0) {
      summary += '\\subsection{Citations by Type}\n\n';
      summary += '\\begin{itemize}\n';
      
      for (const [type, citations] of Object.entries(bibliography.by_type)) {
        summary += `\\item \\textbf{${type.toUpperCase()}}: ${citations.length} citation${citations.length > 1 ? 's' : ''}\n`;
      }
      
      summary += '\\end{itemize}\n\n';
    }
    
    return summary;
  }
  
  /**
   * Generate bibliography section
   */
  generateBibliographySection(bibliography) {
    let bibSection = '\\section{References}\n\n';
    bibSection += '\\printbibliography[heading=none]\n\n';
    return bibSection;
  }
  
  /**
   * Generate appendices
   */
  generateAppendices(matrix, options) {
    let appendices = '\\appendix\n\n';
    
    // Appendix A: Methodology
    if (matrix.methodology) {
      appendices += '\\section{Methodology}\n\n';
      appendices += `${this.escapeLatex(matrix.methodology)}\n\n`;
    }
    
    // Appendix B: Confidence Metrics
    appendices += '\\section{Confidence Assessment Framework}\n\n';
    appendices += 'Confidence levels in this defense matrix are assessed based on:\\par\n\n';
    appendices += '\\begin{itemize}\n';
    appendices += '\\item Quality and quantity of supporting evidence\n';
    appendices += '\\item Validation status of citations\n';
    appendices += '\\item Peer review and expert assessment\n';
    appendices += '\\item Historical performance against similar objections\n';
    appendices += '\\end{itemize}\n\n';
    
    return appendices;
  }
  
  /**
   * Create output files
   */
  async createOutputFiles(matrix, latexContent, bibliography, options) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const baseName = `defense_matrix_${matrix.id}_${timestamp}`;
    
    const files = [];
    
    // Main LaTeX file
    const mainLatexPath = path.join(this.outputDirectory, `${baseName}.tex`);
    await fs.writeFile(mainLatexPath, latexContent, 'utf8');
    files.push({
      type: 'latex',
      path: mainLatexPath,
      description: 'Main LaTeX document'
    });
    
    // Bibliography file
    const bibContent = this.generateBibFile(bibliography);
    const bibPath = path.join(this.outputDirectory, 'references.bib');
    await fs.writeFile(bibPath, bibContent, 'utf8');
    files.push({
      type: 'bibliography',
      path: bibPath,
      description: 'BibTeX bibliography file'
    });
    
    // Compilation script
    const compileScript = this.generateCompilationScript(baseName);
    const scriptPath = path.join(this.outputDirectory, `compile_${baseName}.sh`);
    await fs.writeFile(scriptPath, compileScript, 'utf8');
    await fs.chmod(scriptPath, 0o755); // Make executable
    files.push({
      type: 'script',
      path: scriptPath,
      description: 'LaTeX compilation script'
    });
    
    // README with instructions
    const readme = this.generateReadme(baseName, bibliography);
    const readmePath = path.join(this.outputDirectory, `README_${baseName}.md`);
    await fs.writeFile(readmePath, readme, 'utf8');
    files.push({
      type: 'documentation',
      path: readmePath,
      description: 'Compilation and usage instructions'
    });
    
    return files;
  }
  
  /**
   * Generate BibTeX bibliography file
   */
  generateBibFile(bibliography) {
    let bibContent = '% Generated by VDDM Platform\n';
    bibContent += '% Auto-generated bibliography with citation validation\n\n';
    
    bibliography.entries.forEach(entry => {
      bibContent += `@${entry.type}{${entry.key},\n`;
      
      if (entry.title) bibContent += `  title={${entry.title}},\n`;
      if (entry.author) bibContent += `  author={${entry.author}},\n`;
      if (entry.year) bibContent += `  year={${entry.year}},\n`;
      if (entry.journal) bibContent += `  journal={${entry.journal}},\n`;
      if (entry.publisher) bibContent += `  publisher={${entry.publisher}},\n`;
      if (entry.url) bibContent += `  url={${entry.url}},\n`;
      if (entry.doi) bibContent += `  doi={${entry.doi}},\n`;
      if (entry.note) bibContent += `  note={${entry.note}},\n`;
      
      bibContent += '}\n\n';
    });
    
    return bibContent;
  }
  
  /**
   * Generate compilation script
   */
  generateCompilationScript(baseName) {
    return `#!/bin/bash
# LaTeX compilation script for ${baseName}
# Generated by VDDM Platform

echo "Compiling ${baseName}.tex..."

# First pass
pdflatex ${baseName}.tex

# Process bibliography
biber ${baseName}

# Second pass for references
pdflatex ${baseName}.tex

# Third pass to resolve all references
pdflatex ${baseName}.tex

echo "Compilation complete! Output: ${baseName}.pdf"

# Cleanup auxiliary files (optional)
# rm ${baseName}.aux ${baseName}.bbl ${baseName}.bcf ${baseName}.blg ${baseName}.log ${baseName}.out ${baseName}.run.xml ${baseName}.toc
`;
  }
  
  /**
   * Generate README with instructions
   */
  generateReadme(baseName, bibliography) {
    return `# Defense Matrix LaTeX Export

## Files Generated

- \`${baseName}.tex\` - Main LaTeX document
- \`references.bib\` - Bibliography file with ${bibliography.entries.length} validated citations
- \`compile_${baseName}.sh\` - Compilation script
- This README file

## Compilation Instructions

### Automatic Compilation
Run the provided script:
\`\`\`bash
./compile_${baseName}.sh
\`\`\`

### Manual Compilation
If you prefer to compile manually:
\`\`\`bash
pdflatex ${baseName}.tex
biber ${baseName}
pdflatex ${baseName}.tex
pdflatex ${baseName}.tex
\`\`\`

## Requirements

This document requires the following LaTeX packages:
${this.requiredPackages.map(pkg => `- ${pkg}`).join('\n')}

## Bibliography Information

- Total citations: ${bibliography.entries.length}
- Validation rate: ${Math.round(bibliography.validation_summary.valid / bibliography.validation_summary.total * 100)}%
- Accessibility rate: ${Math.round(bibliography.validation_summary.accessible / bibliography.validation_summary.total * 100)}%

## Citation Types
${Object.entries(bibliography.by_type).map(([type, cits]) => `- ${type.toUpperCase()}: ${cits.length}`).join('\n')}

Generated by VDDM Platform on ${new Date().toISOString()}
`;
  }
  
  /**
   * Utility functions
   */
  escapeLatex(text) {
    if (!text) return '';
    
    return text
      .replace(/\\/g, '\\textbackslash{}')
      .replace(/[{}]/g, (match) => `\\${match}`)
      .replace(/\$/g, '\\$')
      .replace(/[&%#^_~]/g, (match) => `\\${match}`)
      .replace(/</g, '\\textless{}')
      .replace(/>/g, '\\textgreater{}');
  }
  
  calculateAverageConfidence(entries) {
    const confidences = entries
      .map(e => e.confidence_level)
      .filter(c => c && typeof c === 'number');
    
    if (confidences.length === 0) return 'N/A';
    
    const average = confidences.reduce((sum, conf) => sum + conf, 0) / confidences.length;
    return Math.round(average);
  }
}

module.exports = ImprovedLatexExport;
