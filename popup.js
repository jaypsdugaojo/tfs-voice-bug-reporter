const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

// Pitch and rate values for each voice tone.
// NOTE: Chrome mostly ignores pitch, so rate carries most of the audible difference.
// preferFemale: true  → try female-sounding voices
// preferFemale: false → try male-sounding voices
// preferFemale: null  → use system default
const TONE_SETTINGS = {
  warm:     { pitch: 1.2, rate: 0.82, preferFemale: true  },
  calm:     { pitch: 0.85, rate: 0.68, preferFemale: false },
  neutral:  { pitch: 1.0, rate: 1.0,  preferFemale: null  },
  friendly: { pitch: 1.3, rate: 1.25, preferFemale: true  }
};

// Area Path and Iteration Path are fixed to TIP — not asked by the voice agent.
// correct:true  → AI grammar correction applied before confirmation
// correct:false → raw transcript used as-is (structured/numeric fields)
const questions = [
  { key: 'bugTitle',          question: 'What is the bug title?',                           field: 'bugTitle',         correct: true  },
  { key: 'stepsToReproduce',  question: 'What are the steps to reproduce this bug?',        field: 'stepsToReproduce', correct: true  },
  { key: 'expectedResult',    question: 'What is the expected result?',                     field: 'expectedResult',   correct: true  },
  { key: 'actualResult',      question: 'What is the actual result?',                       field: 'actualResult',     correct: true  },
  { key: 'severity',          question: 'What is the severity? Say a number from 1 to 5.', field: 'severity',         correct: false }
];

class VoiceAssistant {
  constructor() {
    this.recognition = null;
    this.currentQuestionIndex = 0;
    this.answers = {};
    this.isWaitingForConfirmation = false;
    this.lastHeardText = '';
    this.lastCorrectedText = '';   // AI-corrected version shown in confirmation
    this.config = null;
    this.currentPageUrl = '';
    this.selectedTone = 'neutral';

    this.initElements();
    this.initRecognition();
    this.loadConfig();
    this.loadTone();
    this.getCurrentPageUrl();
  }

  initElements() {
    this.configSection     = document.getElementById('configSection');
    this.assistantSection  = document.getElementById('assistantSection');
    this.assistantMessage  = document.getElementById('assistantMessage');
    this.confirmationArea  = document.getElementById('confirmationArea');
    this.heardText         = document.getElementById('heardText');
    this.startBtn          = document.getElementById('startBtn');
    this.stopBtn           = document.getElementById('stopBtn');
    this.listeningIndicator = document.getElementById('listeningIndicator');
    this.createBugBtn      = document.getElementById('createBugBtn');
    this.resetBtn          = document.getElementById('resetBtn');
    this.saveConfigBtn     = document.getElementById('saveConfig');
    this.editConfigBtn     = document.getElementById('editConfigBtn');
    this.statusMessage     = document.getElementById('statusMessage');
    this.confirmYes        = document.getElementById('confirmYes');
    this.confirmNo         = document.getElementById('confirmNo');
    this.correctionRow     = document.getElementById('correctionRow');
    this.correctedTextEl   = document.getElementById('correctedText');
    this.correctionLoading = document.getElementById('correctionLoading');

    this.startBtn.addEventListener('click',    () => this.start());
    this.stopBtn.addEventListener('click',     () => this.stop());
    this.createBugBtn.addEventListener('click', () => this.createBug());
    this.resetBtn.addEventListener('click',    () => this.reset());
    this.saveConfigBtn.addEventListener('click', () => this.saveConfig());
    this.editConfigBtn.addEventListener('click', () => this.showConfigSection());
    this.confirmYes.addEventListener('click',  () => {
      this.confirmYes.disabled = true;
      this.confirmNo.disabled  = true;
      this.handleConfirmation(true).finally(() => {
        this.confirmYes.disabled = false;
        this.confirmNo.disabled  = false;
      });
    });
    this.confirmNo.addEventListener('click',   () => {
      this.confirmYes.disabled = true;
      this.confirmNo.disabled  = true;
      this.handleConfirmation(false).finally(() => {
        this.confirmYes.disabled = false;
        this.confirmNo.disabled  = false;
      });
    });

    document.getElementById('toneSelect').addEventListener('change', (e) => {
      this.selectedTone = e.target.value;
      chrome.storage.local.set({ voiceTone: this.selectedTone });
    });

    document.getElementById('previewToneBtn').addEventListener('click', () => {
      this.speak('Hello! This is how I sound with the selected voice tone.');
    });

    // Enable Create Bug button whenever bugTitle has a value (voice or manual).
    // Also persist any manual edits to storage so they survive popup close/reopen.
    const fields = ['bugTitle', 'stepsToReproduce', 'expectedResult', 'actualResult', 'severity'];
    fields.forEach(id => {
      document.getElementById(id).addEventListener('input', () => {
        this.createBugBtn.disabled = !document.getElementById('bugTitle').value.trim();
        this.saveFormState();
      });
    });
  }

  initRecognition() {
    if (!SpeechRecognition) {
      this.showError('Speech recognition is not supported in this browser.');
      return;
    }

    this.recognition = new SpeechRecognition();
    // continuous + interimResults: keeps the mic open while the user is still
    // speaking and only finalises after a 2-second silence window.
    this.recognition.continuous     = true;
    this.recognition.interimResults = true;
    this.recognition.lang           = 'en-US';

    this._finalTranscript = '';
    this._silenceTimer    = null;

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
      // Accumulate final phrases; also track the latest interim chunk.
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          this._finalTranscript += event.results[i][0].transcript + ' ';
        } else {
          interim += event.results[i][0].transcript;
        }
      }

      // Every time we hear something, reset the 2-second silence countdown.
      clearTimeout(this._silenceTimer);
      this._silenceTimer = setTimeout(() => {
        const transcript = (this._finalTranscript + interim).trim();
        this._finalTranscript = '';
        if (transcript) {
          this.recognition.stop();          // triggers onend → UI update
          this.handleSpeechResult(transcript);
        }
      }, 2000);
    };

    this.recognition.onerror = async (event) => {
      console.error('Speech recognition error:', event.error);
      clearTimeout(this._silenceTimer);
      this._finalTranscript = '';
      if (event.error !== 'no-speech' && event.error !== 'aborted') {
        await this.speak('Sorry, I didn\'t catch that. Please try again.');
        this.startRecognition();
      }
    };
  }

  // ── Config ────────────────────────────────────────────────────────────────

  async loadConfig() {
    const result = await chrome.storage.local.get(['azureConfig']);
    if (result.azureConfig) {
      this.config = result.azureConfig;
      document.getElementById('collectionUrl').value = this.config.collectionUrl || '';
      document.getElementById('project').value       = this.config.project;
      document.getElementById('pat').value           = this.config.pat;
      document.getElementById('claudeApiKey').value  = this.config.claudeApiKey || '';
      this.showAssistantSection();
      await this.loadFormState();
    }
  }

  async saveConfig() {
    const collectionUrl  = document.getElementById('collectionUrl').value.trim().replace(/\/$/, '');
    const project        = document.getElementById('project').value.trim();
    const pat            = document.getElementById('pat').value.trim();
    const claudeApiKey   = document.getElementById('claudeApiKey').value.trim();

    if (!collectionUrl || !project || !pat) {
      this.showError('Please fill in all configuration fields.');
      return;
    }

    try {
      new URL(collectionUrl);
    } catch {
      this.showError('Collection URL is not a valid URL. Example: https://tfs.yourcompany.com/tfs/YourCollection');
      return;
    }

    this.config = { collectionUrl, project, pat, claudeApiKey };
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

  // ── Tone ──────────────────────────────────────────────────────────────────

  async loadTone() {
    const result = await chrome.storage.local.get(['voiceTone']);
    if (result.voiceTone) {
      this.selectedTone = result.voiceTone;
      document.getElementById('toneSelect').value = this.selectedTone;
    }
  }

  // ── Form state persistence ────────────────────────────────────────────────
  // Saves field values and voice progress so reopening the popup restores them.

  async saveFormState() {
    const state = {
      bugTitle:         document.getElementById('bugTitle').value,
      stepsToReproduce: document.getElementById('stepsToReproduce').value,
      expectedResult:   document.getElementById('expectedResult').value,
      actualResult:     document.getElementById('actualResult').value,
      severity:         document.getElementById('severity').value,
      currentQuestionIndex: this.currentQuestionIndex,
      answers:              this.answers
    };
    await chrome.storage.local.set({ formState: state });
  }

  async loadFormState() {
    const result = await chrome.storage.local.get(['formState']);
    if (!result.formState) return;

    const s = result.formState;
    document.getElementById('bugTitle').value         = s.bugTitle         || '';
    document.getElementById('stepsToReproduce').value = s.stepsToReproduce || '';
    document.getElementById('expectedResult').value   = s.expectedResult   || '';
    document.getElementById('actualResult').value     = s.actualResult     || '';
    document.getElementById('severity').value         = s.severity         || '';

    this.currentQuestionIndex = s.currentQuestionIndex || 0;
    this.answers              = s.answers              || {};

    // Re-enable Create Bug if bugTitle is already filled.
    const hasTitle = !!document.getElementById('bugTitle').value.trim();
    this.createBugBtn.disabled = !hasTitle;

    // If all questions were already answered before closing, re-enable the button.
    if (this.currentQuestionIndex >= questions.length) {
      this.createBugBtn.disabled = false;
      this.assistantMessage.textContent = 'All information collected! You can now create the bug ticket or edit any fields.';
    }
  }

  async clearFormState() {
    await chrome.storage.local.remove(['formState']);
  }

  // ── Page URL ──────────────────────────────────────────────────────────────

  async getCurrentPageUrl() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      this.currentPageUrl = tab?.url || '';
      document.getElementById('pageUrl').value = this.currentPageUrl;
    } catch (error) {
      console.error('Error getting current page URL:', error);
    }
  }

  // ── Speech ────────────────────────────────────────────────────────────────

  // Speak text aloud using the current tone settings and resolve when done.
  speak(text) {
    return new Promise((resolve) => {
      this.assistantMessage.textContent = text;

      if (!window.speechSynthesis) { resolve(); return; }

      window.speechSynthesis.cancel();
      const tone      = TONE_SETTINGS[this.selectedTone] || TONE_SETTINGS.neutral;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang   = 'en-US';
      utterance.rate   = tone.rate;
      utterance.pitch  = tone.pitch;
      utterance.volume = 1.0;

      // Try to pick a voice that matches the tone's gender preference.
      if (tone.preferFemale !== null) {
        const voices = window.speechSynthesis.getVoices().filter(v => v.lang.startsWith('en'));
        const femaleKeywords = ['female', 'woman', 'zira', 'samantha', 'karen', 'victoria', 'moira', 'fiona', 'tessa'];
        const maleKeywords   = ['male', 'man', 'david', 'mark', 'daniel', 'alex', 'fred', 'james'];
        const keywords = tone.preferFemale ? femaleKeywords : maleKeywords;
        const match = voices.find(v => keywords.some(k => v.name.toLowerCase().includes(k)));
        if (match) utterance.voice = match;
      }

      utterance.onend   = () => resolve();
      utterance.onerror = () => resolve();
      window.speechSynthesis.speak(utterance);
    });
  }

  // Safely start recognition; resets transcript accumulator before each attempt.
  startRecognition() {
    if (!this.recognition) return;
    clearTimeout(this._silenceTimer);
    this._finalTranscript = '';
    try { this.recognition.start(); } catch (e) { console.error('Recognition start error:', e); }
  }

  async start() {
    if (!this.recognition) {
      this.showError('Speech recognition is not available.');
      return;
    }
    await this.askQuestion();
  }

  stop() {
    clearTimeout(this._silenceTimer);
    this._finalTranscript = '';
    if (this.recognition) this.recognition.stop();
    window.speechSynthesis && window.speechSynthesis.cancel();
  }

  async askQuestion() {
    if (this.currentQuestionIndex < questions.length) {
      const question = questions[this.currentQuestionIndex].question;
      await this.speak(question);
      if (!this.isWaitingForConfirmation) this.startRecognition();
    } else {
      await this.speak('All information collected! You can now create the bug ticket or edit any fields.');
      this.createBugBtn.disabled = false;
      await this.saveFormState();
    }
  }

  async handleSpeechResult(transcript) {
    console.log('Heard:', transcript);
    this.lastHeardText    = transcript;
    this.lastCorrectedText = transcript; // default to raw; overwritten if AI corrects

    if (this.isWaitingForConfirmation) return;

    // Show the raw transcript immediately.
    this.heardText.textContent = transcript;
    this.correctionRow.classList.add('hidden');
    this.correctionLoading.classList.add('hidden');
    this.confirmationArea.classList.remove('hidden');
    this.isWaitingForConfirmation = true;

    const currentQuestion = questions[this.currentQuestionIndex];
    const shouldCorrect   = currentQuestion?.correct && this.config?.claudeApiKey;

    if (shouldCorrect) {
      // Show loading state and disable buttons while AI corrects.
      this.correctionLoading.classList.remove('hidden');
      this.confirmYes.disabled = true;
      this.confirmNo.disabled  = true;
      this.speak('Got it. Improving the text with AI...');

      const corrected = await this.correctText(transcript, currentQuestion.key);
      this.lastCorrectedText = corrected;

      this.correctionLoading.classList.add('hidden');
      this.confirmYes.disabled = false;
      this.confirmNo.disabled  = false;

      if (corrected !== transcript) {
        // Show the improved version for the user to review.
        this.correctedTextEl.textContent = corrected;
        this.correctionRow.classList.remove('hidden');
        this.speak(`AI corrected to: "${corrected}". Is that correct?`);
      } else {
        // No change needed — skip the corrected row.
        this.speak(`I heard "${transcript}". Is that correct?`);
      }
    } else {
      this.speak(`I heard "${transcript}". Is that correct?`);
    }
  }

  async handleConfirmation(isCorrect) {
    this.confirmationArea.classList.add('hidden');
    this.correctionRow.classList.add('hidden');
    this.correctionLoading.classList.add('hidden');
    this.isWaitingForConfirmation = false;

    if (isCorrect) {
      const currentQuestion = questions[this.currentQuestionIndex];
      // Use the AI-corrected text if available, otherwise the raw transcript.
      let value = this.lastCorrectedText;

      if (currentQuestion.key === 'severity') value = this.parseSeverity(this.lastHeardText);
      if (currentQuestion.key === 'stepsToReproduce') value = this.formatStepsAsNumberedList(value);

      document.getElementById(currentQuestion.field).value = value;
      this.answers[currentQuestion.key] = value;
      this.currentQuestionIndex++;

      await this.saveFormState();
      await this.askQuestion();
    } else {
      await this.speak('Let\'s try again.');
      this.startRecognition();
    }
  }

  // Split a spoken steps-to-reproduce block into a numbered list.
  // Handles: newlines, "then", "after that", "next", "finally", sentence endings.
  formatStepsAsNumberedList(text) {
    if (!text.trim()) return text;

    // 1. Split on explicit newlines first.
    let steps = text.split(/\n+/);

    // 2. Further split each chunk on spoken transition words.
    steps = steps.flatMap(chunk =>
      chunk.split(/\s+(?:then|and then|after that|next|finally)\s+/i)
    );

    // 3. If still only one chunk, try splitting on sentence boundaries (". ").
    if (steps.length === 1) {
      steps = text.split(/\.\s+/);
    }

    steps = steps
      .map(s => s.trim())
      .filter(s => s.length > 0)
      .map(s => {
        // Remove any existing "1." prefix from previous edits.
        s = s.replace(/^\d+\.\s*/, '');
        // Capitalise first letter.
        s = s.charAt(0).toUpperCase() + s.slice(1);
        // Ensure it ends with a period.
        if (!/[.!?]$/.test(s)) s += '.';
        return s;
      });

    return steps.map((s, i) => `${i + 1}. ${s}`).join('\n');
  }

  // Send transcript to Claude API (via background worker) for grammar/spelling
  // correction. Returns the original text unchanged on any error so the flow
  // is never blocked if the API is unavailable or unconfigured.
  async correctText(text, fieldKey) {
    if (!text.trim()) return text;

    return new Promise((resolve) => {
      chrome.runtime.sendMessage(
        { action: 'correctText', text, fieldKey, apiKey: this.config.claudeApiKey },
        (response) => {
          if (chrome.runtime.lastError || !response?.ok) {
            console.warn('AI correction unavailable, using original:',
              chrome.runtime.lastError?.message || response?.error);
            resolve(text);
          } else {
            resolve(response.corrected);
          }
        }
      );
    });
  }

  parseSeverity(text) {
    const lower = text.toLowerCase().trim();

    // Speech recognition often mishears numbers as similar-sounding words.
    // Strategy: check each word individually (exact match first), then fall
    // back to substring checks. Common misrecognitions are included below.
    const words = lower.replace(/[^a-z0-9\s]/g, '').split(/\s+/);

    // Exact word-level match — most reliable
    const exactMap = {
      // 1
      '1': '1', 'one': '1', 'won': '1',
      // 2
      '2': '2', 'two': '2', 'too': '2', 'to': '2',
      // 3
      '3': '3', 'three': '3', 'tree': '3', 'free': '3', 'through': '3',
      // 4
      '4': '4', 'four': '4', 'for': '4', 'fore': '4',
      // 5
      '5': '5', 'five': '5', 'fine': '5', 'fire': '5', 'fi': '5', 'fly': '5',
    };

    // Check the last word first (most likely to be the direct answer),
    // then check all words left to right.
    const orderedWords = words.length > 1
      ? [words[words.length - 1], ...words.slice(0, -1)]
      : words;

    for (const word of orderedWords) {
      if (exactMap[word]) return exactMap[word];
    }

    // Fallback: keyword substring check for severity labels
    if (lower.includes('critical'))                        return '1';
    if (lower.includes('high'))                            return '2';
    if (lower.includes('medium') || lower.includes('moderate')) return '3';
    if (lower.includes('low'))                             return '4';
    if (lower.includes('minimal') || lower.includes('minor'))   return '5';

    console.warn('parseSeverity: no match for input:', JSON.stringify(text), '— defaulting to 3');
    return '3';
  }

  // ── Create Bug ────────────────────────────────────────────────────────────

  async createBug() {
    if (!this.config) {
      this.showError('Please configure Azure DevOps settings first.');
      return;
    }

    const bugData = {
      title:            document.getElementById('bugTitle').value,
      stepsToReproduce: document.getElementById('stepsToReproduce').value,
      expectedResult:   document.getElementById('expectedResult').value,
      actualResult:     document.getElementById('actualResult').value,
      severity:         document.getElementById('severity').value,
      areaPath:         document.getElementById('areaPath').value,
      iterationPath:    document.getElementById('iterationPath').value,
      pageUrl:          this.currentPageUrl
    };

    if (!bugData.title) {
      this.showError('Bug title is required.');
      return;
    }

    // Validate Area Path and Iteration Path: only allow characters TFS accepts.
    const validPath = /^[a-zA-Z0-9 _\-\.\\]+$/;
    if (bugData.areaPath && !validPath.test(bugData.areaPath)) {
      this.showError('Area Path contains invalid characters. Use letters, numbers, spaces, hyphens, underscores, or backslashes only.');
      return;
    }
    if (bugData.iterationPath && !validPath.test(bugData.iterationPath)) {
      this.showError('Iteration Path contains invalid characters. Use letters, numbers, spaces, hyphens, underscores, or backslashes only.');
      return;
    }

    this.createBugBtn.disabled = true;
    this.showStatus('Creating bug ticket...', 'info');

    try {
      // Put everything into Microsoft.VSTS.TCM.ReproSteps — this is the only
      // field guaranteed to be visible in TFS Bug forms. System.Description is
      // often hidden on a separate tab and not shown by default.
      const stepsHtml = bugData.stepsToReproduce
        ? '<ol>' + bugData.stepsToReproduce.split('\n').filter(l => l.trim()).map(l => `<li>${l.trim()}</li>`).join('') + '</ol>'
        : '<p>N/A</p>';

      const reproStepsHtml = `
<h3>Steps to Reproduce</h3>
${stepsHtml}

<h3>Expected Result</h3>
<p>${bugData.expectedResult || 'N/A'}</p>

<h3>Actual Result</h3>
<p>${bugData.actualResult || 'N/A'}</p>

<h3>Page URL</h3>
<p><a href="${bugData.pageUrl}">${bugData.pageUrl}</a></p>
      `.trim();

      const workItem = [
        { op: 'add', path: '/fields/System.Title',                        value: bugData.title },
        { op: 'add', path: '/fields/Microsoft.VSTS.TCM.ReproSteps',       value: reproStepsHtml },
        { op: 'add', path: '/fields/Microsoft.VSTS.Common.Severity',      value: bugData.severity }
      ];

      if (bugData.areaPath) {
        workItem.push({ op: 'add', path: '/fields/System.AreaPath',      value: bugData.areaPath });
      }
      if (bugData.iterationPath) {
        workItem.push({ op: 'add', path: '/fields/System.IterationPath', value: bugData.iterationPath });
      }

      const collectionUrl = this.config.collectionUrl.replace(/\/$/, '');
      const url   = `${collectionUrl}/${this.config.project}/_apis/wit/workitems/$Bug?api-version=5.0`;
      const token = btoa(unescape(encodeURIComponent(':' + this.config.pat)));

      const res = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage(
          { action: 'createBug', url, token, workItem },
          (response) => {
            if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
            else resolve(response);
          }
        );
      });

      if (!res.ok) {
        if (res.status === 401) {
          throw new Error('401 Unauthorized — check that your PAT is valid, not expired, and has Work Items (Read & Write) permission.');
        }
        if (res.status === 403) {
          throw new Error('403 Forbidden — your PAT does not have Write permission for Work Items in this project.');
        }
        throw new Error(`${res.status} - ${res.body || res.error}`);
      }

      let result;
      try {
        result = JSON.parse(res.body);
      } catch {
        throw new Error('Bug was likely created but the server returned an unexpected response. Check TFS to confirm.');
      }
      const bugUrl = result?._links?.html?.href;

      this.showSuccess('Bug ticket created successfully!', bugUrl);
      this.speak('Bug ticket created successfully!');

      // Clear saved form state after a successful submission.
      await this.clearFormState();
    } catch (error) {
      console.error('Error creating bug:', error);
      this.showError(`Failed to create bug: ${error.message}`);
    } finally {
      this.createBugBtn.disabled = false;
    }
  }

  // ── Reset ─────────────────────────────────────────────────────────────────

  async reset() {
    this.currentQuestionIndex = 0;
    this.answers              = {};
    this.isWaitingForConfirmation = false;
    this.lastHeardText        = '';

    document.getElementById('bugTitle').value         = '';
    document.getElementById('stepsToReproduce').value = '';
    document.getElementById('expectedResult').value   = '';
    document.getElementById('actualResult').value     = '';
    document.getElementById('severity').value         = '';
    document.getElementById('areaPath').value         = 'TIP';
    document.getElementById('iterationPath').value    = 'TIP';

    this.confirmationArea.classList.add('hidden');
    this.createBugBtn.disabled = true;
    this.statusMessage.classList.add('hidden');
    this.speak('Click "Start" to begin creating a bug report');

    await this.clearFormState();
  }

  // ── Status helpers ────────────────────────────────────────────────────────

  showStatus(message, type) {
    this.statusMessage.textContent = message;
    this.statusMessage.className   = 'status-message ' + type;
    this.statusMessage.classList.remove('hidden');
  }

  showSuccess(message, url) {
    this.statusMessage.textContent = '';
    this.statusMessage.appendChild(document.createTextNode(message));
    if (url) {
      this.statusMessage.appendChild(document.createTextNode(' '));
      const link    = document.createElement('a');
      link.href     = url;
      link.target   = '_blank';
      link.rel      = 'noopener noreferrer';
      link.textContent = 'View Bug';
      this.statusMessage.appendChild(link);
    }
    this.statusMessage.className = 'status-message success';
    this.statusMessage.classList.remove('hidden');
  }

  showError(message) {
    this.statusMessage.textContent = message;
    this.statusMessage.className   = 'status-message error';
    this.statusMessage.classList.remove('hidden');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new VoiceAssistant();
});
