const test = require('node:test');
const assert = require('node:assert/strict');
const {
  cleanTranslationAlternatives,
  cleanTranslation,
  fetchOnlineTranslation,
  extractCandidates,
} = require('../src/translator.js');
const AutoLingDB = require('../src/db.js');
const HumanTyper = require('../src/typer.js');
const Config = require('../src/config.js');

test('cleanTranslationAlternatives extracts and cleans multiple synonyms', () => {
  const raw = 'to board; embark / mount, get on';
  const sentence = 'The passengers were supposed to ______luka.';
  const alts = cleanTranslationAlternatives(raw, sentence);

  assert.deepEqual(alts, ['board', 'embark', 'mount', 'get on']);
  assert.equal(cleanTranslation(raw, sentence), 'board', 'cleanTranslation returns primary option');
});

test('cleanTranslationAlternatives cleans modal verbs and articles on all alternatives', () => {
  const raw = 'a car; the vehicle; an automobile';
  const sentence = 'He drove a ______ yesterday.';
  const alts = cleanTranslationAlternatives(raw, sentence);

  assert.deepEqual(alts, ['car', 'vehicle', 'automobile']);
});

test('AutoLingDB.lookup returns alternative synonym when primary is excluded', async () => {
  const db = new AutoLingDB(Config);

  const initialEntry = {
    english: 'large',
    englishList: ['large', 'huge', 'enormous'],
    preferred: 'large',
    correctCount: 2,
    wrongCount: 0,
    lastSeen: Date.now(),
  };
  await db._saveAllWords({ 'duży': initialEntry });

  const res1 = await db.lookup('duży');
  assert.ok(res1);
  assert.equal(res1.answer, 'large');

  // Exclude 'large' -> returns 'huge'
  const res2 = await db.lookup('duży', null, ['large']);
  assert.ok(res2);
  assert.equal(res2.answer, 'huge');

  // Exclude 'large' and 'huge' -> returns 'enormous'
  const res3 = await db.lookup('duży', null, ['large', 'huge']);
  assert.ok(res3);
  assert.equal(res3.answer, 'enormous');

  // Exclude all known -> returns null
  const res4 = await db.lookup('duży', null, ['large', 'huge', 'enormous']);
  assert.equal(res4, null);
});

test('AutoLingDB.lookup explores multi-part prompt candidates when first candidate is excluded', async () => {
  const db = new AutoLingDB(Config);
  const mockDict = {
    'wsiąść na pokład': 'board',
    'zaokrętować': 'embark',
  };

  const prompt = 'wsiąść na pokład; zaokrętować';

  const res1 = await db.lookup(prompt, mockDict);
  assert.ok(res1);
  assert.equal(res1.answer, 'board');

  const res2 = await db.lookup(prompt, mockDict, ['board']);
  assert.ok(res2);
  assert.equal(res2.answer, 'embark');
});

test('Dictionary entries with multiple alternatives return next untried synonym', async () => {
  const db = new AutoLingDB(Config);
  const mockDict = {
    'początek': 'start; beginning; commencement',
  };

  const res1 = await db.lookup('początek', mockDict);
  assert.ok(res1);
  assert.equal(res1.answer, 'start');

  const res2 = await db.lookup('początek', mockDict, ['start']);
  assert.ok(res2);
  assert.equal(res2.answer, 'beginning');

  const res3 = await db.lookup('początek', mockDict, ['start', 'beginning']);
  assert.ok(res3);
  assert.equal(res3.answer, 'commencement');
});

test('Synonym handling does not save until guess is confirmed correct', async () => {
  const db = new AutoLingDB(Config);

  const prompt = 'ogromny';
  const initialLookup = await db.lookup(prompt);
  assert.equal(initialLookup, null);

  let words = await db.getAllWords();
  assert.equal(words[prompt], undefined, 'Must not save synonym attempt');

  await db.recordCorrect(prompt, 'enormous');

  words = await db.getAllWords();
  assert.ok(words[prompt], 'Word should be saved only upon correct confirmation');
  assert.equal(words[prompt].preferred, 'enormous');
  assert.equal(words[prompt].correctCount, 1);
});

test('HumanTyper clears pre-existing synonym text safely with setRangeText before typing new word', async () => {
  const typer = new HumanTyper(Config);

  const inputEl = {
    value: 'board',
    selectionStart: 5,
    selectionEnd: 5,
    focus: () => {},
    dispatchEvent: () => {},
    setRangeText: function (replacement, start, end, mode) {
      this.value = this.value.slice(0, start) + replacement + this.value.slice(end);
      this.selectionStart = start + replacement.length;
      this.selectionEnd = this.selectionStart;
    },
  };

  const fastOptions = { minDelay: 1, maxDelay: 2, focusPause: 5 };
  const ok = await typer.typeText(inputEl, 'embark', fastOptions);

  assert.ok(ok);
  assert.equal(inputEl.value, 'embark', 'Input should contain only the new alternative word');
});

test('AutoLingDB.removeRejectedSynonym purges falsely recorded synonym from DB', async () => {
  const db = new AutoLingDB(Config);
  const prompt = 'utalentowany; obdarzony; uzdolniony';

  await db.recordCorrect(prompt, 'talented');
  let lookup = await db.lookup(prompt);
  assert.equal(lookup.answer, 'talented');

  await db.removeRejectedSynonym(prompt, 'talented');

  const words = await db.getAllWords();
  assert.equal(words[prompt], undefined);

  await db._saveAllWords({
    [prompt]: {
      preferred: 'talented',
      english: 'talented',
      englishList: ['talented', 'gifted'],
    },
  });

  await db.removeRejectedSynonym(prompt, 'talented');
  const wordsAfter = await db.getAllWords();
  assert.ok(wordsAfter[prompt]);
  assert.equal(wordsAfter[prompt].preferred, 'gifted');
  assert.deepEqual(wordsAfter[prompt].englishList, ['gifted']);
});

test('Active question with visible check button and active input field is never classified as synonym feedback', () => {
  const checkBtn = {
    id: 'check',
    style: { display: 'block', visibility: 'visible', opacity: '1' },
    offsetParent: {},
    disabled: false,
    readOnly: false,
  };

  const inputEl = {
    id: 'answer',
    value: '',
    style: { display: 'block', visibility: 'visible', opacity: '1' },
    offsetParent: {},
    disabled: false,
    readOnly: false,
  };

  const staleHiddenAnswerPage = {
    id: 'answer_page',
    textContent: 'Synonim!',
    style: { display: 'none', visibility: 'hidden', opacity: '0' },
    offsetParent: null,
  };

  function isVisible(el) {
    if (!el) return false;
    if (el.style.display === 'none' || el.style.visibility === 'hidden' || el.style.opacity === '0') return false;
    if (el.offsetParent === null) return false;
    return true;
  }

  const isCheckBtnVisible = Boolean(checkBtn && isVisible(checkBtn));
  const isInputActive = Boolean(inputEl && isVisible(inputEl) && !inputEl.disabled && !inputEl.readOnly);

  const isFeedback = (isCheckBtnVisible && isInputActive) ? null : 'FEEDBACK';
  assert.equal(isFeedback, null, 'Must return null so active question is detected and answered');

  assert.equal(isVisible(staleHiddenAnswerPage), false, 'Hidden stale feedback page must not be visible');
});
