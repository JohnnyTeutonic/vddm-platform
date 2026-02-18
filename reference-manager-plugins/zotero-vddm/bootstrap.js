/**
 * VDDM Zotero Integration Plugin
 * Integrates VDDM vulnerability scanning and defense matrix generation into Zotero
 */

const { classes: Cc, interfaces: Ci, utils: Cu } = Components;

Cu.import("resource://gre/modules/Services.jsm");
Cu.import("resource://gre/modules/osfile.jsm");

var VDDMZoteroPlugin = {
  
  init: function() {
    // Initialize plugin when Zotero starts
    this.setupUI();
    this.registerEventListeners();
    console.log("VDDM Zotero Plugin initialized");
  },

  setupUI: function() {
    // Add VDDM menu to Zotero
    const menubar = document.getElementById('main-menubar');
    if (menubar) {
      const vddmMenu = document.createElement('menu');
      vddmMenu.setAttribute('id', 'vddm-menu');
      vddmMenu.setAttribute('label', 'VDDM');
      
      const vddmPopup = document.createElement('menupopup');
      vddmPopup.setAttribute('id', 'vddm-popup');
      
      // Menu items
      const scanLibraryItem = document.createElement('menuitem');
      scanLibraryItem.setAttribute('label', 'Scan Library for Vulnerabilities');
      scanLibraryItem.setAttribute('oncommand', 'VDDMZoteroPlugin.scanLibrary()');
      
      const generateDefensesItem = document.createElement('menuitem');
      generateDefensesItem.setAttribute('label', 'Generate Defense Matrix');
      generateDefensesItem.setAttribute('oncommand', 'VDDMZoteroPlugin.generateDefenseMatrix()');
      
      const settingsItem = document.createElement('menuitem');
      settingsItem.setAttribute('label', 'VDDM Settings');
      settingsItem.setAttribute('oncommand', 'VDDMZoteroPlugin.openSettings()');
      
      vddmPopup.appendChild(scanLibraryItem);
      vddmPopup.appendChild(generateDefensesItem);
      vddmPopup.appendChild(document.createElement('menuseparator'));
      vddmPopup.appendChild(settingsItem);
      
      vddmMenu.appendChild(vddmPopup);
      menubar.appendChild(vddmMenu);
    }
    
    // Add VDDM buttons to item pane
    this.addItemPaneButtons();
  },

  addItemPaneButtons: function() {
    // Add VDDM analysis buttons to the item details pane
    const itemPane = document.getElementById('zotero-item-pane');
    if (itemPane) {
      const vddmSection = document.createElement('groupbox');
      vddmSection.setAttribute('id', 'vddm-item-section');
      
      const caption = document.createElement('caption');
      caption.setAttribute('label', 'VDDM Analysis');
      vddmSection.appendChild(caption);
      
      const buttonBox = document.createElement('hbox');
      buttonBox.setAttribute('align', 'center');
      
      const analyzeButton = document.createElement('button');
      analyzeButton.setAttribute('label', 'Analyze Paper');
      analyzeButton.setAttribute('oncommand', 'VDDMZoteroPlugin.analyzeSelectedItem()');
      
      const vulnerabilityStatus = document.createElement('label');
      vulnerabilityStatus.setAttribute('id', 'vddm-vulnerability-status');
      vulnerabilityStatus.setAttribute('value', 'Not analyzed');
      
      buttonBox.appendChild(analyzeButton);
      buttonBox.appendChild(vulnerabilityStatus);
      vddmSection.appendChild(buttonBox);
      
      itemPane.appendChild(vddmSection);
    }
  },

  registerEventListeners: function() {
    // Listen for item selection changes
    Zotero.Notifier.registerObserver(this, ['item'], 'vddm-plugin');
  },

  notify: function(event, type, ids, extraData) {
    if (type === 'item' && event === 'select') {
      this.onItemSelected(ids);
    }
  },

  onItemSelected: function(itemIDs) {
    if (itemIDs.length === 1) {
      const item = Zotero.Items.get(itemIDs[0]);
      this.updateVulnerabilityStatus(item);
    }
  },

  updateVulnerabilityStatus: function(item) {
    const statusLabel = document.getElementById('vddm-vulnerability-status');
    if (!statusLabel) return;
    
    // Check if item has been analyzed
    const vddmData = item.getNote('vddm-analysis');
    if (vddmData) {
      try {
        const analysis = JSON.parse(vddmData);
        const vulnCount = analysis.vulnerabilities ? analysis.vulnerabilities.length : 0;
        statusLabel.setAttribute('value', `${vulnCount} vulnerabilities found`);
        statusLabel.style.color = vulnCount > 0 ? 'red' : 'green';
      } catch (e) {
        statusLabel.setAttribute('value', 'Analysis error');
        statusLabel.style.color = 'orange';
      }
    } else {
      statusLabel.setAttribute('value', 'Not analyzed');
      statusLabel.style.color = 'gray';
    }
  },

  async scanLibrary() {
    const progressWindow = new Zotero.ProgressWindow();
    progressWindow.changeHeadline("VDDM Library Scan");
    progressWindow.show();
    
    try {
      const items = await Zotero.Items.getAll();
      const papers = items.filter(item => 
        item.itemType === 'journalArticle' || 
        item.itemType === 'conferencePaper' ||
        item.itemType === 'preprint'
      );
      
      progressWindow.addDescription(`Scanning ${papers.length} papers...`);
      
      let analyzed = 0;
      let vulnerabilitiesFound = 0;
      
      for (const paper of papers) {
        try {
          const analysis = await this.analyzePaper(paper);
          if (analysis && analysis.vulnerabilities) {
            vulnerabilitiesFound += analysis.vulnerabilities.length;
          }
          analyzed++;
          
          // Update progress
          const progress = Math.round((analyzed / papers.length) * 100);
          progressWindow.addDescription(`Analyzed ${analyzed}/${papers.length} papers (${progress}%)`);
          
        } catch (error) {
          console.error(`Failed to analyze paper ${paper.id}:`, error);
        }
      }
      
      progressWindow.addDescription(`Scan complete: ${vulnerabilitiesFound} vulnerabilities found in ${analyzed} papers`);
      
      // Show summary dialog
      Services.prompt.alert(
        null,
        "VDDM Library Scan Complete",
        `Analyzed ${analyzed} papers and found ${vulnerabilitiesFound} total vulnerabilities.\n\nCheck individual papers for detailed analysis.`
      );
      
    } catch (error) {
      console.error('Library scan failed:', error);
      Services.prompt.alert(null, "Scan Failed", `Library scan failed: ${error.message}`);
    } finally {
      progressWindow.close();
    }
  },

  async analyzeSelectedItem() {
    const selectedItems = ZoteroPane.getSelectedItems();
    if (selectedItems.length !== 1) {
      Services.prompt.alert(null, "Selection Error", "Please select exactly one item to analyze.");
      return;
    }
    
    const item = selectedItems[0];
    
    if (!this.isPaper(item)) {
      Services.prompt.alert(null, "Invalid Item", "Selected item is not a research paper.");
      return;
    }
    
    const progressWindow = new Zotero.ProgressWindow();
    progressWindow.changeHeadline("VDDM Paper Analysis");
    progressWindow.addDescription("Analyzing paper for vulnerabilities...");
    progressWindow.show();
    
    try {
      const analysis = await this.analyzePaper(item);
      
      if (analysis) {
        // Show results dialog
        this.showAnalysisResults(item, analysis);
        
        // Update status
        this.updateVulnerabilityStatus(item);
      }
      
    } catch (error) {
      console.error('Paper analysis failed:', error);
      Services.prompt.alert(null, "Analysis Failed", `Paper analysis failed: ${error.message}`);
    } finally {
      progressWindow.close();
    }
  },

  async analyzePaper(item) {
    // Extract paper text
    const paperText = await this.extractPaperText(item);
    
    if (!paperText || paperText.length < 100) {
      throw new Error("Could not extract sufficient text from paper");
    }
    
    // Get VDDM API settings
    const apiUrl = Zotero.Prefs.get('extensions.vddm.apiUrl') || 'http://localhost:3000/api/v1';
    
    // Send to VDDM API
    const response = await fetch(`${apiUrl}/pdf-ingestion/analyze-text`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: paperText,
        detectVulnerabilities: true,
        extractCitations: true,
        generateDefenseMatrix: false
      })
    });
    
    if (!response.ok) {
      throw new Error(`API error: ${response.status}`);
    }
    
    const analysis = await response.json();
    
    // Store analysis in item notes
    const analysisNote = {
      timestamp: new Date().toISOString(),
      vulnerabilities: analysis.vulnerabilities,
      citations: analysis.citations,
      metadata: analysis.metadata,
      processingStats: analysis.processingStats
    };
    
    item.setNote('vddm-analysis', JSON.stringify(analysisNote));
    await item.saveTx();
    
    return analysis;
  },

  async extractPaperText(item) {
    // Try to get full text from attachments
    const attachments = item.getAttachments();
    
    for (const attachmentID of attachments) {
      const attachment = Zotero.Items.get(attachmentID);
      
      if (attachment.attachmentMIMEType === 'application/pdf') {
        try {
          // Use Zotero's PDF text extraction
          const text = await Zotero.Fulltext.getItemContent(attachmentID);
          if (text && text.length > 100) {
            return text;
          }
        } catch (error) {
          console.warn(`Failed to extract text from attachment ${attachmentID}:`, error);
        }
      }
    }
    
    // Fallback to metadata
    const title = item.getField('title') || '';
    const abstract = item.getField('abstractNote') || '';
    
    if (title.length + abstract.length > 100) {
      return `${title}\n\n${abstract}`;
    }
    
    throw new Error("No extractable text found");
  },

  isPaper(item) {
    const paperTypes = ['journalArticle', 'conferencePaper', 'preprint', 'report', 'thesis'];
    return paperTypes.includes(Zotero.ItemTypes.getName(item.itemTypeID));
  },

  showAnalysisResults(item, analysis) {
    // Create results dialog
    const dialog = window.openDialog(
      'chrome://vddm/content/analysis-results.xul',
      'vddm-analysis-results',
      'chrome,modal,centerscreen,resizable',
      {
        item: item,
        analysis: analysis
      }
    );
  },

  async generateDefenseMatrix() {
    const selectedItems = ZoteroPane.getSelectedItems();
    if (selectedItems.length === 0) {
      Services.prompt.alert(null, "Selection Error", "Please select at least one paper to generate defenses for.");
      return;
    }
    
    const papers = selectedItems.filter(item => this.isPaper(item));
    if (papers.length === 0) {
      Services.prompt.alert(null, "Invalid Selection", "No research papers selected.");
      return;
    }
    
    const progressWindow = new Zotero.ProgressWindow();
    progressWindow.changeHeadline("VDDM Defense Matrix Generation");
    progressWindow.addDescription(`Generating defense matrix for ${papers.length} papers...`);
    progressWindow.show();
    
    try {
      const defenseMatrix = {
        papers: [],
        totalDefenses: 0,
        categories: new Set()
      };
      
      for (const paper of papers) {
        const paperText = await this.extractPaperText(paper);
        const apiUrl = Zotero.Prefs.get('extensions.vddm.apiUrl') || 'http://localhost:3000/api/v1';
        
        const response = await fetch(`${apiUrl}/pdf-ingestion/analyze-text`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            text: paperText,
            generateDefenseMatrix: true,
            detectVulnerabilities: true
          })
        });
        
        if (response.ok) {
          const result = await response.json();
          if (result.defenseMatrix) {
            defenseMatrix.papers.push({
              title: paper.getField('title'),
              defenses: result.defenseMatrix.entries
            });
            defenseMatrix.totalDefenses += result.defenseMatrix.entries.length;
            result.defenseMatrix.categories.forEach(cat => defenseMatrix.categories.add(cat));
          }
        }
      }
      
      // Export defense matrix
      await this.exportDefenseMatrix(defenseMatrix);
      
      Services.prompt.alert(
        null,
        "Defense Matrix Generated",
        `Generated ${defenseMatrix.totalDefenses} defenses across ${defenseMatrix.categories.size} categories.\n\nDefense matrix exported to your Zotero storage folder.`
      );
      
    } catch (error) {
      console.error('Defense matrix generation failed:', error);
      Services.prompt.alert(null, "Generation Failed", `Defense matrix generation failed: ${error.message}`);
    } finally {
      progressWindow.close();
    }
  },

  async exportDefenseMatrix(defenseMatrix) {
    // Generate LaTeX appendix
    let latex = `\\appendix
\\section{Comprehensive Defense Matrix}
\\label{appendix:vddm-defense-matrix}

This appendix contains a comprehensive defense matrix generated by the VDDM (Vulnerability-Driven Defense Matrix) methodology for the selected papers in your Zotero library.

\\subsection{Defense Summary}

Total papers analyzed: ${defenseMatrix.papers.length}
Total defenses generated: ${defenseMatrix.totalDefenses}
Defense categories: ${Array.from(defenseMatrix.categories).join(', ')}

`;

    defenseMatrix.papers.forEach((paper, index) => {
      latex += `\\subsection{${paper.title}}
\\label{paper:${index + 1}}

`;
      
      const defensesByCategory = {};
      paper.defenses.forEach(defense => {
        if (!defensesByCategory[defense.category]) {
          defensesByCategory[defense.category] = [];
        }
        defensesByCategory[defense.category].push(defense);
      });
      
      Object.entries(defensesByCategory).forEach(([category, defenses]) => {
        latex += `\\subsubsection{${category.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}}

`;
        defenses.forEach((defense, defIndex) => {
          latex += `\\paragraph{${defense.title}}

${defense.response}

\\textit{Evidence Strength: ${defense.evidence_strength}}

`;
        });
      });
    });
    
    // Save to Zotero storage
    const storageDir = Zotero.getStorageDirectory();
    const filePath = OS.Path.join(storageDir.path, 'vddm-defense-matrix.tex');
    
    await OS.File.writeAtomic(filePath, latex, { encoding: 'utf-8' });
    
    console.log(`Defense matrix exported to: ${filePath}`);
  },

  openSettings() {
    // Open VDDM settings dialog
    const dialog = window.openDialog(
      'chrome://vddm/content/settings.xul',
      'vddm-settings',
      'chrome,modal,centerscreen',
      {}
    );
  },

  shutdown: function() {
    // Cleanup when plugin is disabled
    Zotero.Notifier.unregisterObserver(this);
  }
};

// Initialize plugin when Zotero loads
window.addEventListener('load', function() {
  VDDMZoteroPlugin.init();
}, false);

// Cleanup on unload
window.addEventListener('unload', function() {
  VDDMZoteroPlugin.shutdown();
}, false);
