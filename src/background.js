
chrome.runtime.onInstalled.addListener(async (details) => {
  const SETTINGS_KEY = 'autoling_settings';
  const WORDS_KEY = 'autoling_words_db';

  const data = await chrome.storage.local.get([SETTINGS_KEY, WORDS_KEY]);

  if (!data[SETTINGS_KEY]) {
    await chrome.storage.local.set({
      [SETTINGS_KEY]: {
        enabled: true,
        dryRun: false,
      },
    });
  }

  if (!data[WORDS_KEY]) {
    await chrome.storage.local.set({
      [WORDS_KEY]: {},
    });
  }

  console.log(`[AutoLing] Service worker initialized. Reason: ${details.reason}`);
});

try {
  importScripts('translator.js');
} catch (e) {
  console.warn('[AutoLing] importScripts translator.js note:', e);
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      if (message.action === 'PING') {
        sendResponse({ status: 'PONG' });
      } else if (message.action === 'TRANSLATE_WORD') {
        const text = message.text;
        const sentence = message.sentence || '';
        const exclude = Array.isArray(message.exclude) ? message.exclude : (message.exclude ? [message.exclude] : []);
        const clean = typeof text === 'string' ? text.trim() : '';
        if (!clean) {
          sendResponse({ success: false, reason: 'Empty text' });
          return;
        }

        const normExclude = new Set(
          exclude.map(x => (typeof x === 'string' ? x.trim().toLowerCase() : '')).filter(Boolean)
        );

        let translation = null;

        if (typeof fetchOnlineTranslation === 'function') {
          try {
            translation = await fetchOnlineTranslation(clean, sentence, exclude);
          } catch (e) {
            console.warn('[AutoLing] fetchOnlineTranslation error:', e);
          }
        }

        if (!translation) {
          try {
            const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=pl&tl=en&dt=t&dt=at&dt=bd&q=${encodeURIComponent(clean)}`;
            const res = await fetch(url);
            if (res.ok) {
              const data = await res.json();
              const discovered = [];
              if (data && data[0]) {
                const raw = Array.isArray(data[0])
                  ? data[0].map(item => (item && item[0]) ? item[0] : '').join('')
                  : (data[0][0] && data[0][0][0] ? data[0][0][0] : '');
                if (raw) discovered.push(raw);
              }
              if (data && Array.isArray(data[1])) {
                for (const g of data[1]) {
                  if (Array.isArray(g) && Array.isArray(g[1])) {
                    for (const s of g[1]) {
                      if (typeof s === 'string') discovered.push(s);
                    }
                  }
                }
              }

              for (const disc of discovered) {
                const cleanedList = (typeof cleanTranslationAlternatives === 'function')
                  ? cleanTranslationAlternatives(disc, sentence)
                  : [disc.trim().toLowerCase()];
                for (const cl of cleanedList) {
                  if (cl && cl !== clean.toLowerCase() && !normExclude.has(cl)) {
                    translation = cl;
                    break;
                  }
                }
                if (translation) break;
              }
            }
          } catch (e) {
          }
        }

        if (!translation) {
          try {
            const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=pl|en`;
            const res = await fetch(url);
            if (res.ok) {
              const data = await res.json();
              const discovered = [];
              if (data && data.responseData && data.responseData.translatedText) {
                discovered.push(data.responseData.translatedText);
              }
              if (data && Array.isArray(data.matches)) {
                for (const m of data.matches) {
                  if (m && typeof m.translation === 'string') discovered.push(m.translation);
                }
              }

              for (const disc of discovered) {
                const cleanedList = (typeof cleanTranslationAlternatives === 'function')
                  ? cleanTranslationAlternatives(disc, sentence)
                  : [disc.trim().toLowerCase()];
                for (const cl of cleanedList) {
                  if (cl && cl !== clean.toLowerCase() && !normExclude.has(cl)) {
                    translation = cl;
                    break;
                  }
                }
                if (translation) break;
              }
            }
          } catch (e) {
          }
        }

        if (translation) {
          sendResponse({ success: true, translation, source: 'translator' });
        } else {
          sendResponse({ success: false, reason: 'Translation failed' });
        }
      } else {
        sendResponse({ status: 'UNKNOWN_ACTION' });
      }
    } catch (err) {
      console.error('[AutoLing] Error handling message in service worker:', err);
      sendResponse({ error: err.message });
    }
  })();

  return true;
});
