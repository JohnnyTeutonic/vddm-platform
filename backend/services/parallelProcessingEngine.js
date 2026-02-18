const logger = require('./logger');
const EventEmitter = require('events');

/**
 * Parallel Processing Engine
 * Optimizes AI calls and database queries through intelligent batching and parallel execution
 */
class ParallelProcessingEngine extends EventEmitter {
  constructor(options = {}) {
    super();
    
    this.maxConcurrentAI = options.maxConcurrentAI || 3;
    this.maxConcurrentDB = options.maxConcurrentDB || 10;
    this.batchTimeout = options.batchTimeout || 2000; // 2 seconds
    this.maxBatchSize = options.maxBatchSize || 5;
    
    // Active pools
    this.aiPool = {
      active: 0,
      queue: [],
      processing: new Map()
    };
    
    this.dbPool = {
      active: 0,
      queue: [],
      processing: new Map()
    };
    
    // Batch processors
    this.aiBatcher = {
      pending: [],
      timeout: null
    };
    
    this.dbBatcher = {
      pending: [],
      timeout: null
    };
    
    // Performance tracking
    this.metrics = {
      ai_requests: { total: 0, parallel: 0, batched: 0, avg_time: 0 },
      db_requests: { total: 0, parallel: 0, batched: 0, avg_time: 0 }
    };
  }
  
  /**
   * Execute AI requests in parallel with intelligent batching
   */
  async executeAIParallel(requests) {
    const startTime = Date.now();
    const requestId = `ai_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    logger.info(`Starting parallel AI execution for ${requests.length} requests [${requestId}]`);
    
    try {
      // Group similar requests for batching
      const grouped = this.groupSimilarRequests(requests);
      const results = [];
      
      // Process groups in parallel
      const promises = grouped.map(group => this.processAIGroup(group, requestId));
      const groupResults = await Promise.allSettled(promises);
      
      // Flatten results maintaining original order
      const requestIndex = new Map();
      requests.forEach((req, idx) => {
        requestIndex.set(req.id || idx, idx);
      });
      
      groupResults.forEach(groupResult => {
        if (groupResult.status === 'fulfilled') {
          groupResult.value.forEach(result => {
            const originalIndex = requestIndex.get(result.originalId);
            results[originalIndex] = result;
          });
        } else {
          logger.error(`AI group processing failed: ${groupResult.reason}`);
        }
      });
      
      // Fill any gaps with errors
      for (let i = 0; i < requests.length; i++) {
        if (!results[i]) {
          results[i] = {
            error: 'Request failed during parallel processing',
            originalId: requests[i].id || i
          };
        }
      }
      
      const duration = Date.now() - startTime;
      this.updateMetrics('ai_requests', requests.length, duration, true);
      
      logger.info(`Completed parallel AI execution in ${duration}ms [${requestId}]`);
      this.emit('aiExecutionComplete', { requestId, duration, count: requests.length });
      
      return results;
      
    } catch (error) {
      logger.error(`Parallel AI execution failed [${requestId}]: ${error.message}`);
      throw error;
    }
  }
  
  /**
   * Execute database queries in parallel with connection pooling
   */
  async executeDBParallel(queries) {
    const startTime = Date.now();
    const requestId = `db_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    logger.info(`Starting parallel DB execution for ${queries.length} queries [${requestId}]`);
    
    try {
      // Analyze query dependencies
      const { independent, dependent } = this.analyzeQueryDependencies(queries);
      const results = new Array(queries.length);
      
      // Execute independent queries in parallel
      if (independent.length > 0) {
        const independentPromises = independent.map(query => 
          this.executeDBWithPool(query, requestId)
        );
        
        const independentResults = await Promise.allSettled(independentPromises);
        
        independentResults.forEach((result, idx) => {
          const query = independent[idx];
          const originalIndex = queries.findIndex(q => q.id === query.id);
          
          if (result.status === 'fulfilled') {
            results[originalIndex] = result.value;
          } else {
            results[originalIndex] = {
              error: result.reason.message,
              query: query.sql
            };
          }
        });
      }
      
      // Execute dependent queries in order (but still optimize where possible)
      for (const query of dependent) {
        const originalIndex = queries.findIndex(q => q.id === query.id);
        
        try {
          // Check if dependencies are met
          const dependencyResults = query.dependencies.map(depId => {
            const depIndex = queries.findIndex(q => q.id === depId);
            return results[depIndex];
          });
          
          if (dependencyResults.some(dep => !dep || dep.error)) {
            results[originalIndex] = {
              error: 'Dependency query failed',
              dependencies: query.dependencies
            };
            continue;
          }
          
          // Execute with dependency data
          const enrichedQuery = this.enrichQueryWithDependencies(query, dependencyResults);
          results[originalIndex] = await this.executeDBWithPool(enrichedQuery, requestId);
          
        } catch (error) {
          results[originalIndex] = {
            error: error.message,
            query: query.sql
          };
        }
      }
      
      const duration = Date.now() - startTime;
      this.updateMetrics('db_requests', queries.length, duration, true);
      
      logger.info(`Completed parallel DB execution in ${duration}ms [${requestId}]`);
      this.emit('dbExecutionComplete', { requestId, duration, count: queries.length });
      
      return results;
      
    } catch (error) {
      logger.error(`Parallel DB execution failed [${requestId}]: ${error.message}`);
      throw error;
    }
  }
  
  /**
   * Batch AI requests for efficiency
   */
  async batchAIRequest(request) {
    return new Promise((resolve, reject) => {
      const batchItem = {
        request,
        resolve,
        reject,
        timestamp: Date.now()
      };
      
      this.aiBatcher.pending.push(batchItem);
      
      // Start batch timeout if not already running
      if (!this.aiBatcher.timeout) {
        this.aiBatcher.timeout = setTimeout(() => {
          this.processPendingAIBatch();
        }, this.batchTimeout);
      }
      
      // Process immediately if batch is full
      if (this.aiBatcher.pending.length >= this.maxBatchSize) {
        clearTimeout(this.aiBatcher.timeout);
        this.processPendingAIBatch();
      }
    });
  }
  
  /**
   * Process pending AI batch
   */
  async processPendingAIBatch() {
    const batch = this.aiBatcher.pending.splice(0);
    this.aiBatcher.timeout = null;
    
    if (batch.length === 0) return;
    
    try {
      const requests = batch.map(item => item.request);
      const results = await this.executeAIParallel(requests);
      
      // Resolve individual promises
      batch.forEach((item, idx) => {
        if (results[idx] && !results[idx].error) {
          item.resolve(results[idx]);
        } else {
          item.reject(new Error(results[idx]?.error || 'Batch processing failed'));
        }
      });
      
      this.updateMetrics('ai_requests', batch.length, 0, false, true);
      
    } catch (error) {
      // Reject all promises in batch
      batch.forEach(item => item.reject(error));
    }
  }
  
  /**
   * Group similar AI requests for batching
   */
  groupSimilarRequests(requests) {
    const groups = new Map();
    
    requests.forEach((request, idx) => {
      const key = `${request.provider || 'default'}_${request.type || 'general'}`;
      
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      
      groups.get(key).push({
        ...request,
        originalId: request.id || idx,
        originalIndex: idx
      });
    });
    
    return Array.from(groups.values());
  }
  
  /**
   * Process AI group with concurrency control
   */
  async processAIGroup(group, requestId) {
    const promises = group.map(request => 
      this.executeAIWithPool(request, requestId)
    );
    
    const results = await Promise.allSettled(promises);
    
    return results.map((result, idx) => {
      const request = group[idx];
      
      if (result.status === 'fulfilled') {
        return {
          ...result.value,
          originalId: request.originalId
        };
      } else {
        return {
          error: result.reason.message,
          originalId: request.originalId
        };
      }
    });
  }
  
  /**
   * Execute AI request with pool management
   */
  async executeAIWithPool(request, requestId) {
    return new Promise((resolve, reject) => {
      const poolItem = {
        request,
        resolve,
        reject,
        requestId,
        timestamp: Date.now()
      };
      
      if (this.aiPool.active < this.maxConcurrentAI) {
        this.processAIRequest(poolItem);
      } else {
        this.aiPool.queue.push(poolItem);
      }
    });
  }
  
  /**
   * Process individual AI request
   */
  async processAIRequest(poolItem) {
    const { request, resolve, reject, requestId } = poolItem;
    const requestKey = `${requestId}_${Date.now()}_${Math.random()}`;
    
    this.aiPool.active++;
    this.aiPool.processing.set(requestKey, poolItem);
    
    try {
      // Import AI service dynamically to avoid circular dependencies
      const ResilientAIService = require('./resilientAIService');
      const aiService = new ResilientAIService();
      
      const result = await aiService.executeWithFallback(
        request.provider || 'openai',
        request.prompt,
        request.options || {}
      );
      
      resolve(result);
      
    } catch (error) {
      reject(error);
    } finally {
      this.aiPool.active--;
      this.aiPool.processing.delete(requestKey);
      
      // Process next item in queue
      if (this.aiPool.queue.length > 0) {
        const nextItem = this.aiPool.queue.shift();
        setImmediate(() => this.processAIRequest(nextItem));
      }
    }
  }
  
  /**
   * Execute DB query with pool management
   */
  async executeDBWithPool(query, requestId) {
    return new Promise((resolve, reject) => {
      const poolItem = {
        query,
        resolve,
        reject,
        requestId,
        timestamp: Date.now()
      };
      
      if (this.dbPool.active < this.maxConcurrentDB) {
        this.processDBQuery(poolItem);
      } else {
        this.dbPool.queue.push(poolItem);
      }
    });
  }
  
  /**
   * Process individual DB query
   */
  async processDBQuery(poolItem) {
    const { query, resolve, reject, requestId } = poolItem;
    const queryKey = `${requestId}_${Date.now()}_${Math.random()}`;
    
    this.dbPool.active++;
    this.dbPool.processing.set(queryKey, poolItem);
    
    try {
      const db = require('../database/connection');
      
      let result;
      if (query.type === 'select') {
        result = await db.raw(query.sql, query.bindings || []);
      } else if (query.type === 'insert') {
        result = await db.raw(query.sql, query.bindings || []);
      } else if (query.type === 'update') {
        result = await db.raw(query.sql, query.bindings || []);
      } else if (query.type === 'delete') {
        result = await db.raw(query.sql, query.bindings || []);
      } else {
        // Use knex query builder
        result = await query.execute(db);
      }
      
      resolve(result);
      
    } catch (error) {
      reject(error);
    } finally {
      this.dbPool.active--;
      this.dbPool.processing.delete(queryKey);
      
      // Process next item in queue
      if (this.dbPool.queue.length > 0) {
        const nextItem = this.dbPool.queue.shift();
        setImmediate(() => this.processDBQuery(nextItem));
      }
    }
  }
  
  /**
   * Analyze query dependencies
   */
  analyzeQueryDependencies(queries) {
    const independent = [];
    const dependent = [];
    
    queries.forEach(query => {
      if (!query.dependencies || query.dependencies.length === 0) {
        independent.push(query);
      } else {
        dependent.push(query);
      }
    });
    
    // Sort dependent queries by dependency depth
    dependent.sort((a, b) => {
      const aDepth = this.calculateDependencyDepth(a, queries);
      const bDepth = this.calculateDependencyDepth(b, queries);
      return aDepth - bDepth;
    });
    
    return { independent, dependent };
  }
  
  /**
   * Calculate dependency depth for query ordering
   */
  calculateDependencyDepth(query, allQueries, visited = new Set()) {
    if (visited.has(query.id)) {
      return 0; // Circular dependency - treat as depth 0
    }
    
    if (!query.dependencies || query.dependencies.length === 0) {
      return 0;
    }
    
    visited.add(query.id);
    
    let maxDepth = 0;
    for (const depId of query.dependencies) {
      const depQuery = allQueries.find(q => q.id === depId);
      if (depQuery) {
        const depth = 1 + this.calculateDependencyDepth(depQuery, allQueries, visited);
        maxDepth = Math.max(maxDepth, depth);
      }
    }
    
    visited.delete(query.id);
    return maxDepth;
  }
  
  /**
   * Enrich query with dependency results
   */
  enrichQueryWithDependencies(query, dependencyResults) {
    const enrichedQuery = { ...query };
    
    // Replace placeholders in SQL with dependency data
    if (query.sql && dependencyResults.length > 0) {
      let enrichedSql = query.sql;
      let enrichedBindings = [...(query.bindings || [])];
      
      query.dependencies.forEach((depId, idx) => {
        const depResult = dependencyResults[idx];
        if (depResult && !depResult.error) {
          // Replace dependency placeholders
          const placeholder = `__DEP_${depId}__`;
          if (enrichedSql.includes(placeholder)) {
            // Assume single value result for now
            const value = Array.isArray(depResult) && depResult.length > 0 ? 
              depResult[0].id : depResult.id;
            enrichedSql = enrichedSql.replace(placeholder, '?');
            enrichedBindings.push(value);
          }
        }
      });
      
      enrichedQuery.sql = enrichedSql;
      enrichedQuery.bindings = enrichedBindings;
    }
    
    return enrichedQuery;
  }
  
  /**
   * Update performance metrics
   */
  updateMetrics(type, count, duration, isParallel = false, isBatched = false) {
    const metric = this.metrics[type];
    
    metric.total += count;
    if (isParallel) metric.parallel += count;
    if (isBatched) metric.batched += count;
    
    // Update rolling average time
    const newAvg = (metric.avg_time * (metric.total - count) + duration) / metric.total;
    metric.avg_time = Math.round(newAvg);
  }
  
  /**
   * Get performance metrics
   */
  getMetrics() {
    return {
      ...this.metrics,
      pools: {
        ai: {
          active: this.aiPool.active,
          queued: this.aiPool.queue.length,
          processing: this.aiPool.processing.size
        },
        db: {
          active: this.dbPool.active,
          queued: this.dbPool.queue.length,
          processing: this.dbPool.processing.size
        }
      },
      batchers: {
        ai_pending: this.aiBatcher.pending.length,
        db_pending: this.dbBatcher.pending.length
      }
    };
  }
  
  /**
   * Clear all queues and reset pools
   */
  reset() {
    // Clear AI pool
    this.aiPool.queue.forEach(item => 
      item.reject(new Error('Pool reset'))
    );
    this.aiPool.queue = [];
    
    // Clear DB pool
    this.dbPool.queue.forEach(item => 
      item.reject(new Error('Pool reset'))
    );
    this.dbPool.queue = [];
    
    // Clear batchers
    if (this.aiBatcher.timeout) {
      clearTimeout(this.aiBatcher.timeout);
      this.aiBatcher.timeout = null;
    }
    this.aiBatcher.pending.forEach(item => 
      item.reject(new Error('Batcher reset'))
    );
    this.aiBatcher.pending = [];
    
    logger.info('Parallel processing engine reset');
  }
}

module.exports = ParallelProcessingEngine;
