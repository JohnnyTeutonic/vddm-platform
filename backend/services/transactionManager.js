const db = require('../database/connection');
const logger = require('./logger');

/**
 * Database Transaction Manager
 * Provides atomic transaction support with proper error handling and rollback
 */
class TransactionManager {
  
  /**
   * Execute multiple operations in a single atomic transaction
   * @param {Function[]} operations - Array of functions that accept a transaction object
   * @param {Object} options - Transaction options
   * @returns {Array} - Results from all operations
   */
  static async executeTransaction(operations, options = {}) {
    const startTime = Date.now();
    const transactionId = `tx_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    
    logger.debug(`Starting transaction ${transactionId} with ${operations.length} operations`);
    
    const trx = await db.transaction();
    
    try {
      const results = [];
      
      for (let i = 0; i < operations.length; i++) {
        const operation = operations[i];
        
        if (typeof operation !== 'function') {
          throw new Error(`Operation ${i} is not a function`);
        }
        
        logger.debug(`Executing operation ${i + 1}/${operations.length} in transaction ${transactionId}`);
        
        const result = await operation(trx);
        results.push(result);
      }
      
      await trx.commit();
      
      const duration = Date.now() - startTime;
      logger.info(`Transaction ${transactionId} committed successfully (${duration}ms, ${operations.length} operations)`);
      
      return results;
      
    } catch (error) {
      await trx.rollback();
      
      const duration = Date.now() - startTime;
      logger.error(`Transaction ${transactionId} rolled back after ${duration}ms:`, error.message);
      
      throw new Error(`Transaction failed: ${error.message}`);
    }
  }
  
  /**
   * Execute a single operation with automatic transaction wrapping
   * @param {Function} operation - Function that accepts a transaction object
   * @returns {*} - Result from the operation
   */
  static async executeSingle(operation) {
    return (await this.executeTransaction([operation]))[0];
  }
  
  /**
   * Batch insert with transaction support and conflict handling
   * @param {string} tableName - Table to insert into
   * @param {Array} records - Records to insert
   * @param {Object} options - Insert options
   * @returns {Array} - Inserted record IDs
   */
  static async batchInsert(tableName, records, options = {}) {
    if (!Array.isArray(records) || records.length === 0) {
      throw new Error('Records must be a non-empty array');
    }
    
    const batchSize = options.batchSize || 1000;
    const onConflict = options.onConflict || 'ignore'; // 'ignore', 'update', or 'error'
    
    const results = [];
    
    // Process records in batches to avoid memory issues
    for (let i = 0; i < records.length; i += batchSize) {
      const batch = records.slice(i, i + batchSize);
      
      const batchResult = await this.executeTransaction([
        async (trx) => {
          let query = trx(tableName).insert(batch);
          
          if (onConflict === 'ignore') {
            query = query.onConflict().ignore();
          } else if (onConflict === 'update' && options.conflictColumns) {
            query = query.onConflict(options.conflictColumns).merge();
          }
          
          const ids = await query.returning('id');
          return ids;
        }
      ]);
      
      results.push(...batchResult[0]);
    }
    
    logger.info(`Batch insert completed: ${records.length} records into ${tableName}`);
    return results;
  }
  
  /**
   * Create or update records atomically
   * @param {string} tableName - Table name
   * @param {Array} records - Records to upsert
   * @param {Array} conflictColumns - Columns to check for conflicts
   * @returns {Array} - Results
   */
  static async upsert(tableName, records, conflictColumns) {
    if (!Array.isArray(records) || records.length === 0) {
      throw new Error('Records must be a non-empty array');
    }
    
    if (!Array.isArray(conflictColumns) || conflictColumns.length === 0) {
      throw new Error('Conflict columns must be specified for upsert');
    }
    
    return await this.executeTransaction([
      async (trx) => {
        return await trx(tableName)
          .insert(records)
          .onConflict(conflictColumns)
          .merge()
          .returning('*');
      }
    ]);
  }
  
  /**
   * Multi-table update with referential integrity checks
   * @param {Array} updates - Array of update operations
   * @returns {Array} - Update results
   */
  static async multiTableUpdate(updates) {
    return await this.executeTransaction(
      updates.map(update => async (trx) => {
        const { table, where, data, requireExists = true } = update;
        
        if (requireExists) {
          // Check if record exists first
          const exists = await trx(table).where(where).first();
          if (!exists) {
            throw new Error(`Record not found in table ${table} with conditions: ${JSON.stringify(where)}`);
          }
        }
        
        const result = await trx(table)
          .where(where)
          .update(data)
          .returning('*');
          
        return result;
      })
    );
  }
  
  /**
   * Safe record deletion with cascade handling
   * @param {string} tableName - Table to delete from
   * @param {Object} where - Where conditions
   * @param {Array} cascadeTables - Tables that should be cleaned up
   * @returns {Object} - Deletion results
   */
  static async safeDelete(tableName, where, cascadeTables = []) {
    return await this.executeTransaction([
      async (trx) => {
        // First get the record to be deleted
        const recordToDelete = await trx(tableName).where(where).first();
        
        if (!recordToDelete) {
          throw new Error(`Record not found in ${tableName}`);
        }
        
        const results = {
          deletedRecord: recordToDelete,
          cascadeResults: {}
        };
        
        // Handle cascade deletions
        for (const cascadeTable of cascadeTables) {
          const { table, foreignKey, onDelete = 'cascade' } = cascadeTable;
          
          if (onDelete === 'cascade') {
            const cascadeDeleted = await trx(table)
              .where(foreignKey, recordToDelete.id)
              .del()
              .returning('*');
              
            results.cascadeResults[table] = cascadeDeleted;
          } else if (onDelete === 'set_null') {
            const cascadeUpdated = await trx(table)
              .where(foreignKey, recordToDelete.id)
              .update({ [foreignKey]: null })
              .returning('*');
              
            results.cascadeResults[table] = cascadeUpdated;
          }
        }
        
        // Finally delete the main record
        await trx(tableName).where(where).del();
        
        return results;
      }
    ]);
  }
  
  /**
   * Database health check with transaction test
   * @returns {Object} - Health status
   */
  static async healthCheck() {
    const startTime = Date.now();
    
    try {
      // Test basic connectivity
      await db.raw('SELECT 1');
      
      // Test transaction functionality
      await this.executeTransaction([
        async (trx) => {
          await trx.raw('SELECT 1');
          return true;
        }
      ]);
      
      const duration = Date.now() - startTime;
      
      return {
        status: 'healthy',
        transactionSupport: true,
        responseTime: duration,
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      const duration = Date.now() - startTime;
      
      return {
        status: 'unhealthy',
        error: error.message,
        responseTime: duration,
        timestamp: new Date().toISOString()
      };
    }
  }
}

module.exports = TransactionManager;
