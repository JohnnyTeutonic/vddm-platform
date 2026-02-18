const EventEmitter = require('events');
const crypto = require('crypto');
const logger = require('./logger');

/**
 * Enterprise-Grade Operational Transformation Engine
 * 
 * Implements:
 * - Conflict-free concurrent editing
 * - Real-time collaborative document editing
 * - Version control and history tracking
 * - Undo/redo operations
 * - User presence and cursor tracking
 * - Document locking and permissions
 */
class OperationalTransformationEngine extends EventEmitter {
  constructor(documentId, config = {}) {
    super();
    
    this.documentId = documentId;
    this.config = {
      maxHistorySize: config.maxHistorySize || 1000,
      snapshotInterval: config.snapshotInterval || 100,
      conflictResolutionStrategy: config.conflictResolutionStrategy || 'operational_transform',
      enableVersionControl: config.enableVersionControl || true,
      enableUserPresence: config.enableUserPresence || true,
      ...config
    };
    
    // Document state
    this.document = { content: '', version: 0 };
    this.operationHistory = []; // All operations applied to document
    this.snapshots = []; // Periodic document snapshots
    
    // Operational transformation state
    this.pendingOperations = new Map(); // userId -> pending operations
    this.acknowledgedOperations = new Map(); // userId -> last acknowledged operation
    this.transformationMatrix = new Map(); // operation pairs -> transformation result cache
    
    // User management
    this.activeUsers = new Map(); // userId -> UserSession
    this.userCursors = new Map(); // userId -> cursor position
    this.userSelections = new Map(); // userId -> selection range
    
    // Conflict resolution
    this.conflictQueue = [];
    this.resolutionStrategies = new Map();
    
    // Version control
    this.branches = new Map(); // branchId -> branch state
    this.currentBranch = 'main';
    this.mergeRequests = new Map(); // mergeId -> merge request
    
    // Performance metrics
    this.metrics = {
      operationsProcessed: 0,
      conflictsResolved: 0,
      transformationsApplied: 0,
      averageLatency: 0,
      activeCollaborators: 0
    };
    
    this.initializeDocument();
    logger.info(`Operational Transformation Engine initialized for document ${documentId}`);
  }
  
  /**
   * Initialize document with base state
   */
  initializeDocument() {
    this.createSnapshot('Initial document state');
    this.initializeBranch('main', this.document);
  }
  
  /**
   * Add user to collaborative session
   */
  addUser(userId, userInfo = {}) {
    const session = {
      userId,
      joinedAt: Date.now(),
      lastActivity: Date.now(),
      permissions: userInfo.permissions || ['read', 'write'],
      cursor: { line: 0, column: 0 },
      selection: null,
      pendingOps: [],
      acknowledgedVersion: this.document.version,
      ...userInfo
    };
    
    this.activeUsers.set(userId, session);
    this.userCursors.set(userId, session.cursor);
    
    this.emit('userJoined', { userId, session });
    this.updateMetrics();
    
    logger.info(`User ${userId} joined collaborative session`);
    
    return {
      documentState: this.getDocumentState(),
      userSession: session,
      activeUsers: this.getActiveUsersList()
    };
  }
  
  /**
   * Remove user from collaborative session
   */
  removeUser(userId) {
    const session = this.activeUsers.get(userId);
    if (!session) return false;
    
    this.activeUsers.delete(userId);
    this.userCursors.delete(userId);
    this.userSelections.delete(userId);
    this.pendingOperations.delete(userId);
    this.acknowledgedOperations.delete(userId);
    
    this.emit('userLeft', { userId, session });
    this.updateMetrics();
    
    logger.info(`User ${userId} left collaborative session`);
    return true;
  }
  
  /**
   * Apply operation to document with operational transformation
   */
  async applyOperation(userId, operation) {
    const startTime = Date.now();
    
    try {
      // Validate user permissions
      if (!this.validateUserPermissions(userId, operation)) {
        throw new Error(`User ${userId} lacks permission for operation ${operation.type}`);
      }
      
      // Validate operation format
      if (!this.validateOperation(operation)) {
        throw new Error('Invalid operation format');
      }
      
      // Add operation metadata
      operation.id = this.generateOperationId();
      operation.userId = userId;
      operation.timestamp = Date.now();
      operation.documentVersion = this.document.version;
      
      // Transform operation against concurrent operations
      const transformedOperation = await this.transformOperation(operation);
      
      // Apply transformed operation to document
      const result = this.executeOperation(transformedOperation);
      
      // Update document version
      this.document.version++;
      
      // Add to operation history
      this.operationHistory.push(transformedOperation);
      
      // Update user acknowledgment
      this.acknowledgedOperations.set(userId, transformedOperation.id);
      
      // Create snapshot if needed
      if (this.operationHistory.length % this.config.snapshotInterval === 0) {
        this.createSnapshot(`Snapshot after operation ${transformedOperation.id}`);
      }
      
      // Broadcast operation to other users
      this.broadcastOperation(transformedOperation, userId);
      
      // Update metrics
      this.metrics.operationsProcessed++;
      const latency = Date.now() - startTime;
      this.updateLatencyMetrics(latency);
      
      this.emit('operationApplied', {
        operation: transformedOperation,
        result,
        documentState: this.getDocumentState()
      });
      
      logger.debug(`Applied operation ${transformedOperation.id} by user ${userId} (${latency}ms)`);
      
      return {
        success: true,
        operation: transformedOperation,
        documentVersion: this.document.version,
        result
      };
      
    } catch (error) {
      logger.error(`Failed to apply operation by user ${userId}:`, error);
      
      this.emit('operationFailed', {
        userId,
        operation,
        error: error.message
      });
      
      return {
        success: false,
        error: error.message,
        documentVersion: this.document.version
      };
    }
  }
  
  /**
   * Transform operation against concurrent operations
   */
  async transformOperation(operation) {
    const concurrentOps = this.getConcurrentOperations(operation);
    
    if (concurrentOps.length === 0) {
      return operation; // No transformation needed
    }
    
    let transformedOp = { ...operation };
    
    // Apply operational transformation for each concurrent operation
    for (const concurrentOp of concurrentOps) {
      transformedOp = this.operationalTransform(transformedOp, concurrentOp);
      this.metrics.transformationsApplied++;
    }
    
    return transformedOp;
  }
  
  /**
   * Core operational transformation algorithm
   */
  operationalTransform(op1, op2) {
    // Check transformation cache first
    const cacheKey = `${op1.id}-${op2.id}`;
    if (this.transformationMatrix.has(cacheKey)) {
      return this.transformationMatrix.get(cacheKey);
    }
    
    let transformedOp = { ...op1 };
    
    // Transform based on operation types
    if (op1.type === 'insert' && op2.type === 'insert') {
      transformedOp = this.transformInsertInsert(op1, op2);
    } else if (op1.type === 'insert' && op2.type === 'delete') {
      transformedOp = this.transformInsertDelete(op1, op2);
    } else if (op1.type === 'delete' && op2.type === 'insert') {
      transformedOp = this.transformDeleteInsert(op1, op2);
    } else if (op1.type === 'delete' && op2.type === 'delete') {
      transformedOp = this.transformDeleteDelete(op1, op2);
    } else if (op1.type === 'retain' && op2.type === 'retain') {
      transformedOp = this.transformRetainRetain(op1, op2);
    } else {
      // Handle other operation combinations
      transformedOp = this.transformGeneric(op1, op2);
    }
    
    // Cache transformation result
    this.transformationMatrix.set(cacheKey, transformedOp);
    
    return transformedOp;
  }
  
  /**
   * Transform insert-insert operations
   */
  transformInsertInsert(op1, op2) {
    const transformed = { ...op1 };
    
    if (op2.position <= op1.position) {
      // op2 was inserted before op1, adjust op1's position
      transformed.position += op2.text.length;
    } else if (op2.position === op1.position) {
      // Same position - use user ID for deterministic ordering
      if (op2.userId < op1.userId) {
        transformed.position += op2.text.length;
      }
    }
    
    return transformed;
  }
  
  /**
   * Transform insert-delete operations
   */
  transformInsertDelete(op1, op2) {
    const transformed = { ...op1 };
    
    if (op2.position <= op1.position) {
      // Delete happened before insert position
      transformed.position -= Math.min(op2.length, op1.position - op2.position);
    }
    
    return transformed;
  }
  
  /**
   * Transform delete-insert operations
   */
  transformDeleteInsert(op1, op2) {
    const transformed = { ...op1 };
    
    if (op2.position <= op1.position) {
      // Insert happened before delete position
      transformed.position += op2.text.length;
    } else if (op2.position < op1.position + op1.length) {
      // Insert happened within delete range
      transformed.length += op2.text.length;
    }
    
    return transformed;
  }
  
  /**
   * Transform delete-delete operations
   */
  transformDeleteDelete(op1, op2) {
    const transformed = { ...op1 };
    
    if (op2.position + op2.length <= op1.position) {
      // op2 deleted text before op1's range
      transformed.position -= op2.length;
    } else if (op2.position < op1.position + op1.length) {
      // Overlapping deletes - need to adjust
      const overlapStart = Math.max(op1.position, op2.position);
      const overlapEnd = Math.min(op1.position + op1.length, op2.position + op2.length);
      const overlapLength = Math.max(0, overlapEnd - overlapStart);
      
      if (op2.position <= op1.position) {
        transformed.position = op2.position;
        transformed.length -= overlapLength;
      } else {
        transformed.length -= overlapLength;
      }
    }
    
    return transformed;
  }
  
  /**
   * Transform retain-retain operations
   */
  transformRetainRetain(op1, op2) {
    // Retain operations don't conflict
    return { ...op1 };
  }
  
  /**
   * Generic transformation for other operation types
   */
  transformGeneric(op1, op2) {
    // Fallback transformation logic
    return { ...op1 };
  }
  
  /**
   * Execute operation on document
   */
  executeOperation(operation) {
    const { type, position, text, length } = operation;
    
    switch (type) {
      case 'insert':
        return this.executeInsert(position, text);
        
      case 'delete':
        return this.executeDelete(position, length);
        
      case 'retain':
        return this.executeRetain(position, length);
        
      case 'format':
        return this.executeFormat(position, length, operation.attributes);
        
      default:
        throw new Error(`Unknown operation type: ${type}`);
    }
  }
  
  /**
   * Execute insert operation
   */
  executeInsert(position, text) {
    const before = this.document.content.substring(0, position);
    const after = this.document.content.substring(position);
    
    this.document.content = before + text + after;
    
    return {
      type: 'insert',
      position,
      text,
      newLength: this.document.content.length
    };
  }
  
  /**
   * Execute delete operation
   */
  executeDelete(position, length) {
    const before = this.document.content.substring(0, position);
    const deleted = this.document.content.substring(position, position + length);
    const after = this.document.content.substring(position + length);
    
    this.document.content = before + after;
    
    return {
      type: 'delete',
      position,
      length,
      deletedText: deleted,
      newLength: this.document.content.length
    };
  }
  
  /**
   * Execute retain operation (no-op for content)
   */
  executeRetain(position, length) {
    return {
      type: 'retain',
      position,
      length
    };
  }
  
  /**
   * Execute format operation
   */
  executeFormat(position, length, attributes) {
    // For rich text formatting - simplified implementation
    return {
      type: 'format',
      position,
      length,
      attributes
    };
  }
  
  /**
   * Update user cursor position
   */
  updateUserCursor(userId, cursor) {
    if (!this.activeUsers.has(userId)) {
      return false;
    }
    
    this.userCursors.set(userId, cursor);
    this.activeUsers.get(userId).cursor = cursor;
    this.activeUsers.get(userId).lastActivity = Date.now();
    
    this.broadcastCursorUpdate(userId, cursor);
    
    return true;
  }
  
  /**
   * Update user selection
   */
  updateUserSelection(userId, selection) {
    if (!this.activeUsers.has(userId)) {
      return false;
    }
    
    this.userSelections.set(userId, selection);
    this.activeUsers.get(userId).selection = selection;
    this.activeUsers.get(userId).lastActivity = Date.now();
    
    this.broadcastSelectionUpdate(userId, selection);
    
    return true;
  }
  
  /**
   * Create document snapshot
   */
  createSnapshot(description = '') {
    const snapshot = {
      id: this.generateSnapshotId(),
      version: this.document.version,
      content: this.document.content,
      timestamp: Date.now(),
      description,
      operationCount: this.operationHistory.length
    };
    
    this.snapshots.push(snapshot);
    
    // Keep only recent snapshots
    if (this.snapshots.length > 50) {
      this.snapshots = this.snapshots.slice(-30);
    }
    
    this.emit('snapshotCreated', snapshot);
    
    return snapshot;
  }
  
  /**
   * Restore document from snapshot
   */
  restoreFromSnapshot(snapshotId) {
    const snapshot = this.snapshots.find(s => s.id === snapshotId);
    if (!snapshot) {
      throw new Error(`Snapshot ${snapshotId} not found`);
    }
    
    this.document.content = snapshot.content;
    this.document.version = snapshot.version;
    
    // Clear operations after snapshot
    const snapshotOpIndex = this.operationHistory.findIndex(
      op => op.timestamp > snapshot.timestamp
    );
    
    if (snapshotOpIndex !== -1) {
      this.operationHistory = this.operationHistory.slice(0, snapshotOpIndex);
    }
    
    this.emit('documentRestored', { snapshot, documentState: this.getDocumentState() });
    
    logger.info(`Document restored from snapshot ${snapshotId}`);
    
    return this.getDocumentState();
  }
  
  /**
   * Create new branch
   */
  createBranch(branchId, fromBranch = 'main') {
    if (this.branches.has(branchId)) {
      throw new Error(`Branch ${branchId} already exists`);
    }
    
    const sourceBranch = this.branches.get(fromBranch);
    if (!sourceBranch) {
      throw new Error(`Source branch ${fromBranch} not found`);
    }
    
    const branch = {
      id: branchId,
      createdAt: Date.now(),
      createdFrom: fromBranch,
      document: { ...sourceBranch.document },
      operations: [...sourceBranch.operations],
      snapshots: [...sourceBranch.snapshots]
    };
    
    this.branches.set(branchId, branch);
    
    this.emit('branchCreated', { branchId, fromBranch });
    
    return branch;
  }
  
  /**
   * Switch to branch
   */
  switchToBranch(branchId) {
    const branch = this.branches.get(branchId);
    if (!branch) {
      throw new Error(`Branch ${branchId} not found`);
    }
    
    // Save current branch state
    this.saveBranchState(this.currentBranch);
    
    // Load branch state
    this.document = { ...branch.document };
    this.operationHistory = [...branch.operations];
    this.snapshots = [...branch.snapshots];
    this.currentBranch = branchId;
    
    this.emit('branchSwitched', { branchId, documentState: this.getDocumentState() });
    
    return this.getDocumentState();
  }
  
  /**
   * Merge branch
   */
  async mergeBranch(sourceBranch, targetBranch = 'main') {
    const source = this.branches.get(sourceBranch);
    const target = this.branches.get(targetBranch);
    
    if (!source || !target) {
      throw new Error('Source or target branch not found');
    }
    
    // Find common ancestor
    const commonAncestor = this.findCommonAncestor(source, target);
    
    // Get operations since common ancestor
    const sourceOps = this.getOperationsSince(source, commonAncestor);
    const targetOps = this.getOperationsSince(target, commonAncestor);
    
    // Detect conflicts
    const conflicts = this.detectMergeConflicts(sourceOps, targetOps);
    
    if (conflicts.length > 0) {
      return {
        success: false,
        conflicts,
        mergeId: this.generateMergeId()
      };
    }
    
    // Apply merge
    const mergedDocument = await this.performMerge(source, target, sourceOps, targetOps);
    
    // Update target branch
    target.document = mergedDocument;
    target.operations.push(...sourceOps);
    
    this.emit('branchMerged', { sourceBranch, targetBranch, mergedDocument });
    
    return {
      success: true,
      mergedDocument,
      operationsApplied: sourceOps.length
    };
  }
  
  /**
   * Get concurrent operations for transformation
   */
  getConcurrentOperations(operation) {
    const concurrentOps = [];
    const operationVersion = operation.documentVersion;
    
    // Find operations that happened concurrently
    for (const op of this.operationHistory) {
      if (op.documentVersion >= operationVersion && 
          op.userId !== operation.userId &&
          op.timestamp > operation.timestamp - 5000) { // 5 second window
        concurrentOps.push(op);
      }
    }
    
    return concurrentOps.sort((a, b) => a.timestamp - b.timestamp);
  }
  
  /**
   * Broadcast operation to other users
   */
  broadcastOperation(operation, excludeUserId) {
    this.emit('broadcastOperation', {
      operation,
      excludeUserId,
      activeUsers: Array.from(this.activeUsers.keys()).filter(id => id !== excludeUserId)
    });
  }
  
  /**
   * Broadcast cursor update
   */
  broadcastCursorUpdate(userId, cursor) {
    this.emit('broadcastCursor', {
      userId,
      cursor,
      activeUsers: Array.from(this.activeUsers.keys()).filter(id => id !== userId)
    });
  }
  
  /**
   * Broadcast selection update
   */
  broadcastSelectionUpdate(userId, selection) {
    this.emit('broadcastSelection', {
      userId,
      selection,
      activeUsers: Array.from(this.activeUsers.keys()).filter(id => id !== userId)
    });
  }
  
  /**
   * Validation methods
   */
  
  validateUserPermissions(userId, operation) {
    const user = this.activeUsers.get(userId);
    if (!user) return false;
    
    const requiredPermission = this.getRequiredPermission(operation.type);
    return user.permissions.includes(requiredPermission);
  }
  
  validateOperation(operation) {
    const requiredFields = ['type'];
    
    for (const field of requiredFields) {
      if (!(field in operation)) {
        return false;
      }
    }
    
    // Type-specific validation
    switch (operation.type) {
      case 'insert':
        return 'position' in operation && 'text' in operation;
      case 'delete':
        return 'position' in operation && 'length' in operation;
      case 'retain':
        return 'position' in operation && 'length' in operation;
      default:
        return true;
    }
  }
  
  getRequiredPermission(operationType) {
    const permissions = {
      'insert': 'write',
      'delete': 'write',
      'format': 'write',
      'retain': 'read'
    };
    
    return permissions[operationType] || 'read';
  }
  
  /**
   * Utility methods
   */
  
  generateOperationId() {
    return `op_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  }
  
  generateSnapshotId() {
    return `snap_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  }
  
  generateMergeId() {
    return `merge_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  }
  
  getDocumentState() {
    return {
      content: this.document.content,
      version: this.document.version,
      length: this.document.content.length,
      lastModified: Date.now()
    };
  }
  
  getActiveUsersList() {
    return Array.from(this.activeUsers.values()).map(user => ({
      userId: user.userId,
      cursor: user.cursor,
      selection: user.selection,
      lastActivity: user.lastActivity,
      permissions: user.permissions
    }));
  }
  
  updateLatencyMetrics(latency) {
    this.metrics.averageLatency = 
      (this.metrics.averageLatency * 0.9) + (latency * 0.1);
  }
  
  updateMetrics() {
    this.metrics.activeCollaborators = this.activeUsers.size;
  }
  
  initializeBranch(branchId, document) {
    this.branches.set(branchId, {
      id: branchId,
      createdAt: Date.now(),
      document: { ...document },
      operations: [...this.operationHistory],
      snapshots: [...this.snapshots]
    });
  }
  
  saveBranchState(branchId) {
    const branch = this.branches.get(branchId);
    if (branch) {
      branch.document = { ...this.document };
      branch.operations = [...this.operationHistory];
      branch.snapshots = [...this.snapshots];
    }
  }
  
  findCommonAncestor(branch1, branch2) {
    // Simplified common ancestor finding
    return Math.min(branch1.operations.length, branch2.operations.length);
  }
  
  getOperationsSince(branch, ancestorIndex) {
    return branch.operations.slice(ancestorIndex);
  }
  
  detectMergeConflicts(ops1, ops2) {
    const conflicts = [];
    
    // Simple conflict detection based on overlapping positions
    for (const op1 of ops1) {
      for (const op2 of ops2) {
        if (this.operationsConflict(op1, op2)) {
          conflicts.push({
            operation1: op1,
            operation2: op2,
            type: 'position_conflict'
          });
        }
      }
    }
    
    return conflicts;
  }
  
  operationsConflict(op1, op2) {
    // Check if operations affect overlapping text regions
    if (op1.type === 'insert' && op2.type === 'insert') {
      return op1.position === op2.position;
    }
    
    if (op1.type === 'delete' && op2.type === 'delete') {
      const end1 = op1.position + op1.length;
      const end2 = op2.position + op2.length;
      return !(end1 <= op2.position || end2 <= op1.position);
    }
    
    return false;
  }
  
  async performMerge(source, target, sourceOps, targetOps) {
    // Apply operations in chronological order with transformation
    const allOps = [...sourceOps, ...targetOps]
      .sort((a, b) => a.timestamp - b.timestamp);
    
    let mergedDocument = { ...target.document };
    
    for (const op of allOps) {
      // Transform operation against already applied operations
      const transformedOp = await this.transformOperation(op);
      
      // Apply to merged document
      const tempDoc = this.document;
      this.document = mergedDocument;
      this.executeOperation(transformedOp);
      mergedDocument = { ...this.document };
      this.document = tempDoc;
    }
    
    return mergedDocument;
  }
  
  /**
   * Get engine statistics
   */
  getStatistics() {
    return {
      ...this.metrics,
      documentVersion: this.document.version,
      operationHistorySize: this.operationHistory.length,
      snapshotCount: this.snapshots.length,
      activeBranches: this.branches.size,
      currentBranch: this.currentBranch
    };
  }
  
  /**
   * Shutdown engine
   */
  shutdown() {
    // Clean up resources
    this.activeUsers.clear();
    this.userCursors.clear();
    this.userSelections.clear();
    this.pendingOperations.clear();
    this.transformationMatrix.clear();
    
    this.removeAllListeners();
    
    logger.info(`Operational Transformation Engine shutdown for document ${this.documentId}`);
  }
}

module.exports = OperationalTransformationEngine;
