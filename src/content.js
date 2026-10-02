
(function () {
  if (window.__autoLingInjected) return;
  window.__autoLingInjected = true;

  const config = window.AutoLingConfig || (typeof Config !== 'undefined' ? Config : {});
  const db = new (window.AutoLingDB || AutoLingDB)(config);
  const typer = new (window.HumanTyper || HumanTyper)(config);

  let currentExercise = null;
  let lastProcessedKey = null;
  let lastTypedAnswer = null;
  let isFeedbackHandled = false;
  let observer = null;
  let debounceTimer = null;
  let badgeEl = null;

  console.log('[AutoLing] Content script loaded on instaling.pl');

  function queryFirst(selectors) {
    if (!selectors) return null;
    if (typeof selectors === 'string') selectors = [selectors];

    for (const sel of selectors) {
      try {
        const el = document.querySelector(sel);
        if (el) {
          const style = window.getComputedStyle(el);
          if (style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0') {
            return el;
          }
        }
      } catch (e) {
      }
    }
    return null;
  }

  function getCleanText(el) {
    if (!el) return '';
    try {
      const clone = el.cloneNode(true);
      const ignorable = clone.querySelectorAll('.speaker, .audio, audio, button, svg, i');
      ignorable.forEach(node => node.remove());
      return (clone.textContent || clone.innerText || '')
        .replace(/[\u200B-\u200D\uFEFF]/g, '')
        .trim();
    } catch (e) {
      return (el.textContent || el.innerText || '')
        .replace(/[\u200B-\u200D\uFEFF]/g, '')
        .trim();
    }
  }

  function detectExercise() {
    const promptEl = queryFirst(config.SELECTORS.PROMPT_WORD);
    const sentenceEl = queryFirst(config.SELECTORS.SENTENCE);
    const inputEl = queryFirst(config.SELECTORS.INPUT_FIELD);

    const prompt = getCleanText(promptEl);
    const sentence = getCleanText(sentenceEl);

    if (!prompt && !sentence) {
      return null;
    }

    return {
      prompt,
      sentence,
      inputEl,
      isFillInTheBlank: Boolean(sentence && (sentence.includes('...') || sentence.includes('___'))),
    };
  }

  function detectFeedbackState() {
    const canonicalWordEl = queryFirst(config.SELECTORS.CANONICAL_WORD);
    const feedbackPageEl = queryFirst(config.SELECTORS.FEEDBACK_PAGE);
    const nextBtn = queryFirst(config.SELECTORS.NEXT_BUTTON);
    const inputEl = queryFirst(config.SELECTORS.INPUT_FIELD);

    const isNextBtnVisible = Boolean(nextBtn);
    const isInputHidden = !inputEl || !document.contains(inputEl) || window.getComputedStyle(inputEl).display === 'none';

    if (isNextBtnVisible && (isInputHidden || feedbackPageEl)) {
      let canonicalWord = getCleanText(canonicalWordEl);
      if (!canonicalWord && lastTypedAnswer) {
        canonicalWord = lastTypedAnswer;
      }
      if (canonicalWord) {
        return {
          canonicalWord,
          feedbackEl: feedbackPageEl,
        };
      }
    }
    return null;
  }

  function evaluateFeedbackOutcome(canonicalWord) {
    const normCanonical = db.normalizeAnswer(canonicalWord);
    const normTyped = db.normalizeAnswer(lastTypedAnswer);

    if (normTyped && normCanonical && normTyped === normCanonical) {
      return 'CORRECT';
    }

    const correctEl = queryFirst(config.SELECTORS.CORRECT_INDICATOR);
    const wrongEl = queryFirst(config.SELECTORS.WRONG_INDICATOR);

    if (wrongEl) return 'WRONG';
    if (correctEl) return 'CORRECT';

    const bodyText = document.body ? document.body.innerText : '';
    if (bodyText.includes('Niepoprawna odpowiedź') || bodyText.includes('Zła odpowiedź') || bodyText.includes('Błąd')) {
      return 'WRONG';
    }
    if (bodyText.includes('Dobrze!') || bodyText.includes('Brawo!') || bodyText.includes('Świetnie!')) {
      return 'CORRECT';
    }

    return (normTyped && normTyped === normCanonical) ? 'CORRECT' : 'WRONG';
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function updateBadge(statusText, type = 'info') {
    if (!badgeEl) {
      badgeEl = document.createElement('div');
      badgeEl.id = 'autoling-badge';
      badgeEl.style.cssText = `
        position: fixed;
        bottom: 16px;
        right: 16px;
        z-index: 2147483647;
        max-width: 360px;
        display: flex;
        align-items: baseline;
        gap: 8px;
        padding: 8px 12px 8px 20px;
        font: 12px/16px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
        text-align: left;
        color: #23272f;
        background-color: #fcfdfe;
        background-image:
          linear-gradient(to right, transparent 11px, #e7a3a3 11px, #e7a3a3 12px, transparent 12px),
          linear-gradient(#dde7f1 1px, transparent 1px),
          linear-gradient(90deg, #dde7f1 1px, transparent 1px);
        background-size: 100% 100%, 16px 16px, 16px 16px;
        background-repeat: no-repeat, repeat, repeat;
        border: 1px solid #8ea3bf;
        border-radius: 2px;
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.15);
        pointer-events: none;
        user-select: none;
      `;
      document.body.appendChild(badgeEl);
    }

    const colors = {
      success: '#2e7d32',
      warning: '#c62828',
      dict: '#1f3c99',
      info: '#1f3c99',
      unknown: '#646b78',
      dry: '#646b78',
      disabled: '#646b78',
    };
    const color = colors[type] || colors.info;
    const italic = type === 'dry' || type === 'disabled' ? 'italic' : 'normal';

    badgeEl.innerHTML = `
      <span style="font-weight: 700; color: #1f3c99; flex-shrink: 0;">AutoLing</span>
      <span style="color: ${color}; font-style: ${italic}; overflow-wrap: anywhere;">${escapeHtml(statusText)}</span>
    `;
  }

  async function scanPage() {
    const settings = await db.getSettings();
    if (!settings.enabled) {
      updateBadge('Off', 'disabled');
      return;
    }

    const feedback = detectFeedbackState();
    if (feedback) {
      if (!isFeedbackHandled && currentExercise && currentExercise.prompt) {
        isFeedbackHandled = true;
        const outcome = evaluateFeedbackOutcome(feedback.canonicalWord);

        if (outcome === 'CORRECT') {
          console.log(`[AutoLing] Correct answer recorded for: "${currentExercise.prompt}" -> "${feedback.canonicalWord}"`);
          await db.recordCorrect(currentExercise.prompt, feedback.canonicalWord);
          updateBadge(`Correct: ${feedback.canonicalWord}`, 'success');
        } else {
          console.log(`[AutoLing] Canonical answer learned for: "${currentExercise.prompt}" -> "${feedback.canonicalWord}"`);
          await db.recordWrong(currentExercise.prompt, feedback.canonicalWord, lastTypedAnswer);
          updateBadge(`Learned: ${feedback.canonicalWord}`, 'warning');
        }
        lastProcessedKey = null;
      }
      return;
    }

    if (isFeedbackHandled) {
      isFeedbackHandled = false;
      currentExercise = null;
    }

    const exercise = detectExercise();
    if (!exercise || !exercise.prompt || !exercise.inputEl) {
      return;
    }

    const exerciseKey = `${exercise.prompt}::${exercise.sentence}`;
    if (exerciseKey === lastProcessedKey) {
      return;
    }

    currentExercise = exercise;
    lastProcessedKey = exerciseKey;

    console.log(`[AutoLing] Exercise detected: Prompt="${exercise.prompt}", Sentence="${exercise.sentence}"`);

    if (exercise.inputEl.value && exercise.inputEl.value.trim().length > 0) {
      console.log('[AutoLing] Manual user text detected in field. Skipping auto-fill.');
      updateBadge('Manual typing active', 'info');
      return;
    }

    let lookupResult = await db.lookup(exercise.prompt);
    let answerToType = lookupResult ? lookupResult.answer : null;
    let sourceLabel = lookupResult ? (lookupResult.source === 'db' ? 'DB' : 'Dict') : null;
    let badgeType = lookupResult ? (lookupResult.source === 'db' ? 'success' : 'dict') : 'dict';

    if (!answerToType && (config.AUTO_TRANSLATE_UNKNOWN ?? true) && settings.autoTranslate !== false) {
      updateBadge(`Translating: "${exercise.prompt}"...`, 'info');

      try {
        const dict = await db.loadFallbackDictionary();
        if (typeof PolishStemmer !== 'undefined') {
          const stemmer = new PolishStemmer(dict);
          const candidates = db.getCandidates(exercise.prompt);
          for (const cand of candidates) {
            const stemResult = stemmer.stemAndLookup(cand);
            if (stemResult && stemResult.answer) {
              const cleaned = (typeof cleanTranslation === 'function')
                ? cleanTranslation(stemResult.answer, exercise.sentence)
                : stemResult.answer;
              if (cleaned) {
                answerToType = cleaned;
                sourceLabel = 'Stemmer';
                badgeType = 'dict';
                break;
              }
            }
          }
        }
      } catch (e) {
      }

      if (!answerToType && (config.ALLOW_ONLINE_TRANSLATION ?? true) && settings.allowOnlineTranslation !== false) {
        try {
          const resp = await chrome.runtime.sendMessage({
            action: 'TRANSLATE_WORD',
            text: exercise.prompt,
            sentence: exercise.sentence,
          });
          if (resp && resp.success && resp.translation) {
            const cleaned = (typeof cleanTranslation === 'function')
              ? cleanTranslation(resp.translation, exercise.sentence)
              : resp.translation;
            if (cleaned) {
              answerToType = cleaned;
              sourceLabel = 'Translator';
              badgeType = 'warning';
            }
          }
        } catch (e) {
          console.warn('[AutoLing] Translation request error:', e);
        }
      }
    }

    if (!answerToType) {
      console.log(`[AutoLing] No translation found for: "${exercise.prompt}". Waiting for site answer.`);
      updateBadge(`Unknown: "${exercise.prompt}"`, 'unknown');
      return;
    }

    if (config.DRY_RUN || settings.dryRun) {
      console.log(`[AutoLing] [DRY RUN] Would type: "${answerToType}" (${sourceLabel}) for prompt "${exercise.prompt}"`);
      updateBadge(`[Dry Run] "${answerToType}" (${sourceLabel})`, 'dry');
      lastTypedAnswer = answerToType;
      return;
    }

    updateBadge(`Typing: "${answerToType}" (${sourceLabel})...`, badgeType);
    lastTypedAnswer = answerToType;

    const success = await typer.typeText(exercise.inputEl, answerToType);
    if (success) {
      updateBadge(`Ready: "${answerToType}" (${sourceLabel})`, badgeType);
      console.log(`[AutoLing] Keystrokes dispatched for "${answerToType}"`);
    }
  }

  function onMutation() {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      scanPage().catch(err => console.error('[AutoLing] Scan error:', err));
    }, config.OBSERVER_DEBOUNCE_MS || 150);
  }

  function initObserver() {
    if (observer) observer.disconnect();
    observer = new MutationObserver(onMutation);

    observer.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    scanPage().catch(err => console.error('[AutoLing] Initial scan error:', err));
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    (async () => {
      if (message.action === 'SOLVE_CURRENT') {
        const exercise = detectExercise();
        if (exercise && exercise.prompt && exercise.inputEl) {
          let answer = null;
          let source = null;

          const lookup = await db.lookup(exercise.prompt);
          if (lookup && lookup.answer) {
            answer = lookup.answer;
            source = lookup.source;
          } else {
            try {
              const dict = await db.loadFallbackDictionary();
              if (typeof PolishStemmer !== 'undefined') {
                const stemmer = new PolishStemmer(dict);
                const candidates = db.getCandidates(exercise.prompt);
                for (const cand of candidates) {
                  const stemRes = stemmer.stemAndLookup(cand);
                  if (stemRes && stemRes.answer) {
                    const cleaned = (typeof cleanTranslation === 'function')
                      ? cleanTranslation(stemRes.answer, exercise.sentence)
                      : stemRes.answer;
                    if (cleaned) {
                      answer = cleaned;
                      source = 'stemmer';
                      break;
                    }
                  }
                }
              }
            } catch (e) {}

            if (!answer) {
              try {
                const resp = await chrome.runtime.sendMessage({
                  action: 'TRANSLATE_WORD',
                  text: exercise.prompt,
                  sentence: exercise.sentence,
                });
                if (resp && resp.success && resp.translation) {
                  const cleaned = (typeof cleanTranslation === 'function')
                    ? cleanTranslation(resp.translation, exercise.sentence)
                    : resp.translation;
                  if (cleaned) {
                    answer = cleaned;
                    source = 'translator';
                  }
                }
              } catch (e) {}
            }
          }

          if (answer) {
            lastTypedAnswer = answer;
            await typer.typeText(exercise.inputEl, answer);
            sendResponse({ success: true, answer, source });
            return;
          }
          sendResponse({ success: false, reason: 'Word could not be translated' });
          return;
        }
        sendResponse({ success: false, reason: 'No active exercise found on page' });
      } else if (message.action === 'GET_STATUS') {
        const exercise = detectExercise();
        const settings = await db.getSettings();
        const stats = await db.getStats();
        sendResponse({
          activeExercise: exercise ? exercise.prompt : null,
          settings,
          stats,
        });
      }
    })();
    return true;
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initObserver);
  } else {
    initObserver();
  }
})();
