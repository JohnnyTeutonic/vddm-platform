# VDDM Overleaf Integration Extension

## Overview

This browser extension integrates VDDM (Vulnerability-Driven Defense Matrix) functionality directly into the Overleaf LaTeX editor, enabling real-time vulnerability detection and defense matrix generation while writing academic papers.

## Features

- **Real-time Document Analysis**: Analyze LaTeX documents for vulnerabilities while editing
- **Vulnerability Detection**: Identify methodological issues, statistical problems, and logical gaps
- **Defense Matrix Generation**: Automatically generate comprehensive defenses for detected issues
- **LaTeX Export**: Export defense matrices in journal-specific formats
- **Live Integration**: Seamless integration with Overleaf's editor interface

## Installation

### Chrome/Edge Installation

1. **Download Extension**:
   ```bash
   # Clone or download the extension files
   cd browser-extensions/overleaf-vddm/
   ```

2. **Load Extension**:
   - Open Chrome/Edge and navigate to `chrome://extensions/`
   - Enable "Developer mode" (toggle in top right)
   - Click "Load unpacked"
   - Select the `overleaf-vddm` folder

3. **Configure API**:
   - Click the VDDM extension icon in your browser toolbar
   - Go to Settings tab
   - Enter your VDDM API URL (default: `http://localhost:3000/api/v1`)
   - Save settings

### Firefox Installation

1. **Temporary Installation** (for development):
   - Navigate to `about:debugging`
   - Click "This Firefox"
   - Click "Load Temporary Add-on"
   - Select the `manifest.json` file

2. **Permanent Installation**:
   - Package extension as `.xpi` file
   - Install through Firefox Add-ons manager

## Usage

### Basic Workflow

1. **Open Overleaf Project**:
   - Navigate to any Overleaf project
   - The VDDM button will appear in the toolbar

2. **Activate VDDM Panel**:
   - Click the VDDM button in the Overleaf toolbar
   - The VDDM panel will slide in from the right

3. **Analyze Document**:
   - Click "Analyze Current Document" in the Analyze tab
   - Wait for vulnerability detection to complete
   - Review identified issues and recommendations

4. **Generate Defenses**:
   - Switch to the Defenses tab
   - Click "Generate Defense Matrix"
   - Review generated defenses and insert into document

5. **Export Results**:
   - Use the Export tab to generate LaTeX appendices
   - Choose journal-specific templates
   - Download formatted defense matrices

### Advanced Features

#### Auto-Analysis
- Enable "Analyze on document changes" in Settings
- VDDM will automatically scan for vulnerabilities as you type
- Debounced to avoid excessive API calls

#### Defense Insertion
- Click "Insert into Document" on any generated defense
- Defense will be formatted as LaTeX and inserted at cursor position
- Includes proper sectioning and references

#### Journal Templates
- Select target journal in Export tab
- Generates properly formatted defense matrices
- Supports Nature, Science, IEEE, ACM formats

## API Integration

### Required Endpoints

The extension requires a running VDDM backend with these endpoints:

- `POST /api/v1/pdf-ingestion/analyze-text`: Document analysis
- `POST /api/v1/academic-integration/export/latex`: LaTeX export

### Configuration

Set the API URL in the extension settings:
```javascript
// Default configuration
{
  "vddmApiUrl": "http://localhost:3000/api/v1",
  "autoAnalyze": false,
  "analysisDelay": 5000
}
```

## Troubleshooting

### Common Issues

1. **Extension Not Loading**:
   - Ensure manifest.json is valid
   - Check browser console for errors
   - Verify all required permissions are granted

2. **API Connection Failed**:
   - Verify VDDM backend is running
   - Check API URL in settings
   - Ensure CORS is properly configured

3. **Document Analysis Fails**:
   - Check if document has sufficient content (>100 characters)
   - Verify LaTeX content can be extracted
   - Check network connectivity

4. **Overleaf Integration Issues**:
   - Refresh the Overleaf page
   - Ensure you're in a project (not dashboard)
   - Check if Overleaf has updated their interface

### Debug Mode

Enable debug logging:
```javascript
// In browser console
localStorage.setItem('vddm-debug', 'true');
```

## Development

### File Structure
```
overleaf-vddm/
├── manifest.json          # Extension manifest
├── content.js            # Main integration script
├── styles.css           # Extension styling
├── popup.html           # Extension popup (future)
├── background.js        # Service worker (future)
└── icons/              # Extension icons
```

### Key Components

1. **VDDMOverleafIntegration Class**: Main integration logic
2. **Document Analysis**: LaTeX content extraction and API communication
3. **UI Components**: Floating panel with tabs for different functions
4. **Event Handling**: Document monitoring and user interactions

### Testing

Test the extension with various Overleaf projects:
- Simple articles
- Complex multi-file projects
- Different LaTeX templates
- Various document lengths

## Security Considerations

- Extension only accesses Overleaf domains
- API communications use HTTPS in production
- No sensitive data is stored locally
- All analysis is performed server-side

## Future Enhancements

- **Collaborative Features**: Multi-user defense matrix editing
- **Advanced Analytics**: Document quality metrics and trends
- **Template Library**: Pre-built defense templates for common issues
- **Offline Mode**: Local vulnerability detection capabilities
- **Integration Expansion**: Support for other LaTeX editors (ShareLaTeX, etc.)

## Support

For issues or feature requests:
1. Check the troubleshooting section above
2. Review browser console for error messages
3. Verify VDDM backend is properly configured
4. Submit issues with detailed reproduction steps
