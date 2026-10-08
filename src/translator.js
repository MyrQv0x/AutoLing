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

const KNOWN_ACRONYMS = new Set([
  'PIN', 'VIP', 'USA', 'UK', 'ID', 'TV', 'CD', 'DVD', 'EU', 'PC', 'AI', 'ATM',
  'SIM', 'CEO', 'IQ', 'DIY', 'ASAP', 'FAQ', 'SOS', 'DJ', 'PR', 'HR', 'SMS', 'GPS',
  'WIFI', 'WI-FI', 'HTML', 'USB', 'PDF', 'RAM', 'ROM', 'FBI', 'CIA', 'NASA', 'NATO',
  'UN', 'BBC', 'CNN', 'NBA', 'NFL'
]);

const KNOWN_CAPITALIZED = new Map([
  ['monday', 'Monday'], ['tuesday', 'Tuesday'], ['wednesday', 'Wednesday'],
  ['thursday', 'Thursday'], ['friday', 'Friday'], ['saturday', 'Saturday'], ['sunday', 'Sunday'],
  ['january', 'January'], ['february', 'February'], ['march', 'March'], ['april', 'April'],
  ['may', 'May'], ['june', 'June'], ['july', 'July'], ['august', 'August'],
  ['september', 'September'], ['october', 'October'], ['november', 'November'], ['december', 'December'],
  ['english', 'English'], ['polish', 'Polish'], ['german', 'German'], ['french', 'French'],
  ['spanish', 'Spanish'], ['italian', 'Italian'], ['chinese', 'Chinese'], ['japanese', 'Japanese'],
  ['russian', 'Russian'], ['american', 'American'], ['british', 'British'],
]);

function cleanSingleWord(raw, sentence = '', prompt = '') {
  if (!raw || typeof raw !== 'string') return '';
  let word = raw.replace(/\([^)]*\)/g, '').trim();
  word = word.replace(/^[.,;:!?"'„”]+|[.,;:!?"'„”]+$/g, '').trim();
  if (!word) return '';

  if (sentence) {
    const sLower = sentence.toLowerCase();

    const hasToBeforeBlank = /\bto\s+([._-]+|[a-z0-9_]*luka\b|\[[^\]]*\]|\.\.\.)/i.test(sLower) ||
      sLower.includes('to ___') ||
      sLower.includes('to ......');

    if (hasToBeforeBlank && /^to\s+/i.test(word)) {
      word = word.slice(3).trim();
    }

    const hasModalBeforeBlank = /\b(can|could|should|would|must|may|might|will|shall)\s+([._-]+|[a-z0-9_]*luka\b|\[[^\]]*\]|\.\.\.)/i.test(sLower);
    if (hasModalBeforeBlank && /^to\s+/i.test(word)) {
      word = word.slice(3).trim();
    }

    const hasArticleBeforeBlank = /\b(a|an|the)\s+([._-]+|[a-z0-9_]*luka\b|\[[^\]]*\]|\.\.\.)/i.test(sLower);
    if (hasArticleBeforeBlank) {
      if (/^a\s+/i.test(word)) word = word.slice(2).trim();
      else if (/^an\s+/i.test(word)) word = word.slice(3).trim();
      else if (/^the\s+/i.test(word)) word = word.slice(4).trim();
    }
  }

  const promptUpperTokens = new Set();
  if (prompt && typeof prompt === 'string') {
    const pTokens = prompt.split(/[^a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ0-9]+/).filter(Boolean);
    for (const pt of pTokens) {
      if (pt.length >= 2 && pt === pt.toUpperCase() && !/^\d+$/.test(pt)) {
        promptUpperTokens.add(pt.toUpperCase());
      }
    }
  }

  const tokens = word.split(/(\s+|[-/])/);
  const adjustedTokens = tokens.map(tok => {
    if (!tok || /^\s+$/.test(tok) || tok === '-' || tok === '/') return tok;
    const upper = tok.toUpperCase();
    const lower = tok.toLowerCase();

    if (KNOWN_ACRONYMS.has(upper) || promptUpperTokens.has(upper)) {
      return upper;
    }
    if (KNOWN_CAPITALIZED.has(lower)) {
      return KNOWN_CAPITALIZED.get(lower);
    }
    if (tok.length >= 2 && tok === tok.toUpperCase() && !/^\d+$/.test(tok)) {
      return tok;
    }
    return lower;
  });
  word = adjustedTokens.join('');

  if (sentence) {
    const isSentenceStart = /(?:^|[.?!]\s*)(?:[._-]+|[a-z0-9_]*luka\b|\[[^\]]*\]|\.\.\.)/i.test(sentence.trim());
    if (isSentenceStart && word.length > 0) {
      word = word.charAt(0).toUpperCase() + word.slice(1);
    }
  }

  return word;
}

function cleanTranslationAlternatives(translation, sentence = '', prompt = '') {
  if (!translation || typeof translation !== 'string') return [];
  const parts = translation.split(/[;/,\n]+/).map(p => p.trim()).filter(Boolean);
  const results = [];

  for (const part of parts) {
    const cleaned = cleanSingleWord(part, sentence, prompt);
    if (cleaned && !results.includes(cleaned)) {
      results.push(cleaned);
    }
  }

  return results;
}

function cleanTranslation(translation, sentence = '', prompt = '') {
  const alts = cleanTranslationAlternatives(translation, sentence, prompt);
  return alts.length > 0 ? alts[0] : '';
}

async function fetchOnlineTranslation(text, sentence = '', exclude = []) {
  if (!text || typeof text !== 'string') return null;
  const clean = text.trim();
  if (!clean) return null;

  const normExclude = new Set(
    (Array.isArray(exclude) ? exclude : [exclude])
      .map(x => (typeof x === 'string' ? x.trim().toLowerCase() : ''))
      .filter(Boolean)
  );

  const candidates = extractCandidates(clean);

  for (const candidate of candidates) {
    const discoveredWords = [];

    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=pl&tl=en&dt=t&dt=at&dt=bd&q=${encodeURIComponent(candidate)}`;
      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        if (data) {
          if (data[0]) {
            const raw = Array.isArray(data[0])
              ? data[0].map(item => (item && item[0]) ? item[0] : '').join('')
              : (data[0][0] && data[0][0][0] ? data[0][0][0] : '');
            if (raw) discoveredWords.push(raw);
          }

          if (Array.isArray(data[1])) {
            for (const group of data[1]) {
              if (Array.isArray(group) && Array.isArray(group[1])) {
                for (const syn of group[1]) {
                  if (typeof syn === 'string') discoveredWords.push(syn);
                }
              }
            }
          }

          if (Array.isArray(data[5])) {
            for (const item of data[5]) {
              if (Array.isArray(item) && Array.isArray(item[2])) {
                for (const alt of item[2]) {
                  if (Array.isArray(alt) && typeof alt[0] === 'string') {
                    discoveredWords.push(alt[0]);
                  }
                }
              }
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
        if (data) {
          if (data.responseData && data.responseData.translatedText) {
            discoveredWords.push(data.responseData.translatedText);
          }
          if (Array.isArray(data.matches)) {
            for (const match of data.matches) {
              if (match && typeof match.translation === 'string') {
                discoveredWords.push(match.translation);
              }
            }
          }
        }
      }
    } catch (e) {
    }

    for (const discovered of discoveredWords) {
      const cleanedOptions = cleanTranslationAlternatives(discovered, sentence, clean);
      for (const opt of cleanedOptions) {
        if (opt && opt.toLowerCase() !== candidate.toLowerCase() && !normExclude.has(opt.toLowerCase())) {
          return opt;
        }
      }
    }
  }

  return null;
}

function generateSpellingVariations(rawWord, excluded = []) {
  if (!rawWord || typeof rawWord !== 'string') return [];
  const word = rawWord.trim().toLowerCase();
  if (word.length < 2) return [];

  const normExcluded = new Set(
    (Array.isArray(excluded) ? excluded : [excluded])
      .map(x => (typeof x === 'string' ? x.trim().toLowerCase() : ''))
      .filter(Boolean)
  );
  normExcluded.add(word);

  const variations = [];
  function add(v) {
    if (!v || typeof v !== 'string') return;
    const clean = v.trim().toLowerCase();
    if (clean && clean.length >= 2 && !normExcluded.has(clean) && !variations.includes(clean)) {
      variations.push(clean);
    }
  }

  // -our <-> -or (colour <-> color, flavour <-> flavor, harbour <-> harbor)
  if (word.endsWith('our')) add(word.slice(0, -3) + 'or');
  if (word.endsWith('ours')) add(word.slice(0, -4) + 'ors');
  if (word.endsWith('or') && word.length > 3) add(word.slice(0, -2) + 'our');
  if (word.endsWith('ors') && word.length > 4) add(word.slice(0, -3) + 'ours');

  // -ise <-> -ize (organise <-> organize, realise <-> realize)
  if (word.endsWith('ise')) add(word.slice(0, -3) + 'ize');
  if (word.endsWith('ised')) add(word.slice(0, -4) + 'ized');
  if (word.endsWith('ising')) add(word.slice(0, -5) + 'izing');
  if (word.endsWith('isation')) add(word.slice(0, -7) + 'ization');
  if (word.endsWith('ize')) add(word.slice(0, -3) + 'ise');
  if (word.endsWith('ized')) add(word.slice(0, -4) + 'ised');
  if (word.endsWith('izing')) add(word.slice(0, -5) + 'ising');
  if (word.endsWith('ization')) add(word.slice(0, -7) + 'isation');

  // -re <-> -er (theatre <-> theater, centre <-> center, metre <-> meter)
  if (word.endsWith('re') && word.length > 3) add(word.slice(0, -2) + 'er');
  if (word.endsWith('er') && word.length > 3) add(word.slice(0, -2) + 're');

  // -ll- <-> -l- (travelling <-> traveling, cancelled <-> canceled)
  if (word.includes('lling')) add(word.replace(/lling/g, 'ling'));
  if (word.includes('ling') && !word.includes('lling')) add(word.replace(/ling/g, 'lling'));
  if (word.includes('lled')) add(word.replace(/lled/g, 'led'));
  if (word.includes('led') && !word.includes('lled')) add(word.replace(/led/g, 'lled'));

  // -ce <-> -se (practice <-> practise, licence <-> license, defence <-> defense)
  if (word.endsWith('ce')) add(word.slice(0, -2) + 'se');
  if (word.endsWith('se')) add(word.slice(0, -2) + 'ce');
  if (word.endsWith('cence')) add(word.slice(0, -5) + 'cense');
  if (word.endsWith('cense')) add(word.slice(0, -5) + 'cence');
  if (word.endsWith('fence')) add(word.slice(0, -5) + 'fense');
  if (word.endsWith('fense')) add(word.slice(0, -5) + 'fence');

  // -ogue <-> -og (dialogue <-> dialog, catalogue <-> catalog)
  if (word.endsWith('ogue')) add(word.slice(0, -4) + 'og');
  if (word.endsWith('og')) add(word.slice(0, -2) + 'ogue');

  // Double letter reductions (e.g. appartment -> apartment, occurence -> occurrence)
  for (let i = 0; i < word.length - 1; i++) {
    if (word[i] === word[i + 1]) {
      const reduced = word.slice(0, i) + word.slice(i + 1);
      add(reduced);
    }
  }

  const doubleConsonants = ['c', 'd', 'f', 'g', 'l', 'm', 'n', 'p', 'r', 's', 't'];
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    if (doubleConsonants.includes(ch)) {
      if ((i === 0 || word[i - 1] !== ch) && (i === word.length - 1 || word[i + 1] !== ch)) {
        const doubled = word.slice(0, i) + ch + word.slice(i);
        add(doubled);
      }
    }
  }

  // -ck <-> -k or -c (embarck -> embark, picnik -> picnic)
  if (word.endsWith('ck')) {
    add(word.slice(0, -2) + 'k');
    add(word.slice(0, -2) + 'c');
  }
  if (word.endsWith('k') && !word.endsWith('ck')) {
    add(word.slice(0, -1) + 'ck');
  }

  // -ie- <-> -ei- (e.g. receive, believe, weird, friend)
  if (word.includes('ie')) add(word.replace(/ie/g, 'ei'));
  if (word.includes('ei')) add(word.replace(/ei/g, 'ie'));

  // -able <-> -ible, -ance <-> -ence, -ant <-> -ent
  if (word.endsWith('able')) add(word.slice(0, -4) + 'ible');
  if (word.endsWith('ible')) add(word.slice(0, -4) + 'able');
  if (word.endsWith('ance')) add(word.slice(0, -4) + 'ence');
  if (word.endsWith('ence')) add(word.slice(0, -4) + 'ance');
  if (word.endsWith('ant')) add(word.slice(0, -3) + 'ent');
  if (word.endsWith('ent')) add(word.slice(0, -3) + 'ant');

  if (word.endsWith('ies') && word.length > 4) add(word.slice(0, -3) + 'y');
  else if (word.endsWith('y') && word.length > 3 && !/[aeiou]y$/.test(word)) add(word.slice(0, -1) + 'ies');

  if (word.endsWith('es') && word.length > 4) {
    add(word.slice(0, -2));
    add(word.slice(0, -1));
  }
  if (word.endsWith('s') && !word.endsWith('ss') && word.length > 3) {
    add(word.slice(0, -1));
  } else if (!word.endsWith('s') && word.length > 2) {
    add(word + 's');
    if (/[sh|ch|x|z|o]$/.test(word)) add(word + 'es');
  }

  if (word.endsWith('ied') && word.length > 4) add(word.slice(0, -3) + 'y');
  if (word.endsWith('ed') && word.length > 4) {
    add(word.slice(0, -2));
    add(word.slice(0, -1));
  } else if (!word.endsWith('ed') && word.length > 2) {
    if (word.endsWith('e')) add(word + 'd');
    else add(word + 'ed');
  }

  if (word.endsWith('ing') && word.length > 5) {
    add(word.slice(0, -3));
    add(word.slice(0, -3) + 'e');
  } else if (!word.endsWith('ing') && word.length > 2) {
    if (word.endsWith('e')) add(word.slice(0, -1) + 'ing');
    else add(word + 'ing');
  }

  if (word.endsWith('e') && word.length > 3) add(word.slice(0, -1));
  else if (!word.endsWith('e') && word.length > 2) add(word + 'e');

  return variations;
}

function generateCaseVariations(rawWord, prompt = '', sentence = '', excluded = []) {
  if (!rawWord || typeof rawWord !== 'string') return [];
  const clean = rawWord.trim();
  if (!clean) return [];

  const normExcluded = new Set(
    (Array.isArray(excluded) ? excluded : [excluded])
      .map(x => (typeof x === 'string' ? x.trim() : ''))
      .filter(Boolean)
  );
  normExcluded.add(clean);

  const variations = [];
  function add(v) {
    if (!v || typeof v !== 'string') return;
    const trimmed = v.trim();
    if (trimmed && !normExcluded.has(trimmed) && !variations.includes(trimmed)) {
      variations.push(trimmed);
    }
  }

  const promptUpperTokens = new Set();
  if (prompt && typeof prompt === 'string') {
    const pTokens = prompt.split(/[^a-zA-ZąćęłńóśźżĄĆĘŁŃÓŚŹŻ0-9]+/).filter(Boolean);
    for (const pt of pTokens) {
      if (pt.length >= 2 && pt === pt.toUpperCase() && !/^\d+$/.test(pt)) {
        promptUpperTokens.add(pt.toUpperCase());
      }
    }
  }

  const tokens = clean.split(/(\s+|[-/])/);

  // Acronym & prompt uppercase match (e.g. "enter your pin" -> "enter your PIN")
  const acronymVariant = tokens.map(tok => {
    if (!tok || /^\s+$/.test(tok) || tok === '-' || tok === '/') return tok;
    const upper = tok.toUpperCase();
    if (KNOWN_ACRONYMS.has(upper) || promptUpperTokens.has(upper)) {
      return upper;
    }
    return tok;
  }).join('');
  add(acronymVariant);

  if (clean.length > 0) {
    add(clean.charAt(0).toUpperCase() + clean.slice(1));
  }
  if (acronymVariant && acronymVariant.length > 0) {
    add(acronymVariant.charAt(0).toUpperCase() + acronymVariant.slice(1));
  }

  const capitalizedVariant = tokens.map(tok => {
    if (!tok || /^\s+$/.test(tok) || tok === '-' || tok === '/') return tok;
    const lower = tok.toLowerCase();
    if (KNOWN_CAPITALIZED.has(lower)) {
      return KNOWN_CAPITALIZED.get(lower);
    }
    return tok;
  }).join('');
  add(capitalizedVariant);

  const titleCaseEach = tokens.map(tok => {
    if (!tok || /^\s+$/.test(tok) || tok === '-' || tok === '/') return tok;
    return tok.charAt(0).toUpperCase() + tok.slice(1).toLowerCase();
  }).join('');
  add(titleCaseEach);

  add(clean.toUpperCase());

  add(clean.toLowerCase());

  return variations;
}

const rootScope = (typeof globalThis !== 'undefined')
  ? globalThis
  : (typeof self !== 'undefined' ? self : (typeof window !== 'undefined' ? window : {}));

rootScope.PolishStemmer = PolishStemmer;
rootScope.extractCandidates = extractCandidates;
rootScope.cleanSingleWord = cleanSingleWord;
rootScope.cleanTranslationAlternatives = cleanTranslationAlternatives;
rootScope.cleanTranslation = cleanTranslation;
rootScope.fetchOnlineTranslation = fetchOnlineTranslation;
rootScope.generateSpellingVariations = generateSpellingVariations;
rootScope.generateCaseVariations = generateCaseVariations;

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    PolishStemmer,
    extractCandidates,
    cleanSingleWord,
    cleanTranslationAlternatives,
    cleanTranslation,
    fetchOnlineTranslation,
    generateSpellingVariations,
    generateCaseVariations,
  };
}
