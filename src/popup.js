
document.addEventListener('DOMContentLoaded', async () => {
  const db = new (window.AutoLingDB || AutoLingDB)();

  const toggleAssist = document.getElementById('toggle-assist');
  const toggleDryRun = document.getElementById('toggle-dryrun');
  const toggleTranslate = document.getElementById('toggle-translate');
  const statWords = document.getElementById('stat-words');
  const statCorrect = document.getElementById('stat-correct');
  const statWrong = document.getElementById('stat-wrong');
  const btnSolve = document.getElementById('btn-solve');
  const btnExport = document.getElementById('btn-export');
  const btnClear = document.getElementById('btn-clear');
  const statusMessage = document.getElementById('status-message');

  function setStatus(text, type = 'info') {
    statusMessage.textContent = text;
    statusMessage.className = `status-bar ${type}`;
  }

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
    } catch (err) {
      console.error('[Popup] Failed to load data:', err);
      setStatus('Error loading settings', 'alert');
    }
  }

  async function checkActiveTab() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.url || !tab.url.includes('instaling.pl')) {
        setStatus('Open instaling.pl to start', 'alert');
        btnSolve.disabled = true;
        btnSolve.style.opacity = '0.5';
        return;
      }

      btnSolve.disabled = false;
      btnSolve.style.opacity = '1.0';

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
