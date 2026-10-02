
class PolishStemmer {
  constructor(dictionary = {}) {
    this.dictionary = dictionary;
  }

  setDictionary(dict) {
    this.dictionary = dict || {};
  }

  stemAndLookup(rawWord) {
    if (!rawWord || typeof rawWord !== 'string') return null;
    const word = rawWord.trim().toLowerCase();

    if (this.dictionary[word]) {
      return { answer: this.dictionary[word], method: 'stem-exact' };
    }

    const suffixReplacements = [
      { suffix: 'iach', replace: '' },
      { suffix: 'ach', replace: '' },
      { suffix: 'ami', replace: '' },
      { suffix: 'iami', replace: '' },
      { suffix: 'om', replace: '' },
      { suffix: 'iom', replace: '' },
      { suffix: 'ów', replace: '' },
      { suffix: 'iów', replace: '' },

      { suffix: 'ego', replace: 'y' },
      { suffix: 'ego', replace: 'i' },
      { suffix: 'ego', replace: '' },
      { suffix: 'emu', replace: 'y' },
      { suffix: 'emu', replace: 'i' },
      { suffix: 'ych', replace: 'y' },
      { suffix: 'ich', replace: 'i' },
      { suffix: 'ymi', replace: 'y' },
      { suffix: 'imi', replace: 'i' },
      { suffix: 'ym', replace: 'y' },
      { suffix: 'im', replace: 'i' },
      { suffix: 'ej', replace: 'a' },
      { suffix: 'ą', replace: 'a' },
      { suffix: 'ę', replace: 'a' },
      { suffix: 'em', replace: '' },
      { suffix: 'iem', replace: '' },
      { suffix: 'ie', replace: 'a' },
      { suffix: 'ie', replace: '' },
      { suffix: 'owi', replace: '' },

      // Adjective gender endings (czerwona -> czerwony, czerwone -> czerwony)
      { suffix: 'a', replace: 'y' },
      { suffix: 'a', replace: 'i' },
      { suffix: 'e', replace: 'y' },
      { suffix: 'e', replace: 'i' },
      { suffix: 'e', replace: 'o' },
      { suffix: 'e', replace: '' },
      { suffix: 'y', replace: '' },
      { suffix: 'i', replace: '' },
      { suffix: 'u', replace: '' },
      { suffix: 'y', replace: 'a' },

      { suffix: 'łem', replace: 'ć' },
      { suffix: 'łam', replace: 'ć' },
      { suffix: 'łeś', replace: 'ć' },
      { suffix: 'łaś', replace: 'ć' },
      { suffix: 'ła', replace: 'ć' },
      { suffix: 'li', replace: 'ć' },
      { suffix: 'ły', replace: 'ć' },
      { suffix: 'ł', replace: 'ć' },

      { suffix: 'ają', replace: 'ać' },
      { suffix: 'amy', replace: 'ać' },
      { suffix: 'asz', replace: 'ać' },
      { suffix: 'am', replace: 'ać' },
      { suffix: 'ują', replace: 'ować' },
      { suffix: 'ujesz', replace: 'ować' },
      { suffix: 'uje', replace: 'ować' },
      { suffix: 'uję', replace: 'ować' },
      { suffix: 'ą', replace: 'ć' },
    ];

    for (const rule of suffixReplacements) {
      if (word.endsWith(rule.suffix) && word.length > rule.suffix.length + 2) {
        const baseCandidate = word.slice(0, -rule.suffix.length) + rule.replace;
        if (this.dictionary[baseCandidate]) {
          return {
            answer: this.dictionary[baseCandidate],
            stem: baseCandidate,
            method: 'stem-rule',
          };
        }
      }
    }

    return null;
  }
}

function extractCandidates(prompt) {
  if (!prompt || typeof prompt !== 'string') return [];
  const normalized = prompt.trim().toLowerCase();
  const withoutParens = normalized.replace(/\([^)]*\)/g, '').trim();

  const candidates = [normalized];
  if (withoutParens && withoutParens !== normalized) {
    candidates.push(withoutParens);
  }

  const parts = withoutParens
    .split(/[;/]/)
    .map(p => p.trim())
    .filter(p => p.length > 0);

  for (const part of parts) {
    if (!candidates.includes(part)) {
      candidates.push(part);
    }
  }

  return candidates;
}

function cleanTranslation(translation, sentence = '') {
  if (!translation || typeof translation !== 'string') return '';
  let word = translation.trim();

  if (word.includes(';')) {
    word = word.split(';')[0].trim();
  } else if (word.includes('/')) {
    word = word.split('/')[0].trim();
  } else if (word.includes(',')) {
    word = word.split(',')[0].trim();
  }

  word = word.replace(/\([^)]*\)/g, '').trim();

  word = word.replace(/^[.,;:!?"'„”]+|[.,;:!?"'„”]+$/g, '').trim().toLowerCase();

  if (sentence) {
    const sLower = sentence.toLowerCase();

    const hasToBeforeBlank = /\bto\s+([._-]+|[a-z0-9_]*luka\b|\[[^\]]*\]|\.\.\.)/i.test(sLower) ||
      sLower.includes('to ___') ||
      sLower.includes('to ......');

    if (hasToBeforeBlank && word.startsWith('to ')) {
      word = word.slice(3).trim();
    }

    const hasModalBeforeBlank = /\b(can|could|should|would|must|may|might|will|shall)\s+([._-]+|[a-z0-9_]*luka\b|\[[^\]]*\]|\.\.\.)/i.test(sLower);
    if (hasModalBeforeBlank && word.startsWith('to ')) {
      word = word.slice(3).trim();
    }

    const hasArticleBeforeBlank = /\b(a|an|the)\s+([._-]+|[a-z0-9_]*luka\b|\[[^\]]*\]|\.\.\.)/i.test(sLower);

    if (hasArticleBeforeBlank) {
      if (word.startsWith('a ')) word = word.slice(2).trim();
      else if (word.startsWith('an ')) word = word.slice(3).trim();
      else if (word.startsWith('the ')) word = word.slice(4).trim();
    }
  }

  return word;
}

async function fetchOnlineTranslation(text, sentence = '') {
  if (!text || typeof text !== 'string') return null;
  const clean = text.trim();
  if (!clean) return null;

  const candidates = extractCandidates(clean);

  for (const candidate of candidates) {
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=pl&tl=en&dt=t&q=${encodeURIComponent(candidate)}`;
      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        if (data && data[0]) {
          const raw = Array.isArray(data[0])
            ? data[0].map(item => (item && item[0]) ? item[0] : '').join('')
            : (data[0][0] && data[0][0][0] ? data[0][0][0] : '');
          if (raw) {
            const cleaned = cleanTranslation(raw, sentence);
            if (cleaned && cleaned.toLowerCase() !== candidate.toLowerCase()) {
              return cleaned;
            }
          }
        }
      }
    } catch (e) {
    }

    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(candidate)}&langpair=pl|en`;
      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        if (data && data.responseData && data.responseData.translatedText) {
          const raw = data.responseData.translatedText;
          const cleaned = cleanTranslation(raw, sentence);
          if (cleaned && cleaned.toLowerCase() !== candidate.toLowerCase()) {
            return cleaned;
          }
        }
      }
    } catch (e) {
    }
  }

  return null;
}

const rootScope = (typeof globalThis !== 'undefined')
  ? globalThis
  : (typeof self !== 'undefined' ? self : (typeof window !== 'undefined' ? window : {}));

rootScope.PolishStemmer = PolishStemmer;
rootScope.extractCandidates = extractCandidates;
rootScope.cleanTranslation = cleanTranslation;
rootScope.fetchOnlineTranslation = fetchOnlineTranslation;

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    PolishStemmer,
    extractCandidates,
    cleanTranslation,
    fetchOnlineTranslation,
  };
}
