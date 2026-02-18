const logger = require('./logger');
const db = require('../database/connection');
const { diff } = require('deep-diff');

/**
 * Defense Matrix Versioning Service
 * Tracks changes, manages versions, and provides diff capabilities
 */
class DefenseMatrixVersioning {
  constructor() {
    this.maxVersionsPerEntry = 10; // Keep last 10 versions
  }
  
  /**
   * Create new version when defense entry is modified
   */
  async createVersion(entryId, newData, userId, changeType = 'update') {
    const trx = await db.transaction();
    
    try {
      // Get current entry
      const currentEntry = await trx('defense_entries')
        .where('id', entryId)
        .first();
        
      if (!currentEntry) {
        throw new Error(`Defense entry ${entryId} not found`);
      }
      
      // Get current version number
      const lastVersion = await trx('defense_entry_versions')
        .where('entry_id', entryId)
        .orderBy('version_number', 'desc')
        .first();
        
      const nextVersion = lastVersion ? lastVersion.version_number + 1 : 1;
      
      // Calculate diff
      const oldData = {
        objection_text: currentEntry.objection_text,
        response_text: currentEntry.response_text,
        confidence_level: currentEntry.confidence_level,
        supporting_evidence: currentEntry.supporting_evidence,
        objection_category: currentEntry.objection_category
      };
      
      const changes = diff(oldData, newData) || [];
      
      // Create version record
      await trx('defense_entry_versions').insert({
        id: require('uuid').v4(),
        entry_id: entryId,
        version_number: nextVersion,
        previous_data: JSON.stringify(oldData),
        new_data: JSON.stringify(newData),
        changes: JSON.stringify(changes),
        change_type: changeType,
        changed_by: userId,
        change_summary: this.generateChangeSummary(changes),
        created_at: new Date()
      });
      
      // Update the main entry
      await trx('defense_entries')
        .where('id', entryId)
        .update({
          ...newData,
          updated_at: new Date(),
          version: nextVersion
        });
      
      // Cleanup old versions
      await this.cleanupOldVersions(entryId, trx);
      
      await trx.commit();
      
      logger.info(`Created version ${nextVersion} for defense entry ${entryId}`);
      
      return {
        version: nextVersion,
        changes: changes.length,
        summary: this.generateChangeSummary(changes)
      };
      
    } catch (error) {
      await trx.rollback();
      logger.error(`Failed to create version for entry ${entryId}: ${error.message}`);
      throw error;
    }
  }
  
  /**
   * Get version history for an entry
   */
  async getVersionHistory(entryId, limit = 10) {
    try {
      const versions = await db('defense_entry_versions')
        .where('entry_id', entryId)
        .orderBy('version_number', 'desc')
        .limit(limit)
        .select([
          'id',
          'version_number',
          'change_type',
          'change_summary',
          'changed_by',
          'created_at'
        ]);
      
      // Get user names for changed_by
      const userIds = [...new Set(versions.map(v => v.changed_by).filter(Boolean))];
      const users = await db('users')
        .whereIn('id', userIds)
        .select('id', 'name', 'email');
        
      const userMap = users.reduce((map, user) => {
        map[user.id] = user;
        return map;
      }, {});
      
      return versions.map(version => ({
        ...version,
        user: userMap[version.changed_by] || null
      }));
      
    } catch (error) {
      logger.error(`Failed to get version history for entry ${entryId}: ${error.message}`);
      throw error;
    }
  }
  
  /**
   * Get specific version details
   */
  async getVersion(entryId, versionNumber) {
    try {
      const version = await db('defense_entry_versions')
        .where('entry_id', entryId)
        .where('version_number', versionNumber)
        .first();
        
      if (!version) {
        throw new Error(`Version ${versionNumber} not found for entry ${entryId}`);
      }
      
      return {
        id: version.id,
        version_number: version.version_number,
        previous_data: JSON.parse(version.previous_data),
        new_data: JSON.parse(version.new_data),
        changes: JSON.parse(version.changes),
        change_type: version.change_type,
        change_summary: version.change_summary,
        changed_by: version.changed_by,
        created_at: version.created_at
      };
      
    } catch (error) {
      logger.error(`Failed to get version ${versionNumber} for entry ${entryId}: ${error.message}`);
      throw error;
    }
  }
  
  /**
   * Compare two versions and generate detailed diff
   */
  async compareVersions(entryId, version1, version2) {
    try {
      const [v1, v2] = await Promise.all([
        this.getVersionData(entryId, version1),
        this.getVersionData(entryId, version2)
      ]);
      
      const changes = diff(v1, v2) || [];
      
      return {
        version1,
        version2,
        changes: this.formatChangesForDisplay(changes),
        summary: this.generateComparisonSummary(changes, version1, version2)
      };
      
    } catch (error) {
      logger.error(`Failed to compare versions ${version1} and ${version2} for entry ${entryId}: ${error.message}`);
      throw error;
    }
  }
  
  /**
   * Revert entry to specific version
   */
  async revertToVersion(entryId, versionNumber, userId) {
    const trx = await db.transaction();
    
    try {
      // Get target version data
      const targetVersion = await trx('defense_entry_versions')
        .where('entry_id', entryId)
        .where('version_number', versionNumber)
        .first();
        
      if (!targetVersion) {
        throw new Error(`Version ${versionNumber} not found for entry ${entryId}`);
      }
      
      const revertData = JSON.parse(targetVersion.new_data);
      
      // Create new version with reverted data
      await this.createVersion(entryId, revertData, userId, 'revert');
      
      await trx.commit();
      
      logger.info(`Reverted entry ${entryId} to version ${versionNumber}`);
      
      return {
        success: true,
        reverted_to: versionNumber,
        message: `Successfully reverted to version ${versionNumber}`
      };
      
    } catch (error) {
      await trx.rollback();
      logger.error(`Failed to revert entry ${entryId} to version ${versionNumber}: ${error.message}`);
      throw error;
    }
  }
  
  /**
   * Get version data (handles both versioned and current data)
   */
  async getVersionData(entryId, versionNumber) {
    if (versionNumber === 'current' || versionNumber === 0) {
      // Get current entry data
      const entry = await db('defense_entries')
        .where('id', entryId)
        .first();
        
      return {
        objection_text: entry.objection_text,
        response_text: entry.response_text,
        confidence_level: entry.confidence_level,
        supporting_evidence: entry.supporting_evidence,
        objection_category: entry.objection_category
      };
    } else {
      // Get specific version data
      const version = await this.getVersion(entryId, versionNumber);
      return version.new_data;
    }
  }
  
  /**
   * Generate human-readable change summary
   */
  generateChangeSummary(changes) {
    if (!changes || changes.length === 0) {
      return 'No changes detected';
    }
    
    const summaries = [];
    
    changes.forEach(change => {
      switch (change.kind) {
        case 'N': // New value
          summaries.push(`Added ${change.path ? change.path.join('.') : 'field'}`);
          break;
        case 'D': // Deleted value
          summaries.push(`Removed ${change.path ? change.path.join('.') : 'field'}`);
          break;
        case 'E': // Edited value
          const field = change.path ? change.path.join('.') : 'field';
          if (field === 'objection_text') {
            summaries.push('Modified objection text');
          } else if (field === 'response_text') {
            summaries.push('Modified response text');
          } else if (field === 'confidence_level') {
            summaries.push(`Updated confidence from ${change.lhs} to ${change.rhs}`);
          } else {
            summaries.push(`Modified ${field}`);
          }
          break;
        case 'A': // Array change
          summaries.push(`Updated ${change.path ? change.path.join('.') : 'array'}`);
          break;
      }
    });
    
    return summaries.slice(0, 3).join(', ') + (summaries.length > 3 ? '...' : '');
  }
  
  /**
   * Generate comparison summary
   */
  generateComparisonSummary(changes, version1, version2) {
    const changeCount = changes.length;
    if (changeCount === 0) {
      return `No differences between version ${version1} and ${version2}`;
    }
    
    const summary = this.generateChangeSummary(changes);
    return `${changeCount} change${changeCount > 1 ? 's' : ''} between version ${version1} and ${version2}: ${summary}`;
  }
  
  /**
   * Format changes for display in UI
   */
  formatChangesForDisplay(changes) {
    return changes.map(change => {
      const path = change.path ? change.path.join('.') : '';
      
      switch (change.kind) {
        case 'N':
          return {
            type: 'added',
            field: path,
            value: change.rhs,
            display: `+ Added ${path}: ${this.truncateValue(change.rhs)}`
          };
        case 'D':
          return {
            type: 'removed',
            field: path,
            value: change.lhs,
            display: `- Removed ${path}: ${this.truncateValue(change.lhs)}`
          };
        case 'E':
          return {
            type: 'modified',
            field: path,
            oldValue: change.lhs,
            newValue: change.rhs,
            display: `~ Modified ${path}: ${this.truncateValue(change.lhs)} → ${this.truncateValue(change.rhs)}`
          };
        case 'A':
          return {
            type: 'array_change',
            field: path,
            index: change.index,
            item: change.item,
            display: `≈ Array change in ${path}[${change.index}]`
          };
        default:
          return {
            type: 'unknown',
            display: `Unknown change type: ${change.kind}`
          };
      }
    });
  }
  
  /**
   * Truncate long values for display
   */
  truncateValue(value, maxLength = 50) {
    const str = typeof value === 'string' ? value : JSON.stringify(value);
    return str.length > maxLength ? str.substring(0, maxLength) + '...' : str;
  }
  
  /**
   * Cleanup old versions
   */
  async cleanupOldVersions(entryId, trx = db) {
    try {
      // Count versions
      const versionCount = await trx('defense_entry_versions')
        .where('entry_id', entryId)
        .count('id as count')
        .first();
        
      const count = parseInt(versionCount.count);
      
      if (count > this.maxVersionsPerEntry) {
        // Delete oldest versions beyond the limit
        const toDelete = count - this.maxVersionsPerEntry;
        
        const oldestVersions = await trx('defense_entry_versions')
          .where('entry_id', entryId)
          .orderBy('version_number', 'asc')
          .limit(toDelete)
          .select('id');
          
        const idsToDelete = oldestVersions.map(v => v.id);
        
        await trx('defense_entry_versions')
          .whereIn('id', idsToDelete)
          .del();
          
        logger.info(`Cleaned up ${toDelete} old versions for entry ${entryId}`);
      }
      
    } catch (error) {
      logger.error(`Failed to cleanup old versions for entry ${entryId}: ${error.message}`);
      // Don't throw - cleanup is optional
    }
  }
  
  /**
   * Get version statistics for an entry
   */
  async getVersionStats(entryId) {
    try {
      const stats = await db('defense_entry_versions')
        .where('entry_id', entryId)
        .select([
          db.raw('COUNT(*) as total_versions'),
          db.raw('MAX(version_number) as latest_version'),
          db.raw('MIN(created_at) as first_version_date'),
          db.raw('MAX(created_at) as last_modified'),
          db.raw('COUNT(DISTINCT changed_by) as contributors')
        ])
        .first();
        
      const changeTypes = await db('defense_entry_versions')
        .where('entry_id', entryId)
        .select('change_type')
        .groupBy('change_type')
        .count('* as count');
        
      return {
        ...stats,
        change_types: changeTypes.reduce((acc, ct) => {
          acc[ct.change_type] = parseInt(ct.count);
          return acc;
        }, {})
      };
      
    } catch (error) {
      logger.error(`Failed to get version stats for entry ${entryId}: ${error.message}`);
      throw error;
    }
  }
}

module.exports = DefenseMatrixVersioning;
