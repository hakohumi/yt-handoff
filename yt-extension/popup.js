(async () => {
  const topicInput = document.getElementById('topic');
  const urlDisplay = document.getElementById('urlDisplay');
  const sendBtn = document.getElementById('sendBtn');
  const statusEl = document.getElementById('status');

  // Load saved topic from extension storage
  const stored = await chrome.storage.local.get('ntfy_topic');
  if (stored.ntfy_topic) topicInput.value = stored.ntfy_topic;

  topicInput.addEventListener('change', () => {
    const t = topicInput.value.trim();
    if (t) chrome.storage.local.set({ ntfy_topic: t });
  });

  // Get current tab URL with timestamp
  let finalUrl = null;

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab?.url || !/youtube\.com\/watch/i.test(tab.url)) {
      urlDisplay.textContent = 'YouTubeの動画ページを開いてください';
      urlDisplay.className = 'url-display';
    } else {
      // Inject script to get video current time
      let currentTime = 0;
      try {
        const results = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            const video = document.querySelector('video');
            return video ? Math.floor(video.currentTime) : 0;
          }
        });
        if (results?.[0]?.result) {
          currentTime = results[0].result;
        }
      } catch (_) {
        // scripting may fail on some pages; continue without timestamp
      }

      const tabUrl = new URL(tab.url);
      tabUrl.searchParams.delete('t');
      if (currentTime > 0) {
        tabUrl.searchParams.set('t', currentTime + 's');
      }
      finalUrl = tabUrl.toString();

      urlDisplay.textContent = finalUrl;
      urlDisplay.className = 'url-display has-url';
      sendBtn.disabled = false;
    }
  } catch (err) {
    urlDisplay.textContent = 'タブ情報の取得に失敗しました';
  }

  sendBtn.addEventListener('click', async () => {
    const topic = topicInput.value.trim();
    if (!topic) {
      statusEl.textContent = 'トピック名を入力してください';
      statusEl.className = 'status error';
      return;
    }
    if (!finalUrl) return;

    sendBtn.disabled = true;
    statusEl.textContent = '送信中...';
    statusEl.className = 'status info';

    try {
      const res = await fetch('https://ntfy.sh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topic,
          title: '▶ YouTubeの続きはこちら',
          message: finalUrl,
          click: finalUrl,
          tags: ['arrow_forward']
        })
      });

      if (!res.ok) throw new Error('HTTP ' + res.status);

      statusEl.textContent = '送信しました ✓';
      statusEl.className = 'status';
      setTimeout(() => window.close(), 1500);
    } catch (err) {
      statusEl.textContent = '送信失敗: ' + (err.message || 'エラー');
      statusEl.className = 'status error';
      sendBtn.disabled = false;
    }
  });
})();
