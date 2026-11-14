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
  let isScanning = false;

  const attemptedSynonymsByPrompt = {};
  const attemptedTyposByPrompt = {};
  const attemptedCaseFixesByPrompt = {};

  function isVisible(el) {
    if (!el) return false;
    if (typeof document !== 'undefined' && document.contains && !document.contains(el)) return false;
    try {
      if (typeof window !== 'undefined' && window.getComputedStyle) {
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
          return false;
        }
        if (el.offsetParent === null && style.position !== 'fixed' && el.tagName !== 'BODY' && el.tagName !== 'HTML') {
          return false;
        }
      } else if (el.style) {
        if (el.style.display === 'none' || el.style.visibility === 'hidden' || el.style.opacity === '0') {
          return false;
        }
      }
      return true;
    } catch (e) {
      return true;
    }
  }

  function queryFirst(selectors) {
    if (!selectors) return null;
    if (typeof selectors === 'string') selectors = [selectors];

    for (const sel of selectors) {
      try {
        const el = document.querySelector(sel);
        if (el && isVisible(el)) {
          return el;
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

  function detectSynonymState() {
    const synEl = queryFirst(config.SELECTORS.SYNONYM_INDICATOR);
    if (synEl && isVisible(synEl)) return true;

    const canonicalWordEl = queryFirst(config.SELECTORS.CANONICAL_WORD);
    if (canonicalWordEl && isVisible(canonicalWordEl)) {
      const text = getCleanText(canonicalWordEl).trim().toLowerCase();
      if (text === 'synonim' || text === 'synonim!' || text === 'synonym' || text === 'synonym!') return true;
      if (/\bsynonim\b|\bsynonym\b/i.test(text)) return true;
    }

    const feedbackPageEl = queryFirst(config.SELECTORS.FEEDBACK_PAGE);
    if (feedbackPageEl && isVisible(feedbackPageEl)) {
      const text = (feedbackPageEl.textContent || feedbackPageEl.innerText || '').toLowerCase();
      if (/\bsynonim\b|\bsynonym\b/i.test(text)) return true;
    }

    const notices = document.querySelectorAll(
      '.alert, .message, .notification, .info, .feedback, #check_feedback, .answer_result, #answer_msg, .answer_message, [class*="synon"]'
    );
    for (const notice of notices) {
      if (isVisible(notice)) {
        const txt = (notice.textContent || notice.innerText || '').toLowerCase();
        if (/\bsynonim\b|\bsynonym\b/i.test(txt)) {
          return true;
        }
      }
    }

    return false;
  }

  function detectTypoState() {
    const typoEl = queryFirst(config.SELECTORS.TYPO_INDICATOR);
    if (typoEl && isVisible(typoEl)) return true;

    const canonicalWordEl = queryFirst(config.SELECTORS.CANONICAL_WORD);
    if (canonicalWordEl && isVisible(canonicalWordEl)) {
      const text = getCleanText(canonicalWordEl).trim().toLowerCase();
      if (text === 'literówka' || text === 'literowka' || text === 'literówka!' || text === 'literowka!') return true;
      if (/\bliter[oó]wka\b/i.test(text)) return true;
    }

    const feedbackPageEl = queryFirst(config.SELECTORS.FEEDBACK_PAGE);
    if (feedbackPageEl && isVisible(feedbackPageEl)) {
      const text = (feedbackPageEl.textContent || feedbackPageEl.innerText || '').toLowerCase();
      if (/\bliter[oó]wka\b/i.test(text)) return true;
    }

    const notices = document.querySelectorAll(
      '.alert, .message, .notification, .info, .feedback, #check_feedback, .answer_result, #answer_msg, .answer_message, [class*="literowka"], [class*="typo"]'
    );
    for (const notice of notices) {
      if (isVisible(notice)) {
        const txt = (notice.textContent || notice.innerText || '').toLowerCase();
        if (/\bliter[oó]wka\b/i.test(txt)) {
          return true;
        }
      }
    }

    return false;
  }

  function detectCaseErrorState() {
    const caseEl = queryFirst(config.SELECTORS.WRONG_CASE_INDICATOR);
    if (caseEl && isVisible(caseEl)) return true;

    const canonicalWordEl = queryFirst(config.SELECTORS.CANONICAL_WORD);
    if (canonicalWordEl && isVisible(canonicalWordEl)) {
      const text = getCleanText(canonicalWordEl).trim().toLowerCase();
      if (/\bz[lł]a\s+wielko[sś][cć]\s+liter\b|\bwrong\s+case\b/i.test(text)) return true;
    }

    const feedbackPageEl = queryFirst(config.SELECTORS.FEEDBACK_PAGE);
    if (feedbackPageEl && isVisible(feedbackPageEl)) {
      const text = (feedbackPageEl.textContent || feedbackPageEl.innerText || '').toLowerCase();
      if (/\bz[lł]a\s+wielko[sś][cć]\s+liter\b|\bwrong\s+case\b/i.test(text)) return true;
    }

    const notices = document.querySelectorAll(
      '.alert, .message, .notification, .info, .feedback, #check_feedback, .answer_result, #answer_msg, .answer_message, [class*="wielkosc"], [class*="wielkość"], [class*="case"]'
    );
    for (const notice of notices) {
      if (isVisible(notice)) {
        const txt = (notice.textContent || notice.innerText || '').toLowerCase();
        if (/\bz[lł]a\s+wielko[sś][cć]\s+liter\b|\bwrong\s+case\b/i.test(txt)) {
          return true;
        }
      }
    }

    return false;
  }

  function detectFeedbackState() {
    const inputEl = queryFirst(config.SELECTORS.INPUT_FIELD);
    const checkBtn = queryFirst(config.SELECTORS.CHECK_BUTTON);
    const nextBtn = queryFirst(config.SELECTORS.NEXT_BUTTON);
    const feedbackPageEl = queryFirst(config.SELECTORS.FEEDBACK_PAGE);
    const canonicalWordEl = queryFirst(config.SELECTORS.CANONICAL_WORD);

    const isInputActive = Boolean(inputEl && isVisible(inputEl) &&
      !inputEl.disabled && !inputEl.readOnly);
    const isCheckBtnVisible = Boolean(checkBtn && isVisible(checkBtn));
    const isNextBtnVisible = Boolean(nextBtn && isVisible(nextBtn));

    if (isCheckBtnVisible && isInputActive) {
      return null;
    }

    const isFeedbackActive = isNextBtnVisible || (Boolean(feedbackPageEl && isVisible(feedbackPageEl)) && !isInputActive);
    if (!isFeedbackActive) {
      return null;
    }

    if (detectCaseErrorState()) {
      return {
        canonicalWord: 'Zła wielkość liter',
        isWrongCase: true,
        isTypo: false,
        isSynonym: false,
        feedbackEl: feedbackPageEl,
      };
    }

    if (detectTypoState()) {
      return {
        canonicalWord: 'Literówka',
        isTypo: true,
        isWrongCase: false,
        isSynonym: false,
        feedbackEl: feedbackPageEl,
      };
    }

    if (detectSynonymState()) {
      return {
        canonicalWord: 'Synonim',
        isSynonym: true,
        isWrongCase: false,
        isTypo: false,
        feedbackEl: feedbackPageEl,
      };
    }

    let canonicalWord = canonicalWordEl ? getCleanText(canonicalWordEl) : '';
    if (canonicalWord && /\bz[lł]a\s+wielko[sś][cć]\s+liter\b|\bwrong\s+case\b/i.test(canonicalWord)) {
      return {
        canonicalWord: 'Zła wielkość liter',
        isWrongCase: true,
        isTypo: false,
        isSynonym: false,
        feedbackEl: feedbackPageEl,
      };
    }
    if (canonicalWord && /\bliter[oó]wka\b/i.test(canonicalWord)) {
      return {
        canonicalWord: 'Literówka',
        isTypo: true,
        isWrongCase: false,
        isSynonym: false,
        feedbackEl: feedbackPageEl,
      };
    }
    if (canonicalWord && /\bsynonim\b|\bsynonym\b/i.test(canonicalWord)) {
      return {
        canonicalWord: 'Synonim',
        isSynonym: true,
        isWrongCase: false,
        isTypo: false,
        feedbackEl: feedbackPageEl,
      };
    }

    if (!canonicalWord && lastTypedAnswer) {
      const correctEl = queryFirst(config.SELECTORS.CORRECT_INDICATOR);
      const bodyText = document.body ? document.body.innerText : '';
      const isExplicitlyCorrect = Boolean(correctEl && isVisible(correctEl)) ||
        /\b(dobrze|brawo|świetnie|poprawnie|poprawna|doskonale|znakomicie|super)\b/i.test(bodyText);

      if (isExplicitlyCorrect) {
        canonicalWord = lastTypedAnswer;
      }
    }

    if (canonicalWord) {
      return {
        canonicalWord,
        isSynonym: false,
        isTypo: false,
        isWrongCase: false,
        feedbackEl: feedbackPageEl,
      };
    }

    return null;
  }

  function evaluateFeedbackOutcome(canonicalWord) {
    if (detectCaseErrorState() || (canonicalWord && /\bz[lł]a\s+wielko[sś][cć]\s+liter\b|\bwrong\s+case\b/i.test(canonicalWord))) {
      return 'WRONG_CASE';
    }

    if (detectTypoState() || (canonicalWord && /\bliter[oó]wka\b/i.test(canonicalWord))) {
      return 'LITEROWKA';
    }

    if (detectSynonymState() || (canonicalWord && /\bsynonim\b|\bsynonym\b/i.test(canonicalWord))) {
      return 'SYNONYM';
    }

    const normCanonical = db.normalizeAnswer(canonicalWord);
    const normTyped = db.normalizeAnswer(lastTypedAnswer);

    const correctEl = queryFirst(config.SELECTORS.CORRECT_INDICATOR);
    const wrongEl = queryFirst(config.SELECTORS.WRONG_INDICATOR);

    if (wrongEl) return 'WRONG';
    if (correctEl) return 'CORRECT';

    const bodyText = document.body ? document.body.innerText : '';
    if (/\b(niepoprawna|zła|błąd|błędna|pomyłka)\b/i.test(bodyText)) {
      return 'WRONG';
    }
    if (/\b(dobrze|brawo|świetnie|poprawnie|poprawna|doskonale|znakomicie|super)\b/i.test(bodyText)) {
      return 'CORRECT';
    }

    if (normTyped && normCanonical && normTyped === normCanonical && normCanonical !== 'synonim' && normCanonical !== 'literowka' && normCanonical !== 'literówka' && !/zla wielkosc liter/i.test(normCanonical)) {
      return 'CORRECT';
    }

    return 'WRONG';
  }

  async function getAlternativeAnswer(prompt, sentence, excludedAnswers = [], typoWords = [], caseFixWords = []) {
    const normExcluded = excludedAnswers.map(x => db.normalizeAnswer(x)).filter(Boolean);

    let caseVariations = [];
    const getCaseVarsFn = (typeof generateCaseVariations === 'function')
      ? generateCaseVariations
      : (typeof window !== 'undefined' && typeof window.generateCaseVariations === 'function' ? window.generateCaseVariations : null);

    if (getCaseVarsFn && Array.isArray(caseFixWords) && caseFixWords.length > 0) {
      for (const cw of caseFixWords) {
        const vars = getCaseVarsFn(cw, prompt, sentence, caseFixWords);
        for (const v of vars) {
          if (!caseVariations.includes(v) && !caseFixWords.includes(v)) {
            caseVariations.push(v);
          }
        }
      }
    }

    const dbResult = await db.lookup(prompt, null, normExcluded, sentence);
    if (dbResult && dbResult.answer) {
      const normAns = db.normalizeAnswer(dbResult.answer);
      if (normAns && !normExcluded.includes(normAns) && (!caseFixWords.length || !caseFixWords.includes(dbResult.answer))) {
        return {
          answer: dbResult.answer,
          source: dbResult.source === 'db' ? 'DB (alt)' : 'Dict (alt)',
          badgeType: dbResult.source === 'db' ? 'success' : 'dict',
        };
      }
    }

    let dict = null;
    try {
      dict = await db.loadFallbackDictionary();
      if (typeof PolishStemmer !== 'undefined' && dict) {
        const stemmer = new PolishStemmer(dict);
        const candidates = db.getCandidates(prompt);
        for (const cand of candidates) {
          const stemRes = stemmer.stemAndLookup(cand);
          if (stemRes && stemRes.answer) {
            const alts = (typeof cleanTranslationAlternatives === 'function')
              ? cleanTranslationAlternatives(stemRes.answer, sentence, prompt)
              : [stemRes.answer];
            for (const alt of alts) {
              const normAlt = db.normalizeAnswer(alt);
              if (normAlt && !normExcluded.includes(normAlt) && (!caseFixWords.length || !caseFixWords.includes(alt))) {
                return {
                  answer: alt,
                  source: 'Stemmer (alt)',
                  badgeType: 'dict',
                };
              }
            }
          }
        }
      }
    } catch (e) {
    }

    if (caseVariations.length > 0) {
      if (dict && typeof dict === 'object') {
        for (const v of caseVariations) {
          for (const rawPl in dict) {
            const trans = dict[rawPl];
            if (typeof trans === 'string') {
              const parts = trans.split(/[;/,\n]+/).map(p => p.trim());
              if (parts.includes(v)) {
                return {
                  answer: v,
                  source: 'Case Fix (dict)',
                  badgeType: 'dict',
                };
              }
            }
          }
        }
      }

      return {
        answer: caseVariations[0],
        source: 'Case Fix (var)',
        badgeType: 'warning',
      };
    }

    let spellingVariations = [];
    const getVarsFn = (typeof generateSpellingVariations === 'function')
      ? generateSpellingVariations
      : (typeof window !== 'undefined' && typeof window.generateSpellingVariations === 'function' ? window.generateSpellingVariations : null);

    if (getVarsFn && Array.isArray(typoWords) && typoWords.length > 0) {
      for (const tw of typoWords) {
        const vars = getVarsFn(tw, normExcluded);
        for (const v of vars) {
          if (!spellingVariations.includes(v) && !normExcluded.includes(v)) {
            spellingVariations.push(v);
          }
        }
      }

      if (dict && typeof dict === 'object') {
        for (const v of spellingVariations) {
          for (const rawPl in dict) {
            const trans = dict[rawPl];
            if (typeof trans === 'string') {
              const parts = trans.split(/[;/,\n]+/).map(p => db.normalizeAnswer(p));
              if (parts.includes(v)) {
                return {
                  answer: v,
                  source: 'Typo Fix (dict)',
                  badgeType: 'dict',
                };
              }
            }
          }
        }
      }
    }

    const settings = await db.getSettings();
    if ((config.ALLOW_ONLINE_TRANSLATION ?? true) && settings.allowOnlineTranslation !== false) {
      try {
        const resp = await chrome.runtime.sendMessage({
          action: 'TRANSLATE_WORD',
          text: prompt,
          sentence: sentence,
          exclude: normExcluded,
        });
        if (resp && resp.success && resp.translation) {
          const alts = (typeof cleanTranslationAlternatives === 'function')
            ? cleanTranslationAlternatives(resp.translation, sentence, prompt)
            : [resp.translation];
          for (const alt of alts) {
            const normAlt = db.normalizeAnswer(alt);
            if (normAlt && !normExcluded.includes(normAlt) && (!caseFixWords.length || !caseFixWords.includes(alt))) {
              return {
                answer: alt,
                source: 'Translator (alt)',
                badgeType: 'warning',
              };
            }
          }
        }
      } catch (e) {
      }
    }

    if (spellingVariations.length > 0) {
      return {
        answer: spellingVariations[0],
        source: 'Typo Fix (var)',
        badgeType: 'warning',
      };
    }

    return null;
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
    if (isScanning || typer.isTyping) {
      return;
    }

    const settings = await db.getSettings();
    if (!settings.enabled) {
      updateBadge('Off', 'disabled');
      return;
    }

    isScanning = true;
    try {
      const feedback = detectFeedbackState();
      if (feedback) {
        const exercisePrompt = (currentExercise && currentExercise.prompt) || getCleanText(queryFirst(config.SELECTORS.PROMPT_WORD));
        if (!isFeedbackHandled && exercisePrompt) {
          isFeedbackHandled = true;
          const outcome = evaluateFeedbackOutcome(feedback.canonicalWord);
          const normPrompt = db.normalizePrompt(exercisePrompt);
          const sentence = currentExercise ? currentExercise.sentence : '';

          if (outcome === 'WRONG_CASE') {
            if (lastTypedAnswer) {
              if (!attemptedCaseFixesByPrompt[normPrompt]) attemptedCaseFixesByPrompt[normPrompt] = new Set();
              attemptedCaseFixesByPrompt[normPrompt].add(lastTypedAnswer);
              await db.removeRejectedSynonym(exercisePrompt, lastTypedAnswer, sentence);
              updateBadge(`Zła wielkość liter: "${lastTypedAnswer}" - Not saved. Retrying with adjusted case.`, 'warning');
            } else {
              updateBadge('Zła wielkość liter detected - retrying with adjusted case.', 'warning');
            }
            lastProcessedKey = null;
          } else if (outcome === 'LITEROWKA') {
            if (lastTypedAnswer) {
              if (!attemptedSynonymsByPrompt[normPrompt]) attemptedSynonymsByPrompt[normPrompt] = new Set();
              attemptedSynonymsByPrompt[normPrompt].add(db.normalizeAnswer(lastTypedAnswer));
              if (!attemptedTyposByPrompt[normPrompt]) attemptedTyposByPrompt[normPrompt] = new Set();
              attemptedTyposByPrompt[normPrompt].add(db.normalizeAnswer(lastTypedAnswer));
              await db.removeRejectedSynonym(exercisePrompt, lastTypedAnswer, sentence);
              updateBadge(`Literówka: "${lastTypedAnswer}" - Not saved. Will retry with variation.`, 'warning');
            } else {
              updateBadge('Literówka detected - will retry with variation.', 'warning');
            }
            lastProcessedKey = null;
          } else if (outcome === 'SYNONYM') {
            if (lastTypedAnswer) {
              if (!attemptedSynonymsByPrompt[normPrompt]) attemptedSynonymsByPrompt[normPrompt] = new Set();
              attemptedSynonymsByPrompt[normPrompt].add(db.normalizeAnswer(lastTypedAnswer));
              await db.removeRejectedSynonym(exercisePrompt, lastTypedAnswer, sentence);
              updateBadge(`Synonym: "${lastTypedAnswer}" - Not saved. Will retry with alternative.`, 'warning');
            } else {
              updateBadge('Synonym detected - will retry with alternative.', 'warning');
            }
            lastProcessedKey = null;
          } else if (outcome === 'CORRECT') {
            await db.recordCorrect(exercisePrompt, feedback.canonicalWord, sentence);
            if (attemptedSynonymsByPrompt[normPrompt]) delete attemptedSynonymsByPrompt[normPrompt];
            if (attemptedTyposByPrompt[normPrompt]) delete attemptedTyposByPrompt[normPrompt];
            if (attemptedCaseFixesByPrompt[normPrompt]) delete attemptedCaseFixesByPrompt[normPrompt];
            updateBadge(`Correct: ${feedback.canonicalWord}`, 'success');
            lastProcessedKey = null;
          } else {
            await db.recordWrong(exercisePrompt, feedback.canonicalWord, lastTypedAnswer, sentence);
            if (attemptedSynonymsByPrompt[normPrompt]) delete attemptedSynonymsByPrompt[normPrompt];
            if (attemptedTyposByPrompt[normPrompt]) delete attemptedTyposByPrompt[normPrompt];
            if (attemptedCaseFixesByPrompt[normPrompt]) delete attemptedCaseFixesByPrompt[normPrompt];
            updateBadge(`Learned: ${feedback.canonicalWord}`, 'warning');
            lastProcessedKey = null;
          }
        }
        return;
      }

      if (isFeedbackHandled) {
        isFeedbackHandled = false;
        currentExercise = null;
        lastTypedAnswer = null;
      }

      const exercise = detectExercise();
      if (!exercise || !exercise.prompt || !exercise.inputEl) {
        return;
      }

      const normPrompt = db.normalizePrompt(exercise.prompt);
      if (!attemptedSynonymsByPrompt[normPrompt]) {
        attemptedSynonymsByPrompt[normPrompt] = new Set();
      }
      if (!attemptedTyposByPrompt[normPrompt]) {
        attemptedTyposByPrompt[normPrompt] = new Set();
      }
      if (!attemptedCaseFixesByPrompt[normPrompt]) {
        attemptedCaseFixesByPrompt[normPrompt] = new Set();
      }

      const excludedList = Array.from(attemptedSynonymsByPrompt[normPrompt]);
      const typoList = Array.from(attemptedTyposByPrompt[normPrompt]);
      const caseFixList = Array.from(attemptedCaseFixesByPrompt[normPrompt]);
      const exerciseKey = `${exercise.prompt}::${exercise.sentence}::${excludedList.sort().join(',')}::${caseFixList.sort().join(',')}`;

      if (exerciseKey === lastProcessedKey) {
        return;
      }

      if (exercise.inputEl.value && exercise.inputEl.value.trim().length > 0) {
        const normInput = db.normalizeAnswer(exercise.inputEl.value);
        const rawInput = exercise.inputEl.value.trim();
        const isKnownExcluded = (normInput && excludedList.includes(normInput)) || caseFixList.includes(rawInput);
        if (!isKnownExcluded) {
          updateBadge('Manual typing active', 'info');
          return;
        }
      }

      lastProcessedKey = exerciseKey;
      currentExercise = exercise;

      let answerToType = null;
      let sourceLabel = null;
      let badgeType = 'dict';

      const hasExclusions = excludedList.length > 0 || typoList.length > 0 || caseFixList.length > 0;
      if (hasExclusions) {
        const isCaseRetry = caseFixList.length > 0;
        const isTypoRetry = typoList.length > 0;
        updateBadge(isCaseRetry
          ? `Adjusting letter casing for "${exercise.prompt}"...`
          : (isTypoRetry
            ? `Retrying with variation for "${exercise.prompt}"...`
            : `Finding synonym alternative for "${exercise.prompt}"...`), 'warning');
        const alt = await getAlternativeAnswer(exercise.prompt, exercise.sentence, excludedList, typoList, caseFixList);
        if (alt && alt.answer) {
          answerToType = alt.answer;
          sourceLabel = alt.source;
          badgeType = alt.badgeType;
        }
      } else {
        let lookupResult = await db.lookup(exercise.prompt, null, [], exercise.sentence);
        if (lookupResult && lookupResult.answer) {
          answerToType = lookupResult.answer;
          sourceLabel = lookupResult.source === 'db' ? 'DB' : 'Dict';
          badgeType = lookupResult.source === 'db' ? 'success' : 'dict';
        }

        if (!answerToType && (config.AUTO_TRANSLATE_UNKNOWN ?? true) && settings.autoTranslate !== false) {
          updateBadge(`Translating: "${exercise.prompt}"...`, 'info');
          const alt = await getAlternativeAnswer(exercise.prompt, exercise.sentence, []);
          if (alt && alt.answer) {
            answerToType = alt.answer;
            sourceLabel = alt.source;
            badgeType = alt.badgeType;
          }
        }
      }

      if (!answerToType) {
        updateBadge(`Unknown / No alternative for "${exercise.prompt}"`, 'unknown');
        lastProcessedKey = null;
        return;
      }

      if (config.DRY_RUN || settings.dryRun) {
        updateBadge(`[Dry Run] "${answerToType}" (${sourceLabel})`, 'dry');
        lastTypedAnswer = answerToType;
        return;
      }

      updateBadge(`Typing: "${answerToType}" (${sourceLabel})...`, badgeType);
      lastTypedAnswer = answerToType;

      const success = await typer.typeText(exercise.inputEl, answerToType);
      if (success) {
        updateBadge(`Ready: "${answerToType}" (${sourceLabel})`, badgeType);
      }
    } finally {
      isScanning = false;
    }
  }

  function onMutation() {
    if (typer.isTyping) {
      return;
    }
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

    db.seedDictionary().catch(() => {});
    scanPage().catch(err => console.error('[AutoLing] Initial scan error:', err));
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    (async () => {
      if (message.action === 'SOLVE_CURRENT') {
        const exercise = detectExercise();
        if (exercise && exercise.prompt && exercise.inputEl) {
          const normPrompt = db.normalizePrompt(exercise.prompt);
          const isCaseActive = detectCaseErrorState();
          const isSynonymActive = detectSynonymState();
          const isTypoActive = detectTypoState();
          if ((isCaseActive || isSynonymActive || isTypoActive) && lastTypedAnswer) {
            if (isCaseActive) {
              if (!attemptedCaseFixesByPrompt[normPrompt]) attemptedCaseFixesByPrompt[normPrompt] = new Set();
              attemptedCaseFixesByPrompt[normPrompt].add(lastTypedAnswer);
            } else {
              if (!attemptedSynonymsByPrompt[normPrompt]) attemptedSynonymsByPrompt[normPrompt] = new Set();
              attemptedSynonymsByPrompt[normPrompt].add(db.normalizeAnswer(lastTypedAnswer));
              if (isTypoActive) {
                if (!attemptedTyposByPrompt[normPrompt]) attemptedTyposByPrompt[normPrompt] = new Set();
                attemptedTyposByPrompt[normPrompt].add(db.normalizeAnswer(lastTypedAnswer));
              }
            }
          }
          const excludedList = Array.from(attemptedSynonymsByPrompt[normPrompt] || []);
          const typoList = Array.from(attemptedTyposByPrompt[normPrompt] || []);
          const caseFixList = Array.from(attemptedCaseFixesByPrompt[normPrompt] || []);

          let alt = await getAlternativeAnswer(exercise.prompt, exercise.sentence, excludedList, typoList, caseFixList);
          if (!alt && excludedList.length === 0) {
            const lookup = await db.lookup(exercise.prompt, null, [], exercise.sentence);
            if (lookup && lookup.answer) {
              alt = { answer: lookup.answer, source: lookup.source };
            }
          }

          if (alt && alt.answer) {
            currentExercise = exercise;
            lastTypedAnswer = alt.answer;
            await typer.typeText(exercise.inputEl, alt.answer);
            sendResponse({ success: true, answer: alt.answer, source: alt.source });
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

  document.addEventListener('input', (e) => {
    try {
      if (e.target && e.target.matches && e.target.matches(config.SELECTORS.INPUT_FIELD.join(','))) {
        if (e.target.value) {
          lastTypedAnswer = e.target.value.trim();
        }
      }
    } catch (err) {}
  }, true);

  document.addEventListener('click', (e) => {
    const target = e.target;
    if (!target) return;
    const isNext = target.closest && target.closest(
      '#nextword, #next_word, #next_word_button, button#nextword, .next_word, .btn-next'
    );
    if (isNext) {
      isFeedbackHandled = false;
      lastProcessedKey = null;
      currentExercise = null;
      lastTypedAnswer = null;
      if (debounceTimer) clearTimeout(debounceTimer);
      setTimeout(() => {
        scanPage().catch(err => console.error('[AutoLing] Scan error after next:', err));
      }, 60);
    }
  }, true);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.keyCode === 13) {
      const nextBtn = queryFirst(config.SELECTORS.NEXT_BUTTON);
      if (nextBtn) {
        isFeedbackHandled = false;
        lastProcessedKey = null;
        currentExercise = null;
        lastTypedAnswer = null;
        if (debounceTimer) clearTimeout(debounceTimer);
        setTimeout(() => {
          scanPage().catch(err => console.error('[AutoLing] Scan error after next keydown:', err));
        }, 120);
      }
    }
  }, true);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initObserver);
  } else {
    initObserver();
  }
})();
