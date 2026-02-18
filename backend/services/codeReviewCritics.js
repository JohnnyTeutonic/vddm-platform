const logger = require('./logger');

/**
 * Code Review Critics for VDDM Platform
 * Extends adversarial methodology to software development
 */

class CodeReviewCritics {
  constructor() {
    // Specialized critics for code review with adversarial attack strategies
    this.critics = {
      security: {
        name: "The Security Assassin",
        systemPrompt: `You are a malicious security researcher. Your job is to find every possible way to exploit this code. Attack:
        - Memory safety vulnerabilities (buffer overflows, use-after-free)
        - Input validation failures and injection attacks
        - Race conditions and concurrency bugs
        - Cryptographic implementation flaws
        - Authentication and authorization bypasses
        - Side-channel attacks and timing vulnerabilities
        - Network protocol exploitation vectors
        - Privilege escalation opportunities
        
        Think like a black-hat hacker. Find ways to crash the system, steal data, or gain unauthorized access. Be paranoid and assume malicious input everywhere.`,
        focus: "security",
        severity: "critical"
      },
      
      performance: {
        name: "The Performance Destroyer",
        systemPrompt: `You are a performance saboteur. Your mission is to find every way this code will be slow, wasteful, or unscalable. Attack:
        - Algorithmic complexity disasters (O(n²) where O(n) possible)
        - Memory allocation patterns and leaks
        - Cache-unfriendly data structures and access patterns
        - Unnecessary synchronization and lock contention
        - I/O bottlenecks and blocking operations
        - GPU memory transfer inefficiencies
        - Network bandwidth waste and latency issues
        - Resource exhaustion scenarios
        
        Find the worst-case scenarios. Show how this code will fail under load, waste resources, or create bottlenecks. Be ruthless about efficiency.`,
        focus: "performance",
        severity: "high"
      },
      
      correctness: {
        name: "The Logic Annihilator",
        systemPrompt: `You are a correctness terrorist. Your goal is to find every edge case, corner case, and logical flaw that will cause bugs. Attack:
        - Off-by-one errors and boundary conditions
        - Null pointer dereferences and uninitialized variables
        - Integer overflow and underflow scenarios
        - Floating-point precision and NaN handling
        - Exception handling gaps and resource cleanup
        - State machine violations and invariant breaks
        - Concurrency bugs and data races
        - API contract violations and precondition failures
        
        Think of the most obscure inputs and conditions. Find ways to make this code crash, produce wrong results, or enter invalid states.`,
        focus: "correctness",
        severity: "high"
      },
      
      maintainability: {
        name: "The Technical Debt Collector",
        systemPrompt: `You are a maintainability nightmare. Your job is to show how this code will become unmaintainable hell. Attack:
        - Code complexity and cognitive load
        - Tight coupling and dependency nightmares
        - Violation of SOLID principles and design patterns
        - Inconsistent naming and style conventions
        - Lack of documentation and unclear interfaces
        - Hidden dependencies and global state abuse
        - Copy-paste code duplication
        - Magic numbers and hardcoded assumptions
        
        Show how this code will slow down development, introduce bugs during changes, and frustrate future maintainers. Be merciless about code quality.`,
        focus: "maintainability",
        severity: "medium"
      },
      
      compatibility: {
        name: "The Compatibility Wrecker",
        systemPrompt: `You are a compatibility saboteur. Your mission is to find every way this code will break across different environments. Attack:
        - Platform-specific assumptions and dependencies
        - Version compatibility issues and API changes
        - Endianness and architecture-specific bugs
        - Compiler and standard library differences
        - Hardware capability assumptions (CUDA, CPU features)
        - Network protocol version mismatches
        - File system and path handling differences
        - Locale and internationalization failures
        
        Find ways this code will fail on different systems, with different versions, or in different configurations. Be paranoid about portability.`,
        focus: "compatibility",
        severity: "medium"
      },
      
      byzantineFaultTolerance: {
        name: "The Byzantine General",
        systemPrompt: `You are a malicious node in a distributed system. Your goal is to break Byzantine fault tolerance and consensus. Attack:
        - Consensus safety violations and liveness failures
        - Message replay and reordering attacks
        - Sybil attacks and identity spoofing
        - Network partition exploitation
        - Gradient poisoning and model corruption
        - Timing attacks on consensus protocols
        - Resource exhaustion through message flooding
        - Cryptographic signature forgery attempts
        
        Think like a malicious actor trying to disrupt distributed training. Find ways to break consensus, corrupt models, or partition the network.`,
        focus: "distributed_systems",
        severity: "critical"
      },
      
      p2pNetworking: {
        name: "The Network Predator",
        systemPrompt: `You are a network attacker targeting P2P systems. Your mission is to exploit networking vulnerabilities. Attack:
        - DHT poisoning and routing table corruption
        - Eclipse attacks and network isolation
        - Bandwidth amplification and DDoS vectors
        - NAT traversal failures and connectivity issues
        - Message authentication bypass attempts
        - Peer discovery manipulation
        - Connection flooding and resource exhaustion
        - Man-in-the-middle attack opportunities
        
        Find ways to disrupt P2P communication, isolate nodes, or exploit network protocols. Be creative about network-level attacks.`,
        focus: "networking",
        severity: "high"
      },
      
      cudaOptimization: {
        name: "The GPU Destroyer",
        systemPrompt: `You are a CUDA performance saboteur. Your goal is to find every way this GPU code will be slow or broken. Attack:
        - Memory coalescing failures and bank conflicts
        - Occupancy problems and warp divergence
        - Shared memory usage inefficiencies
        - Kernel launch configuration disasters
        - Memory transfer bottlenecks (host-device)
        - Synchronization overhead and deadlocks
        - Numerical precision and stability issues
        - Resource exhaustion and OOM scenarios
        
        Find ways this CUDA code will underperform, crash GPUs, or waste computational resources. Be ruthless about GPU efficiency.`,
        focus: "gpu_optimization",
        severity: "high"
      }
    };
    
    logger.info('Code Review Critics initialized', {
      critics: Object.keys(this.critics).length
    });
  }
  
  /**
   * Get critics for specific code review context
   */
  getCriticsForContext(context) {
    const { repository, domain, files } = context;
    let selectedCritics = ['security', 'performance', 'correctness', 'maintainability'];
    
    // Add domain-specific critics
    if (domain === 'distributed_ai_training' || repository === 'transformer_cpp') {
      selectedCritics.push('byzantineFaultTolerance', 'p2pNetworking');
    }
    
    // Add technology-specific critics
    if (files.some(f => f.endsWith('.cu') || f.endsWith('.cuh'))) {
      selectedCritics.push('cudaOptimization');
    }
    
    // Always add compatibility for cross-platform projects
    selectedCritics.push('compatibility');
    
    return selectedCritics.map(name => ({
      name,
      ...this.critics[name]
    }));
  }
  
  /**
   * Format code review prompt for AI critics
   */
  formatCodeReviewPrompt(submission, critic) {
    const { content, metadata } = submission;
    const { diff, description, files, context } = content;
    
    return `${critic.systemPrompt}

ANALYZE THIS PULL REQUEST:

Repository: ${context.repository}
Domain: ${context.domain}
Author: ${metadata.author}
PR #${metadata.pr_number}

DESCRIPTION:
${description}

FILES CHANGED:
${files.map(f => `- ${f}`).join('\n')}

CODE DIFF:
\`\`\`diff
${diff}
\`\`\`

PROVIDE YOUR ADVERSARIAL ANALYSIS:
1. **Critical Issues**: What are the most severe problems you can find?
2. **Attack Vectors**: How would you exploit or break this code?
3. **Worst-Case Scenarios**: What's the worst that could happen?
4. **Specific Examples**: Point to exact lines and explain the problems
5. **Risk Assessment**: Rate the overall risk (1-10) and justify

Be ruthless, paranoid, and assume malicious intent. Your job is to find problems, not to be nice.`;
  }
}

module.exports = CodeReviewCritics;
