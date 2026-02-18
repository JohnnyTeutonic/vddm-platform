const { Octokit } = require('@octokit/rest');
const crypto = require('crypto');
const logger = require('../services/logger');

/**
 * GitHub Integration for VDDM Platform
 * Seamlessly integrates code review into existing adversarial validation
 */

class GitHubVDDMIntegration {
  constructor(vddmPlatform, config = {}) {
    this.vddm = vddmPlatform;
    this.config = {
      webhookSecret: process.env.GITHUB_WEBHOOK_SECRET,
      githubToken: process.env.GITHUB_TOKEN,
      repositories: config.repositories || ['transformer_cpp'],
      autoApproveThreshold: config.autoApproveThreshold || 0.95,
      ...config
    };
    
    // Initialize GitHub API client
    this.octokit = new Octokit({
      auth: this.config.githubToken
    });
    
    logger.info('GitHub VDDM Integration initialized', {
      repositories: this.config.repositories,
      autoApproveThreshold: this.config.autoApproveThreshold
    });
  }
  
  /**
   * Verify GitHub webhook signature
   */
  verifyWebhookSignature(payload, signature) {
    if (!this.config.webhookSecret) {
      logger.warn('No webhook secret configured, skipping verification');
      return true;
    }
    
    const expectedSignature = crypto
      .createHmac('sha256', this.config.webhookSecret)
      .update(payload)
      .digest('hex');
      
    return crypto.timingSafeEqual(
      Buffer.from(`sha256=${expectedSignature}`),
      Buffer.from(signature)
    );
  }
  
  /**
   * Handle GitHub webhook events
   */
  async handleWebhook(event, payload) {
    try {
      switch (event) {
        case 'pull_request':
          return await this.handlePullRequest(payload);
        case 'pull_request_review':
          return await this.handlePullRequestReview(payload);
        default:
          logger.debug('Unhandled webhook event', { event });
          return { status: 'ignored', event };
      }
    } catch (error) {
      logger.error('Error handling GitHub webhook', { event, error: error.message });
      throw error;
    }
  }
  
  /**
   * Handle pull request events
   */
  async handlePullRequest(payload) {
    const { action, pull_request, repository } = payload;
    
    // Only process configured repositories
    if (!this.config.repositories.includes(repository.name)) {
      return { status: 'ignored', reason: 'repository_not_configured' };
    }
    
    // Only process opened and synchronized PRs
    if (!['opened', 'synchronize'].includes(action)) {
      return { status: 'ignored', reason: 'action_not_relevant' };
    }
    
    logger.info('Processing pull request', {
      repository: repository.name,
      pr: pull_request.number,
      action,
      author: pull_request.user.login
    });
    
    // Get PR diff and files
    const prData = await this.getPullRequestData(repository.owner.login, repository.name, pull_request.number);
    
    // Convert to VDDM submission format
    const submission = this.convertPRToVDDMSubmission(prData, pull_request, repository);
    
    // Process through VDDM adversarial pipeline
    const vddmResults = await this.vddm.processSubmission(submission);
    
    // Post results as PR comment
    await this.postVDDMResults(repository.owner.login, repository.name, pull_request.number, vddmResults);
    
    // Auto-approve if confidence is high enough
    if (vddmResults.confidence_score >= this.config.autoApproveThreshold) {
      await this.autoApprovePR(repository.owner.login, repository.name, pull_request.number, vddmResults);
    }
    
    return {
      status: 'processed',
      pr: pull_request.number,
      confidence: vddmResults.confidence_score,
      risk_level: vddmResults.risk_level
    };
  }
  
  /**
   * Get detailed PR data including diff and files
   */
  async getPullRequestData(owner, repo, prNumber) {
    try {
      // Get PR details
      const { data: pr } = await this.octokit.pulls.get({
        owner,
        repo,
        pull_number: prNumber
      });
      
      // Get PR diff
      const { data: diff } = await this.octokit.pulls.get({
        owner,
        repo,
        pull_number: prNumber,
        mediaType: {
          format: 'diff'
        }
      });
      
      // Get changed files
      const { data: files } = await this.octokit.pulls.listFiles({
        owner,
        repo,
        pull_number: prNumber
      });
      
      return {
        pr,
        diff,
        files: files.map(f => ({
          filename: f.filename,
          status: f.status,
          additions: f.additions,
          deletions: f.deletions,
          changes: f.changes,
          patch: f.patch
        }))
      };
    } catch (error) {
      logger.error('Error fetching PR data', { owner, repo, prNumber, error: error.message });
      throw error;
    }
  }
  
  /**
   * Convert GitHub PR to VDDM submission format
   */
  convertPRToVDDMSubmission(prData, pullRequest, repository) {
    const { pr, diff, files } = prData;
    
    return {
      type: 'code_review',
      content: {
        diff: diff,
        description: pr.body || 'No description provided',
        files: files.map(f => f.filename),
        context: {
          repository: repository.name,
          domain: this.inferDomain(repository.name),
          branch: pr.head.ref,
          base_branch: pr.base.ref,
          commits: pr.commits,
          additions: pr.additions,
          deletions: pr.deletions
        }
      },
      metadata: {
        author: pr.user.login,
        pr_number: pr.number,
        pr_url: pr.html_url,
        timestamp: new Date(pr.created_at),
        updated_at: new Date(pr.updated_at),
        repository: {
          name: repository.name,
          full_name: repository.full_name,
          owner: repository.owner.login
        }
      }
    };
  }
  
  /**
   * Infer domain from repository name
   */
  inferDomain(repoName) {
    const domainMap = {
      'transformer_cpp': 'distributed_ai_training',
      'vddm-platform': 'academic_validation',
      // Add more mappings as needed
    };
    
    return domainMap[repoName] || 'general_software';
  }
  
  /**
   * Post VDDM results as GitHub PR comment
   */
  async postVDDMResults(owner, repo, prNumber, vddmResults) {
    try {
      const comment = this.formatVDDMResultsForGitHub(vddmResults);
      
      await this.octokit.issues.createComment({
        owner,
        repo,
        issue_number: prNumber,
        body: comment
      });
      
      logger.info('Posted VDDM results to PR', { owner, repo, prNumber });
    } catch (error) {
      logger.error('Error posting VDDM results', { owner, repo, prNumber, error: error.message });
      throw error;
    }
  }
  
  /**
   * Format VDDM results for GitHub comment
   */
  formatVDDMResultsForGitHub(results) {
    const { confidence_score, risk_level, defense_matrix, improvement_suggestions, id } = results;
    
    const riskEmoji = {
      'low': '✅',
      'medium': '⚠️',
      'high': '🚨',
      'critical': '💀'
    };
    
    const confidenceBar = '█'.repeat(Math.floor(confidence_score * 10)) + '░'.repeat(10 - Math.floor(confidence_score * 10));
    
    let comment = `## 🛡️ VDDM Adversarial Code Review Results

**Overall Confidence**: ${(confidence_score * 100).toFixed(1)}% ${confidenceBar}
**Risk Assessment**: ${riskEmoji[risk_level]} ${risk_level.toUpperCase()}

### 🎯 Adversarial Analysis Summary

`;
    
    // Add defense matrix results
    if (defense_matrix && defense_matrix.categories) {
      comment += `### 🔍 Defense Matrix Results\n\n`;
      
      for (const [category, analysis] of Object.entries(defense_matrix.categories)) {
        const categoryRisk = analysis.risk_level || 'unknown';
        comment += `**${category.replace(/_/g, ' ').toUpperCase()}** ${riskEmoji[categoryRisk] || '❓'}\n`;
        
        if (analysis.critical_issues && analysis.critical_issues.length > 0) {
          comment += `- 🚨 **Critical Issues**: ${analysis.critical_issues.length}\n`;
          analysis.critical_issues.slice(0, 3).forEach(issue => {
            comment += `  - ${issue}\n`;
          });
        }
        
        if (analysis.recommendations && analysis.recommendations.length > 0) {
          comment += `- 💡 **Key Recommendations**: ${analysis.recommendations.slice(0, 2).join(', ')}\n`;
        }
        
        comment += `\n`;
      }
    }
    
    // Add improvement suggestions
    if (improvement_suggestions && improvement_suggestions.length > 0) {
      comment += `### 💡 Improvement Suggestions\n\n`;
      improvement_suggestions.slice(0, 5).forEach((suggestion, index) => {
        comment += `${index + 1}. ${suggestion}\n`;
      });
      comment += `\n`;
    }
    
    // Add footer with link to full report
    comment += `---
*This review was generated using the [VDDM Adversarial Validation Platform](${process.env.VDDM_BASE_URL || 'http://localhost:3000'}/reports/${id})*
*🎯 Methodology: Systematic adversarial testing with Byzantine fault tolerance analysis*`;
    
    return comment;
  }
  
  /**
   * Auto-approve PR if confidence is high enough
   */
  async autoApprovePR(owner, repo, prNumber, vddmResults) {
    try {
      await this.octokit.pulls.createReview({
        owner,
        repo,
        pull_number: prNumber,
        event: 'APPROVE',
        body: `🤖 **Auto-approved by VDDM Platform**

This PR has passed adversarial validation with ${(vddmResults.confidence_score * 100).toFixed(1)}% confidence.

All critical security, performance, and correctness checks have been satisfied.`
      });
      
      logger.info('Auto-approved PR', { owner, repo, prNumber, confidence: vddmResults.confidence_score });
    } catch (error) {
      logger.error('Error auto-approving PR', { owner, repo, prNumber, error: error.message });
      // Don't throw - auto-approval failure shouldn't break the pipeline
    }
  }
  
  /**
   * Handle pull request review events
   */
  async handlePullRequestReview(payload) {
    // Could be used for tracking human review vs VDDM predictions
    const { action, review, pull_request, repository } = payload;
    
    logger.info('PR review event', {
      repository: repository.name,
      pr: pull_request.number,
      action,
      reviewer: review.user.login,
      state: review.state
    });
    
    // Future: Track effectiveness of VDDM predictions vs human reviews
    return { status: 'logged' };
  }
}

module.exports = GitHubVDDMIntegration;
