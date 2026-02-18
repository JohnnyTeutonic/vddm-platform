const logger = require('./logger');
const db = require('../database/connection');
const fs = require('fs').promises;
const path = require('path');
const archiver = require('archiver');

/**
 * Data Management Service
 * Handles cleanup, archival, and lifecycle management of VDDM data
 */
class DataManagement {
  constructor(options = {}) {
    this.retentionPolicies = {
      // Active research data - keep indefinitely
      defense_matrices: { retention_days: null, archive_after_days: 365 },
      defense_entries: { retention_days: null, archive_after_days: 365 },
      
      // Operational data - configurable retention
      ai_requests: { retention_days: 90, archive_after_days: 30 },
      cached_ai_responses: { retention_days: 30, archive_after_days: 7 },
      citation_validations: { retention_days: 180, archive_after_days: 90 },
      
      // Logs and temporary data - shorter retention
      system_logs: { retention_days: 30, archive_after_days: 7 },
      user_sessions: { retention_days: 7, archive_after_days: null },
      export_files: { retention_days: 7, archive_after_days: null },
      
      // Version history - longer retention
      defense_entry_versions: { retention_days: 730, archive_after_days: 365 },
      matrix_versions: { retention_days: 730, archive_after_days: 365 },
      
      // Analytics and feedback - medium retention
      user_feedback: { retention_days: 365, archive_after_days: 90 },
      quality_assessments: { retention_days: 365, archive_after_days: 90 }
    };
    
    this.archiveDirectory = options.archiveDirectory || './data/archives';
    this.exportDirectory = options.exportDirectory || './data/exports';
    this.tempDirectory = options.tempDirectory || './data/temp';
    
    this.compressionLevel = options.compressionLevel || 9;
    this.maxArchiveSize = options.maxArchiveSize || 100 * 1024 * 1024; // 100MB
    
    // Performance tracking
    this.lastCleanup = null;
    this.cleanupStats = {
      records_deleted: 0,
      records_archived: 0,
      bytes_freed: 0,
      archives_created: 0
    };
    
    this.initializeDirectories();
  }
  
  /**
   * Initialize required directories
   */
  async initializeDirectories() {
    const dirs = [this.archiveDirectory, this.exportDirectory, this.tempDirectory];
    
    for (const dir of dirs) {
      try {
        await fs.mkdir(dir, { recursive: true });
      } catch (error) {
        logger.error(`Failed to create directory ${dir}: ${error.message}`);
      }
    }
  }
  
  /**
   * Run comprehensive data cleanup
   */
  async runCleanup(options = {}) {
    const startTime = Date.now();
    const dryRun = options.dryRun || false;
    
    logger.info(`Starting data cleanup ${dryRun ? '(DRY RUN)' : '(LIVE)'}`);
    
    const results = {
      tables_processed: 0,
      records_deleted: 0,
      records_archived: 0,
      bytes_freed: 0,
      archives_created: 0,
      errors: [],
      duration: 0
    };
    
    try {
      for (const [tableName, policy] of Object.entries(this.retentionPolicies)) {
        try {
          logger.info(`Processing table: ${tableName}`);
          
          const tableResult = await this.processTable(tableName, policy, dryRun);
          
          results.tables_processed++;
          results.records_deleted += tableResult.deleted;
          results.records_archived += tableResult.archived;
          results.bytes_freed += tableResult.bytes_freed;
          results.archives_created += tableResult.archives_created;
          
          logger.info(`Table ${tableName}: ${tableResult.deleted} deleted, ${tableResult.archived} archived`);
          
        } catch (error) {
          logger.error(`Error processing table ${tableName}: ${error.message}`);
          results.errors.push({
            table: tableName,
            error: error.message
          });
        }
      }
      
      // Cleanup temporary files
      const tempResult = await this.cleanupTempFiles(dryRun);
      results.bytes_freed += tempResult.bytes_freed;
      
      // Cleanup old exports
      const exportResult = await this.cleanupOldExports(dryRun);
      results.bytes_freed += exportResult.bytes_freed;
      
      // Update stats
      if (!dryRun) {
        this.updateCleanupStats(results);
      }
      
      results.duration = Date.now() - startTime;
      this.lastCleanup = new Date();
      
      logger.info(`Data cleanup completed in ${results.duration}ms: ${results.records_deleted} deleted, ${results.records_archived} archived, ${Math.round(results.bytes_freed / 1024 / 1024)}MB freed`);
      
      return results;
      
    } catch (error) {
      logger.error(`Data cleanup failed: ${error.message}`);
      throw error;
    }
  }
  
  /**
   * Process individual table according to retention policy
   */
  async processTable(tableName, policy, dryRun = false) {
    const result = {
      deleted: 0,
      archived: 0,
      bytes_freed: 0,
      archives_created: 0
    };
    
    // Check if table exists
    const exists = await this.tableExists(tableName);
    if (!exists) {
      logger.warn(`Table ${tableName} does not exist, skipping`);
      return result;
    }
    
    // Archive old records first (if policy specifies)
    if (policy.archive_after_days) {
      const archiveResult = await this.archiveOldRecords(tableName, policy.archive_after_days, dryRun);
      result.archived = archiveResult.archived;
      result.archives_created = archiveResult.archives_created;
      result.bytes_freed += archiveResult.bytes_freed;
    }
    
    // Delete expired records (if policy specifies)
    if (policy.retention_days) {
      const deleteResult = await this.deleteExpiredRecords(tableName, policy.retention_days, dryRun);
      result.deleted = deleteResult.deleted;
      result.bytes_freed += deleteResult.bytes_freed;
    }
    
    return result;
  }
  
  /**
   * Archive old records
   */
  async archiveOldRecords(tableName, archiveAfterDays, dryRun = false) {
    const cutoffDate = new Date(Date.now() - (archiveAfterDays * 24 * 60 * 60 * 1000));
    
    let dateColumn = 'created_at';
    // Handle tables with different date columns
    if (tableName.includes('updated') || tableName === 'defense_entries') {
      dateColumn = 'updated_at';
    } else if (tableName === 'user_sessions') {
      dateColumn = 'last_activity';
    }
    
    // Get records to archive
    const recordsToArchive = await db(tableName)
      .where(dateColumn, '<', cutoffDate)
      .select('*');
      
    if (recordsToArchive.length === 0) {
      return { archived: 0, archives_created: 0, bytes_freed: 0 };
    }
    
    logger.info(`Found ${recordsToArchive.length} records to archive in ${tableName}`);
    
    if (dryRun) {
      return { 
        archived: recordsToArchive.length, 
        archives_created: Math.ceil(recordsToArchive.length / 1000),
        bytes_freed: this.estimateRecordSize(recordsToArchive)
      };
    }
    
    // Create archives in batches
    const batchSize = 1000;
    const batches = [];
    
    for (let i = 0; i < recordsToArchive.length; i += batchSize) {
      batches.push(recordsToArchive.slice(i, i + batchSize));
    }
    
    let totalArchived = 0;
    let archivesCreated = 0;
    let bytesFreed = 0;
    
    for (const batch of batches) {
      try {
        const archivePath = await this.createArchiveFile(tableName, batch);
        const archiveSize = await this.getFileSize(archivePath);
        
        // Delete archived records from main table
        const recordIds = batch.map(record => record.id);
        const deleted = await db(tableName).whereIn('id', recordIds).del();
        
        totalArchived += deleted;
        archivesCreated++;
        bytesFreed += archiveSize;
        
        logger.info(`Archived ${deleted} records from ${tableName} to ${path.basename(archivePath)}`);
        
      } catch (error) {
        logger.error(`Failed to archive batch from ${tableName}: ${error.message}`);
      }
    }
    
    return { 
      archived: totalArchived, 
      archives_created: archivesCreated,
      bytes_freed: bytesFreed
    };
  }
  
  /**
   * Delete expired records
   */
  async deleteExpiredRecords(tableName, retentionDays, dryRun = false) {
    const cutoffDate = new Date(Date.now() - (retentionDays * 24 * 60 * 60 * 1000));
    
    let dateColumn = 'created_at';
    if (tableName.includes('updated') || tableName === 'defense_entries') {
      dateColumn = 'updated_at';
    } else if (tableName === 'user_sessions') {
      dateColumn = 'last_activity';
    }
    
    // Count records to delete
    const countResult = await db(tableName)
      .where(dateColumn, '<', cutoffDate)
      .count('id as count')
      .first();
      
    const recordCount = parseInt(countResult.count);
    
    if (recordCount === 0) {
      return { deleted: 0, bytes_freed: 0 };
    }
    
    logger.info(`Found ${recordCount} expired records to delete in ${tableName}`);
    
    if (dryRun) {
      return { 
        deleted: recordCount, 
        bytes_freed: recordCount * this.estimateAverageRecordSize(tableName)
      };
    }
    
    // Delete in batches to avoid locking
    const batchSize = 1000;
    let totalDeleted = 0;
    
    while (true) {
      const deleted = await db(tableName)
        .where(dateColumn, '<', cutoffDate)
        .limit(batchSize)
        .del();
        
      if (deleted === 0) break;
      
      totalDeleted += deleted;
      logger.info(`Deleted batch of ${deleted} records from ${tableName} (${totalDeleted}/${recordCount})`);
      
      // Small delay to avoid overwhelming the database
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    const bytesFreed = totalDeleted * this.estimateAverageRecordSize(tableName);
    
    return { deleted: totalDeleted, bytes_freed: bytesFreed };
  }
  
  /**
   * Create archive file from records
   */
  async createArchiveFile(tableName, records) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const archiveName = `${tableName}_${timestamp}_${records.length}records.zip`;
    const archivePath = path.join(this.archiveDirectory, archiveName);
    
    return new Promise((resolve, reject) => {
      const output = require('fs').createWriteStream(archivePath);
      const archive = archiver('zip', {
        zlib: { level: this.compressionLevel }
      });
      
      output.on('close', () => {
        logger.info(`Archive created: ${archiveName} (${archive.pointer()} bytes)`);
        resolve(archivePath);
      });
      
      output.on('error', reject);
      archive.on('error', reject);
      
      archive.pipe(output);
      
      // Add records as JSON file
      const jsonData = JSON.stringify(records, null, 2);
      archive.append(jsonData, { name: `${tableName}_records.json` });
      
      // Add metadata
      const metadata = {
        table: tableName,
        record_count: records.length,
        archived_at: new Date().toISOString(),
        schema_version: '1.0'
      };
      archive.append(JSON.stringify(metadata, null, 2), { name: 'metadata.json' });
      
      archive.finalize();
    });
  }
  
  /**
   * Cleanup temporary files
   */
  async cleanupTempFiles(dryRun = false) {
    let bytesFreed = 0;
    
    try {
      const tempFiles = await fs.readdir(this.tempDirectory);
      const cutoffTime = Date.now() - (24 * 60 * 60 * 1000); // 24 hours
      
      for (const file of tempFiles) {
        const filePath = path.join(this.tempDirectory, file);
        const stats = await fs.stat(filePath);
        
        if (stats.mtime.getTime() < cutoffTime) {
          if (!dryRun) {
            await fs.unlink(filePath);
          }
          bytesFreed += stats.size;
          logger.debug(`Cleaned temp file: ${file} (${stats.size} bytes)`);
        }
      }
      
      if (bytesFreed > 0) {
        logger.info(`Cleaned ${tempFiles.length} temp files, freed ${Math.round(bytesFreed / 1024)}KB`);
      }
      
    } catch (error) {
      logger.error(`Failed to cleanup temp files: ${error.message}`);
    }
    
    return { bytes_freed: bytesFreed };
  }
  
  /**
   * Cleanup old export files
   */
  async cleanupOldExports(dryRun = false) {
    let bytesFreed = 0;
    
    try {
      const exportFiles = await fs.readdir(this.exportDirectory);
      const cutoffTime = Date.now() - (7 * 24 * 60 * 60 * 1000); // 7 days
      
      for (const file of exportFiles) {
        const filePath = path.join(this.exportDirectory, file);
        const stats = await fs.stat(filePath);
        
        if (stats.mtime.getTime() < cutoffTime) {
          if (!dryRun) {
            await fs.unlink(filePath);
          }
          bytesFreed += stats.size;
          logger.debug(`Cleaned export file: ${file} (${stats.size} bytes)`);
        }
      }
      
      if (bytesFreed > 0) {
        logger.info(`Cleaned old exports, freed ${Math.round(bytesFreed / 1024)}KB`);
      }
      
    } catch (error) {
      logger.error(`Failed to cleanup export files: ${error.message}`);
    }
    
    return { bytes_freed: bytesFreed };
  }
  
  /**
   * Check if table exists
   */
  async tableExists(tableName) {
    try {
      const exists = await db.schema.hasTable(tableName);
      return exists;
    } catch (error) {
      logger.warn(`Could not check if table ${tableName} exists: ${error.message}`);
      return false;
    }
  }
  
  /**
   * Estimate size of records array
   */
  estimateRecordSize(records) {
    if (records.length === 0) return 0;
    
    const sample = records[0];
    const jsonSize = JSON.stringify(sample).length;
    return jsonSize * records.length;
  }
  
  /**
   * Estimate average record size for a table
   */
  estimateAverageRecordSize(tableName) {
    // Rough estimates based on table types
    const sizeEstimates = {
      defense_entries: 2048,      // Large text fields
      defense_matrices: 1024,     // Moderate size
      ai_requests: 1024,          // Moderate size
      cached_ai_responses: 2048,  // Large responses
      citation_validations: 1024, // Moderate size
      system_logs: 512,          // Smaller logs
      user_sessions: 256,        // Small session data
      defense_entry_versions: 4096, // Large version data
      user_feedback: 512,        // Moderate feedback
      quality_assessments: 256   // Small assessments
    };
    
    return sizeEstimates[tableName] || 512; // Default estimate
  }
  
  /**
   * Get file size in bytes
   */
  async getFileSize(filePath) {
    try {
      const stats = await fs.stat(filePath);
      return stats.size;
    } catch (error) {
      logger.warn(`Could not get size for file ${filePath}: ${error.message}`);
      return 0;
    }
  }
  
  /**
   * Update cleanup statistics
   */
  updateCleanupStats(results) {
    this.cleanupStats.records_deleted += results.records_deleted;
    this.cleanupStats.records_archived += results.records_archived;
    this.cleanupStats.bytes_freed += results.bytes_freed;
    this.cleanupStats.archives_created += results.archives_created;
  }
  
  /**
   * Get data management statistics
   */
  async getStatistics() {
    const stats = {
      cleanup_stats: { ...this.cleanupStats },
      last_cleanup: this.lastCleanup,
      retention_policies: this.retentionPolicies,
      directory_sizes: {}
    };
    
    // Get directory sizes
    const dirs = [this.archiveDirectory, this.exportDirectory, this.tempDirectory];
    
    for (const dir of dirs) {
      try {
        const size = await this.getDirectorySize(dir);
        stats.directory_sizes[path.basename(dir)] = size;
      } catch (error) {
        stats.directory_sizes[path.basename(dir)] = 0;
      }
    }
    
    // Get table sizes
    try {
      stats.table_sizes = await this.getTableSizes();
    } catch (error) {
      logger.warn(`Could not get table sizes: ${error.message}`);
      stats.table_sizes = {};
    }
    
    return stats;
  }
  
  /**
   * Get directory size recursively
   */
  async getDirectorySize(dirPath) {
    let totalSize = 0;
    
    try {
      const items = await fs.readdir(dirPath);
      
      for (const item of items) {
        const itemPath = path.join(dirPath, item);
        const stats = await fs.stat(itemPath);
        
        if (stats.isDirectory()) {
          totalSize += await this.getDirectorySize(itemPath);
        } else {
          totalSize += stats.size;
        }
      }
    } catch (error) {
      // Directory might not exist yet
    }
    
    return totalSize;
  }
  
  /**
   * Get approximate table sizes
   */
  async getTableSizes() {
    const sizes = {};
    
    for (const tableName of Object.keys(this.retentionPolicies)) {
      try {
        const exists = await this.tableExists(tableName);
        if (exists) {
          const result = await db(tableName).count('id as count').first();
          const recordCount = parseInt(result.count);
          const estimatedSize = recordCount * this.estimateAverageRecordSize(tableName);
          
          sizes[tableName] = {
            record_count: recordCount,
            estimated_size_bytes: estimatedSize,
            estimated_size_mb: Math.round(estimatedSize / 1024 / 1024 * 100) / 100
          };
        }
      } catch (error) {
        logger.warn(`Could not get size for table ${tableName}: ${error.message}`);
      }
    }
    
    return sizes;
  }
  
  /**
   * Configure retention policy for a table
   */
  setRetentionPolicy(tableName, retentionDays, archiveAfterDays = null) {
    this.retentionPolicies[tableName] = {
      retention_days: retentionDays,
      archive_after_days: archiveAfterDays
    };
    
    logger.info(`Updated retention policy for ${tableName}: ${retentionDays} days retention, ${archiveAfterDays || 'no'} archive`);
  }
  
  /**
   * Restore data from archive
   */
  async restoreFromArchive(archivePath, tableName) {
    logger.info(`Restoring data to ${tableName} from ${archivePath}`);
    
    // This would need to be implemented based on specific restore requirements
    // For now, just log the request
    logger.warn('Archive restore functionality not implemented yet');
    
    return {
      success: false,
      message: 'Archive restore not yet implemented'
    };
  }
}

module.exports = DataManagement;
