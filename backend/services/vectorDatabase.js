const { ChromaClient } = require('chromadb');
const OpenAI = require('openai');
const Redis = require('redis');
const logger = require('./logger');
const crypto = require('crypto');

class VectorDatabaseService {
  constructor() {
    this.client = null;
    this.collection = null;
    this.openai = null;
    this.redis = null;
    this.isInitialized = false;
    this.embeddingCache = new Map();
    this.queryCache = new Map();
    this.maxCacheSize = 10000;
    this.cacheHitRate = 0;
    this.totalQueries = 0;
  }

  async initialize() {
    try {
      // Initialize ChromaDB client with connection pooling
      this.client = new ChromaClient({
        path: process.env.CHROMA_URL || 'http://localhost:8000',
        timeout: 30000,
        retries: 3
      });

      // Initialize OpenAI with multiple models support
      this.openai = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY,
        timeout: 30000,
        maxRetries: 3
      });

      // Initialize Redis for distributed caching
      this.redis = Redis.createClient({
        url: process.env.REDIS_URL || 'redis://localhost:6379',
        retry_delay_on_failure: 100,
        max_attempts: 3
      });

      await this.redis.connect();

      // Get or create multiple collections for different content types
      await this.initializeCollections();

      // Initialize performance monitoring
      this.startPerformanceMonitoring();

      this.isInitialized = true;
      logger.info('Enhanced vector database service initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize enhanced vector database service:', error);
      throw error;
    }
  }

  async initializeCollections() {
    // Main defense matrices collection
    this.collection = await this.client.getOrCreateCollection({
      name: 'defense_matrices_v2',
      metadata: {
        description: 'Enhanced vector embeddings for academic defense matrices',
        version: '2.0',
        embedding_model: 'text-embedding-3-large',
        created_at: new Date().toISOString()
      }
    });

    // Semantic chunks collection for better granularity
    this.chunksCollection = await this.client.getOrCreateCollection({
      name: 'defense_chunks',
      metadata: {
        description: 'Semantic chunks of defense responses for fine-grained search',
        version: '1.0',
        chunk_size: 512,
        overlap: 50
      }
    });

    // Citation network collection
    this.citationCollection = await this.client.getOrCreateCollection({
      name: 'citation_network',
      metadata: {
        description: 'Citation relationships and academic context',
        version: '1.0'
      }
    });
  }

  async generateEmbedding(text, model = 'text-embedding-3-large') {
    try {
      // Check cache first
      const cacheKey = crypto.createHash('sha256').update(`${model}:${text}`).digest('hex');
      
      // Check in-memory cache
      if (this.embeddingCache.has(cacheKey)) {
        return this.embeddingCache.get(cacheKey);
      }

      // Check Redis cache
      const cachedEmbedding = await this.redis.get(`embedding:${cacheKey}`);
      if (cachedEmbedding) {
        const embedding = JSON.parse(cachedEmbedding);
        this.embeddingCache.set(cacheKey, embedding);
        return embedding;
      }

      // Generate new embedding
      const response = await this.openai.embeddings.create({
        model: model,
        input: text,
        dimensions: model === 'text-embedding-3-large' ? 3072 : 1536
      });

      const embedding = response.data[0].embedding;

      // Cache the result
      this.cacheEmbedding(cacheKey, embedding);
      
      return embedding;
    } catch (error) {
      logger.error('Failed to generate embedding:', error);
      throw error;
    }
  }

  async cacheEmbedding(key, embedding) {
    // Cache in memory with LRU eviction
    if (this.embeddingCache.size >= this.maxCacheSize) {
      const firstKey = this.embeddingCache.keys().next().value;
      this.embeddingCache.delete(firstKey);
    }
    this.embeddingCache.set(key, embedding);

    // Cache in Redis with TTL
    await this.redis.setex(`embedding:${key}`, 86400, JSON.stringify(embedding)); // 24 hour TTL
  }

  async addDefenseWithChunking(defenseEntry) {
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }

      const { id, objection_text, response_text, metadata } = defenseEntry;
      
      // Add main defense entry
      const mainResult = await this.addDefense(defenseEntry);

      // Create semantic chunks for better granularity
      const chunks = await this.createSemanticChunks(response_text, id);
      await this.addChunks(chunks, id);

      // Extract and index citations
      const citations = this.extractCitations(response_text);
      if (citations.length > 0) {
        await this.addCitations(citations, id);
      }

      logger.info(`Added defense with ${chunks.length} chunks and ${citations.length} citations: ${id}`);
      return { success: true, id, chunks: chunks.length, citations: citations.length };
    } catch (error) {
      logger.error('Failed to add defense with chunking:', error);
      throw error;
    }
  }

  async addDefense(defenseEntry) {
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }

      const { id, objection_text, response_text, metadata } = defenseEntry;
      
      // Combine objection and response for embedding
      const combinedText = `${objection_text} ${response_text}`;
      const embedding = await this.generateEmbedding(combinedText);

      await this.collection.add({
        ids: [id],
        embeddings: [embedding],
        documents: [combinedText],
        metadatas: [{
          ...metadata,
          objection_text,
          response_text,
          created_at: new Date().toISOString()
        }]
      });

      logger.info(`Added defense entry to vector database: ${id}`);
      return { success: true, id };
    } catch (error) {
      logger.error('Failed to add defense to vector database:', error);
      throw error;
    }
  }

  async createSemanticChunks(text, parentId, chunkSize = 512, overlap = 50) {
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
    const chunks = [];
    let currentChunk = '';
    let chunkIndex = 0;

    for (let i = 0; i < sentences.length; i++) {
      const sentence = sentences[i].trim() + '.';
      
      if ((currentChunk + sentence).length > chunkSize && currentChunk.length > 0) {
        chunks.push({
          id: `${parentId}_chunk_${chunkIndex}`,
          text: currentChunk.trim(),
          parent_id: parentId,
          chunk_index: chunkIndex,
          start_sentence: Math.max(0, i - Math.floor(currentChunk.split('.').length)),
          end_sentence: i - 1
        });
        
        // Create overlap
        const overlapSentences = sentences.slice(Math.max(0, i - 2), i);
        currentChunk = overlapSentences.join('. ') + '. ';
        chunkIndex++;
      }
      
      currentChunk += sentence + ' ';
    }

    // Add final chunk
    if (currentChunk.trim().length > 0) {
      chunks.push({
        id: `${parentId}_chunk_${chunkIndex}`,
        text: currentChunk.trim(),
        parent_id: parentId,
        chunk_index: chunkIndex,
        start_sentence: Math.max(0, sentences.length - Math.floor(currentChunk.split('.').length)),
        end_sentence: sentences.length - 1
      });
    }

    return chunks;
  }

  async addChunks(chunks, parentId) {
    const ids = [];
    const embeddings = [];
    const documents = [];
    const metadatas = [];

    for (const chunk of chunks) {
      const embedding = await this.generateEmbedding(chunk.text);
      
      ids.push(chunk.id);
      embeddings.push(embedding);
      documents.push(chunk.text);
      metadatas.push({
        parent_id: parentId,
        chunk_index: chunk.chunk_index,
        start_sentence: chunk.start_sentence,
        end_sentence: chunk.end_sentence,
        chunk_type: 'semantic',
        created_at: new Date().toISOString()
      });
    }

    await this.chunksCollection.add({
      ids,
      embeddings,
      documents,
      metadatas
    });
  }

  extractCitations(text) {
    const citations = [];
    
    // Extract DOIs
    const doiRegex = /10\.\d{4,}\/[^\s]+/g;
    const dois = text.match(doiRegex) || [];
    
    // Extract author-year citations
    const authorYearRegex = /\b([A-Z][a-z]+(?:\s+et\s+al\.?)?)\s+\((\d{4})\)/g;
    const authorYearMatches = [...text.matchAll(authorYearRegex)];
    
    // Extract numbered citations
    const numberedRegex = /\[(\d+(?:,\s*\d+)*)\]/g;
    const numberedMatches = [...text.matchAll(numberedRegex)];

    dois.forEach(doi => {
      citations.push({
        type: 'doi',
        value: doi,
        context: this.extractContext(text, doi)
      });
    });

    authorYearMatches.forEach(match => {
      citations.push({
        type: 'author_year',
        author: match[1],
        year: match[2],
        value: match[0],
        context: this.extractContext(text, match[0])
      });
    });

    numberedMatches.forEach(match => {
      citations.push({
        type: 'numbered',
        numbers: match[1].split(',').map(n => parseInt(n.trim())),
        value: match[0],
        context: this.extractContext(text, match[0])
      });
    });

    return citations;
  }

  extractContext(text, citation, contextLength = 200) {
    const index = text.indexOf(citation);
    if (index === -1) return '';
    
    const start = Math.max(0, index - contextLength);
    const end = Math.min(text.length, index + citation.length + contextLength);
    
    return text.substring(start, end);
  }

  async addCitations(citations, parentId) {
    const ids = [];
    const embeddings = [];
    const documents = [];
    const metadatas = [];

    for (let i = 0; i < citations.length; i++) {
      const citation = citations[i];
      const embedding = await this.generateEmbedding(citation.context);
      
      ids.push(`${parentId}_citation_${i}`);
      embeddings.push(embedding);
      documents.push(citation.context);
      metadatas.push({
        parent_id: parentId,
        citation_type: citation.type,
        citation_value: citation.value,
        author: citation.author || null,
        year: citation.year || null,
        numbers: citation.numbers || null,
        created_at: new Date().toISOString()
      });
    }

    if (ids.length > 0) {
      await this.citationCollection.add({
        ids,
        embeddings,
        documents,
        metadatas
      });
    }
  }

  async hybridSearch(query, options = {}) {
    try {
      this.totalQueries++;
      
      const {
        limit = 10,
        threshold = 0.7,
        category = null,
        paper_id = null,
        includeChunks = true,
        includeCitations = false,
        rerank = true,
        diversityThreshold = 0.9
      } = options;

      // Check query cache
      const cacheKey = crypto.createHash('sha256').update(JSON.stringify({query, options})).digest('hex');
      const cachedResult = await this.redis.get(`query:${cacheKey}`);
      
      if (cachedResult) {
        this.cacheHitRate = (this.cacheHitRate * (this.totalQueries - 1) + 1) / this.totalQueries;
        return JSON.parse(cachedResult);
      }

      // Perform multi-level search
      const [mainResults, chunkResults, citationResults] = await Promise.all([
        this.searchCollection(this.collection, query, { limit: limit * 2, threshold, category, paper_id }),
        includeChunks ? this.searchCollection(this.chunksCollection, query, { limit: limit, threshold: threshold - 0.1 }) : [],
        includeCitations ? this.searchCollection(this.citationCollection, query, { limit: limit, threshold: threshold - 0.1 }) : []
      ]);

      // Merge and deduplicate results
      let combinedResults = this.mergeSearchResults(mainResults, chunkResults, citationResults);

      // Apply diversity filtering
      if (diversityThreshold < 1.0) {
        combinedResults = this.applyDiversityFilter(combinedResults, diversityThreshold);
      }

      // Rerank using cross-encoder if enabled
      if (rerank && combinedResults.length > 0) {
        combinedResults = await this.rerankResults(query, combinedResults);
      }

      // Limit final results
      combinedResults = combinedResults.slice(0, limit);

      // Cache result
      await this.redis.setex(`query:${cacheKey}`, 300, JSON.stringify(combinedResults)); // 5 min TTL

      logger.info(`Hybrid search completed: ${combinedResults.length} results for query "${query}"`);
      return combinedResults;
    } catch (error) {
      logger.error('Failed to perform hybrid search:', error);
      throw error;
    }
  }

  async searchDefenses(query, options = {}) {
    return this.hybridSearch(query, options);
  }

  async searchCollection(collection, query, options) {
    const queryEmbedding = await this.generateEmbedding(query);
    
    let whereClause = {};
    if (options.category) {
      whereClause.objection_category = options.category;
    }
    if (options.paper_id) {
      whereClause.paper_id = options.paper_id;
    }

    const results = await collection.query({
      queryEmbeddings: [queryEmbedding],
      nResults: options.limit,
      where: Object.keys(whereClause).length > 0 ? whereClause : undefined
    });

    const processedResults = [];
    if (results.ids && results.ids[0]) {
      for (let i = 0; i < results.ids[0].length; i++) {
        const distance = results.distances[0][i];
        const similarity = 1 - distance;

        if (similarity >= options.threshold) {
          processedResults.push({
            id: results.ids[0][i],
            similarity_score: similarity,
            metadata: results.metadatas[0][i],
            document: results.documents[0][i],
            collection_type: collection === this.collection ? 'main' : 
                           collection === this.chunksCollection ? 'chunk' : 'citation'
          });
        }
      }
    }

    return processedResults;
  }

  mergeSearchResults(mainResults, chunkResults, citationResults) {
    const allResults = [...mainResults, ...chunkResults, ...citationResults];
    
    // Group by parent document
    const groupedResults = new Map();
    
    allResults.forEach(result => {
      const parentId = result.metadata.parent_id || result.id;
      
      if (!groupedResults.has(parentId)) {
        groupedResults.set(parentId, {
          main: null,
          chunks: [],
          citations: [],
          maxSimilarity: 0
        });
      }
      
      const group = groupedResults.get(parentId);
      group.maxSimilarity = Math.max(group.maxSimilarity, result.similarity_score);
      
      if (result.collection_type === 'main') {
        group.main = result;
      } else if (result.collection_type === 'chunk') {
        group.chunks.push(result);
      } else if (result.collection_type === 'citation') {
        group.citations.push(result);
      }
    });

    // Convert back to flat results with enhanced metadata
    const mergedResults = [];
    
    groupedResults.forEach((group, parentId) => {
      const mainResult = group.main || group.chunks[0] || group.citations[0];
      
      if (mainResult) {
        mergedResults.push({
          ...mainResult,
          similarity_score: group.maxSimilarity,
          enhanced_metadata: {
            ...mainResult.metadata,
            chunk_count: group.chunks.length,
            citation_count: group.citations.length,
            best_chunks: group.chunks.slice(0, 3),
            relevant_citations: group.citations.slice(0, 2)
          }
        });
      }
    });

    return mergedResults.sort((a, b) => b.similarity_score - a.similarity_score);
  }

  applyDiversityFilter(results, threshold) {
    const filtered = [results[0]]; // Always include top result
    
    for (let i = 1; i < results.length; i++) {
      const candidate = results[i];
      let shouldInclude = true;
      
      for (const included of filtered) {
        const similarity = this.calculateTextSimilarity(
          candidate.document, 
          included.document
        );
        
        if (similarity > threshold) {
          shouldInclude = false;
          break;
        }
      }
      
      if (shouldInclude) {
        filtered.push(candidate);
      }
    }
    
    return filtered;
  }

  calculateTextSimilarity(text1, text2) {
    // Simple Jaccard similarity for diversity filtering
    const words1 = new Set(text1.toLowerCase().split(/\W+/));
    const words2 = new Set(text2.toLowerCase().split(/\W+/));
    
    const intersection = new Set([...words1].filter(x => words2.has(x)));
    const union = new Set([...words1, ...words2]);
    
    return intersection.size / union.size;
  }

  async rerankResults(query, results) {
    // Implement cross-encoder reranking for better relevance
    // This is a placeholder - in production you'd use a proper cross-encoder model
    try {
      const rerankPromises = results.map(async (result, index) => {
        const contextualScore = await this.calculateContextualRelevance(query, result.document);
        return {
          ...result,
          similarity_score: (result.similarity_score * 0.7) + (contextualScore * 0.3),
          original_rank: index
        };
      });

      const rerankedResults = await Promise.all(rerankPromises);
      return rerankedResults.sort((a, b) => b.similarity_score - a.similarity_score);
    } catch (error) {
      logger.warn('Reranking failed, returning original results:', error);
      return results;
    }
  }

  async calculateContextualRelevance(query, document) {
    // Simplified contextual relevance calculation
    // In production, this would use a cross-encoder model
    const queryWords = query.toLowerCase().split(/\W+/);
    const docWords = document.toLowerCase().split(/\W+/);
    
    let matches = 0;
    queryWords.forEach(word => {
      if (docWords.includes(word)) {
        matches++;
      }
    });
    
    return matches / queryWords.length;
  }

  startPerformanceMonitoring() {
    setInterval(() => {
      logger.info('Vector DB Performance Stats:', {
        cache_hit_rate: (this.cacheHitRate * 100).toFixed(2) + '%',
        total_queries: this.totalQueries,
        memory_cache_size: this.embeddingCache.size,
        max_cache_size: this.maxCacheSize
      });
    }, 300000); // Log every 5 minutes
  }

  async getCollectionStats() {
    try {
      const [mainCount, chunkCount, citationCount] = await Promise.all([
        this.collection.count(),
        this.chunksCollection.count(),
        this.citationCollection.count()
      ]);

      return {
        total_entries: mainCount,
        total_chunks: chunkCount,
        total_citations: citationCount,
        cache_hit_rate: (this.cacheHitRate * 100).toFixed(2) + '%',
        total_queries: this.totalQueries,
        embedding_model: 'text-embedding-3-large',
        features: [
          'semantic_chunking',
          'citation_extraction',
          'hybrid_search',
          'diversity_filtering',
          'result_reranking',
          'distributed_caching'
        ],
        last_updated: new Date().toISOString()
      };
    } catch (error) {
      logger.error('Failed to get enhanced stats:', error);
      throw error;
    }
  }

  // Legacy methods for backward compatibility
  async updateDefense(id, updatedEntry) {
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }

      // Delete existing entry
      await this.collection.delete({ ids: [id] });

      // Add updated entry
      await this.addDefense({ ...updatedEntry, id });

      logger.info(`Updated defense entry in vector database: ${id}`);
      return { success: true, id };
    } catch (error) {
      logger.error('Failed to update defense in vector database:', error);
      throw error;
    }
  }

  async deleteDefense(id) {
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }

      await this.collection.delete({ ids: [id] });

      logger.info(`Deleted defense entry from vector database: ${id}`);
      return { success: true, id };
    } catch (error) {
      logger.error('Failed to delete defense from vector database:', error);
      throw error;
    }
  }

  async batchAddDefenses(defenseEntries) {
    try {
      if (!this.isInitialized) {
        await this.initialize();
      }

      const ids = [];
      const embeddings = [];
      const documents = [];
      const metadatas = [];

      for (const entry of defenseEntries) {
        const combinedText = `${entry.objection_text} ${entry.response_text}`;
        const embedding = await this.generateEmbedding(combinedText);

        ids.push(entry.id);
        embeddings.push(embedding);
        documents.push(combinedText);
        metadatas.push({
          ...entry.metadata,
          objection_text: entry.objection_text,
          response_text: entry.response_text,
          created_at: new Date().toISOString()
        });
      }

      await this.collection.add({
        ids,
        embeddings,
        documents,
        metadatas
      });

      logger.info(`Batch added ${defenseEntries.length} defense entries to vector database`);
      return { success: true, count: defenseEntries.length };
    } catch (error) {
      logger.error('Failed to batch add defenses to vector database:', error);
      throw error;
    }
  }
}

module.exports = new VectorDatabaseService();