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
