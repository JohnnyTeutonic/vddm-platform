const WebSocket = require('ws');
const https = require('https');
const http = require('http');
const EventEmitter = require('events');
const crypto = require('crypto');
const logger = require('./logger');

/**
 * Distributed Networking Service for VDDM Multi-Node Communication
 * 
 * Handles:
 * - Peer-to-peer communication between VDDM nodes
 * - Message routing and delivery
 * - Network topology management
 * - Connection pooling and load balancing
 * - Secure message encryption
 */
class DistributedNetworkingService extends EventEmitter {
  constructor(nodeId, config = {}) {
    super();
    
    this.nodeId = nodeId;
    this.config = {
      port: config.port || 8080,
      maxConnections: config.maxConnections || 100,
      heartbeatInterval: config.heartbeatInterval || 30000,
      reconnectDelay: config.reconnectDelay || 5000,
      messageTimeout: config.messageTimeout || 10000,
      enableEncryption: config.enableEncryption || true,
      ...config
    };
    
    // Network state
    this.server = null;
    this.connections = new Map(); // nodeId -> WebSocket connection
    this.pendingConnections = new Map(); // nodeId -> connection attempt
    this.messageQueue = new Map(); // nodeId -> message queue
    this.pendingMessages = new Map(); // messageId -> Promise resolver
    
    // Routing table
    this.routingTable = new Map(); // nodeId -> { endpoint, lastSeen, hops }
    this.knownPeers = new Set();
    
    // Security
    this.nodeKeys = new Map(); // nodeId -> public key
    this.privateKey = this.generatePrivateKey();
    this.publicKey = this.generatePublicKey();
    
    // Performance metrics
    this.metrics = {
      messagesSent: 0,
      messagesReceived: 0,
      bytesTransferred: 0,
      connectionFailures: 0,
      averageLatency: 0,
      activeConnections: 0
    };
    
    this.startServer();
    this.startHeartbeat();
    
    logger.info(`Distributed networking service initialized for node ${nodeId} on port ${this.config.port}`);
  }
  
  /**
   * Start the WebSocket server
   */
  startServer() {
    this.server = new WebSocket.Server({
      port: this.config.port,
      maxPayload: 10 * 1024 * 1024 // 10MB max message size
    });
    
    this.server.on('connection', (ws, req) => {
      this.handleIncomingConnection(ws, req);
    });
    
    this.server.on('error', (error) => {
      logger.error('WebSocket server error:', error);
    });
    
    logger.info(`WebSocket server started on port ${this.config.port}`);
  }
  
  /**
   * Handle incoming WebSocket connection
   */
  handleIncomingConnection(ws, req) {
    const remoteAddress = req.socket.remoteAddress;
    logger.info(`Incoming connection from ${remoteAddress}`);
    
    // Set up connection handlers
    ws.on('message', (data) => {
      this.handleIncomingMessage(ws, data);
    });
    
    ws.on('close', () => {
      this.handleConnectionClose(ws);
    });
    
    ws.on('error', (error) => {
      logger.error('WebSocket connection error:', error);
      this.handleConnectionError(ws, error);
    });
    
    // Send handshake
    this.sendHandshake(ws);
  }
  
  /**
   * Send handshake to establish node identity
   */
  sendHandshake(ws) {
    const handshake = {
      type: 'handshake',
      nodeId: this.nodeId,
      publicKey: this.publicKey,
      timestamp: Date.now(),
      version: '1.0'
    };
    
    this.sendMessage(ws, handshake);
  }
  
  /**
   * Handle incoming message
   */
  async handleIncomingMessage(ws, data) {
    try {
      const message = JSON.parse(data.toString());
      this.metrics.messagesReceived++;
      this.metrics.bytesTransferred += data.length;
      
      // Handle different message types
      switch (message.type) {
        case 'handshake':
          await this.handleHandshake(ws, message);
          break;
          
        case 'handshake_response':
          await this.handleHandshakeResponse(ws, message);
          break;
          
        case 'consensus_proposal':
        case 'consensus_vote':
        case 'consensus_result':
          this.emit('consensusMessage', message);
          break;
          
        case 'research_data':
          this.emit('researchData', message);
          break;
          
        case 'heartbeat':
          await this.handleHeartbeat(ws, message);
          break;
          
        case 'routing_update':
          await this.handleRoutingUpdate(message);
          break;
          
        case 'message_ack':
          this.handleMessageAck(message);
          break;
          
        default:
          logger.warn(`Unknown message type: ${message.type}`);
      }
      
    } catch (error) {
      logger.error('Error handling incoming message:', error);
    }
  }
  
  /**
   * Handle handshake from peer
   */
  async handleHandshake(ws, message) {
    const { nodeId, publicKey, timestamp } = message;
    
    // Verify handshake
    if (!nodeId || !publicKey) {
      logger.warn('Invalid handshake received');
      ws.close();
      return;
    }
    
    // Store connection
    this.connections.set(nodeId, ws);
    this.nodeKeys.set(nodeId, publicKey);
    this.knownPeers.add(nodeId);
    
    // Update routing table
    this.routingTable.set(nodeId, {
      endpoint: ws._socket.remoteAddress,
      lastSeen: Date.now(),
      hops: 1,
      connection: ws
    });
    
    // Send handshake response
    const response = {
      type: 'handshake_response',
      nodeId: this.nodeId,
      publicKey: this.publicKey,
      timestamp: Date.now(),
      accepted: true
    };
    
    this.sendMessage(ws, response);
    
    // Process queued messages
    await this.processQueuedMessages(nodeId);
    
    this.emit('peerConnected', { nodeId, publicKey });
    logger.info(`Established connection with peer ${nodeId}`);
  }
  
  /**
   * Handle handshake response
   */
  async handleHandshakeResponse(ws, message) {
    const { nodeId, accepted } = message;
    
    if (accepted) {
      this.connections.set(nodeId, ws);
      this.emit('peerConnected', { nodeId });
      await this.processQueuedMessages(nodeId);
    } else {
      logger.warn(`Handshake rejected by ${nodeId}`);
      ws.close();
    }
  }
  
  /**
   * Connect to a peer node
   */
  async connectToPeer(nodeId, endpoint) {
    if (this.connections.has(nodeId)) {
      return true; // Already connected
    }
    
    if (this.pendingConnections.has(nodeId)) {
      return false; // Connection attempt in progress
    }
    
    try {
      logger.info(`Connecting to peer ${nodeId} at ${endpoint}`);
      
      const ws = new WebSocket(endpoint);
      this.pendingConnections.set(nodeId, ws);
      
      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error('Connection timeout'));
        }, 10000);
        
        ws.on('open', () => {
          clearTimeout(timeout);
          this.pendingConnections.delete(nodeId);
          
          // Set up message handlers
          ws.on('message', (data) => {
            this.handleIncomingMessage(ws, data);
          });
          
          ws.on('close', () => {
            this.handleConnectionClose(ws);
          });
          
          ws.on('error', (error) => {
            this.handleConnectionError(ws, error);
          });
          
          // Send handshake
          this.sendHandshake(ws);
          resolve(true);
        });
        
        ws.on('error', (error) => {
          clearTimeout(timeout);
          this.pendingConnections.delete(nodeId);
          this.metrics.connectionFailures++;
          reject(error);
        });
      });
      
    } catch (error) {
      this.pendingConnections.delete(nodeId);
      logger.error(`Failed to connect to peer ${nodeId}:`, error);
      return false;
    }
  }
  
  /**
   * Send message to specific peer
   */
  async sendToPeer(nodeId, message) {
    const connection = this.connections.get(nodeId);
    
    if (!connection || connection.readyState !== WebSocket.OPEN) {
      // Queue message for later delivery
      if (!this.messageQueue.has(nodeId)) {
        this.messageQueue.set(nodeId, []);
      }
      this.messageQueue.get(nodeId).push(message);
      
      // Try to reconnect
      const routingInfo = this.routingTable.get(nodeId);
      if (routingInfo) {
        await this.connectToPeer(nodeId, routingInfo.endpoint);
      }
      
      return false;
    }
    
    // Add message ID for acknowledgment
    message.messageId = this.generateMessageId();
    message.from = this.nodeId;
    message.timestamp = Date.now();
    
    // Encrypt message if enabled
    if (this.config.enableEncryption) {
      message = this.encryptMessage(message, nodeId);
    }
    
    this.sendMessage(connection, message);
    this.metrics.messagesSent++;
    
    return true;
  }
  
  /**
   * Broadcast message to all connected peers
   */
  async broadcastMessage(message) {
    const results = [];
    
    for (const nodeId of this.connections.keys()) {
      const result = await this.sendToPeer(nodeId, { ...message });
      results.push({ nodeId, success: result });
    }
    
    return results;
  }
  
  /**
   * Send message through WebSocket
   */
  sendMessage(ws, message) {
    if (ws.readyState === WebSocket.OPEN) {
      const data = JSON.stringify(message);
      ws.send(data);
      this.metrics.bytesTransferred += data.length;
    }
  }
  
  /**
   * Process queued messages for a peer
   */
  async processQueuedMessages(nodeId) {
    const queue = this.messageQueue.get(nodeId);
    if (!queue || queue.length === 0) {
      return;
    }
    
    logger.info(`Processing ${queue.length} queued messages for ${nodeId}`);
    
    for (const message of queue) {
      await this.sendToPeer(nodeId, message);
    }
    
    this.messageQueue.delete(nodeId);
  }
  
  /**
   * Handle connection close
   */
  handleConnectionClose(ws) {
    // Find and remove connection
    for (const [nodeId, connection] of this.connections.entries()) {
      if (connection === ws) {
        this.connections.delete(nodeId);
        this.emit('peerDisconnected', { nodeId });
        logger.info(`Peer ${nodeId} disconnected`);
        break;
      }
    }
    
    this.updateMetrics();
  }
  
  /**
   * Handle connection error
   */
  handleConnectionError(ws, error) {
    logger.error('Connection error:', error);
    this.metrics.connectionFailures++;
    this.handleConnectionClose(ws);
  }
  
  /**
   * Handle heartbeat message
   */
  async handleHeartbeat(ws, message) {
    const { nodeId, timestamp } = message;
    
    // Update last seen time
    const routingInfo = this.routingTable.get(nodeId);
    if (routingInfo) {
      routingInfo.lastSeen = Date.now();
    }
    
    // Send heartbeat response
    const response = {
      type: 'heartbeat_response',
      nodeId: this.nodeId,
      timestamp: Date.now(),
      originalTimestamp: timestamp
    };
    
    this.sendMessage(ws, response);
  }
  
  /**
   * Handle routing table update
   */
  async handleRoutingUpdate(message) {
    const { routes } = message;
    
    for (const route of routes) {
      const { nodeId, endpoint, hops } = route;
      
      const existingRoute = this.routingTable.get(nodeId);
      if (!existingRoute || existingRoute.hops > hops + 1) {
        this.routingTable.set(nodeId, {
          endpoint,
          lastSeen: Date.now(),
          hops: hops + 1,
          via: message.from
        });
      }
    }
  }
  
  /**
   * Handle message acknowledgment
   */
  handleMessageAck(message) {
    const { messageId } = message;
    const resolver = this.pendingMessages.get(messageId);
    
    if (resolver) {
      resolver.resolve(true);
      this.pendingMessages.delete(messageId);
    }
  }
  
  /**
   * Start heartbeat mechanism
   */
  startHeartbeat() {
    setInterval(() => {
      this.sendHeartbeats();
      this.cleanupStaleRoutes();
      this.updateMetrics();
    }, this.config.heartbeatInterval);
  }
  
  /**
   * Send heartbeats to all connected peers
   */
  async sendHeartbeats() {
    const heartbeat = {
      type: 'heartbeat',
      nodeId: this.nodeId,
      timestamp: Date.now()
    };
    
    for (const [nodeId, connection] of this.connections.entries()) {
      if (connection.readyState === WebSocket.OPEN) {
        this.sendMessage(connection, heartbeat);
      }
    }
  }
  
  /**
   * Clean up stale routing entries
   */
  cleanupStaleRoutes() {
    const now = Date.now();
    const staleThreshold = this.config.heartbeatInterval * 3;
    
    for (const [nodeId, route] of this.routingTable.entries()) {
      if (now - route.lastSeen > staleThreshold) {
        this.routingTable.delete(nodeId);
        logger.info(`Removed stale route to ${nodeId}`);
      }
    }
  }
  
  /**
   * Update performance metrics
   */
  updateMetrics() {
    this.metrics.activeConnections = this.connections.size;
  }
  
  /**
   * Encrypt message for specific peer
   */
  encryptMessage(message, targetNodeId) {
    const publicKey = this.nodeKeys.get(targetNodeId);
    if (!publicKey) {
      return message; // No encryption if no public key
    }
    
    // Simplified encryption (in production, use proper crypto)
    const encrypted = {
      ...message,
      encrypted: true,
      payload: Buffer.from(JSON.stringify(message.payload || message)).toString('base64')
    };
    
    return encrypted;
  }
  
  /**
   * Decrypt incoming message
   */
  decryptMessage(message) {
    if (!message.encrypted) {
      return message;
    }
    
    try {
      const decrypted = JSON.parse(Buffer.from(message.payload, 'base64').toString());
      return { ...message, ...decrypted, encrypted: false };
    } catch (error) {
      logger.error('Failed to decrypt message:', error);
      return message;
    }
  }
  
  /**
   * Generate message ID
   */
  generateMessageId() {
    return `${this.nodeId}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  }
  
  /**
   * Generate private key
   */
  generatePrivateKey() {
    return crypto.randomBytes(32).toString('hex');
  }
  
  /**
   * Generate public key from private key
   */
  generatePublicKey() {
    return crypto.createHash('sha256').update(this.privateKey).digest('hex');
  }
  
  /**
   * Get network statistics
   */
  getNetworkStats() {
    return {
      ...this.metrics,
      connectedPeers: this.connections.size,
      knownPeers: this.knownPeers.size,
      queuedMessages: Array.from(this.messageQueue.values()).reduce((sum, queue) => sum + queue.length, 0),
      routingTableSize: this.routingTable.size
    };
  }
  
  /**
   * Get connected peers
   */
  getConnectedPeers() {
    return Array.from(this.connections.keys());
  }
  
  /**
   * Get routing table
   */
  getRoutingTable() {
    return Array.from(this.routingTable.entries()).map(([nodeId, route]) => ({
      nodeId,
      endpoint: route.endpoint,
      hops: route.hops,
      lastSeen: route.lastSeen,
      via: route.via
    }));
  }
  
  /**
   * Shutdown networking service
   */
  async shutdown() {
    logger.info('Shutting down distributed networking service');
    
    // Close all connections
    for (const connection of this.connections.values()) {
      connection.close();
    }
    
    // Close server
    if (this.server) {
      this.server.close();
    }
    
    this.removeAllListeners();
  }
}

module.exports = DistributedNetworkingService;
