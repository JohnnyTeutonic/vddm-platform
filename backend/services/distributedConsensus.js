const EventEmitter = require('events');
const crypto = require('crypto');
const logger = require('./logger');

/**
 * Distributed Consensus Engine for VDDM Multi-Node Deployment
 * 
 * Implements Byzantine Fault Tolerant consensus for:
 * - Critic agreement on research quality
 * - Distributed validation results
 * - Multi-institutional research coordination
 * - Fault-tolerant network operations
 */
class DistributedConsensusEngine extends EventEmitter {
  constructor(nodeId, config = {}) {
    super();
    
    this.nodeId = nodeId;
    this.config = {
      consensusThreshold: config.consensusThreshold || 0.67, // 67% agreement required
      maxByzantineNodes: config.maxByzantineNodes || Math.floor((config.totalNodes || 3) / 3),
      consensusTimeout: config.consensusTimeout || 30000, // 30 seconds
      heartbeatInterval: config.heartbeatInterval || 5000, // 5 seconds
      maxRetries: config.maxRetries || 3,
      ...config
    };
    
    // Network state
    this.peers = new Map(); // nodeId -> PeerInfo
    this.isLeader = false;
    this.currentTerm = 0;
    this.votedFor = null;
    this.log = []; // Consensus log entries
    this.commitIndex = -1;
    this.lastApplied = -1;
    
    // Consensus state
    this.activeProposals = new Map(); // proposalId -> ProposalState
    this.consensusResults = new Map(); // proposalId -> ConsensusResult
    
    // Byzantine fault tolerance
    this.suspiciousNodes = new Set();
    this.nodeReputations = new Map(); // nodeId -> reputation score (0-1)
    
    // Performance monitoring
    this.metrics = {
      consensusLatency: [],
      throughput: 0,
      byzantineDetections: 0,
      successfulConsensus: 0,
      failedConsensus: 0
    };
    
    this.startHeartbeat();
    logger.info(`Distributed consensus engine initialized for node ${nodeId}`);
  }
  
  /**
   * Add a peer node to the consensus network
   */
  addPeer(nodeId, endpoint, publicKey) {
    this.peers.set(nodeId, {
      nodeId,
      endpoint,
      publicKey,
      lastSeen: Date.now(),
      isAlive: true,
      reputation: this.nodeReputations.get(nodeId) || 1.0,
      consecutiveFailures: 0
    });
    
    logger.info(`Added peer ${nodeId} to consensus network`);
    this.emit('peerAdded', { nodeId, endpoint });
  }
  
  /**
   * Propose a research validation for consensus
   */
  async proposeResearchValidation(researchId, validationData, critiques) {
    const proposalId = this.generateProposalId();
    const proposal = {
      id: proposalId,
      type: 'research_validation',
      researchId,
      data: {
        validationData,
        critiques,
        proposedBy: this.nodeId,
        timestamp: Date.now()
      },
      signatures: new Map()
    };
    
    // Sign the proposal
    const signature = this.signProposal(proposal);
    proposal.signatures.set(this.nodeId, signature);
    
    // Store proposal state
    this.activeProposals.set(proposalId, {
      proposal,
      votes: new Map(), // nodeId -> vote
      startTime: Date.now(),
      phase: 'voting',
      requiredVotes: Math.ceil(this.peers.size * this.config.consensusThreshold)
    });
    
    logger.info(`Proposing research validation consensus for ${researchId}`);
    
    // Broadcast proposal to all peers
    await this.broadcastProposal(proposal);
    
    // Start consensus timeout
    this.startConsensusTimeout(proposalId);
    
    return proposalId;
  }
  
  /**
   * Propose critic quality assessment for consensus
   */
  async proposeCriticQualityAssessment(criticId, qualityMetrics, performanceData) {
    const proposalId = this.generateProposalId();
    const proposal = {
      id: proposalId,
      type: 'critic_quality',
      criticId,
      data: {
        qualityMetrics,
        performanceData,
        proposedBy: this.nodeId,
        timestamp: Date.now()
      },
      signatures: new Map()
    };
    
    const signature = this.signProposal(proposal);
    proposal.signatures.set(this.nodeId, signature);
    
    this.activeProposals.set(proposalId, {
      proposal,
      votes: new Map(),
      startTime: Date.now(),
      phase: 'voting',
      requiredVotes: Math.ceil(this.peers.size * this.config.consensusThreshold)
    });
    
    logger.info(`Proposing critic quality assessment consensus for ${criticId}`);
    
    await this.broadcastProposal(proposal);
    this.startConsensusTimeout(proposalId);
    
    return proposalId;
  }
  
  /**
   * Vote on a consensus proposal
   */
  async voteOnProposal(proposalId, vote, reasoning) {
    const proposalState = this.activeProposals.get(proposalId);
    if (!proposalState) {
      throw new Error(`Proposal ${proposalId} not found`);
    }
    
    if (proposalState.phase !== 'voting') {
      throw new Error(`Proposal ${proposalId} is not in voting phase`);
    }
    
    // Verify proposal signature
    if (!this.verifyProposalSignature(proposalState.proposal)) {
      logger.warn(`Invalid signature for proposal ${proposalId}`);
      this.flagSuspiciousNode(proposalState.proposal.data.proposedBy);
      return false;
    }
    
    // Cast vote
    const voteData = {
      proposalId,
      nodeId: this.nodeId,
      vote, // 'approve', 'reject', 'abstain'
      reasoning,
      timestamp: Date.now(),
      signature: this.signVote(proposalId, vote)
    };
    
    proposalState.votes.set(this.nodeId, voteData);
    
    // Broadcast vote to peers
    await this.broadcastVote(voteData);
    
    // Check if consensus is reached
    await this.checkConsensusReached(proposalId);
    
    logger.info(`Voted ${vote} on proposal ${proposalId}`);
    return true;
  }
  
  /**
   * Process incoming vote from peer
   */
  async processIncomingVote(voteData) {
    const { proposalId, nodeId, vote, reasoning, signature } = voteData;
    
    const proposalState = this.activeProposals.get(proposalId);
    if (!proposalState) {
      logger.warn(`Received vote for unknown proposal ${proposalId}`);
      return;
    }
    
    // Verify vote signature
    if (!this.verifyVoteSignature(voteData)) {
      logger.warn(`Invalid vote signature from node ${nodeId}`);
      this.flagSuspiciousNode(nodeId);
      return;
    }
    
    // Check for Byzantine behavior (duplicate votes, conflicting votes)
    if (proposalState.votes.has(nodeId)) {
      const existingVote = proposalState.votes.get(nodeId);
      if (existingVote.vote !== vote) {
        logger.warn(`Byzantine behavior detected: conflicting votes from ${nodeId}`);
        this.flagSuspiciousNode(nodeId);
        return;
      }
    }
    
    // Store vote
    proposalState.votes.set(nodeId, voteData);
    
    // Check consensus
    await this.checkConsensusReached(proposalId);
  }
  
  /**
   * Check if consensus has been reached for a proposal
   */
  async checkConsensusReached(proposalId) {
    const proposalState = this.activeProposals.get(proposalId);
    if (!proposalState || proposalState.phase !== 'voting') {
      return;
    }
    
    const votes = Array.from(proposalState.votes.values());
    const totalVotes = votes.length;
    const requiredVotes = proposalState.requiredVotes;
    
    if (totalVotes < requiredVotes) {
      return; // Not enough votes yet
    }
    
    // Count votes by type
    const voteCounts = {
      approve: votes.filter(v => v.vote === 'approve').length,
      reject: votes.filter(v => v.vote === 'reject').length,
      abstain: votes.filter(v => v.vote === 'abstain').length
    };
    
    // Apply reputation weighting
    const weightedVotes = this.calculateWeightedVotes(votes);
    
    // Determine consensus result
    let consensusReached = false;
    let result = null;
    
    const approvalThreshold = this.config.consensusThreshold;
    const approvalRatio = weightedVotes.approve / (weightedVotes.approve + weightedVotes.reject);
    
    if (approvalRatio >= approvalThreshold) {
      consensusReached = true;
      result = 'approved';
    } else if ((weightedVotes.reject / (weightedVotes.approve + weightedVotes.reject)) >= approvalThreshold) {
      consensusReached = true;
      result = 'rejected';
    }
    
    if (consensusReached) {
      await this.finalizeConsensus(proposalId, result, voteCounts, votes);
    }
  }
  
  /**
   * Finalize consensus and commit result
   */
  async finalizeConsensus(proposalId, result, voteCounts, votes) {
    const proposalState = this.activeProposals.get(proposalId);
    const endTime = Date.now();
    const latency = endTime - proposalState.startTime;
    
    // Create consensus result
    const consensusResult = {
      proposalId,
      proposal: proposalState.proposal,
      result,
      voteCounts,
      votes: votes.map(v => ({
        nodeId: v.nodeId,
        vote: v.vote,
        reasoning: v.reasoning,
        timestamp: v.timestamp
      })),
      consensusLatency: latency,
      finalizedAt: endTime,
      finalizedBy: this.nodeId
    };
    
    // Store result
    this.consensusResults.set(proposalId, consensusResult);
    
    // Update proposal state
    proposalState.phase = 'finalized';
    proposalState.result = result;
    
    // Update metrics
    this.metrics.consensusLatency.push(latency);
    this.metrics.successfulConsensus++;
    
    // Update node reputations based on vote quality
    this.updateNodeReputations(proposalId, votes, result);
    
    // Broadcast consensus result
    await this.broadcastConsensusResult(consensusResult);
    
    // Emit consensus event
    this.emit('consensusReached', consensusResult);
    
    logger.info(`Consensus reached for proposal ${proposalId}: ${result} (${latency}ms)`);
    
    // Clean up old proposal
    setTimeout(() => {
      this.activeProposals.delete(proposalId);
    }, 60000); // Keep for 1 minute for late arrivals
  }
  
  /**
   * Calculate reputation-weighted votes
   */
  calculateWeightedVotes(votes) {
    const weighted = { approve: 0, reject: 0, abstain: 0 };
    
    for (const vote of votes) {
      const reputation = this.nodeReputations.get(vote.nodeId) || 1.0;
      const weight = this.suspiciousNodes.has(vote.nodeId) ? 0.1 : reputation;
      
      weighted[vote.vote] += weight;
    }
    
    return weighted;
  }
  
  /**
   * Update node reputations based on consensus outcomes
   */
  updateNodeReputations(proposalId, votes, finalResult) {
    for (const vote of votes) {
      const nodeId = vote.nodeId;
      const currentReputation = this.nodeReputations.get(nodeId) || 1.0;
      
      // Reward nodes that voted with the consensus
      let reputationDelta = 0;
      if ((finalResult === 'approved' && vote.vote === 'approve') ||
          (finalResult === 'rejected' && vote.vote === 'reject')) {
        reputationDelta = 0.01; // Small positive adjustment
      } else if (vote.vote !== 'abstain') {
        reputationDelta = -0.005; // Small negative adjustment for incorrect votes
      }
      
      const newReputation = Math.max(0.1, Math.min(1.0, currentReputation + reputationDelta));
      this.nodeReputations.set(nodeId, newReputation);
    }
  }
  
  /**
   * Flag a node as suspicious for Byzantine behavior
   */
  flagSuspiciousNode(nodeId) {
    this.suspiciousNodes.add(nodeId);
    this.metrics.byzantineDetections++;
    
    const peer = this.peers.get(nodeId);
    if (peer) {
      peer.consecutiveFailures++;
      peer.reputation *= 0.5; // Halve reputation
      
      if (peer.consecutiveFailures > 3) {
        logger.warn(`Node ${nodeId} flagged for removal due to Byzantine behavior`);
        this.emit('byzantineNodeDetected', { nodeId, reason: 'consecutive_failures' });
      }
    }
    
    logger.warn(`Node ${nodeId} flagged as suspicious`);
  }
  
  /**
   * Start heartbeat mechanism
   */
  startHeartbeat() {
    setInterval(() => {
      this.sendHeartbeat();
      this.checkPeerHealth();
    }, this.config.heartbeatInterval);
  }
  
  /**
   * Send heartbeat to all peers
   */
  async sendHeartbeat() {
    const heartbeat = {
      type: 'heartbeat',
      nodeId: this.nodeId,
      term: this.currentTerm,
      timestamp: Date.now(),
      activeProposals: Array.from(this.activeProposals.keys()),
      metrics: this.getMetricsSummary()
    };
    
    await this.broadcastMessage(heartbeat);
  }
  
  /**
   * Check peer health and remove dead nodes
   */
  checkPeerHealth() {
    const now = Date.now();
    const timeout = this.config.heartbeatInterval * 3; // 3 missed heartbeats
    
    for (const [nodeId, peer] of this.peers.entries()) {
      if (now - peer.lastSeen > timeout) {
        peer.isAlive = false;
        logger.warn(`Peer ${nodeId} appears to be dead`);
        this.emit('peerDead', { nodeId });
      }
    }
  }
  
  /**
   * Start consensus timeout for a proposal
   */
  startConsensusTimeout(proposalId) {
    setTimeout(() => {
      const proposalState = this.activeProposals.get(proposalId);
      if (proposalState && proposalState.phase === 'voting') {
        logger.warn(`Consensus timeout for proposal ${proposalId}`);
        this.handleConsensusTimeout(proposalId);
      }
    }, this.config.consensusTimeout);
  }
  
  /**
   * Handle consensus timeout
   */
  async handleConsensusTimeout(proposalId) {
    const proposalState = this.activeProposals.get(proposalId);
    if (!proposalState) return;
    
    proposalState.phase = 'timeout';
    this.metrics.failedConsensus++;
    
    logger.warn(`Consensus failed for proposal ${proposalId} due to timeout`);
    this.emit('consensusTimeout', { proposalId, proposal: proposalState.proposal });
    
    // Clean up
    setTimeout(() => {
      this.activeProposals.delete(proposalId);
    }, 10000);
  }
  
  /**
   * Generate unique proposal ID
   */
  generateProposalId() {
    return `${this.nodeId}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  }
  
  /**
   * Sign a proposal
   */
  signProposal(proposal) {
    const data = JSON.stringify({
      id: proposal.id,
      type: proposal.type,
      data: proposal.data
    });
    
    return crypto.createHash('sha256').update(data + this.nodeId).digest('hex');
  }
  
  /**
   * Sign a vote
   */
  signVote(proposalId, vote) {
    const data = `${proposalId}:${vote}:${this.nodeId}`;
    return crypto.createHash('sha256').update(data).digest('hex');
  }
  
  /**
   * Verify proposal signature
   */
  verifyProposalSignature(proposal) {
    // Simplified signature verification
    // In production, use proper cryptographic signatures
    return proposal.signatures && proposal.signatures.size > 0;
  }
  
  /**
   * Verify vote signature
   */
  verifyVoteSignature(voteData) {
    const expectedSignature = this.signVote(voteData.proposalId, voteData.vote);
    return voteData.signature === expectedSignature;
  }
  
  /**
   * Broadcast proposal to all peers
   */
  async broadcastProposal(proposal) {
    const message = {
      type: 'consensus_proposal',
      proposal,
      from: this.nodeId,
      timestamp: Date.now()
    };
    
    await this.broadcastMessage(message);
  }
  
  /**
   * Broadcast vote to all peers
   */
  async broadcastVote(voteData) {
    const message = {
      type: 'consensus_vote',
      vote: voteData,
      from: this.nodeId,
      timestamp: Date.now()
    };
    
    await this.broadcastMessage(message);
  }
  
  /**
   * Broadcast consensus result
   */
  async broadcastConsensusResult(result) {
    const message = {
      type: 'consensus_result',
      result,
      from: this.nodeId,
      timestamp: Date.now()
    };
    
    await this.broadcastMessage(message);
  }
  
  /**
   * Broadcast message to all peers
   */
  async broadcastMessage(message) {
    // This would integrate with your existing network layer
    // For now, emit event that can be handled by network service
    this.emit('broadcastMessage', message);
  }
  
  /**
   * Get metrics summary
   */
  getMetricsSummary() {
    const avgLatency = this.metrics.consensusLatency.length > 0 
      ? this.metrics.consensusLatency.reduce((a, b) => a + b, 0) / this.metrics.consensusLatency.length 
      : 0;
    
    return {
      avgConsensusLatency: avgLatency,
      successfulConsensus: this.metrics.successfulConsensus,
      failedConsensus: this.metrics.failedConsensus,
      byzantineDetections: this.metrics.byzantineDetections,
      activePeers: Array.from(this.peers.values()).filter(p => p.isAlive).length,
      suspiciousNodes: this.suspiciousNodes.size
    };
  }
  
  /**
   * Get consensus result
   */
  getConsensusResult(proposalId) {
    return this.consensusResults.get(proposalId);
  }
  
  /**
   * Get active proposals
   */
  getActiveProposals() {
    return Array.from(this.activeProposals.values()).map(state => ({
      id: state.proposal.id,
      type: state.proposal.type,
      phase: state.phase,
      votes: state.votes.size,
      requiredVotes: state.requiredVotes,
      startTime: state.startTime
    }));
  }
  
  /**
   * Shutdown consensus engine
   */
  async shutdown() {
    logger.info(`Shutting down consensus engine for node ${this.nodeId}`);
    this.removeAllListeners();
  }
}

module.exports = DistributedConsensusEngine;
