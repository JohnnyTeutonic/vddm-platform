const EventEmitter = require('events');
const WebSocket = require('ws');
const OperationalTransformationEngine = require('./operationalTransformation');
const logger = require('./logger');
const crypto = require('crypto');

/**
 * Enterprise-Grade Real-Time Collaboration Service
 * 
 * Features:
 * - Multi-document collaborative editing
 * - User presence and awareness
 * - Document locking and permissions
 * - Real-time synchronization
 * - Conflict resolution
 * - Version control integration
 * - Performance monitoring
 */
class EnterpriseCollaborationService extends EventEmitter {
  constructor(config = {}) {
    super();
    
    this.config = {
      maxDocuments: config.maxDocuments || 1000,
      maxUsersPerDocument: config.maxUsersPerDocument || 50,
      heartbeatInterval: config.heartbeatInterval || 30000,
      inactivityTimeout: config.inactivityTimeout || 300000, // 5 minutes
      enableDocumentLocking: config.enableDocumentLocking || true,
      enableVersionControl: config.enableVersionControl || true,
      enablePresenceTracking: config.enablePresenceTracking || true,
      ...config
    };
    
    // Document management
    this.documents = new Map(); // documentId -> OT Engine
    this.documentMetadata = new Map(); // documentId -> metadata
    this.documentLocks = new Map(); // documentId -> lock info
    
    // User management
    this.users = new Map(); // userId -> user info
    this.userSessions = new Map(); // sessionId -> session info
    this.userDocuments = new Map(); // userId -> Set of documentIds
    
    // WebSocket connections
    this.connections = new Map(); // sessionId -> WebSocket
    this.documentConnections = new Map(); // documentId -> Set of sessionIds
    
    // Collaboration features
    this.presenceData = new Map(); // documentId -> user presence data
    this.documentPermissions = new Map(); // documentId -> permissions
    this.collaborationRooms = new Map(); // roomId -> room data
    
    // Performance monitoring
    this.metrics = {
      activeDocuments: 0,
      activeUsers: 0,
      totalOperations: 0,
      averageLatency: 0,
      messagesPerSecond: 0,
      concurrentEditors: 0
    };
    
    this.startHeartbeat();
    this.startMetricsCollection();
    
    logger.info('Enterprise Collaboration Service initialized');
  }
  
  /**
   * Create or get document for collaboration
   */
  async createDocument(documentId, initialContent = '', metadata = {}) {
    if (this.documents.has(documentId)) {
      return this.documents.get(documentId);
    }
    
    if (this.documents.size >= this.config.maxDocuments) {
      throw new Error('Maximum number of documents reached');
    }
    
    // Create OT engine for document
    const otEngine = new OperationalTransformationEngine(documentId, {
      enableVersionControl: this.config.enableVersionControl
    });
    
    // Initialize document content
    if (initialContent) {
      await otEngine.applyOperation('system', {
        type: 'insert',
        position: 0,
        text: initialContent
      });
    }
    
    // Store document
    this.documents.set(documentId, otEngine);
    this.documentMetadata.set(documentId, {
      id: documentId,
      createdAt: Date.now(),
      lastModified: Date.now(),
      createdBy: metadata.createdBy || 'system',
      title: metadata.title || `Document ${documentId}`,
      description: metadata.description || '',
      tags: metadata.tags || [],
      isPublic: metadata.isPublic || false,
      ...metadata
    });
    
    // Initialize document connections
    this.documentConnections.set(documentId, new Set());
    this.presenceData.set(documentId, new Map());
    
    // Set up event handlers
    this.setupDocumentEventHandlers(otEngine);
    
    this.updateMetrics();
    
    logger.info(`Created document ${documentId}`);
    
    return otEngine;
  }
  
  /**
   * Join user to document collaboration
   */
  async joinDocument(sessionId, documentId, userId, permissions = ['read']) {
    const otEngine = this.documents.get(documentId);
    if (!otEngine) {
      throw new Error(`Document ${documentId} not found`);
    }
    
    const session = this.userSessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }
    
    // Check document capacity
    const currentUsers = this.documentConnections.get(documentId);
    if (currentUsers.size >= this.config.maxUsersPerDocument) {
      throw new Error('Document collaboration capacity reached');
    }
    
    // Check permissions
    if (!this.checkDocumentPermissions(documentId, userId, 'read')) {
      throw new Error('Insufficient permissions to access document');
    }
    
    // Add user to document
    const userInfo = {
      userId,
      sessionId,
      permissions: this.getUserDocumentPermissions(documentId, userId, permissions),
      joinedAt: Date.now(),
      lastActivity: Date.now()
    };
    
    const joinResult = otEngine.addUser(userId, userInfo);
    
    // Update tracking
    currentUsers.add(sessionId);
    
    if (!this.userDocuments.has(userId)) {
      this.userDocuments.set(userId, new Set());
    }
    this.userDocuments.get(userId).add(documentId);
    
    // Update presence
    if (this.config.enablePresenceTracking) {
      this.updateUserPresence(documentId, userId, {
        status: 'active',
        cursor: { line: 0, column: 0 },
        selection: null,
        lastSeen: Date.now()
      });
    }
    
    // Notify other users
    this.broadcastToDocument(documentId, {
      type: 'user_joined',
      userId,
      userInfo,
      timestamp: Date.now()
    }, sessionId);
    
    this.updateMetrics();
    
    logger.info(`User ${userId} joined document ${documentId}`);
    
    return {
      success: true,
      documentState: joinResult.documentState,
      userSession: joinResult.userSession,
      activeUsers: joinResult.activeUsers,
      presenceData: this.presenceData.get(documentId)
    };
  }
  
  /**
   * Leave document collaboration
   */
  async leaveDocument(sessionId, documentId, userId) {
    const otEngine = this.documents.get(documentId);
    if (!otEngine) {
      return false;
    }
    
    // Remove user from OT engine
    otEngine.removeUser(userId);
    
    // Update tracking
    const currentUsers = this.documentConnections.get(documentId);
    if (currentUsers) {
      currentUsers.delete(sessionId);
    }
    
    const userDocs = this.userDocuments.get(userId);
    if (userDocs) {
      userDocs.delete(documentId);
      if (userDocs.size === 0) {
        this.userDocuments.delete(userId);
      }
    }
    
    // Remove presence
    const presence = this.presenceData.get(documentId);
    if (presence) {
      presence.delete(userId);
    }
    
    // Notify other users
    this.broadcastToDocument(documentId, {
      type: 'user_left',
      userId,
      timestamp: Date.now()
    }, sessionId);
    
    this.updateMetrics();
    
    logger.info(`User ${userId} left document ${documentId}`);
    
    return true;
  }
  
  /**
   * Handle WebSocket connection
   */
  handleConnection(ws, sessionId, userId) {
    // Store connection
    this.connections.set(sessionId, ws);
    
    // Update session
    if (this.userSessions.has(sessionId)) {
      this.userSessions.get(sessionId).lastActivity = Date.now();
    } else {
      this.userSessions.set(sessionId, {
        sessionId,
        userId,
        connectedAt: Date.now(),
        lastActivity: Date.now(),
        documents: new Set()
      });
    }
    
    // Set up message handlers
    ws.on('message', (data) => {
      this.handleMessage(sessionId, userId, data);
    });
    
    ws.on('close', () => {
      this.handleDisconnection(sessionId, userId);
    });
    
    ws.on('error', (error) => {
      logger.error(`WebSocket error for session ${sessionId}:`, error);
      this.handleDisconnection(sessionId, userId);
    });
    
    // Send welcome message
    this.sendToSession(sessionId, {
      type: 'connection_established',
      sessionId,
      userId,
      timestamp: Date.now()
    });
    
    logger.info(`WebSocket connection established for user ${userId}, session ${sessionId}`);
  }
  
  /**
   * Handle incoming WebSocket message
   */
  async handleMessage(sessionId, userId, data) {
    try {
      const message = JSON.parse(data.toString());
      const { type, documentId } = message;
      
      // Update session activity
      const session = this.userSessions.get(sessionId);
      if (session) {
        session.lastActivity = Date.now();
      }
      
      switch (type) {
        case 'join_document':
          await this.handleJoinDocument(sessionId, userId, message);
          break;
          
        case 'leave_document':
          await this.handleLeaveDocument(sessionId, userId, message);
          break;
          
        case 'document_operation':
          await this.handleDocumentOperation(sessionId, userId, message);
          break;
          
        case 'cursor_update':
          await this.handleCursorUpdate(sessionId, userId, message);
          break;
          
        case 'selection_update':
          await this.handleSelectionUpdate(sessionId, userId, message);
          break;
          
        case 'presence_update':
          await this.handlePresenceUpdate(sessionId, userId, message);
          break;
          
        case 'document_lock':
          await this.handleDocumentLock(sessionId, userId, message);
          break;
          
        case 'document_unlock':
          await this.handleDocumentUnlock(sessionId, userId, message);
          break;
          
        case 'heartbeat':
          this.handleHeartbeat(sessionId, userId, message);
          break;
          
        default:
          logger.warn(`Unknown message type: ${type}`);
      }
      
    } catch (error) {
      logger.error(`Error handling message from session ${sessionId}:`, error);
      
      this.sendToSession(sessionId, {
        type: 'error',
        error: error.message,
        timestamp: Date.now()
      });
    }
  }
  
  /**
   * Handle document operation
   */
  async handleDocumentOperation(sessionId, userId, message) {
    const { documentId, operation } = message;
    
    const otEngine = this.documents.get(documentId);
    if (!otEngine) {
      throw new Error(`Document ${documentId} not found`);
    }
    
    // Apply operation through OT engine
    const result = await otEngine.applyOperation(userId, operation);
    
    // Update metrics
    this.metrics.totalOperations++;
    
    // Send result back to user
    this.sendToSession(sessionId, {
      type: 'operation_result',
      documentId,
      result,
      timestamp: Date.now()
    });
    
    // Update document metadata
    const metadata = this.documentMetadata.get(documentId);
    if (metadata) {
      metadata.lastModified = Date.now();
    }
  }
  
  /**
   * Handle cursor update
   */
  async handleCursorUpdate(sessionId, userId, message) {
    const { documentId, cursor } = message;
    
    const otEngine = this.documents.get(documentId);
    if (!otEngine) {
      return;
    }
    
    // Update cursor in OT engine
    otEngine.updateUserCursor(userId, cursor);
    
    // Update presence
    this.updateUserPresence(documentId, userId, { cursor, lastSeen: Date.now() });
  }
  
  /**
   * Handle selection update
   */
  async handleSelectionUpdate(sessionId, userId, message) {
    const { documentId, selection } = message;
    
    const otEngine = this.documents.get(documentId);
    if (!otEngine) {
      return;
    }
    
    // Update selection in OT engine
    otEngine.updateUserSelection(userId, selection);
    
    // Update presence
    this.updateUserPresence(documentId, userId, { selection, lastSeen: Date.now() });
  }
  
  /**
   * Handle presence update
   */
  async handlePresenceUpdate(sessionId, userId, message) {
    const { documentId, presence } = message;
    
    this.updateUserPresence(documentId, userId, {
      ...presence,
      lastSeen: Date.now()
    });
  }
  
  /**
   * Handle document lock
   */
  async handleDocumentLock(sessionId, userId, message) {
    const { documentId, lockType = 'exclusive' } = message;
    
    if (!this.config.enableDocumentLocking) {
      throw new Error('Document locking is disabled');
    }
    
    // Check if document is already locked
    const existingLock = this.documentLocks.get(documentId);
    if (existingLock && existingLock.userId !== userId) {
      throw new Error(`Document is locked by user ${existingLock.userId}`);
    }
    
    // Create lock
    const lock = {
      documentId,
      userId,
      sessionId,
      lockType,
      lockedAt: Date.now(),
      expiresAt: Date.now() + 300000 // 5 minutes
    };
    
    this.documentLocks.set(documentId, lock);
    
    // Notify other users
    this.broadcastToDocument(documentId, {
      type: 'document_locked',
      lock,
      timestamp: Date.now()
    }, sessionId);
    
    // Send confirmation
    this.sendToSession(sessionId, {
      type: 'lock_acquired',
      documentId,
      lock,
      timestamp: Date.now()
    });
    
    logger.info(`Document ${documentId} locked by user ${userId}`);
  }
  
  /**
   * Handle document unlock
   */
  async handleDocumentUnlock(sessionId, userId, message) {
    const { documentId } = message;
    
    const lock = this.documentLocks.get(documentId);
    if (!lock) {
      return; // No lock to remove
    }
    
    if (lock.userId !== userId) {
      throw new Error('Cannot unlock document locked by another user');
    }
    
    // Remove lock
    this.documentLocks.delete(documentId);
    
    // Notify other users
    this.broadcastToDocument(documentId, {
      type: 'document_unlocked',
      documentId,
      unlockedBy: userId,
      timestamp: Date.now()
    }, sessionId);
    
    logger.info(`Document ${documentId} unlocked by user ${userId}`);
  }
  
  /**
   * Handle heartbeat
   */
  handleHeartbeat(sessionId, userId, message) {
    this.sendToSession(sessionId, {
      type: 'heartbeat_response',
      timestamp: Date.now(),
      originalTimestamp: message.timestamp
    });
  }
  
  /**
   * Handle join document request
   */
  async handleJoinDocument(sessionId, userId, message) {
    const { documentId, permissions } = message;
    
    const result = await this.joinDocument(sessionId, documentId, userId, permissions);
    
    this.sendToSession(sessionId, {
      type: 'document_joined',
      documentId,
      result,
      timestamp: Date.now()
    });
  }
  
  /**
   * Handle leave document request
   */
  async handleLeaveDocument(sessionId, userId, message) {
    const { documentId } = message;
    
    const result = await this.leaveDocument(sessionId, documentId, userId);
    
    this.sendToSession(sessionId, {
      type: 'document_left',
      documentId,
      success: result,
      timestamp: Date.now()
    });
  }
  
  /**
   * Handle WebSocket disconnection
   */
  handleDisconnection(sessionId, userId) {
    // Remove from all documents
    const userDocs = this.userDocuments.get(userId);
    if (userDocs) {
      for (const documentId of userDocs) {
        this.leaveDocument(sessionId, documentId, userId);
      }
    }
    
    // Clean up session
    this.connections.delete(sessionId);
    this.userSessions.delete(sessionId);
    
    this.updateMetrics();
    
    logger.info(`User ${userId} disconnected, session ${sessionId}`);
  }
  
  /**
   * Update user presence in document
   */
  updateUserPresence(documentId, userId, presenceUpdate) {
    if (!this.config.enablePresenceTracking) {
      return;
    }
    
    const documentPresence = this.presenceData.get(documentId);
    if (!documentPresence) {
      return;
    }
    
    const currentPresence = documentPresence.get(userId) || {};
    const updatedPresence = {
      ...currentPresence,
      ...presenceUpdate,
      userId,
      lastUpdated: Date.now()
    };
    
    documentPresence.set(userId, updatedPresence);
    
    // Broadcast presence update
    this.broadcastToDocument(documentId, {
      type: 'presence_update',
      userId,
      presence: updatedPresence,
      timestamp: Date.now()
    });
  }
  
  /**
   * Broadcast message to all users in document
   */
  broadcastToDocument(documentId, message, excludeSessionId = null) {
    const connections = this.documentConnections.get(documentId);
    if (!connections) {
      return;
    }
    
    const messageData = JSON.stringify(message);
    
    for (const sessionId of connections) {
      if (sessionId !== excludeSessionId) {
        const ws = this.connections.get(sessionId);
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(messageData);
        }
      }
    }
  }
  
  /**
   * Send message to specific session
   */
  sendToSession(sessionId, message) {
    const ws = this.connections.get(sessionId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }
  
  /**
   * Set up document event handlers
   */
  setupDocumentEventHandlers(otEngine) {
    // Forward OT engine events to WebSocket clients
    otEngine.on('operationApplied', (data) => {
      this.broadcastToDocument(otEngine.documentId, {
        type: 'operation_applied',
        documentId: otEngine.documentId,
        operation: data.operation,
        documentState: data.documentState,
        timestamp: Date.now()
      }, null);
    });
    
    otEngine.on('broadcastOperation', (data) => {
      this.broadcastToDocument(otEngine.documentId, {
        type: 'remote_operation',
        documentId: otEngine.documentId,
        operation: data.operation,
        timestamp: Date.now()
      });
    });
    
    otEngine.on('broadcastCursor', (data) => {
      this.broadcastToDocument(otEngine.documentId, {
        type: 'cursor_update',
        documentId: otEngine.documentId,
        userId: data.userId,
        cursor: data.cursor,
        timestamp: Date.now()
      });
    });
    
    otEngine.on('broadcastSelection', (data) => {
      this.broadcastToDocument(otEngine.documentId, {
        type: 'selection_update',
        documentId: otEngine.documentId,
        userId: data.userId,
        selection: data.selection,
        timestamp: Date.now()
      });
    });
  }
  
  /**
   * Check document permissions
   */
  checkDocumentPermissions(documentId, userId, permission) {
    const permissions = this.documentPermissions.get(documentId);
    if (!permissions) {
      return true; // No restrictions
    }
    
    const userPermissions = permissions.get(userId);
    if (!userPermissions) {
      return permissions.get('default')?.includes(permission) || false;
    }
    
    return userPermissions.includes(permission);
  }
  
  /**
   * Get user document permissions
   */
  getUserDocumentPermissions(documentId, userId, requestedPermissions) {
    const allowedPermissions = [];
    
    for (const permission of requestedPermissions) {
      if (this.checkDocumentPermissions(documentId, userId, permission)) {
        allowedPermissions.push(permission);
      }
    }
    
    return allowedPermissions;
  }
  
  /**
   * Start heartbeat mechanism
   */
  startHeartbeat() {
    setInterval(() => {
      this.sendHeartbeats();
      this.cleanupInactiveSessions();
      this.cleanupExpiredLocks();
    }, this.config.heartbeatInterval);
  }
  
  /**
   * Send heartbeats to all connections
   */
  sendHeartbeats() {
    const heartbeat = {
      type: 'heartbeat',
      timestamp: Date.now()
    };
    
    for (const [sessionId, ws] of this.connections.entries()) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(heartbeat));
      } else {
        // Clean up dead connection
        const session = this.userSessions.get(sessionId);
        if (session) {
          this.handleDisconnection(sessionId, session.userId);
        }
      }
    }
  }
  
  /**
   * Clean up inactive sessions
   */
  cleanupInactiveSessions() {
    const now = Date.now();
    const timeout = this.config.inactivityTimeout;
    
    for (const [sessionId, session] of this.userSessions.entries()) {
      if (now - session.lastActivity > timeout) {
        logger.info(`Cleaning up inactive session ${sessionId}`);
        this.handleDisconnection(sessionId, session.userId);
      }
    }
  }
  
  /**
   * Clean up expired document locks
   */
  cleanupExpiredLocks() {
    const now = Date.now();
    
    for (const [documentId, lock] of this.documentLocks.entries()) {
      if (now > lock.expiresAt) {
        this.documentLocks.delete(documentId);
        
        this.broadcastToDocument(documentId, {
          type: 'lock_expired',
          documentId,
          expiredLock: lock,
          timestamp: Date.now()
        });
        
        logger.info(`Lock expired for document ${documentId}`);
      }
    }
  }
  
  /**
   * Start metrics collection
   */
  startMetricsCollection() {
    setInterval(() => {
      this.updateMetrics();
    }, 60000); // Update every minute
  }
  
  /**
   * Update performance metrics
   */
  updateMetrics() {
    this.metrics.activeDocuments = this.documents.size;
    this.metrics.activeUsers = this.userSessions.size;
    
    // Calculate concurrent editors
    let concurrentEditors = 0;
    for (const connections of this.documentConnections.values()) {
      if (connections.size > 1) {
        concurrentEditors += connections.size;
      }
    }
    this.metrics.concurrentEditors = concurrentEditors;
  }
  
  /**
   * Get service statistics
   */
  getStatistics() {
    const documentStats = Array.from(this.documents.values()).map(engine => engine.getStatistics());
    
    return {
      service: this.metrics,
      documents: documentStats,
      totalConnections: this.connections.size,
      totalSessions: this.userSessions.size,
      documentLocks: this.documentLocks.size,
      presenceTracking: this.config.enablePresenceTracking
    };
  }
  
  /**
   * Get document list
   */
  getDocumentList(userId = null) {
    const documents = [];
    
    for (const [documentId, metadata] of this.documentMetadata.entries()) {
      if (!userId || this.checkDocumentPermissions(documentId, userId, 'read')) {
        const otEngine = this.documents.get(documentId);
        const activeUsers = this.documentConnections.get(documentId)?.size || 0;
        
        documents.push({
          ...metadata,
          activeUsers,
          isLocked: this.documentLocks.has(documentId),
          version: otEngine?.document.version || 0
        });
      }
    }
    
    return documents;
  }
  
  /**
   * Shutdown service
   */
  async shutdown() {
    logger.info('Shutting down Enterprise Collaboration Service');
    
    // Close all WebSocket connections
    for (const ws of this.connections.values()) {
      ws.close();
    }
    
    // Shutdown all OT engines
    for (const engine of this.documents.values()) {
      engine.shutdown();
    }
    
    // Clear all data
    this.documents.clear();
    this.documentMetadata.clear();
    this.connections.clear();
    this.userSessions.clear();
    
    this.removeAllListeners();
  }
}

module.exports = EnterpriseCollaborationService;
