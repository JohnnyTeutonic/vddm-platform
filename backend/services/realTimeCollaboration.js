const WebSocket = require('ws');
const Redis = require('redis');
const logger = require('./logger');
const crypto = require('crypto');

class RealTimeCollaborationService {
  constructor() {
    this.wss = null;
    this.redis = null;
    this.clients = new Map();
    this.rooms = new Map();
    this.activeCollaborations = new Map();
    this.isInitialized = false;
  }

  async initialize(server) {
    try {
      // Initialize WebSocket server
      this.wss = new WebSocket.Server({ 
        server,
        path: '/ws/collaborate',
        verifyClient: this.verifyClient.bind(this)
      });

      // Initialize Redis for pub/sub
      this.redis = Redis.createClient({
        url: process.env.REDIS_URL || 'redis://localhost:6379'
      });
      await this.redis.connect();

      // Set up Redis subscriber for cross-instance communication
      this.subscriber = this.redis.duplicate();
      await this.subscriber.connect();
      
      // Set up WebSocket event handlers
      this.setupWebSocketHandlers();
      
      // Set up Redis pub/sub handlers
      this.setupRedisPubSub();

      // Start cleanup interval
      this.startCleanupInterval();

      this.isInitialized = true;
      logger.info('Real-time collaboration service initialized');
    } catch (error) {
      logger.error('Failed to initialize collaboration service:', error);
      throw error;
    }
  }

  verifyClient(info) {
    // Add authentication logic here
    // For now, allow all connections
    return true;
  }

  setupWebSocketHandlers() {
    this.wss.on('connection', (ws, req) => {
      const clientId = crypto.randomUUID();
      const client = {
        id: clientId,
        ws: ws,
        rooms: new Set(),
        user: null,
        lastActivity: Date.now()
      };

      this.clients.set(clientId, client);
      logger.info(`Client connected: ${clientId}`);

      ws.on('message', async (data) => {
        try {
          const message = JSON.parse(data.toString());
          await this.handleMessage(clientId, message);
        } catch (error) {
          logger.error(`Message handling error for client ${clientId}:`, error);
          this.sendError(ws, 'Invalid message format');
        }
      });

      ws.on('close', () => {
        this.handleClientDisconnect(clientId);
      });

      ws.on('error', (error) => {
        logger.error(`WebSocket error for client ${clientId}:`, error);
        this.handleClientDisconnect(clientId);
      });

      // Send welcome message
      this.sendMessage(ws, {
        type: 'connected',
        clientId: clientId,
        timestamp: Date.now()
      });
    });
  }

  setupRedisPubSub() {
    this.subscriber.subscribe('collaboration:*', (message, channel) => {
      try {
        const data = JSON.parse(message);
        const roomId = channel.split(':')[1];
        this.broadcastToRoom(roomId, data, data.senderId);
      } catch (error) {
        logger.error('Redis pub/sub message error:', error);
      }
    });
  }

  async handleMessage(clientId, message) {
    const client = this.clients.get(clientId);
    if (!client) return;

    client.lastActivity = Date.now();

    switch (message.type) {
      case 'auth':
        await this.handleAuth(clientId, message);
        break;
      
      case 'join_room':
        await this.handleJoinRoom(clientId, message);
        break;
      
      case 'leave_room':
        await this.handleLeaveRoom(clientId, message);
        break;
      
      case 'start_collaboration':
        await this.handleStartCollaboration(clientId, message);
        break;
      
      case 'edit_defense':
        await this.handleEditDefense(clientId, message);
        break;
      
      case 'cursor_position':
        await this.handleCursorPosition(clientId, message);
        break;
      
      case 'comment':
        await this.handleComment(clientId, message);
        break;
      
      case 'review_request':
        await this.handleReviewRequest(clientId, message);
        break;
      
      case 'ping':
        this.sendMessage(client.ws, { type: 'pong', timestamp: Date.now() });
        break;
      
      default:
        logger.warn(`Unknown message type: ${message.type}`);
        this.sendError(client.ws, 'Unknown message type');
    }
  }

  async handleAuth(clientId, message) {
    const client = this.clients.get(clientId);
    if (!client) return;

    // Validate JWT token (simplified)
    try {
      // In production, verify JWT token here
      const user = {
        id: message.userId || 'anonymous',
        name: message.userName || 'Anonymous User',
        role: message.userRole || 'contributor'
      };

      client.user = user;
      
      this.sendMessage(client.ws, {
        type: 'auth_success',
        user: user,
        timestamp: Date.now()
      });

      logger.info(`Client ${clientId} authenticated as ${user.name}`);
    } catch (error) {
      this.sendError(client.ws, 'Authentication failed');
    }
  }

  async handleJoinRoom(clientId, message) {
    const client = this.clients.get(clientId);
    if (!client || !client.user) {
      this.sendError(client.ws, 'Authentication required');
      return;
    }

    const roomId = message.roomId;
    if (!roomId) {
      this.sendError(client.ws, 'Room ID required');
      return;
    }

    // Create room if it doesn't exist
    if (!this.rooms.has(roomId)) {
      this.rooms.set(roomId, {
        id: roomId,
        clients: new Set(),
        created: Date.now(),
        lastActivity: Date.now(),
        metadata: message.metadata || {}
      });
    }

    const room = this.rooms.get(roomId);
    room.clients.add(clientId);
    room.lastActivity = Date.now();
    client.rooms.add(roomId);

    // Notify other clients in the room
    this.broadcastToRoom(roomId, {
      type: 'user_joined',
      user: client.user,
      timestamp: Date.now()
    }, clientId);

    // Send room state to new client
    const roomClients = Array.from(room.clients)
      .map(id => this.clients.get(id))
      .filter(c => c && c.user)
      .map(c => c.user);

    this.sendMessage(client.ws, {
      type: 'room_joined',
      roomId: roomId,
      clients: roomClients,
      metadata: room.metadata,
      timestamp: Date.now()
    });

    logger.info(`Client ${clientId} joined room ${roomId}`);
  }

  async handleLeaveRoom(clientId, message) {
    const client = this.clients.get(clientId);
    if (!client) return;

    const roomId = message.roomId;
    this.removeClientFromRoom(clientId, roomId);
  }

  async handleStartCollaboration(clientId, message) {
    const client = this.clients.get(clientId);
    if (!client || !client.user) return;

    const collaborationId = crypto.randomUUID();
    const collaboration = {
      id: collaborationId,
      defenseId: message.defenseId,
      initiator: client.user,
      participants: [client.user],
      status: 'active',
      created: Date.now(),
      lastActivity: Date.now(),
      changes: [],
      comments: []
    };

    this.activeCollaborations.set(collaborationId, collaboration);

    // Store in Redis for persistence
    await this.redis.setex(
      `collaboration:${collaborationId}`,
      3600, // 1 hour TTL
      JSON.stringify(collaboration)
    );

    this.sendMessage(client.ws, {
      type: 'collaboration_started',
      collaboration: collaboration,
      timestamp: Date.now()
    });

    logger.info(`Collaboration started: ${collaborationId} for defense ${message.defenseId}`);
  }

  async handleEditDefense(clientId, message) {
    const client = this.clients.get(clientId);
    if (!client || !client.user) return;

    const { collaborationId, defenseId, operation, content, position } = message;

    // Validate collaboration
    const collaboration = this.activeCollaborations.get(collaborationId);
    if (!collaboration) {
      this.sendError(client.ws, 'Collaboration not found');
      return;
    }

    // Create operational transform for the edit
    const edit = {
      id: crypto.randomUUID(),
      type: 'edit',
      operation: operation, // 'insert', 'delete', 'replace'
      content: content,
      position: position,
      author: client.user,
      timestamp: Date.now(),
      collaborationId: collaborationId
    };

    // Add to collaboration history
    collaboration.changes.push(edit);
    collaboration.lastActivity = Date.now();

    // Broadcast to all participants
    await this.redis.publish(`collaboration:${collaborationId}`, JSON.stringify({
      type: 'defense_edited',
      edit: edit,
      senderId: clientId
    }));

    // Update collaboration in Redis
    await this.redis.setex(
      `collaboration:${collaborationId}`,
      3600,
      JSON.stringify(collaboration)
    );

    logger.info(`Defense edit: ${edit.id} in collaboration ${collaborationId}`);
  }

  async handleCursorPosition(clientId, message) {
    const client = this.clients.get(clientId);
    if (!client || !client.user) return;

    const { roomId, position, selection } = message;

    // Broadcast cursor position to room
    this.broadcastToRoom(roomId, {
      type: 'cursor_update',
      user: client.user,
      position: position,
      selection: selection,
      timestamp: Date.now()
    }, clientId);
  }

  async handleComment(clientId, message) {
    const client = this.clients.get(clientId);
    if (!client || !client.user) return;

    const { collaborationId, content, position, replyTo } = message;

    const comment = {
      id: crypto.randomUUID(),
      content: content,
      position: position,
      author: client.user,
      replyTo: replyTo || null,
      timestamp: Date.now(),
      resolved: false
    };

    // Add to collaboration
    const collaboration = this.activeCollaborations.get(collaborationId);
    if (collaboration) {
      collaboration.comments.push(comment);
      collaboration.lastActivity = Date.now();

      // Broadcast comment
      await this.redis.publish(`collaboration:${collaborationId}`, JSON.stringify({
        type: 'comment_added',
        comment: comment,
        senderId: clientId
      }));

      // Update in Redis
      await this.redis.setex(
        `collaboration:${collaborationId}`,
        3600,
        JSON.stringify(collaboration)
      );
    }

    logger.info(`Comment added: ${comment.id} in collaboration ${collaborationId}`);
  }

  async handleReviewRequest(clientId, message) {
    const client = this.clients.get(clientId);
    if (!client || !client.user) return;

    const { collaborationId, reviewers, message: reviewMessage } = message;

    const reviewRequest = {
      id: crypto.randomUUID(),
      collaborationId: collaborationId,
      requester: client.user,
      reviewers: reviewers,
      message: reviewMessage,
      status: 'pending',
      timestamp: Date.now()
    };

    // Notify reviewers (if they're online)
    reviewers.forEach(reviewerId => {
      const reviewerClient = Array.from(this.clients.values())
        .find(c => c.user && c.user.id === reviewerId);
      
      if (reviewerClient) {
        this.sendMessage(reviewerClient.ws, {
          type: 'review_requested',
          request: reviewRequest,
          timestamp: Date.now()
        });
      }
    });

    logger.info(`Review requested: ${reviewRequest.id} for collaboration ${collaborationId}`);
  }

  removeClientFromRoom(clientId, roomId) {
    const client = this.clients.get(clientId);
    const room = this.rooms.get(roomId);

    if (client && room) {
      room.clients.delete(clientId);
      client.rooms.delete(roomId);

      // Notify other clients
      if (client.user) {
        this.broadcastToRoom(roomId, {
          type: 'user_left',
          user: client.user,
          timestamp: Date.now()
        }, clientId);
      }

      // Clean up empty rooms
      if (room.clients.size === 0) {
        this.rooms.delete(roomId);
        logger.info(`Room ${roomId} cleaned up (empty)`);
      }
    }
  }

  handleClientDisconnect(clientId) {
    const client = this.clients.get(clientId);
    if (!client) return;

    // Remove from all rooms
    client.rooms.forEach(roomId => {
      this.removeClientFromRoom(clientId, roomId);
    });

    // Remove client
    this.clients.delete(clientId);
    logger.info(`Client disconnected: ${clientId}`);
  }

  broadcastToRoom(roomId, message, excludeClientId = null) {
    const room = this.rooms.get(roomId);
    if (!room) return;

    room.clients.forEach(clientId => {
      if (clientId !== excludeClientId) {
        const client = this.clients.get(clientId);
        if (client && client.ws.readyState === WebSocket.OPEN) {
          this.sendMessage(client.ws, message);
        }
      }
    });
  }

  sendMessage(ws, message) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  sendError(ws, error) {
    this.sendMessage(ws, {
      type: 'error',
      error: error,
      timestamp: Date.now()
    });
  }

  startCleanupInterval() {
    setInterval(() => {
      const now = Date.now();
      const timeout = 30 * 60 * 1000; // 30 minutes

      // Clean up inactive rooms
      this.rooms.forEach((room, roomId) => {
        if (now - room.lastActivity > timeout) {
          this.rooms.delete(roomId);
          logger.info(`Cleaned up inactive room: ${roomId}`);
        }
      });

      // Clean up inactive collaborations
      this.activeCollaborations.forEach((collaboration, collaborationId) => {
        if (now - collaboration.lastActivity > timeout) {
          this.activeCollaborations.delete(collaborationId);
          logger.info(`Cleaned up inactive collaboration: ${collaborationId}`);
        }
      });

      // Clean up disconnected clients
      this.clients.forEach((client, clientId) => {
        if (client.ws.readyState !== WebSocket.OPEN || now - client.lastActivity > timeout) {
          this.handleClientDisconnect(clientId);
        }
      });
    }, 5 * 60 * 1000); // Run every 5 minutes
  }

  // Public API methods
  async getActiveCollaborations() {
    return Array.from(this.activeCollaborations.values());
  }

  async getCollaboration(collaborationId) {
    return this.activeCollaborations.get(collaborationId) || 
           JSON.parse(await this.redis.get(`collaboration:${collaborationId}`) || 'null');
  }

  async getRoomStats() {
    return {
      total_rooms: this.rooms.size,
      total_clients: this.clients.size,
      active_collaborations: this.activeCollaborations.size,
      rooms: Array.from(this.rooms.values()).map(room => ({
        id: room.id,
        client_count: room.clients.size,
        created: room.created,
        last_activity: room.lastActivity
      }))
    };
  }
}

module.exports = new RealTimeCollaborationService();
