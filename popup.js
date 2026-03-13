const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

const questions = [
  { key: 'bugTitle', question: 'What is the bug title?', field: 'bugTitle' },
  { key: 'stepsToReproduce', question: 'What are the steps to reproduce this bug?', field: 'stepsToReproduce' },
  { key: 'expectedResult', question: 'What is the expected result?', field: 'expectedResult' },
  { key: 'actualResult', question: 'What is the actual result?', field: 'actualResult' },
  { key: 'severity', question: 'What is the severity? Say critical, high, medium, or low.', field: 'severity' },
  { key: 'areaPath', question: 'What is the area path?', field: 'areaPath' },
  { key: 'iterationPath', question: 'What is the iteration path?', field: 'iterationPath' }
];

class VoiceAssistant {
  constructor() {
    this.recognition = null;
    this.currentQuestionIndex = 0;
    this.answers = {};
    this.isWaitingForConfirmation = false;
    this.lastHeardText = '';
    this.config = null;
    this.currentPageUrl = '';

    this.initElements();
    this.initRecognition();
    this.loadConfig();
    this.getCurrentPageUrl();
  }

  initElements() {
    this.configSection = document.getElementById('configSection');
    this.assistantSection = document.getElementById('assistantSection');
    this.assistantMessage = document.getElementById('assistantMessage');
    this.confirmationArea = document.getElementById('confirmationArea');
    this.heardText = document.getElementById('heardText');
    this.startBtn = document.getElementById('startBtn');
    this.stopBtn = document.getElementById('stopBtn');
    this.listeningIndicator = document.getElementById('listeningIndicator');
    this.createBugBtn = document.getElementById('createBugBtn');
    this.resetBtn = document.getElementById('resetBtn');
    this.saveConfigBtn = document.getElementById('saveConfig');
    this.editConfigBtn = document.getElementById('editConfigBtn');
    this.statusMessage = document.getElementById('statusMessage');
    this.confirmYes = document.getElementById('confirmYes');
    this.confirmNo = document.getElementById('confirmNo');

    this.startBtn.addEventListener('click', () => this.start());
    this.stopBtn.addEventListener('click', () => this.stop());
    this.createBugBtn.addEventListener('click', () => this.createBug());
    this.resetBtn.addEventListener('click', () => this.reset());
    this.saveConfigBtn.addEventListener('click', () => this.saveConfig());
    this.editConfigBtn.addEventListener('click', () => this.showConfigSection());
    this.confirmYes.addEventListener('click', () => this.handleConfirmation(true));
    this.confirmNo.addEventListener('click', () => this.handleConfirmation(false));
  }

  initRecognition() {
    if (!SpeechRecognition) {
      this.showError('Speech recognition is not supported in this browser.');
      return;
    }

    this.recognition = new SpeechRecognition();
    this.recognition.continuous = false;
    this.recognition.interimResults = false;
    this.recognition.lang = 'en-US';

    this.recognition.onstart = () => {
      this.listeningIndicator.classList.remove('hidden');
      this.stopBtn.classList.remove('hidden');
      this.startBtn.classList.add('hidden');
    };

    this.recognition.onend = () => {
      this.listeningIndicator.classList.add('hidden');
      this.stopBtn.classList.add('hidden');
      this.startBtn.classList.remove('hidden');
    };

    this.recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      this.handleSpeechResult(transcript);
    };

    this.recognition.onerror = (event) => {
      console.error('Speech recognition error:', event.error);
      if (event.error !== 'no-speech' && event.error !== 'aborted') {
        this.speak('Sorry, I didn\'t catch that. Please try again.');
      }
    };
  }

  async loadConfig() {
    const result = await chrome.storage.local.get(['azureConfig']);
    if (result.azureConfig) {
      this.config = result.azureConfig;
      document.getElementById('organization').value = this.config.organization;
      document.getElementById('project').value = this.config.project;
      document.getElementById('pat').value = this.config.pat;
      this.showAssistantSection();
    }
  }

  async saveConfig() {
    const organization = document.getElementById('organization').value.trim();
    const project = document.getElementById('project').value.trim();
    const pat = document.getElementById('pat').value.trim();

    if (!organization || !project || !pat) {
      this.showError('Please fill in all configuration fields.');
      return;
    }

    this.config = { organization, project, pat };
    await chrome.storage.local.set({ azureConfig: this.config });
    this.showSuccess('Configuration saved successfully!');
    setTimeout(() => this.showAssistantSection(), 1000);
  }

  showConfigSection() {
    this.configSection.classList.remove('hidden');
    this.assistantSection.classList.add('hidden');
  }

  showAssistantSection() {
    this.configSection.classList.add('hidden');
    this.assistantSection.classList.remove('hidden');
  }

  async getCurrentPageUrl() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      this.currentPageUrl = tab.url;
      document.getElementById('pageUrl').value = this.currentPageUrl;
    } catch (error) {
      console.error('Error getting current page URL:', error);
    }
  }

  start() {
    if (!this.recognition) {
      this.showError('Speech recognition is not available.');
      return;
    }

    if (this.currentQuestionIndex === 0) {
      this.askQuestion();
    }

    this.recognition.start();
  }

  stop() {
    if (this.recognition) {
      this.recognition.stop();
    }
  }

  askQuestion() {
    if (this.currentQuestionIndex < questions.length) {
      const question = questions[this.currentQuestionIndex].question;
      this.speak(question);
    } else {
      this.speak('All information collected! You can now create the bug ticket or edit any fields.');
      this.createBugBtn.disabled = false;
    }
  }

  handleSpeechResult(transcript) {
    console.log('Heard:', transcript);
    this.lastHeardText = transcript;

    if (this.isWaitingForConfirmation) {
      return;
    }

    this.heardText.textContent = transcript;
    this.confirmationArea.classList.remove('hidden');
    this.isWaitingForConfirmation = true;
    this.speak(`I heard "${transcript}". Is that correct?`);
  }

  handleConfirmation(isCorrect) {
    this.confirmationArea.classList.add('hidden');
    this.isWaitingForConfirmation = false;

    if (isCorrect) {
      const currentQuestion = questions[this.currentQuestionIndex];
      let value = this.lastHeardText;

      if (currentQuestion.key === 'severity') {
        value = this.parseSeverity(value);
        document.getElementById(currentQuestion.field).value = value;
      } else {
        document.getElementById(currentQuestion.field).value = value;
      }

      this.answers[currentQuestion.key] = value;
      this.currentQuestionIndex++;

      setTimeout(() => {
        this.askQuestion();
        if (this.currentQuestionIndex < questions.length) {
          setTimeout(() => this.recognition.start(), 500);
        }
      }, 500);
    } else {
      this.speak('Let\'s try again.');
      setTimeout(() => this.recognition.start(), 500);
    }
  }

  parseSeverity(text) {
    const lowerText = text.toLowerCase();
    if (lowerText.includes('critical') || lowerText.includes('1')) {
      return '1 - Critical';
    } else if (lowerText.includes('high') || lowerText.includes('2')) {
      return '2 - High';
    } else if (lowerText.includes('medium') || lowerText.includes('3')) {
      return '3 - Medium';
    } else if (lowerText.includes('low') || lowerText.includes('4')) {
      return '4 - Low';
    }
    return '3 - Medium';
  }

  speak(text) {
    this.assistantMessage.textContent = text;
  }

  async createBug() {
    if (!this.config) {
      this.showError('Please configure Azure DevOps settings first.');
      return;
    }

    const bugData = {
      title: document.getElementById('bugTitle').value,
      stepsToReproduce: document.getElementById('stepsToReproduce').value,
      expectedResult: document.getElementById('expectedResult').value,
      actualResult: document.getElementById('actualResult').value,
      severity: document.getElementById('severity').value,
      areaPath: document.getElementById('areaPath').value,
      iterationPath: document.getElementById('iterationPath').value,
      pageUrl: this.currentPageUrl
    };

    if (!bugData.title) {
      this.showError('Bug title is required.');
      return;
    }

    this.createBugBtn.disabled = true;
    this.showStatus('Creating bug ticket...', 'info');

    try {
      const description = `
<h3>Steps to Reproduce</h3>
<p>${bugData.stepsToReproduce || 'N/A'}</p>

<h3>Expected Result</h3>
<p>${bugData.expectedResult || 'N/A'}</p>

<h3>Actual Result</h3>
<p>${bugData.actualResult || 'N/A'}</p>

<h3>Page URL</h3>
<p><a href="${bugData.pageUrl}">${bugData.pageUrl}</a></p>
      `.trim();

      const workItem = [
        {
          op: 'add',
          path: '/fields/System.Title',
          value: bugData.title
        },
        {
          op: 'add',
          path: '/fields/System.Description',
          value: description
        },
        {
          op: 'add',
          path: '/fields/Microsoft.VSTS.Common.Severity',
          value: bugData.severity.split(' - ')[0]
        }
      ];

      if (bugData.areaPath) {
        workItem.push({
          op: 'add',
          path: '/fields/System.AreaPath',
          value: bugData.areaPath
        });
      }

      if (bugData.iterationPath) {
        workItem.push({
          op: 'add',
          path: '/fields/System.IterationPath',
          value: bugData.iterationPath
        });
      }

      const url = `https://dev.azure.com/${this.config.organization}/${this.config.project}/_apis/wit/workitems/$Bug?api-version=7.0`;

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json-patch+json',
          'Authorization': 'Basic ' + btoa(':' + this.config.pat)
        },
        body: JSON.stringify(workItem)
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to create bug: ${response.status} - ${errorText}`);
      }

      const result = await response.json();
      const bugUrl = result._links.html.href;

      this.showSuccess(`Bug ticket created successfully! <a href="${bugUrl}" target="_blank">View Bug</a>`);
      this.speak('Bug ticket created successfully!');
    } catch (error) {
      console.error('Error creating bug:', error);
      this.showError(`Failed to create bug: ${error.message}`);
    } finally {
      this.createBugBtn.disabled = false;
    }
  }

  reset() {
    this.currentQuestionIndex = 0;
    this.answers = {};
    this.isWaitingForConfirmation = false;
    this.lastHeardText = '';

    document.getElementById('bugTitle').value = '';
    document.getElementById('stepsToReproduce').value = '';
    document.getElementById('expectedResult').value = '';
    document.getElementById('actualResult').value = '';
    document.getElementById('severity').value = '';
    document.getElementById('areaPath').value = '';
    document.getElementById('iterationPath').value = '';

    this.confirmationArea.classList.add('hidden');
    this.createBugBtn.disabled = true;
    this.statusMessage.classList.add('hidden');
    this.speak('Click "Start" to begin creating a bug report');
  }

  showStatus(message, type) {
    this.statusMessage.textContent = message;
    this.statusMessage.className = 'status-message ' + type;
    this.statusMessage.classList.remove('hidden');
  }

  showSuccess(message) {
    this.statusMessage.innerHTML = message;
    this.statusMessage.className = 'status-message success';
    this.statusMessage.classList.remove('hidden');
  }

  showError(message) {
    this.statusMessage.textContent = message;
    this.statusMessage.className = 'status-message error';
    this.statusMessage.classList.remove('hidden');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new VoiceAssistant();
});
