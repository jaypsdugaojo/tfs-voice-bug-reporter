# QA Voice Assistant - Chrome Extension

A voice-powered Chrome extension that helps QA engineers create Azure DevOps bug tickets using natural conversation.

## Features

- Voice-activated bug ticket creation using Web Speech API
- Conversational interface that asks questions one at a time
- Confirmation for each response before moving to the next question
- Automatic capture of current page URL
- Editable fields for all bug details
- Direct integration with Azure DevOps REST API
- Beautiful, modern UI with smooth animations

## Prerequisites

1. Google Chrome browser (version 88 or later)
2. Azure DevOps account with permissions to create work items
3. Azure DevOps Personal Access Token (PAT) with "Work Items (Read & Write)" permissions

## Creating an Azure DevOps Personal Access Token

1. Sign in to your Azure DevOps organization
2. Navigate to User Settings (click your profile picture) > Personal Access Tokens
3. Click "New Token"
4. Give it a name (e.g., "QA Voice Assistant")
5. Select your organization
6. Set expiration date
7. Under "Scopes", select "Work Items" with "Read & Write" permissions
8. Click "Create"
9. Copy the token immediately (you won't be able to see it again!)

## Installation

### Step 1: Generate Icons

1. Open `generate-icons.html` in your browser
2. Click each button to download the three required icon files:
   - icon16.png
   - icon48.png
   - icon128.png
3. Place all three icon files in the extension's root directory

### Step 2: Load the Extension in Chrome

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" (toggle in the top-right corner)
3. Click "Load unpacked"
4. Select the directory containing the extension files
5. The extension icon should appear in your Chrome toolbar

## Configuration

### First-Time Setup

1. Click the extension icon in your Chrome toolbar
2. You'll see the configuration screen
3. Enter your Azure DevOps details:
   - **Organization**: Your Azure DevOps organization name (from the URL: `https://dev.azure.com/{organization}`)
   - **Project**: Your project name
   - **Personal Access Token**: The PAT you created earlier
4. Click "Save Configuration"

## Usage

### Creating a Bug Ticket

1. Navigate to the page where you found the bug
2. Click the extension icon to open the popup
3. Click the "Start" button
4. Allow microphone access when prompted (first time only)
5. The assistant will ask you questions one at a time:
   - Bug Title
   - Steps to Reproduce
   - Expected Result
   - Actual Result
   - Severity (say: critical, high, medium, or low)
   - Area Path
   - Iteration Path
6. After each response, confirm if what was heard is correct:
   - Click "Yes, Correct" to continue
   - Click "No, Try Again" to repeat your answer
7. All responses are populated in editable fields below
8. Review and edit any fields as needed
9. Click "Create Bug Ticket" to submit to Azure DevOps
10. A success message with a link to the bug will appear

### Tips for Best Results

- Speak clearly and at a normal pace
- Avoid background noise
- For area and iteration paths, speak them naturally (e.g., "Team Alpha backslash Sprint One")
- You can manually edit any field before creating the ticket
- Use the "Reset" button to start over at any time

## File Structure

```
qa-voice-assistant/
├── manifest.json          # Extension configuration
├── popup.html            # Main UI
├── popup.css             # Styling
├── popup.js              # Main logic and speech recognition
├── background.js         # Service worker
├── icon16.png            # Small icon
├── icon48.png            # Medium icon
├── icon128.png           # Large icon
├── generate-icons.html   # Utility to generate icons
└── README.md            # This file
```

## Technical Details

### Manifest V3

This extension uses Manifest V3, the latest Chrome extension platform:
- Service worker instead of background pages
- Improved security and performance
- Modern permissions system

### Web Speech API

The extension uses the browser's native Web Speech API:
- Works completely offline
- No external API calls for speech recognition
- Privacy-focused (no audio sent to third parties)

### Azure DevOps Integration

Bug tickets are created using the Azure DevOps REST API:
- Endpoint: `POST https://dev.azure.com/{organization}/{project}/_apis/wit/workitems/$Bug?api-version=7.0`
- Authentication: Basic Auth with PAT
- Format: JSON Patch

## Permissions Explained

- **activeTab**: To capture the current page URL
- **storage**: To save your Azure DevOps configuration
- **scripting**: To interact with the current tab
- **host_permissions (dev.azure.com)**: To send requests to Azure DevOps API

## Troubleshooting

### Microphone Not Working

1. Check Chrome's site settings: `chrome://settings/content/microphone`
2. Ensure Chrome has permission to use your microphone
3. Try clicking the microphone icon in the address bar

### Speech Recognition Not Starting

1. Speech recognition only works on HTTPS pages or localhost
2. Some browsers may not support the Web Speech API
3. Try refreshing the page and extension

### Failed to Create Bug

1. Verify your Azure DevOps credentials are correct
2. Check that your PAT has "Work Items (Read & Write)" permissions
3. Ensure your organization and project names are correct
4. Check browser console for detailed error messages

### Configuration Not Saving

1. Check Chrome's extension storage permissions
2. Try removing and reinstalling the extension
3. Clear browser cache and try again

## Privacy & Security

- Your Azure DevOps credentials are stored locally in Chrome's secure storage
- No data is sent to any third-party servers
- Speech recognition is processed by your browser locally
- The extension only accesses Azure DevOps API endpoints

## Browser Compatibility

- Google Chrome 88+
- Microsoft Edge 88+ (Chromium-based)
- Brave Browser
- Other Chromium-based browsers with Web Speech API support

## Future Enhancements

- Support for multiple Azure DevOps configurations
- Template-based bug reports
- Screenshot capture and attachment
- Voice commands for navigation
- Export bug reports to other formats

## License

This project is open source and available for use and modification.

## Support

For issues, questions, or contributions, please refer to the project repository.
