const WebSocket = require('ws');
const logger = require('./logger');
const db = require('../database/connection');

class CollaborativeEditor {
  constructor() {
    this.sessions = new Map(); // paperId -> session data
    this.clients = new Map(); // clientId -> client data
    this.operationQueue = new Map(); // paperId -> operation queue
  }

  /**
   * Initialize WebSocket server for collaborative editing
   */
  initializeWebSocketServer(server) {
    this.wss = new WebSocket.Server({ 
      server,
      path: '/ws/collaborative-editor'
    });

    this.wss.on('connection', (ws, req) => {
      this.handleNewConnection(ws, req);
    });

    logger.info('Collaborative editor WebSocket server initialized');
  }

  /**
   * Handle new WebSocket connection
   */
  handleNewConnection(ws, req) {
    const clientId = this.generateClientId();
    
    const client = {
      id: clientId,
      ws,
      paperId: null,
      userId: null,
      userName: 'Anonymous',
      cursor: null,
      lastActivity: Date.now()
    };

    this.clients.set(clientId, client);

    ws.on('message', (data) => {
      try {
        const message = JSON.parse(data);
        this.handleMessage(clientId, message);
      } catch (error) {
        logger.error(`WebSocket message parsing error: ${error.message}`);
        this.sendError(ws, 'Invalid message format');
      }
    });

    ws.on('close', () => {
      this.handleClientDisconnect(clientId);
    });

    ws.on('error', (error) => {
      logger.error(`WebSocket error for client ${clientId}: ${error.message}`);
      this.handleClientDisconnect(clientId);
    });

    // Send welcome message
    this.sendMessage(ws, {
      type: 'connection_established',
      clientId,
      timestamp: new Date().toISOString()
    });

    logger.info(`New collaborative editor client connected: ${clientId}`);
  }

  /**
   * Handle incoming messages from clients
   */
  async handleMessage(clientId, message) {
    const client = this.clients.get(clientId);
    if (!client) return;

    client.lastActivity = Date.now();

    try {
      switch (message.type) {
        case 'join_session':
          await this.handleJoinSession(clientId, message);
          break;
        case 'leave_session':
          await this.handleLeaveSession(clientId);
          break;
        case 'text_operation':
          await this.handleTextOperation(clientId, message);
          break;
        case 'cursor_update':
          await this.handleCursorUpdate(clientId, message);
          break;
        case 'selection_update':
          await this.handleSelectionUpdate(clientId, message);
          break;
        case 'user_typing':
          await this.handleUserTyping(clientId, message);
          break;
        case 'add_defense_entry':
          await this.handleAddDefenseEntry(clientId, message);
          break;
        case 'update_defense_entry':
          await this.handleUpdateDefenseEntry(clientId, message);
          break;
        case 'delete_defense_entry':
          await this.handleDeleteDefenseEntry(clientId, message);
          break;
        default:
          logger.warn(`Unknown message type: ${message.type}`);
      }
    } catch (error) {
      logger.error(`Error handling message ${message.type}: ${error.message}`);
      this.sendError(client.ws, `Failed to process ${message.type}`);
    }
  }

  /**
   * Handle client joining a collaborative session
   */
  async handleJoinSession(clientId, message) {
    const { paperId, userId, userName, authToken } = message;
    
    // Validate paper exists
    const paper = await db('papers').where({ id: paperId }).first();
    if (!paper) {
      return this.sendError(this.clients.get(clientId).ws, 'Paper not found');
    }

    // Update client info
    const client = this.clients.get(clientId);
    client.paperId = paperId;
    client.userId = userId;
    client.userName = userName || 'Anonymous';

    // Initialize session if it doesn't exist
    if (!this.sessions.has(paperId)) {
      const defenseMatrix = await this.loadDefenseMatrix(paperId);
      this.sessions.set(paperId, {
        paperId,
        clients: new Set(),
        defenseMatrix,
        lastSaved: Date.now(),
        operationHistory: []
      });
      this.operationQueue.set(paperId, []);
    }

    const session = this.sessions.get(paperId);
    session.clients.add(clientId);

    // Send current state to joining client
    this.sendMessage(client.ws, {
      type: 'session_joined',
      paperId,
      defenseMatrix: session.defenseMatrix,
      connectedUsers: this.getConnectedUsers(paperId),
      timestamp: new Date().toISOString()
    });

    // Notify other clients about new user
    this.broadcastToSession(paperId, {
      type: 'user_joined',
      user: {
        id: userId,
        name: userName,
        clientId
      },
      connectedUsers: this.getConnectedUsers(paperId),
      timestamp: new Date().toISOString()
    }, clientId);

    logger.info(`Client ${clientId} joined session for paper ${paperId}`);
  }

  /**
   * Handle client leaving a session
   */
  async handleLeaveSession(clientId) {
    const client = this.clients.get(clientId);
    if (!client || !client.paperId) return;

    const session = this.sessions.get(client.paperId);
    if (session) {
      session.clients.delete(clientId);

      // Notify other clients about user leaving
      this.broadcastToSession(client.paperId, {
        type: 'user_left',
        user: {
          id: client.userId,
          name: client.userName,
          clientId
        },
        connectedUsers: this.getConnectedUsers(client.paperId),
        timestamp: new Date().toISOString()
      }, clientId);

      // Clean up empty sessions
      if (session.clients.size === 0) {
        await this.saveDefenseMatrix(client.paperId, session.defenseMatrix);
        this.sessions.delete(client.paperId);
        this.operationQueue.delete(client.paperId);
        logger.info(`Cleaned up empty session for paper ${client.paperId}`);
      }
    }

    client.paperId = null;
  }

  /**
   * Handle text operations (insertions, deletions, formatting)
   */
  async handleTextOperation(clientId, message) {
    const client = this.clients.get(clientId);
    if (!client || !client.paperId) return;

    const { operation, entryId, position, content, length } = message;
    
    // Apply operational transformation
    const transformedOperation = await this.transformOperation(
      client.paperId, 
      operation, 
      entryId, 
      position, 
      content, 
      length
    );

    // Update session state
    const session = this.sessions.get(client.paperId);
    if (session) {
      this.applyOperationToDefenseMatrix(session.defenseMatrix, transformedOperation);
      session.operationHistory.push({
        ...transformedOperation,
        clientId,
        timestamp: new Date().toISOString()
      });

      // Broadcast to other clients
      this.broadcastToSession(client.paperId, {
        type: 'operation_applied',
        operation: transformedOperation,
        author: {
          id: client.userId,
          name: client.userName,
          clientId
        },
        timestamp: new Date().toISOString()
      }, clientId);
    }
  }

  /**
   * Handle cursor position updates
   */
  async handleCursorUpdate(clientId, message) {
    const client = this.clients.get(clientId);
    if (!client || !client.paperId) return;

    client.cursor = {
      entryId: message.entryId,
      position: message.position,
      timestamp: new Date().toISOString()
    };

    // Broadcast cursor position to other clients
    this.broadcastToSession(client.paperId, {
      type: 'cursor_updated',
      user: {
        id: client.userId,
        name: client.userName,
        clientId
      },
      cursor: client.cursor
    }, clientId);
  }

  /**
   * Handle adding new defense entries
   */
  async handleAddDefenseEntry(clientId, message) {
    const client = this.clients.get(clientId);
    if (!client || !client.paperId) return;

    const { entryType, content, category, position } = message;
    
    const newEntry = {
      id: require('uuid').v4(),
      paper_id: client.paperId,
      entry_type: entryType,
      content,
      category,
      position: position || 0,
      created_by: client.userId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    // Add to session
    const session = this.sessions.get(client.paperId);
    if (session) {
      session.defenseMatrix.push(newEntry);

      // Broadcast to all clients
      this.broadcastToSession(client.paperId, {
        type: 'defense_entry_added',
        entry: newEntry,
        author: {
          id: client.userId,
          name: client.userName,
          clientId
        },
        timestamp: new Date().toISOString()
      });
    }
  }

  /**
   * Handle updating defense entries
   */
  async handleUpdateDefenseEntry(clientId, message) {
    const client = this.clients.get(clientId);
    if (!client || !client.paperId) return;

    const { entryId, updates } = message;
    
    const session = this.sessions.get(client.paperId);
    if (session) {
      const entry = session.defenseMatrix.find(e => e.id === entryId);
      if (entry) {
        Object.assign(entry, updates, {
          updated_at: new Date().toISOString(),
          updated_by: client.userId
        });

        // Broadcast to all clients
        this.broadcastToSession(client.paperId, {
          type: 'defense_entry_updated',
          entryId,
          updates: {
            ...updates,
            updated_at: entry.updated_at,
            updated_by: client.userId
          },
          author: {
            id: client.userId,
            name: client.userName,
            clientId
          },
          timestamp: new Date().toISOString()
        });
      }
    }
  }

  /**
   * Handle deleting defense entries
   */
  async handleDeleteDefenseEntry(clientId, message) {
    const client = this.clients.get(clientId);
    if (!client || !client.paperId) return;

    const { entryId } = message;
    
    const session = this.sessions.get(client.paperId);
    if (session) {
      const entryIndex = session.defenseMatrix.findIndex(e => e.id === entryId);
      if (entryIndex !== -1) {
        session.defenseMatrix.splice(entryIndex, 1);

        // Broadcast to all clients
        this.broadcastToSession(client.paperId, {
          type: 'defense_entry_deleted',
          entryId,
          author: {
            id: client.userId,
            name: client.userName,
            clientId
          },
          timestamp: new Date().toISOString()
        });
      }
    }
  }

  /**
   * Transform operation for conflict resolution
   */
  async transformOperation(paperId, operation, entryId, position, content, length) {
    const queue = this.operationQueue.get(paperId) || [];
    
    // Simple operational transformation - in production, use a proper OT library
    let transformedPosition = position;
    
    for (const queuedOp of queue) {
      if (queuedOp.entryId === entryId && queuedOp.position <= position) {
        if (queuedOp.operation === 'insert') {
          transformedPosition += queuedOp.content.length;
        } else if (queuedOp.operation === 'delete') {
          transformedPosition -= queuedOp.length;
        }
      }
    }

    const transformedOperation = {
      operation,
      entryId,
      position: transformedPosition,
      content,
      length,
      originalPosition: position
    };

    // Add to queue
    queue.push(transformedOperation);
    this.operationQueue.set(paperId, queue);

    return transformedOperation;
  }

  /**
   * Apply operation to defense matrix
   */
  applyOperationToDefenseMatrix(defenseMatrix, operation) {
    const entry = defenseMatrix.find(e => e.id === operation.entryId);
    if (!entry) return;

    switch (operation.operation) {
      case 'insert':
        entry.content = 
          entry.content.slice(0, operation.position) + 
          operation.content + 
          entry.content.slice(operation.position);
        break;
      case 'delete':
        entry.content = 
          entry.content.slice(0, operation.position) + 
          entry.content.slice(operation.position + operation.length);
        break;
      case 'replace':
        entry.content = 
          entry.content.slice(0, operation.position) + 
          operation.content + 
          entry.content.slice(operation.position + operation.length);
        break;
    }

    entry.updated_at = new Date().toISOString();
  }

  /**
   * Load defense matrix from database
   */
  async loadDefenseMatrix(paperId) {
    const entries = await db('defense_entries')
      .where({ paper_id: paperId })
      .orderBy('position', 'asc')
      .orderBy('created_at', 'asc');
    
    return entries;
  }

  /**
   * Save defense matrix to database
   */
  async saveDefenseMatrix(paperId, defenseMatrix) {
    try {
      // Start transaction
      await db.transaction(async (trx) => {
        // Delete existing entries
        await trx('defense_entries').where({ paper_id: paperId }).del();
        
        // Insert updated entries
        if (defenseMatrix.length > 0) {
          await trx('defense_entries').insert(defenseMatrix);
        }
      });

      logger.info(`Saved defense matrix for paper ${paperId} with ${defenseMatrix.length} entries`);
    } catch (error) {
      logger.error(`Failed to save defense matrix for paper ${paperId}: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get connected users for a session
   */
  getConnectedUsers(paperId) {
    const session = this.sessions.get(paperId);
    if (!session) return [];

    return Array.from(session.clients).map(clientId => {
      const client = this.clients.get(clientId);
      return {
        id: client.userId,
        name: client.userName,
        clientId,
        cursor: client.cursor,
        lastActivity: client.lastActivity
      };
    });
  }

  /**
   * Broadcast message to all clients in a session
   */
  broadcastToSession(paperId, message, excludeClientId = null) {
    const session = this.sessions.get(paperId);
    if (!session) return;

    session.clients.forEach(clientId => {
      if (clientId !== excludeClientId) {
        const client = this.clients.get(clientId);
        if (client && client.ws.readyState === WebSocket.OPEN) {
          this.sendMessage(client.ws, message);
        }
      }
    });
  }

  /**
   * Send message to specific WebSocket
   */
  sendMessage(ws, message) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  /**
   * Send error message to client
   */
  sendError(ws, error) {
    this.sendMessage(ws, {
      type: 'error',
      error,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Handle client disconnect
   */
  async handleClientDisconnect(clientId) {
    const client = this.clients.get(clientId);
    if (client) {
      if (client.paperId) {
        await this.handleLeaveSession(clientId);
      }
      this.clients.delete(clientId);
      logger.info(`Client ${clientId} disconnected`);
    }
  }

  /**
   * Generate unique client ID
   */
  generateClientId() {
    return require('uuid').v4();
  }

  /**
   * Periodic cleanup of inactive sessions
   */
  startCleanupTimer() {
    setInterval(() => {
      this.cleanupInactiveSessions();
    }, 5 * 60 * 1000); // Every 5 minutes
  }

  /**
   * Clean up inactive sessions and clients
   */
  async cleanupInactiveSessions() {
    const now = Date.now();
    const inactivityThreshold = 30 * 60 * 1000; // 30 minutes

    // Clean up inactive clients
    for (const [clientId, client] of this.clients) {
      if (now - client.lastActivity > inactivityThreshold) {
        logger.info(`Cleaning up inactive client: ${clientId}`);
        await this.handleClientDisconnect(clientId);
      }
    }

    // Save and clean up empty sessions
    for (const [paperId, session] of this.sessions) {
      if (session.clients.size === 0) {
        logger.info(`Saving and cleaning up empty session: ${paperId}`);
        await this.saveDefenseMatrix(paperId, session.defenseMatrix);
        this.sessions.delete(paperId);
        this.operationQueue.delete(paperId);
      }
    }
  }
}

module.exports = CollaborativeEditor;
