const axios = require('axios');
const logger = require('./logger');
const db = require('../database/connection');

/**
 * Citation Validator Service
 * Validates that citations are real, accessible, and properly formatted
 */
class CitationValidator {
  constructor() {
    this.doiBaseUrl = 'https://doi.org';
    this.crossrefApiUrl = 'https://api.crossref.org/works';
    this.pmidBaseUrl = 'https://pubmed.ncbi.nlm.nih.gov';
    this.arxivApiUrl = 'http://export.arxiv.org/api/query';
    
    // Cache for validated citations
    this.validationCache = new Map();
    this.cacheTimeout = 7 * 24 * 60 * 60 * 1000; // 1 week
    
    // Request limits to be respectful
    this.requestDelay = 1000; // 1 second between requests
    this.lastRequestTime = 0;
    
    this.citationPatterns = {
      doi: /10\.\d{4,}\/[^\s\]]+/g,
      pmid: /(?:PMID:?\s*|pmid:?\s*)(\d+)/gi,
      arxiv: /(?:arXiv:?\s*)?(\d{4}\.\d{4,5}(?:v\d+)?)/gi,
      isbn: /(?:ISBN:?\s*)?(?:978-?|979-?)?[\d-]{10,17}/gi,
      url: /https?:\/\/[^\s\]]+/g
    };
  }
  
  /**
   * Validate all citations in a defense entry
   */
  async validateDefenseEntryCitations(entryId) {
    try {
      const entry = await db('defense_entries')
        .where('id', entryId)
        .first();
        
      if (!entry) {
        throw new Error(`Defense entry ${entryId} not found`);
      }
      
      const citations = this.extractCitations(entry.response_text);
      const supportingEvidence = entry.supporting_evidence ? 
        JSON.parse(entry.supporting_evidence) : [];
      
      // Validate citations from response text
      const textValidation = await this.validateCitationList(citations);
      
      // Validate supporting evidence citations
      const evidenceValidation = await this.validateSupportingEvidence(supportingEvidence);
      
      const result = {
        entry_id: entryId,
        text_citations: textValidation,
        supporting_evidence: evidenceValidation,
        summary: this.generateValidationSummary(textValidation, evidenceValidation),
        validated_at: new Date().toISOString()
      };
      
      // Store validation results
      await this.storeValidationResults(entryId, result);
      
      return result;
      
    } catch (error) {
      logger.error(`Failed to validate citations for entry ${entryId}: ${error.message}`);
      throw error;
    }
  }
  
  /**
   * Extract citations from text
   */
  extractCitations(text) {
    const citations = [];
    
    // Extract DOIs
    const dois = text.match(this.citationPatterns.doi) || [];
    dois.forEach(doi => {
      citations.push({ type: 'doi', value: doi.trim(), raw: doi });
    });
    
    // Extract PMIDs
    const pmidMatches = text.matchAll(this.citationPatterns.pmid);
    for (const match of pmidMatches) {
      citations.push({ 
        type: 'pmid', 
        value: match[1], 
        raw: match[0] 
      });
    }
    
    // Extract arXiv IDs
    const arxivMatches = text.matchAll(this.citationPatterns.arxiv);
    for (const match of arxivMatches) {
      citations.push({ 
        type: 'arxiv', 
        value: match[1], 
        raw: match[0] 
      });
    }
    
    // Extract URLs
    const urls = text.match(this.citationPatterns.url) || [];
    urls.forEach(url => {
      // Skip if it's already a DOI URL
      if (!url.includes('doi.org')) {
        citations.push({ type: 'url', value: url.trim(), raw: url });
      }
    });
    
    return citations;
  }
  
  /**
   * Validate a list of citations
   */
  async validateCitationList(citations) {
    const results = [];
    
    for (const citation of citations) {
      await this.rateLimitDelay();
      
      try {
        const validation = await this.validateSingleCitation(citation);
        results.push(validation);
      } catch (error) {
        results.push({
          ...citation,
          valid: false,
          error: error.message,
          checked_at: new Date().toISOString()
        });
      }
    }
    
    return results;
  }
  
  /**
   * Validate supporting evidence citations
   */
  async validateSupportingEvidence(evidenceList) {
    const results = [];
    
    for (const evidence of evidenceList) {
      if (evidence.citation) {
        const citations = this.extractCitations(evidence.citation);
        const validation = await this.validateCitationList(citations);
        
        results.push({
          evidence_type: evidence.type,
          original_citation: evidence.citation,
          validations: validation,
          valid: validation.length > 0 && validation.every(v => v.valid)
        });
      }
    }
    
    return results;
  }
  
  /**
   * Validate a single citation
   */
  async validateSingleCitation(citation) {
    // Check cache first
    const cacheKey = `${citation.type}:${citation.value}`;
    const cached = this.validationCache.get(cacheKey);
    
    if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
      return { ...citation, ...cached.result };
    }
    
    let result;
    
    switch (citation.type) {
      case 'doi':
        result = await this.validateDOI(citation.value);
        break;
      case 'pmid':
        result = await this.validatePMID(citation.value);
        break;
      case 'arxiv':
        result = await this.validateArxiv(citation.value);
        break;
      case 'url':
        result = await this.validateURL(citation.value);
        break;
      default:
        result = { valid: false, error: 'Unknown citation type' };
    }
    
    // Cache result
    this.validationCache.set(cacheKey, {
      result,
      timestamp: Date.now()
    });
    
    return { ...citation, ...result, checked_at: new Date().toISOString() };
  }
  
  /**
   * Validate DOI
   */
  async validateDOI(doi) {
    try {
      // First check with Crossref API for metadata
      const crossrefResponse = await axios.get(`${this.crossrefApiUrl}/${doi}`, {
        timeout: 10000,
        headers: {
          'User-Agent': 'VDDM-Platform/1.0 (mailto:admin@vddm.org)'
        }
      });
      
      const work = crossrefResponse.data.message;
      
      // Try to resolve the DOI URL
      const doiResponse = await axios.head(`${this.doiBaseUrl}/${doi}`, {
        timeout: 10000,
        maxRedirects: 5
      });
      
      return {
        valid: true,
        accessible: doiResponse.status < 400,
        metadata: {
          title: work.title ? work.title[0] : null,
          authors: work.author ? work.author.map(a => `${a.given} ${a.family}`.trim()) : [],
          journal: work['container-title'] ? work['container-title'][0] : null,
          year: work.published ? work.published['date-parts'][0][0] : null,
          type: work.type
        },
        resolved_url: doiResponse.request.res.responseUrl || `${this.doiBaseUrl}/${doi}`
      };
      
    } catch (error) {
      // Try just the DOI resolution without metadata
      try {
        const doiResponse = await axios.head(`${this.doiBaseUrl}/${doi}`, {
          timeout: 5000,
          maxRedirects: 5
        });
        
        return {
          valid: true,
          accessible: doiResponse.status < 400,
          metadata: null,
          resolved_url: doiResponse.request.res.responseUrl || `${this.doiBaseUrl}/${doi}`,
          warning: 'DOI resolves but metadata unavailable'
        };
      } catch (doiError) {
        return {
          valid: false,
          accessible: false,
          error: `DOI validation failed: ${doiError.message}`,
          metadata: null
        };
      }
    }
  }
  
  /**
   * Validate PMID
   */
  async validatePMID(pmid) {
    try {
      const response = await axios.head(`${this.pmidBaseUrl}/${pmid}/`, {
        timeout: 10000
      });
      
      return {
        valid: true,
        accessible: response.status < 400,
        resolved_url: `${this.pmidBaseUrl}/${pmid}/`,
        metadata: { source: 'PubMed' }
      };
      
    } catch (error) {
      return {
        valid: false,
        accessible: false,
        error: `PMID validation failed: ${error.message}`
      };
    }
  }
  
  /**
   * Validate arXiv ID
   */
  async validateArxiv(arxivId) {
    try {
      const response = await axios.get(`${this.arxivApiUrl}?id=${arxivId}`, {
        timeout: 10000
      });
      
      // Parse XML response
      const xmlData = response.data;
      const hasEntry = xmlData.includes('<entry>') && xmlData.includes('</entry>');
      
      if (hasEntry) {
        // Extract title from XML (basic parsing)
        const titleMatch = xmlData.match(/<title>(.*?)<\/title>/);
        const title = titleMatch ? titleMatch[1].trim() : null;
        
        return {
          valid: true,
          accessible: true,
          resolved_url: `https://arxiv.org/abs/${arxivId}`,
          metadata: {
            title,
            source: 'arXiv'
          }
        };
      } else {
        return {
          valid: false,
          accessible: false,
          error: 'arXiv ID not found'
        };
      }
      
    } catch (error) {
      return {
        valid: false,
        accessible: false,
        error: `arXiv validation failed: ${error.message}`
      };
    }
  }
  
  /**
   * Validate URL
   */
  async validateURL(url) {
    try {
      const response = await axios.head(url, {
        timeout: 10000,
        maxRedirects: 5
      });
      
      return {
        valid: true,
        accessible: response.status < 400,
        resolved_url: response.request.res.responseUrl || url,
        status_code: response.status
      };
      
    } catch (error) {
      return {
        valid: false,
        accessible: false,
        error: `URL validation failed: ${error.message}`,
        status_code: error.response ? error.response.status : null
      };
    }
  }
  
  /**
   * Rate limiting delay
   */
  async rateLimitDelay() {
    const timeSinceLastRequest = Date.now() - this.lastRequestTime;
    if (timeSinceLastRequest < this.requestDelay) {
      await new Promise(resolve => 
        setTimeout(resolve, this.requestDelay - timeSinceLastRequest)
      );
    }
    this.lastRequestTime = Date.now();
  }
  
  /**
   * Generate validation summary
   */
  generateValidationSummary(textValidation, evidenceValidation) {
    const totalCitations = textValidation.length;
    const validCitations = textValidation.filter(c => c.valid).length;
    const accessibleCitations = textValidation.filter(c => c.accessible).length;
    
    const totalEvidence = evidenceValidation.length;
    const validEvidence = evidenceValidation.filter(e => e.valid).length;
    
    return {
      text_citations: {
        total: totalCitations,
        valid: validCitations,
        accessible: accessibleCitations,
        validity_rate: totalCitations > 0 ? validCitations / totalCitations : 0,
        accessibility_rate: totalCitations > 0 ? accessibleCitations / totalCitations : 0
      },
      supporting_evidence: {
        total: totalEvidence,
        valid: validEvidence,
        validity_rate: totalEvidence > 0 ? validEvidence / totalEvidence : 0
      },
      overall: {
        all_citations_valid: validCitations === totalCitations && validEvidence === totalEvidence,
        has_issues: validCitations < totalCitations || validEvidence < totalEvidence,
        quality_score: this.calculateQualityScore(validCitations, totalCitations, validEvidence, totalEvidence)
      }
    };
  }
  
  /**
   * Calculate overall citation quality score
   */
  calculateQualityScore(validText, totalText, validEvidence, totalEvidence) {
    const textScore = totalText > 0 ? validText / totalText : 1;
    const evidenceScore = totalEvidence > 0 ? validEvidence / totalEvidence : 1;
    
    // Weight text citations and evidence equally
    return (textScore + evidenceScore) / 2;
  }
  
  /**
   * Store validation results
   */
  async storeValidationResults(entryId, results) {
    try {
      await db('citation_validations')
        .insert({
          id: require('uuid').v4(),
          entry_id: entryId,
          validation_results: JSON.stringify(results),
          quality_score: results.summary.overall.quality_score,
          has_issues: results.summary.overall.has_issues,
          validated_at: new Date()
        })
        .onConflict('entry_id')
        .merge(['validation_results', 'quality_score', 'has_issues', 'validated_at']);
        
    } catch (error) {
      logger.error(`Failed to store validation results for entry ${entryId}: ${error.message}`);
      // Don't throw - storage is optional
    }
  }
  
  /**
   * Get stored validation results
   */
  async getValidationResults(entryId) {
    try {
      const stored = await db('citation_validations')
        .where('entry_id', entryId)
        .first();
        
      if (!stored) {
        return null;
      }
      
      return {
        ...JSON.parse(stored.validation_results),
        stored_at: stored.validated_at,
        quality_score: stored.quality_score,
        has_issues: stored.has_issues
      };
      
    } catch (error) {
      logger.error(`Failed to get validation results for entry ${entryId}: ${error.message}`);
      return null;
    }
  }
  
  /**
   * Cleanup old validation results
   */
  async cleanupOldValidations(maxAgeInDays = 30) {
    try {
      const cutoffDate = new Date(Date.now() - (maxAgeInDays * 24 * 60 * 60 * 1000));
      
      const deleted = await db('citation_validations')
        .where('validated_at', '<', cutoffDate)
        .del();
        
      logger.info(`Cleaned up ${deleted} old citation validation records`);
      
      return deleted;
    } catch (error) {
      logger.error(`Failed to cleanup old validations: ${error.message}`);
      return 0;
    }
  }
}

module.exports = CitationValidator;
