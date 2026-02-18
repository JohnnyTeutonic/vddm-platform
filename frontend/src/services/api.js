import axios from 'axios';

// Create axios instance with default config
const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || 'http://localhost:3001/api/v1',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor for auth tokens
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('vddm_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error.response?.status === 401) {
      // Handle unauthorized access
      localStorage.removeItem('vddm_token');
      window.location.href = '/login';
    }
    
    // Return a consistent error format
    const errorMessage = error.response?.data?.message || error.message || 'An error occurred';
    return Promise.reject(new Error(errorMessage));
  }
);

// Defense Matrix Search API
export const searchDefenses = async (query, options = {}) => {
  const response = await api.post('/query', {
    query,
    options: {
      limit: options.limit || 10,
      threshold: options.threshold || 0.7,
      category: options.category || null,
      paper_id: options.paper_id || null
    }
  });
  return response;
};

// Get query suggestions
export const getQuerySuggestions = async (category = null, limit = 10) => {
  const params = new URLSearchParams();
  if (category) params.append('category', category);
  params.append('limit', limit.toString());
  
  const response = await api.get(`/query/suggestions?${params}`);
  return response;
};

// Get query analytics
export const getQueryAnalytics = async (timeframe = '7d') => {
  const response = await api.get(`/query/analytics?timeframe=${timeframe}`);
  return response;
};

// Papers API
export const getPapers = async (params = {}) => {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.append(key, value.toString());
    }
  });
  
  const response = await api.get(`/papers?${searchParams}`);
  return response;
};

export const getPaper = async (id) => {
  const response = await api.get(`/papers/${id}`);
  return response;
};

export const createPaper = async (paperData) => {
  const response = await api.post('/papers', paperData);
  return response;
};

export const updatePaper = async (id, paperData) => {
  const response = await api.put(`/papers/${id}`, paperData);
  return response;
};

export const deletePaper = async (id) => {
  const response = await api.delete(`/papers/${id}`);
  return response;
};

export const getPaperStats = async (id) => {
  const response = await api.get(`/papers/${id}/stats`);
  return response;
};

// Defense Entries API
export const getDefenseEntries = async (paperId, params = {}) => {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.append(key, value.toString());
    }
  });
  
  const response = await api.get(`/defenses/${paperId}?${searchParams}`);
  return response;
};

export const createDefenseEntry = async (defenseData) => {
  const response = await api.post('/defenses', defenseData);
  return response;
};

export const updateDefenseEntry = async (id, defenseData) => {
  const response = await api.put(`/defenses/${id}`, defenseData);
  return response;
};

export const deleteDefenseEntry = async (id) => {
  const response = await api.delete(`/defenses/${id}`);
  return response;
};

// Authentication API
export const login = async (credentials) => {
  const response = await api.post('/auth/login', credentials);
  if (response.token) {
    localStorage.setItem('vddm_token', response.token);
  }
  return response;
};

export const register = async (userData) => {
  const response = await api.post('/auth/register', userData);
  return response;
};

export const logout = async () => {
  try {
    await api.post('/auth/logout');
  } finally {
    localStorage.removeItem('vddm_token');
  }
};

export const getCurrentUser = async () => {
  const response = await api.get('/auth/me');
  return response;
};

export const refreshToken = async () => {
  const response = await api.post('/auth/refresh');
  if (response.token) {
    localStorage.setItem('vddm_token', response.token);
  }
  return response;
};

// Analytics API
export const getAnalytics = async (params = {}) => {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.append(key, value.toString());
    }
  });
  
  const response = await api.get(`/analytics?${searchParams}`);
  return response;
};

// Additional API functions for new components
export const getPaper = async (paperId) => {
  const response = await api.get(`/papers/${paperId}`);
  return response.data;
};

export const getDefenseStats = async (paperId) => {
  const response = await api.get(`/defenses/stats/${paperId}`);
  return response.data;
};

// Adversarial Critique API
export const getCritiqueHistory = async (paperId) => {
  const response = await api.get(`/critique/history/${paperId}`);
  return response.data;
};

export const generateComprehensiveCritique = async (paperId, options = {}) => {
  const response = await api.post(`/critique/comprehensive/${paperId}`, {
    includeDefenseMatrix: options.includeDefenseMatrix !== false,
    saveResults: options.saveResults !== false
  });
  return response.data;
};

export const generateTargetedCritique = async (paperId, focusAreas, options = {}) => {
  const response = await api.post(`/critique/targeted/${paperId}`, {
    focusAreas,
    saveResults: options.saveResults !== false
  });
  return response.data;
};

export const getAvailableCritics = async () => {
  const response = await api.get('/critique/critics');
  return response.data;
};

export const getDefenses = async (params = {}) => {
  const searchParams = new URLSearchParams();
  
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      searchParams.append(key, value);
    }
  });
  
  const response = await api.get(`/defenses?${searchParams}`);
  return response.data;
};

export const deleteDefense = async (defenseId) => {
  const response = await api.delete(`/defenses/${defenseId}`);
  return response.data;
};

// Additional Builder-specific APIs
export const getCritiques = async (paperId) => {
  const response = await api.get(`/papers/${paperId}/critiques`);
  return response;
};

export const runComprehensiveCritique = async (paperId, options = {}) => {
  // Alias for generateComprehensiveCritique with consistent naming
  return generateComprehensiveCritique(paperId, options);
};

export const runTargetedCritique = async (paperId, options = {}) => {
  // Alias for generateTargetedCritique with consistent naming
  return generateTargetedCritique(paperId, options.focusAreas, options);
};

export const getDefenseById = async (defenseId) => {
  const response = await api.get(`/defenses/${defenseId}`);
  return response;
};

export const createDefense = async (paperId, defenseData) => {
  const response = await api.post('/defenses', { paperId, ...defenseData });
  return response;
};

export const updateDefense = async (defenseId, updates) => {
  const response = await api.put(`/defenses/${defenseId}`, updates);
  return response;
};

export const testDefenseResponse = async (paperId, data) => {
  const response = await api.post('/defenses/test', { paperId, ...data });
  return response;
};

// AI Assistant APIs
export const generateResponseSuggestion = async (data) => {
  const response = await api.post('/ai/suggest-response', data);
  return response;
};

export const getRelevantEvidence = async (data) => {
  const response = await api.post('/ai/find-evidence', data);
  return response;
};

// Advanced Query APIs
export const semanticSearch = async (query, filters = {}) => {
  const response = await api.post('/queries/semantic', { query, filters });
  return response;
};

export const exploreDefenses = async (topic) => {
  const response = await api.post('/queries/explore', { topic });
  return response;
};

// Enhanced Query APIs (from enhancedQueries routes)
export const enhancedQuery = async (query, options = {}) => {
  const response = await api.post('/queries/enhanced', {
    query,
    options: {
      limit: options.limit || 10,
      threshold: options.threshold || 0.7,
      category: options.category || null,
      includeRelated: options.includeRelated !== false,
      intelligentExpansion: options.intelligentExpansion !== false
    }
  });
  return response;
};

export const standardQuery = async (query, options = {}) => {
  const response = await api.post('/queries/standard', {
    query,
    options: {
      limit: options.limit || 10,
      threshold: options.threshold || 0.7,
      category: options.category || null
    }
  });
  return response;
};

export const getQueryStats = async () => {
  const response = await api.get('/queries/stats');
  return response;
};

export const batchQuery = async (queries) => {
  const response = await api.post('/queries/batch', { queries });
  return response;
};

// Health check
export const healthCheck = async () => {
  const response = await axios.get(`${api.defaults.baseURL.replace('/api/v1', '')}/health`);
  return response.data;
};

// Utility functions
export const isAuthenticated = () => {
  return !!localStorage.getItem('vddm_token');
};

export const getAuthToken = () => {
  return localStorage.getItem('vddm_token');
};

// ============= Vulnerability Scanning =============

/**
 * Run comprehensive vulnerability scan on paper
 */
export const scanPaperVulnerabilities = async (paperId, scanType = 'full') => {
  const response = await api.post(`/papers/${paperId}/vulnerability-scan`, { 
    scan_type: scanType 
  });
  return response.data;
};

/**
 * Get paper's vulnerability scan history
 */
export const getPaperScans = async (paperId) => {
  const response = await api.get(`/papers/${paperId}/scans`);
  return response.data;
};

// ============= Enhanced Defense Testing =============

/**
 * Test defense with multi-model consensus assessment
 */
export const testDefenseWithConsensus = async (data) => {
  const response = await api.post('/defenses/test', {
    ...data,
    use_consensus: true
  });
  return response.data;
};

/**
 * Test defense with standard single-model assessment
 */
export const testDefenseStandard = async (data) => {
  const response = await api.post('/defenses/test', {
    ...data,
    use_consensus: false
  });
  return response.data;
};

// ============= Agentic Validation =============

/**
 * Perform full agentic validation (Attacker → Defender → Judge)
 */
export const agenticValidation = async (data) => {
  const response = await api.post('/defenses/agentic-validation', {
    ...data,
    validation_type: 'full'
  });
  return response.data;
};

/**
 * Perform quick agentic validation
 */
export const quickAgenticValidation = async (data) => {
  const response = await api.post('/defenses/agentic-validation', {
    ...data,
    validation_type: 'quick'
  });
  return response.data;
};

/**
 * Assess objection severity using AI
 */
export const assessObjectionSeverity = async (defenseId) => {
  const response = await api.post(`/defenses/${defenseId}/assess-severity`);
  return response.data;
};

export default api;
