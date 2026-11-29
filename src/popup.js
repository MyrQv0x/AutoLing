document.addEventListener('DOMContentLoaded', async () => {
  const db = new (window.AutoLingDB || AutoLingDB)();

  const toggleAssist = document.getElementById('toggle-assist');
  const toggleDryRun = document.getElementById('toggle-dryrun');
  const toggleTranslate = document.getElementById('toggle-translate');
  const statWords = document.getElementById('stat-words');
  const statCorrect = document.getElementById('stat-correct');
  const statWrong = document.getElementById('stat-wrong');
  const statAccuracy = document.getElementById('stat-accuracy');
  const btnSolve = document.getElementById('btn-solve');
  const btnExport = document.getElementById('btn-export');
  const btnImport = document.getElementById('btn-import');
  const importFile = document.getElementById('import-file');
  const btnClear = document.getElementById('btn-clear');
  const statusMessage = document.getElementById('status-message');
  const headerStatusBadge = document.getElementById('header-status-badge');
  const headerStatusText = document.getElementById('header-status-text');

  function setStatus(text, type = 'info', isClickable = false) {
    statusMessage.textContent = text;
    statusMessage.className = `status-bar ${type}${isClickable ? ' clickable' : ''}`;

    if (headerStatusBadge && headerStatusText) {
      if (type === 'success') {
        headerStatusBadge.className = 'header-status active';
        headerStatusText.textContent = 'Active';
      } else if (type === 'alert') {
        headerStatusBadge.className = 'header-status warning';
        headerStatusText.textContent = 'Standby';
      } else {
        headerStatusBadge.className = 'header-status';
        headerStatusText.textContent = 'Ready';
      }
    }
  }

  statusMessage.addEventListener('click', () => {
    if (statusMessage.classList.contains('clickable')) {
      chrome.tabs.create({ url: 'https://instaling.pl/' });
    }
  });

  async function refreshUI() {
    try {
      const settings = await db.getSettings();
      toggleAssist.checked = Boolean(settings.enabled);
      toggleDryRun.checked = Boolean(settings.dryRun);
      if (toggleTranslate) {
        toggleTranslate.checked = settings.autoTranslate !== false;
      }

      const stats = await db.getStats();
      statWords.textContent = stats.totalWords.toLocaleString();
      statCorrect.textContent = stats.totalCorrect.toLocaleString();
      statWrong.textContent = stats.totalWrong.toLocaleString();

      if (statAccuracy) {
        const total = stats.totalCorrect + stats.totalWrong;
        statAccuracy.textContent = total > 0 ? `${Math.round((stats.totalCorrect / total) * 100)}%` : '-';
        statAccuracy.parentElement.classList.toggle('empty', total === 0);
      }
    } catch (err) {
      console.error('[Popup] Failed to load data:', err);
      setStatus('Error loading settings', 'alert');
    }
  }

  async function checkActiveTab() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.url || !tab.url.includes('instaling.pl')) {
        setStatus('Open instaling.pl to start', 'alert', true);
        btnSolve.disabled = true;
        return;
      }

      btnSolve.disabled = false;

      try {
        const response = await chrome.tabs.sendMessage(tab.id, { action: 'GET_STATUS' });
        if (response && response.activeExercise) {
          setStatus(`Current word: "${response.activeExercise}"`, 'success');
        } else {
          setStatus('Connected to instaling.pl', 'info');
        }
      } catch (e) {
        setStatus('Connected to instaling.pl. Reload the page if nothing happens.', 'info');
      }
    } catch (err) {
      setStatus('Cannot read the current tab', 'alert');
    }
  }

  toggleAssist.addEventListener('change', async () => {
    await db.saveSettings({ enabled: toggleAssist.checked });
    setStatus(toggleAssist.checked ? 'Automatic answers on' : 'Automatic answers off', 'info');
  });

  toggleDryRun.addEventListener('change', async () => {
    await db.saveSettings({ dryRun: toggleDryRun.checked });
    setStatus(toggleDryRun.checked ? 'Dry run on: answers are not typed' : 'Dry run off', 'info');
  });

  if (toggleTranslate) {
    toggleTranslate.addEventListener('change', async () => {
      await db.saveSettings({ autoTranslate: toggleTranslate.checked });
      setStatus(toggleTranslate.checked ? 'Online translation on' : 'Online translation off', 'info');
    });
  }

  btnSolve.addEventListener('click', async () => {
    setStatus('Looking up the answer...', 'info');
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) return;

      const response = await chrome.tabs.sendMessage(tab.id, { action: 'SOLVE_CURRENT' });
      if (response && response.success) {
        setStatus(`Typed: "${response.answer}" (${response.source})`, 'success');
        await refreshUI();
      } else {
        setStatus(response?.reason || 'No answer found for this word', 'alert');
      }
    } catch (err) {
      console.error('[Popup] Solve error:', err);
      setStatus('The page did not respond. Reload it and try again.', 'alert');
    }
  });

  btnExport.addEventListener('click', async () => {
    try {
      const json = await db.exportJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `autoling_vocabulary_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatus('Words exported', 'success');
    } catch (err) {
      console.error('[Popup] Export error:', err);
      setStatus('Export failed', 'alert');
    }
  });

  // The file picker closes the popup, so the import runs from this page opened in a tab.
  const openedInTab = new URLSearchParams(location.search).has('tab');
  btnImport.addEventListener('click', () => {
    if (openedInTab) {
      importFile.click();
    } else {
      chrome.tabs.create({ url: chrome.runtime.getURL('src/popup.html?tab=1') });
    }
  });

  importFile.addEventListener('change', async () => {
    const file = importFile.files[0];
    importFile.value = '';
    if (!file) return;

    try {
      const count = await db.importJson(await file.text());
      await refreshUI();
      setStatus(`Imported ${count} words`, 'success');
    } catch (err) {
      console.error('[Popup] Import error:', err);
      setStatus('Import failed: this is not an AutoLing export file', 'alert');
    }
  });

  btnClear.addEventListener('click', async () => {
    const confirmClear = window.confirm(
      'Delete all learned words from this browser? Export them first if you want a copy.'
    );
    if (!confirmClear) return;

    try {
      await db.clearDb();
      await refreshUI();
      setStatus('Learned words deleted', 'info');
    } catch (err) {
      console.error('[Popup] Clear error:', err);
      setStatus('Could not delete the learned words', 'alert');
    }
  });

  await refreshUI();
  await checkActiveTab();
});
