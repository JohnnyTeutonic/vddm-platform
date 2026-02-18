/**
 * VDDM Overleaf Integration Content Script
 * Integrates VDDM functionality directly into Overleaf editor
 */

class VDDMOverleafIntegration {
  constructor() {
    this.vddmApiUrl = 'http://localhost:3000/api/v1'; // Default local development
    this.isInitialized = false;
    this.vddmPanel = null;
    this.currentProject = null;
    this.defenseMatrixData = null;
    
    this.init();
  }

  async init() {
    if (this.isInitialized) return;
    
    console.log('VDDM Overleaf Integration: Initializing...');
    
    // Wait for Overleaf to load
    await this.waitForOverleafLoad();
    
    // Get API URL from storage
    const result = await chrome.storage.sync.get(['vddmApiUrl']);
    if (result.vddmApiUrl) {
      this.vddmApiUrl = result.vddmApiUrl;
    }
    
    // Create VDDM integration UI
    this.createVDDMPanel();
    
    // Add VDDM button to Overleaf toolbar
    this.addVDDMButton();
    
    // Monitor document changes
    this.setupDocumentMonitoring();
    
    this.isInitialized = true;
    console.log('VDDM Overleaf Integration: Ready');
  }

  async waitForOverleafLoad() {
    return new Promise((resolve) => {
      const checkInterval = setInterval(() => {
        const editor = document.querySelector('.cm-editor') || 
                      document.querySelector('#editor') ||
                      document.querySelector('.ace_editor');
        
        if (editor) {
          clearInterval(checkInterval);
          resolve();
        }
      }, 1000);
    });
  }

  createVDDMPanel() {
    // Create floating VDDM panel
    this.vddmPanel = document.createElement('div');
    this.vddmPanel.id = 'vddm-panel';
    this.vddmPanel.className = 'vddm-panel hidden';
    
    this.vddmPanel.innerHTML = `
      <div class="vddm-panel-header">
        <h3>VDDM Defense Matrix</h3>
        <div class="vddm-panel-controls">
          <button id="vddm-minimize" class="vddm-btn-icon">−</button>
          <button id="vddm-close" class="vddm-btn-icon">×</button>
        </div>
      </div>
      
      <div class="vddm-panel-content">
        <div class="vddm-tabs">
          <button class="vddm-tab active" data-tab="analyze">Analyze</button>
          <button class="vddm-tab" data-tab="defenses">Defenses</button>
          <button class="vddm-tab" data-tab="export">Export</button>
          <button class="vddm-tab" data-tab="settings">Settings</button>
        </div>
        
        <div class="vddm-tab-content">
          <!-- Analyze Tab -->
          <div id="vddm-analyze" class="vddm-tab-panel active">
            <div class="vddm-section">
              <h4>Document Analysis</h4>
              <button id="vddm-analyze-doc" class="vddm-btn-primary">
                Analyze Current Document
              </button>
              <div id="vddm-analysis-status" class="vddm-status"></div>
            </div>
            
            <div class="vddm-section">
              <h4>Vulnerability Detection</h4>
              <div class="vddm-checkbox-group">
                <label>
                  <input type="checkbox" id="detect-sample-size" checked>
                  Sample Size Issues
                </label>
                <label>
                  <input type="checkbox" id="detect-controls" checked>
                  Control Group Problems
                </label>
                <label>
                  <input type="checkbox" id="detect-causation" checked>
                  Correlation/Causation
                </label>
                <label>
                  <input type="checkbox" id="detect-p-hacking" checked>
                  Statistical Issues
                </label>
              </div>
            </div>
            
            <div id="vddm-vulnerabilities" class="vddm-results"></div>
          </div>
          
          <!-- Defenses Tab -->
          <div id="vddm-defenses" class="vddm-tab-panel">
            <div class="vddm-section">
              <h4>Generated Defenses</h4>
              <button id="vddm-generate-defenses" class="vddm-btn-primary">
                Generate Defense Matrix
              </button>
              <div id="vddm-defense-count" class="vddm-counter"></div>
            </div>
            
            <div id="vddm-defense-list" class="vddm-defense-container"></div>
          </div>
          
          <!-- Export Tab -->
          <div id="vddm-export" class="vddm-tab-panel">
            <div class="vddm-section">
              <h4>Export Options</h4>
              <div class="vddm-export-options">
                <button id="vddm-export-latex" class="vddm-btn-secondary">
                  Export to LaTeX
                </button>
                <button id="vddm-export-appendix" class="vddm-btn-secondary">
                  Generate Appendix
                </button>
                <button id="vddm-export-json" class="vddm-btn-secondary">
                  Export JSON
                </button>
              </div>
            </div>
            
            <div class="vddm-section">
              <h4>Journal Templates</h4>
              <select id="vddm-journal-template">
                <option value="ieee">IEEE</option>
                <option value="nature">Nature</option>
                <option value="science">Science</option>
                <option value="acm">ACM</option>
              </select>
            </div>
          </div>
          
          <!-- Settings Tab -->
          <div id="vddm-settings" class="vddm-tab-panel">
            <div class="vddm-section">
              <h4>API Configuration</h4>
              <label>VDDM API URL:</label>
              <input type="text" id="vddm-api-url" value="${this.vddmApiUrl}" 
                     placeholder="http://localhost:3000/api/v1">
              <button id="vddm-save-settings" class="vddm-btn-primary">Save</button>
            </div>
            
            <div class="vddm-section">
              <h4>Auto-Analysis</h4>
              <label>
                <input type="checkbox" id="auto-analyze">
                Analyze on document changes
              </label>
            </div>
          </div>
        </div>
      </div>
    `;
    
    document.body.appendChild(this.vddmPanel);
    
    // Add event listeners
    this.setupPanelEventListeners();
  }

  addVDDMButton() {
    // Find Overleaf toolbar
    const toolbar = document.querySelector('.toolbar') || 
                   document.querySelector('.header-toolbar') ||
                   document.querySelector('.editor-toolbar');
    
    if (!toolbar) {
      console.warn('VDDM: Could not find Overleaf toolbar');
      return;
    }
    
    // Create VDDM button
    const vddmButton = document.createElement('button');
    vddmButton.id = 'vddm-toggle-btn';
    vddmButton.className = 'vddm-toolbar-btn';
    vddmButton.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 16 16">
        <path d="M8 1L15 15H1L8 1z" fill="currentColor"/>
      </svg>
      VDDM
    `;
    vddmButton.title = 'Open VDDM Defense Matrix';
    
    vddmButton.addEventListener('click', () => {
      this.toggleVDDMPanel();
    });
    
    toolbar.appendChild(vddmButton);
  }

  setupPanelEventListeners() {
    // Tab switching
    document.querySelectorAll('.vddm-tab').forEach(tab => {
      tab.addEventListener('click', (e) => {
        this.switchTab(e.target.dataset.tab);
      });
    });
    
    // Panel controls
    document.getElementById('vddm-close').addEventListener('click', () => {
      this.hideVDDMPanel();
    });
    
    document.getElementById('vddm-minimize').addEventListener('click', () => {
      this.vddmPanel.classList.toggle('minimized');
    });
    
    // Analysis
    document.getElementById('vddm-analyze-doc').addEventListener('click', () => {
      this.analyzeDocument();
    });
    
    // Defense generation
    document.getElementById('vddm-generate-defenses').addEventListener('click', () => {
      this.generateDefenseMatrix();
    });
    
    // Export functions
    document.getElementById('vddm-export-latex').addEventListener('click', () => {
      this.exportToLaTeX();
    });
    
    document.getElementById('vddm-export-appendix').addEventListener('click', () => {
      this.generateAppendix();
    });
    
    document.getElementById('vddm-export-json').addEventListener('click', () => {
      this.exportJSON();
    });
    
    // Settings
    document.getElementById('vddm-save-settings').addEventListener('click', () => {
      this.saveSettings();
    });
  }

  setupDocumentMonitoring() {
    // Monitor document changes for auto-analysis
    const observer = new MutationObserver((mutations) => {
      const autoAnalyze = document.getElementById('auto-analyze')?.checked;
      if (autoAnalyze) {
        // Debounce analysis
        clearTimeout(this.analysisTimeout);
        this.analysisTimeout = setTimeout(() => {
          this.analyzeDocument();
        }, 5000);
      }
    });
    
    const editor = document.querySelector('.cm-editor') || 
                  document.querySelector('#editor');
    
    if (editor) {
      observer.observe(editor, {
        childList: true,
        subtree: true,
        characterData: true
      });
    }
  }

  toggleVDDMPanel() {
    if (this.vddmPanel.classList.contains('hidden')) {
      this.showVDDMPanel();
    } else {
      this.hideVDDMPanel();
    }
  }

  showVDDMPanel() {
    this.vddmPanel.classList.remove('hidden');
  }

  hideVDDMPanel() {
    this.vddmPanel.classList.add('hidden');
  }

  switchTab(tabName) {
    // Update tab buttons
    document.querySelectorAll('.vddm-tab').forEach(tab => {
      tab.classList.remove('active');
    });
    document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
    
    // Update tab panels
    document.querySelectorAll('.vddm-tab-panel').forEach(panel => {
      panel.classList.remove('active');
    });
    document.getElementById(`vddm-${tabName}`).classList.add('active');
  }

  async analyzeDocument() {
    try {
      const statusEl = document.getElementById('vddm-analysis-status');
      statusEl.textContent = 'Analyzing document...';
      statusEl.className = 'vddm-status loading';
      
      // Extract LaTeX content
      const latexContent = this.extractLaTeXContent();
      
      if (!latexContent || latexContent.length < 100) {
        throw new Error('Document too short or could not extract content');
      }
      
      // Get analysis options
      const options = {
        detectVulnerabilities: document.getElementById('detect-sample-size').checked,
        extractCitations: true,
        generateDefenseMatrix: false
      };
      
      // Send to VDDM API
      const response = await fetch(`${this.vddmApiUrl}/pdf-ingestion/analyze-text`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text: latexContent,
          ...options
        })
      });
      
      if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
      }
      
      const result = await response.json();
      
      // Display results
      this.displayAnalysisResults(result);
      
      statusEl.textContent = `Analysis complete: ${result.vulnerabilities.length} issues found`;
      statusEl.className = 'vddm-status success';
      
    } catch (error) {
      console.error('VDDM Analysis failed:', error);
      const statusEl = document.getElementById('vddm-analysis-status');
      statusEl.textContent = `Analysis failed: ${error.message}`;
      statusEl.className = 'vddm-status error';
    }
  }

  extractLaTeXContent() {
    // Try different methods to extract LaTeX content from Overleaf
    
    // Method 1: CodeMirror editor
    const cmEditor = document.querySelector('.cm-editor');
    if (cmEditor) {
      const cmView = cmEditor.cmView;
      if (cmView && cmView.state) {
        return cmView.state.doc.toString();
      }
    }
    
    // Method 2: ACE editor
    const aceEditor = document.querySelector('.ace_editor');
    if (aceEditor && window.ace) {
      const editor = window.ace.edit(aceEditor);
      return editor.getValue();
    }
    
    // Method 3: Fallback to text content
    const editorContent = document.querySelector('.cm-content') || 
                         document.querySelector('.ace_text-input');
    
    if (editorContent) {
      return editorContent.textContent || editorContent.innerText;
    }
    
    return null;
  }

  displayAnalysisResults(result) {
    const vulnerabilitiesEl = document.getElementById('vddm-vulnerabilities');
    
    if (result.vulnerabilities.length === 0) {
      vulnerabilitiesEl.innerHTML = '<p class="vddm-no-results">No vulnerabilities detected</p>';
      return;
    }
    
    const vulnerabilityHTML = result.vulnerabilities.map(vuln => `
      <div class="vddm-vulnerability ${vuln.severity}">
        <h5>${vuln.type.replace(/_/g, ' ').toUpperCase()}</h5>
        <p>${vuln.description}</p>
        <div class="vddm-vulnerability-location">
          Section: ${vuln.location.section}
        </div>
        <div class="vddm-recommendations">
          <strong>Recommendations:</strong>
          <ul>
            ${vuln.recommendations.map(rec => `<li>${rec}</li>`).join('')}
          </ul>
        </div>
      </div>
    `).join('');
    
    vulnerabilitiesEl.innerHTML = vulnerabilityHTML;
  }

  async generateDefenseMatrix() {
    try {
      const latexContent = this.extractLaTeXContent();
      
      if (!latexContent) {
        throw new Error('Could not extract document content');
      }
      
      // Generate defense matrix via API
      const response = await fetch(`${this.vddmApiUrl}/pdf-ingestion/analyze-text`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          text: latexContent,
          generateDefenseMatrix: true,
          detectVulnerabilities: true
        })
      });
      
      if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
      }
      
      const result = await response.json();
      this.defenseMatrixData = result.defenseMatrix;
      
      this.displayDefenseMatrix(result.defenseMatrix);
      
      // Update defense count
      const countEl = document.getElementById('vddm-defense-count');
      countEl.textContent = `${result.defenseMatrix.entries.length} defenses generated`;
      
    } catch (error) {
      console.error('Defense generation failed:', error);
      alert(`Defense generation failed: ${error.message}`);
    }
  }

  displayDefenseMatrix(defenseMatrix) {
    const defenseListEl = document.getElementById('vddm-defense-list');
    
    if (!defenseMatrix || defenseMatrix.entries.length === 0) {
      defenseListEl.innerHTML = '<p class="vddm-no-results">No defenses generated</p>';
      return;
    }
    
    const defenseHTML = defenseMatrix.entries.map((defense, index) => `
      <div class="vddm-defense-entry">
        <div class="vddm-defense-header">
          <h5>${defense.title}</h5>
          <span class="vddm-defense-category">${defense.category}</span>
        </div>
        <div class="vddm-defense-content">
          <p>${defense.response}</p>
        </div>
        <div class="vddm-defense-meta">
          <span class="vddm-evidence-strength">Evidence: ${defense.evidence_strength}</span>
          ${defense.confidence_score ? `<span class="vddm-confidence">Confidence: ${Math.round(defense.confidence_score * 100)}%</span>` : ''}
        </div>
        <div class="vddm-defense-actions">
          <button onclick="vddmIntegration.insertDefenseIntoDocument(${index})" class="vddm-btn-small">
            Insert into Document
          </button>
        </div>
      </div>
    `).join('');
    
    defenseListEl.innerHTML = defenseHTML;
  }

  insertDefenseIntoDocument(defenseIndex) {
    if (!this.defenseMatrixData || !this.defenseMatrixData.entries[defenseIndex]) {
      return;
    }
    
    const defense = this.defenseMatrixData.entries[defenseIndex];
    
    // Generate LaTeX for defense
    const latexDefense = `
\\subsection{${defense.title}}
\\label{defense:${defense.category.replace(/_/g, '-')}}

${defense.response}

\\textit{Evidence Strength: ${defense.evidence_strength}}
`;
    
    // Insert into document (this would need to be adapted based on Overleaf's editor API)
    this.insertTextIntoEditor(latexDefense);
  }

  insertTextIntoEditor(text) {
    // This is a simplified version - would need proper Overleaf editor integration
    const editor = document.querySelector('.cm-editor') || document.querySelector('.ace_editor');
    
    if (editor) {
      // Focus editor and insert text
      editor.focus();
      
      // Try to insert at cursor position
      if (document.execCommand) {
        document.execCommand('insertText', false, text);
      } else {
        // Fallback: append to end
        console.log('Would insert defense text:', text);
        alert('Defense copied to clipboard');
        navigator.clipboard.writeText(text);
      }
    }
  }

  async exportToLaTeX() {
    if (!this.defenseMatrixData) {
      alert('Please generate defense matrix first');
      return;
    }
    
    try {
      const journalTemplate = document.getElementById('vddm-journal-template').value;
      
      // Export via API
      const response = await fetch(`${this.vddmApiUrl}/academic-integration/export/latex`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          defenseMatrix: this.defenseMatrixData,
          template: journalTemplate,
          includeDefenseMatrix: true
        })
      });
      
      if (!response.ok) {
        throw new Error(`Export failed: ${response.status}`);
      }
      
      const result = await response.json();
      
      // Download LaTeX file
      this.downloadFile(result.mainFile, 'defense-matrix.tex', 'text/plain');
      
    } catch (error) {
      console.error('LaTeX export failed:', error);
      alert(`Export failed: ${error.message}`);
    }
  }

  generateAppendix() {
    if (!this.defenseMatrixData) {
      alert('Please generate defense matrix first');
      return;
    }
    
    // Generate comprehensive appendix
    const appendixContent = this.generateAppendixContent(this.defenseMatrixData);
    this.downloadFile(appendixContent, 'vddm-appendix.tex', 'text/plain');
  }

  generateAppendixContent(defenseMatrix) {
    const defensesByCategory = {};
    
    defenseMatrix.entries.forEach(defense => {
      if (!defensesByCategory[defense.category]) {
        defensesByCategory[defense.category] = [];
      }
      defensesByCategory[defense.category].push(defense);
    });
    
    let appendix = `\\appendix
\\section{Comprehensive Defense Matrix}
\\label{appendix:defense-matrix}

This appendix provides a comprehensive defense matrix addressing potential criticisms and objections to the research presented in this paper. The defenses are organized by category and provide systematic responses to anticipated challenges.

`;
    
    Object.entries(defensesByCategory).forEach(([category, defenses]) => {
      appendix += `\\subsection{${category.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}}
\\label{appendix:${category.replace(/_/g, '-')}}

`;
      
      defenses.forEach((defense, index) => {
        appendix += `\\subsubsection{${defense.title}}
\\label{defense:${category}-${index + 1}}

${defense.response}

\\textbf{Evidence Strength:} ${defense.evidence_strength}

`;
      });
    });
    
    return appendix;
  }

  exportJSON() {
    if (!this.defenseMatrixData) {
      alert('Please generate defense matrix first');
      return;
    }
    
    const jsonData = JSON.stringify(this.defenseMatrixData, null, 2);
    this.downloadFile(jsonData, 'vddm-defense-matrix.json', 'application/json');
  }

  downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    
    URL.revokeObjectURL(url);
  }

  async saveSettings() {
    const apiUrl = document.getElementById('vddm-api-url').value;
    
    await chrome.storage.sync.set({
      vddmApiUrl: apiUrl
    });
    
    this.vddmApiUrl = apiUrl;
    alert('Settings saved');
  }
}

// Initialize VDDM integration when page loads
let vddmIntegration;

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    vddmIntegration = new VDDMOverleafIntegration();
  });
} else {
  vddmIntegration = new VDDMOverleafIntegration();
}

// Make integration available globally for button callbacks
window.vddmIntegration = vddmIntegration;
