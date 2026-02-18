const OpenAI = require('openai');
const logger = require('./logger');

class IntelligentQueryProcessor {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
    this.queryPatterns = new Map();
    this.academicTerms = new Set();
    this.loadAcademicVocabulary();
  }

  async loadAcademicVocabulary() {
    // Load academic terms for better query understanding
    this.academicTerms = new Set([
      'consciousness', 'qualia', 'phenomenology', 'functionalism', 'behaviorism',
      'dualism', 'materialism', 'physicalism', 'emergence', 'reductionism',
      'intentionality', 'representation', 'cognition', 'neural correlates',
      'hard problem', 'explanatory gap', 'zombie argument', 'chinese room',
      'multiple realizability', 'substrate independence', 'computational theory',
      'integrated information', 'global workspace', 'higher order thought',
      'predictive processing', 'embodied cognition', 'extended mind'
    ]);
  }

  async processQuery(rawQuery, context = {}) {
    try {
      // Analyze query intent and structure
      const queryAnalysis = await this.analyzeQuery(rawQuery);
      
      // Expand query with academic context
      const expandedQuery = await this.expandQuery(rawQuery, queryAnalysis);
      
      // Generate search variants
      const searchVariants = await this.generateSearchVariants(expandedQuery, queryAnalysis);
      
      // Determine optimal search strategy
      const searchStrategy = this.determineSearchStrategy(queryAnalysis);
      
      return {
        original_query: rawQuery,
        processed_query: expandedQuery,
        search_variants: searchVariants,
        query_analysis: queryAnalysis,
        search_strategy: searchStrategy,
        confidence: queryAnalysis.confidence
      };
    } catch (error) {
      logger.error('Query processing failed:', error);
      return {
        original_query: rawQuery,
        processed_query: rawQuery,
        search_variants: [rawQuery],
        query_analysis: { type: 'simple', confidence: 0.5 },
        search_strategy: { type: 'standard' }
      };
    }
  }

  async analyzeQuery(query) {
    try {
      const prompt = `Analyze this academic query about consciousness and philosophy of mind:

Query: "${query}"

Provide analysis in this JSON format:
{
  "type": "conceptual|methodological|empirical|argumentative|definitional",
  "complexity": "simple|moderate|complex",
  "academic_level": "undergraduate|graduate|expert",
  "key_concepts": ["concept1", "concept2"],
  "philosophical_position": "materialist|dualist|functionalist|neutral|unclear",
  "objection_type": "logical|empirical|conceptual|methodological|none",
  "requires_context": true/false,
  "ambiguity_level": "low|medium|high",
  "confidence": 0.0-1.0
}`;

      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          { role: 'system', content: 'You are an expert in philosophy of mind and consciousness studies. Analyze queries with precision.' },
          { role: 'user', content: prompt }
        ],
        temperature: 0.1,
        max_tokens: 500
      });

      const analysis = JSON.parse(response.choices[0].message.content);
      
      // Enhance with pattern recognition
      analysis.patterns = this.detectQueryPatterns(query);
      analysis.academic_terms = this.extractAcademicTerms(query);
      
      return analysis;
    } catch (error) {
      logger.warn('Query analysis failed, using fallback:', error);
      return {
        type: 'simple',
        complexity: 'moderate',
        academic_level: 'graduate',
        key_concepts: this.extractAcademicTerms(query),
        confidence: 0.6
      };
    }
  }

  async expandQuery(query, analysis) {
    try {
      if (analysis.complexity === 'simple' && analysis.academic_terms.length === 0) {
        return query; // Don't expand simple non-academic queries
      }

      const prompt = `Expand this academic query to improve search results in a consciousness research database:

Original Query: "${query}"
Query Type: ${analysis.type}
Key Concepts: ${analysis.key_concepts?.join(', ') || 'none identified'}

Expand the query by:
1. Adding relevant synonyms and related terms
2. Including alternative phrasings
3. Adding context that would help find relevant academic responses
4. Maintaining the original intent

Provide only the expanded query text, no explanation:`;

      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          { role: 'system', content: 'You are an expert in consciousness studies. Expand queries to improve academic search results.' },
          { role: 'user', content: prompt }
        ],
        temperature: 0.2,
        max_tokens: 200
      });

      const expandedQuery = response.choices[0].message.content.trim();
      
      // Validate expansion (ensure it's not too different from original)
      if (this.calculateQuerySimilarity(query, expandedQuery) < 0.3) {
        logger.warn('Query expansion too divergent, using original');
        return query;
      }
      
      return expandedQuery;
    } catch (error) {
      logger.warn('Query expansion failed:', error);
      return query;
    }
  }

  async generateSearchVariants(query, analysis) {
    const variants = [query];
    
    try {
      // Generate semantic variants
      if (analysis.key_concepts && analysis.key_concepts.length > 0) {
        for (const concept of analysis.key_concepts.slice(0, 3)) {
          variants.push(`${concept} ${query}`);
          variants.push(query.replace(new RegExp(concept, 'gi'), this.getSynonym(concept)));
        }
      }

      // Generate question variants
      if (!query.includes('?')) {
        variants.push(`What is ${query}?`);
        variants.push(`How does ${query} work?`);
        variants.push(`Why is ${query} important?`);
      }

      // Generate negation variants for objections
      if (analysis.objection_type !== 'none') {
        variants.push(`objection to ${query}`);
        variants.push(`criticism of ${query}`);
        variants.push(`problems with ${query}`);
      }

      // Remove duplicates and limit variants
      return [...new Set(variants)].slice(0, 8);
    } catch (error) {
      logger.warn('Variant generation failed:', error);
      return [query];
    }
  }

  determineSearchStrategy(analysis) {
    const strategy = {
      type: 'standard',
      parameters: {
        threshold: 0.7,
        limit: 10,
        includeChunks: true,
        includeCitations: false,
        rerank: false,
        diversityThreshold: 0.9
      }
    };

    // Adjust based on query complexity
    if (analysis.complexity === 'complex') {
      strategy.parameters.threshold = 0.6; // Lower threshold for complex queries
      strategy.parameters.limit = 15;
      strategy.parameters.includeChunks = true;
      strategy.parameters.includeCitations = true;
      strategy.parameters.rerank = true;
    }

    // Adjust based on query type
    if (analysis.type === 'empirical') {
      strategy.parameters.includeCitations = true;
      strategy.parameters.rerank = true;
    }

    if (analysis.type === 'definitional') {
      strategy.parameters.diversityThreshold = 0.7; // More diversity for definitions
    }

    // Adjust based on ambiguity
    if (analysis.ambiguity_level === 'high') {
      strategy.parameters.limit = 20;
      strategy.parameters.diversityThreshold = 0.6;
    }

    return strategy;
  }

  detectQueryPatterns(query) {
    const patterns = [];
    
    // Question patterns
    if (query.match(/^(what|how|why|when|where|who)\s/i)) {
      patterns.push('question');
    }
    
    // Objection patterns
    if (query.match(/\b(objection|criticism|problem|issue|flaw)\b/i)) {
      patterns.push('objection');
    }
    
    // Comparison patterns
    if (query.match(/\b(vs|versus|compared to|difference between)\b/i)) {
      patterns.push('comparison');
    }
    
    // Definition patterns
    if (query.match(/\b(define|definition|what is|meaning of)\b/i)) {
      patterns.push('definition');
    }
    
    // Argument patterns
    if (query.match(/\b(argument|reasoning|logic|proof|evidence)\b/i)) {
      patterns.push('argument');
    }
    
    return patterns;
  }

  extractAcademicTerms(query) {
    const words = query.toLowerCase().split(/\W+/);
    return words.filter(word => this.academicTerms.has(word));
  }

  getSynonym(term) {
    const synonymMap = {
      'consciousness': 'awareness',
      'qualia': 'subjective experience',
      'functionalism': 'functional theory',
      'materialism': 'physicalism',
      'dualism': 'mind-body dualism',
      'emergence': 'emergent properties',
      'reductionism': 'reductive explanation',
      'intentionality': 'aboutness',
      'representation': 'mental representation',
      'cognition': 'cognitive processes'
    };
    
    return synonymMap[term.toLowerCase()] || term;
  }

  calculateQuerySimilarity(query1, query2) {
    const words1 = new Set(query1.toLowerCase().split(/\W+/));
    const words2 = new Set(query2.toLowerCase().split(/\W+/));
    
    const intersection = new Set([...words1].filter(x => words2.has(x)));
    const union = new Set([...words1, ...words2]);
    
    return intersection.size / union.size;
  }

  async generateQuerySuggestions(originalQuery, searchResults) {
    try {
      const prompt = `Based on this search query and results, suggest 5 related queries that would be valuable for consciousness research:

Original Query: "${originalQuery}"
Number of Results: ${searchResults.length}
Result Quality: ${searchResults.length > 0 ? 'Good' : 'Poor'}

Generate queries that:
1. Explore related concepts
2. Ask deeper questions
3. Consider alternative perspectives
4. Address potential objections
5. Seek empirical evidence

Provide only the 5 suggested queries, one per line:`;

      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          { role: 'system', content: 'You are an expert researcher in consciousness studies. Generate insightful follow-up queries.' },
          { role: 'user', content: prompt }
        ],
        temperature: 0.3,
        max_tokens: 300
      });

      const suggestions = response.choices[0].message.content
        .split('\n')
        .filter(line => line.trim())
        .map(line => line.replace(/^\d+\.\s*/, '').trim())
        .slice(0, 5);

      return suggestions;
    } catch (error) {
      logger.warn('Query suggestion generation failed:', error);
      return [
        `What are the implications of ${originalQuery}?`,
        `How does ${originalQuery} relate to consciousness?`,
        `What evidence supports ${originalQuery}?`,
        `What are the objections to ${originalQuery}?`,
        `How has ${originalQuery} evolved over time?`
      ];
    }
  }

  async explainResults(query, results) {
    try {
      if (results.length === 0) {
        return {
          summary: 'No relevant results found for your query.',
          suggestions: await this.generateQuerySuggestions(query, results),
          explanation: 'Try broadening your search terms or using different keywords.'
        };
      }

      const topResults = results.slice(0, 3);
      const avgRelevance = results.reduce((sum, r) => sum + r.similarity_score, 0) / results.length;

      const prompt = `Explain these search results for a consciousness research query:

Query: "${query}"
Number of Results: ${results.length}
Average Relevance: ${(avgRelevance * 100).toFixed(1)}%

Top Results:
${topResults.map((r, i) => `${i+1}. Relevance: ${(r.similarity_score * 100).toFixed(1)}% - ${r.document?.substring(0, 200)}...`).join('\n')}

Provide a brief explanation (2-3 sentences) of what these results show and how they address the query:`;

      const response = await this.openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          { role: 'system', content: 'You are an expert in consciousness studies. Explain search results clearly and concisely.' },
          { role: 'user', content: prompt }
        ],
        temperature: 0.2,
        max_tokens: 200
      });

      return {
        summary: response.choices[0].message.content.trim(),
        suggestions: await this.generateQuerySuggestions(query, results),
        quality: avgRelevance > 0.8 ? 'high' : avgRelevance > 0.6 ? 'medium' : 'low'
      };
    } catch (error) {
      logger.warn('Result explanation failed:', error);
      return {
        summary: `Found ${results.length} results related to your query about consciousness research.`,
        suggestions: [],
        quality: 'unknown'
      };
    }
  }
}

module.exports = new IntelligentQueryProcessor();
