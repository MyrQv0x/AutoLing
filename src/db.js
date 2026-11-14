class AutoLingDB {
  constructor(config = (typeof AutoLingConfig !== 'undefined' ? AutoLingConfig : null)) {
    this.config = config || {
      STORAGE_KEYS: {
        WORDS: 'autoling_words_db',
        SETTINGS: 'autoling_settings',
      },
    };
    this.cachedDictionary = null;
    this.storage = (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local)
      ? chrome.storage.local
      : this._createMockStorage();
  }

  _createMockStorage() {
    const memory = new Map();
    return {
      get: async (keys) => {
        const result = {};
        if (typeof keys === 'string') keys = [keys];
        for (const key of keys) {
          if (memory.has(key)) {
            result[key] = JSON.parse(JSON.stringify(memory.get(key)));
          }
        }
        return result;
      },
      set: async (items) => {
        for (const [key, val] of Object.entries(items)) {
          memory.set(key, JSON.parse(JSON.stringify(val)));
        }
      },
      remove: async (keys) => {
        if (typeof keys === 'string') keys = [keys];
        for (const key of keys) memory.delete(key);
      },
      clear: async () => memory.clear(),
    };
  }

  normalizePrompt(prompt) {
    if (!prompt || typeof prompt !== 'string') return '';
    return prompt
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .replace(/^[.,;:!?"'„”]+|[.,;:!?"'„”]+$/g, '');
  }

  normalizeAnswer(answer) {
    if (!answer || typeof answer !== 'string') return '';
    return answer
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
  }

  sentenceKey(sentence) {
    return String(sentence || '')
      .toLowerCase()
      .replace(/[a-z0-9_]*luka\b|_+|\.{2,}|…/g, '_')
      .replace(/\s+/g, ' ')
      .trim();
  }

  _remember(entry, sentence, answer) {
    const key = this.sentenceKey(sentence);
    if (key) entry.contexts = { ...entry.contexts, [key]: answer.trim() };
  }

  async loadFallbackDictionary(dictData = null) {
    if (dictData) {
      this.cachedDictionary = dictData;
      return this.cachedDictionary;
    }
    if (this.cachedDictionary) {
      return this.cachedDictionary;
    }
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
        const url = chrome.runtime.getURL('data/pl_en.json');
        const response = await fetch(url);
        this.cachedDictionary = await response.json();
      }
    } catch (e) {
      this.cachedDictionary = {};
    }
    return this.cachedDictionary || {};
  }

  async getAllWords() {
    const key = this.config.STORAGE_KEYS.WORDS;
    const res = await this.storage.get([key]);
    return (res && res[key]) || {};
  }

  async _saveAllWords(words) {
    const key = this.config.STORAGE_KEYS.WORDS;
    await this.storage.set({ [key]: words });
  }

  async seedDictionary(dictData = null, force = false) {
    const existing = await this.getAllWords();
    const hasExisting = existing && Object.keys(existing).length > 0;
    if (hasExisting && !force) {
      return Object.keys(existing).length;
    }
    const dict = dictData || await this.loadFallbackDictionary();
    if (!dict || typeof dict !== 'object') return 0;

    let seededCount = 0;
    for (const [rawPl, rawEn] of Object.entries(dict)) {
      const pl = this.normalizePrompt(rawPl);
      if (!pl) continue;
      let en = '';
      if (typeof rawEn === 'string') en = this.normalizeAnswer(rawEn);
      else if (rawEn && typeof rawEn === 'object') en = this.normalizeAnswer(rawEn.preferred || rawEn.english || '');
      if (!en) continue;

      if (!existing[pl] || force) {
        existing[pl] = {
          english: en,
          englishList: [en],
          preferred: en,
          correctCount: (existing[pl] && existing[pl].correctCount) || 0,
          wrongCount: (existing[pl] && existing[pl].wrongCount) || 0,
          lastSeen: (existing[pl] && existing[pl].lastSeen) || 0,
        };
        seededCount++;
      }
    }

    if (seededCount > 0 || force) {
      await this._saveAllWords(existing);
    }
    return Object.keys(existing).length;
  }

  getCandidates(rawPrompt) {
    if (typeof extractCandidates === 'function') {
      return extractCandidates(rawPrompt);
    }
    const normalized = this.normalizePrompt(rawPrompt);
    if (!normalized) return [];

    const withoutParens = normalized.replace(/\([^)]*\)/g, '').trim();
    const set = new Set([normalized]);
    if (withoutParens && withoutParens !== normalized) {
      set.add(withoutParens);
    }

    const parts = withoutParens
      .split(/[;/]/)
      .map(p => p.trim())
      .filter(p => p.length > 0);

    for (const part of parts) {
      set.add(part);
    }

    return Array.from(set);
  }

  async lookup(rawPrompt, explicitDictionary = null, excludeAnswers = [], sentence = '') {
    const polish = this.normalizePrompt(rawPrompt);
    if (!polish) return null;

    const normExclude = new Set(
      (Array.isArray(excludeAnswers) ? excludeAnswers : [excludeAnswers])
        .map(x => this.normalizeAnswer(x))
        .filter(Boolean)
    );

    const candidates = this.getCandidates(rawPrompt);
    const words = await this.getAllWords();

    for (const cand of candidates) {
      if (words[cand]) {
        const entry = words[cand];
        const options = [];
        const remembered = entry.contexts?.[this.sentenceKey(sentence)];
        if (remembered) options.push(remembered);
        if (entry.preferred) options.push(entry.preferred);
        if (entry.english && !options.includes(entry.english)) options.push(entry.english);
        if (Array.isArray(entry.englishList)) {
          for (const item of entry.englishList) {
            if (item && !options.includes(item)) options.push(item);
          }
        }

        for (const ans of options) {
          const normAns = this.normalizeAnswer(ans);
          if (normAns && !normExclude.has(normAns)) {
            return {
              answer: ans.trim(),
              source: 'db',
              confidence: 1.0,
              stats: {
                correctCount: entry.correctCount || 0,
                wrongCount: entry.wrongCount || 0,
                lastSeen: entry.lastSeen || 0,
              },
              entry,
              matchedCandidate: cand,
            };
          }
        }
      }
    }

    const dict = explicitDictionary || await this.loadFallbackDictionary();
    if (dict && typeof dict === 'object') {
      for (const cand of candidates) {
        const match = dict[cand];
        if (match) {
          let options = [];
          if (typeof match === 'string') {
            options = (typeof cleanTranslationAlternatives === 'function')
              ? cleanTranslationAlternatives(match)
              : match.split(/[;/,\n]+/).map(p => p.trim()).filter(Boolean);
          } else if (Array.isArray(match)) {
            options = match;
          } else if (match.english) {
            options = [match.english];
          }

          for (const opt of options) {
            const normOpt = this.normalizeAnswer(opt);
            if (normOpt && !normExclude.has(normOpt)) {
              return {
                answer: opt.trim(),
                source: 'dict',
                confidence: 0.9,
                stats: {
                  correctCount: 0,
                  wrongCount: 0,
                  lastSeen: 0,
                },
                entry: null,
                matchedCandidate: cand,
              };
            }
          }
        }
      }
    }

    return null;
  }

  async recordCorrect(rawPrompt, typedAnswer, sentence = '') {
    const polish = this.normalizePrompt(rawPrompt);
    const english = this.normalizeAnswer(typedAnswer);
    if (!polish || !english) return;

    const candidates = this.getCandidates(rawPrompt);
    const words = await this.getAllWords();

    for (const cand of candidates) {
      const existing = words[cand] || {
        english,
        englishList: [english],
        preferred: english,
        correctCount: 0,
        wrongCount: 0,
        lastSeen: Date.now(),
      };

      existing.correctCount = (existing.correctCount || 0) + 1;
      existing.lastSeen = Date.now();
      existing.preferred = english;
      existing.english = english;
      this._remember(existing, sentence, typedAnswer);

      if (!existing.englishList) existing.englishList = [];
      if (!existing.englishList.includes(english)) {
        existing.englishList.push(english);
      }

      words[cand] = existing;
    }

    await this._saveAllWords(words);
  }

  async recordWrong(rawPrompt, canonicalAnswer, typedAnswer = null, sentence = '') {
    const polish = this.normalizePrompt(rawPrompt);
    const canonical = this.normalizeAnswer(canonicalAnswer);
    if (!polish || !canonical) return;

    const candidates = this.getCandidates(rawPrompt);
    const words = await this.getAllWords();

    for (const cand of candidates) {
      const existing = words[cand] || {
        english: canonical,
        englishList: [canonical],
        preferred: canonical,
        correctCount: 0,
        wrongCount: 0,
        lastSeen: Date.now(),
      };

      existing.wrongCount = (existing.wrongCount || 0) + 1;
      existing.lastSeen = Date.now();
      existing.english = canonical;
      existing.preferred = canonical;
      this._remember(existing, sentence, canonicalAnswer);

      if (!existing.englishList) existing.englishList = [];
      if (!existing.englishList.includes(canonical)) {
        existing.englishList.unshift(canonical);
      }

      words[cand] = existing;
    }

    await this._saveAllWords(words);
    return words[polish] || words[candidates[0]];
  }

  async removeRejectedSynonym(rawPrompt, rejectedWord, sentence = '') {
    const polish = this.normalizePrompt(rawPrompt);
    const rejected = this.normalizeAnswer(rejectedWord);
    if (!polish || !rejected) return;

    const candidates = this.getCandidates(rawPrompt);
    const words = await this.getAllWords();
    let modified = false;

    for (const cand of candidates) {
      if (words[cand]) {
        const entry = words[cand];
        const key = this.sentenceKey(sentence);
        if (this.normalizeAnswer(entry.contexts?.[key]) === rejected) {
          delete entry.contexts[key];
          modified = true;
        }
        if (Array.isArray(entry.englishList)) {
          entry.englishList = entry.englishList.filter(w => this.normalizeAnswer(w) !== rejected);
        }
        if (this.normalizeAnswer(entry.preferred) === rejected) {
          entry.preferred = (entry.englishList && entry.englishList.length > 0) ? entry.englishList[0] : null;
          modified = true;
        }
        if (this.normalizeAnswer(entry.english) === rejected) {
          entry.english = (entry.englishList && entry.englishList.length > 0) ? entry.englishList[0] : null;
          modified = true;
        }
        if (!entry.preferred && !entry.english && (!entry.englishList || entry.englishList.length === 0) && !Object.keys(entry.contexts || {}).length) {
          delete words[cand];
          modified = true;
        }
      }
    }

    if (modified) {
      await this._saveAllWords(words);
    }
  }

  async getStats() {
    const words = await this.getAllWords();
    const keys = Object.keys(words);
    let totalCorrect = 0;
    let totalWrong = 0;

    for (const key of keys) {
      const w = words[key];
      totalCorrect += (w.correctCount || 0);
      totalWrong += (w.wrongCount || 0);
    }

    return {
      totalWords: keys.length,
      totalCorrect,
      totalWrong,
    };
  }

  async clearDb() {
    const key = this.config.STORAGE_KEYS.WORDS;
    await this.storage.remove([key]);
  }

  async getSettings() {
    const key = this.config.STORAGE_KEYS.SETTINGS;
    const res = await this.storage.get([key]);
    if (res && res[key]) {
      return res[key];
    }
    return {
      enabled: this.config.AUTO_ASSIST ?? true,
      dryRun: this.config.DRY_RUN ?? false,
    };
  }

  async saveSettings(settings) {
    const key = this.config.STORAGE_KEYS.SETTINGS;
    const current = await this.getSettings();
    const updated = { ...current, ...settings };
    await this.storage.set({ [key]: updated });
    return updated;
  }

  async exportJson() {
    const words = await this.getAllWords();
    return JSON.stringify(words, null, 2);
  }

  async importJson(data) {
    const parsed = typeof data === 'string' ? JSON.parse(data) : data;
    if (!parsed || typeof parsed !== 'object') throw new Error('Invalid JSON data');

    const words = await this.getAllWords();
    let importedCount = 0;

    for (const [polishRaw, item] of Object.entries(parsed)) {
      const polish = this.normalizePrompt(polishRaw);
      if (!polish) continue;

      let english = '';
      if (typeof item === 'string') {
        english = this.normalizeAnswer(item);
      } else if (item && typeof item === 'object') {
        english = this.normalizeAnswer(item.preferred || item.english || '');
      }

      if (!english) continue;

      const existing = words[polish] || {
        english,
        englishList: [english],
        preferred: english,
        correctCount: 0,
        wrongCount: 0,
        lastSeen: Date.now(),
      };

      existing.english = english;
      existing.preferred = english;
      if (item && typeof item === 'object') {
        if (typeof item.correctCount === 'number') existing.correctCount = item.correctCount;
        if (typeof item.wrongCount === 'number') existing.wrongCount = item.wrongCount;
        if (Array.isArray(item.englishList)) existing.englishList = item.englishList;
        if (item.contexts) existing.contexts = { ...existing.contexts, ...item.contexts };
      }

      words[polish] = existing;
      importedCount++;
    }

    await this._saveAllWords(words);
    return importedCount;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = AutoLingDB;
  module.exports.AutoLingDB = AutoLingDB;
}
if (typeof window !== 'undefined') {
  window.AutoLingDB = AutoLingDB;
}
