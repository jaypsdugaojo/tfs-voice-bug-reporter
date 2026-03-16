chrome.runtime.onInstalled.addListener(() => {
  console.log('QA Voice Assistant installed successfully');
  // Open the side panel automatically when the toolbar icon is clicked.
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
});

// Also set the behavior on service worker startup in case the above missed it.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getCurrentTab') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      sendResponse({ url: tabs[0]?.url || '' });
    });
    return true;
  }

  // Call Claude API for AI grammar/spelling correction.
  if (request.action === 'correctText') {
    const { text, fieldKey, apiKey } = request;

    fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 512,
        messages: [{
          role: 'user',
          content: `You are a grammar and spelling correction assistant for QA bug reports.

Correct the following text. Rules:
- Fix grammar, spelling, and punctuation errors
- Improve sentence clarity and readability
- Preserve the original meaning exactly
- Keep all technical terms, software names, button names, and UI element names unchanged
- Return ONLY the corrected text — no explanations, no quotes, no extra commentary

Field: ${fieldKey}
Text: ${text}`
        }]
      })
    })
      .then(async (res) => {
        const data = await res.json();
        if (res.ok) {
          sendResponse({ ok: true, corrected: data.content[0].text.trim() });
        } else {
          sendResponse({ ok: false, error: data.error?.message || 'Claude API error' });
        }
      })
      .catch((err) => sendResponse({ ok: false, error: err.message }));

    return true;
  }

  // Route TFS API calls through the background worker to avoid CORS restrictions.
  if (request.action === 'createBug') {
    const { url, token, workItem } = request;

    fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json-patch+json',
        'Authorization': 'Basic ' + token
      },
      body: JSON.stringify(workItem)
    })
      .then(async (response) => {
        const text = await response.text();
        sendResponse({ ok: response.ok, status: response.status, body: text });
      })
      .catch((error) => {
        sendResponse({ ok: false, status: 0, error: error.message });
      });

    return true;
  }
});
