const test = require('node:test');
const assert = require('node:assert/strict');
const { PolishStemmer } = require('../src/translator.js');
const AutoLingDB = require('../src/db.js');
const Config = require('../src/config.js');

test('PolishStemmer matches base dictionary forms directly', () => {
  const dict = {
    'pies': 'dog',
    'kot': 'cat',
    'czerwony': 'red',
    'czytać': 'read',
  };

  const stemmer = new PolishStemmer(dict);
  const match = stemmer.stemAndLookup('pies');
  assert.ok(match);
  assert.equal(match.answer, 'dog');
});

test('PolishStemmer strips noun and adjective case inflections to match dictionary base', () => {
  const dict = {
    'czerwony': 'red',
    'duży': 'big',
    'kot': 'cat',
    'jabłko': 'apple',
    'szkoła': 'school',
  };

  const stemmer = new PolishStemmer(dict);

  // Feminine adjective: czerwona -> czerwony
  const res1 = stemmer.stemAndLookup('czerwona');
  assert.ok(res1, 'Should stem czerwona');
  assert.equal(res1.answer, 'red');

  // Genitive adjective: dużego -> duży
  const res2 = stemmer.stemAndLookup('dużego');
  assert.ok(res2, 'Should stem dużego');
  assert.equal(res2.answer, 'big');

  // Instrumental plural noun: kotami -> kot
  const res3 = stemmer.stemAndLookup('kotami');
  assert.ok(res3, 'Should stem kotami');
  assert.equal(res3.answer, 'cat');
});

test('PolishStemmer strips verb inflections to match dictionary base', () => {
  const dict = {
    'czytać': 'read',
    'robić': 'do',
    'pisać': 'write',
  };

  const stemmer = new PolishStemmer(dict);

  // Past feminine: czytała -> czytać
  const res1 = stemmer.stemAndLookup('czytała');
  assert.ok(res1, 'Should stem czytała');
  assert.equal(res1.answer, 'read');

  // Present plural: robią -> robić
  const res2 = stemmer.stemAndLookup('robią');
  assert.ok(res2, 'Should stem robią');
  assert.equal(res2.answer, 'do');
});

test('Translation learning cycle: correct translation is added to dict/DB', async () => {
  const db = new AutoLingDB(Config);

  const initial = await db.lookup('nowe_nieznane_slowo');
  assert.equal(initial, null);

  const attemptedTranslation = 'sample_translation';

  // Site confirms it was correct -> recordCorrect
  await db.recordCorrect('nowe_nieznane_slowo', attemptedTranslation);

  const saved = await db.lookup('nowe_nieznane_slowo');
  assert.ok(saved);
  assert.equal(saved.answer, 'sample_translation');
  assert.equal(saved.source, 'db');
  assert.equal(saved.stats.correctCount, 1);
});

test('Translation learning cycle: wrong translation causes canonical answer to be saved', async () => {
  const db = new AutoLingDB(Config);

  const prompt = 'nieznany_zamek';
  const attemptedGuess = 'lock';

  const siteCanonical = 'castle';

  await db.recordWrong(prompt, siteCanonical, attemptedGuess);

  const learned = await db.lookup(prompt);
  assert.ok(learned);
  assert.equal(learned.answer, 'castle');
  assert.equal(learned.stats.wrongCount, 1);
  assert.ok(learned.entry.englishList.includes('castle'));
});

test('extractCandidates extracts sub-synonyms and removes parentheticals', () => {
  const { extractCandidates } = require('../src/translator.js');

  const candidates = extractCandidates('wsiąść na pokład; zaokrętować');
  assert.deepEqual(candidates, [
    'wsiąść na pokład; zaokrętować',
    'wsiąść na pokład',
    'zaokrętować',
  ]);

  const candidatesWithParens = extractCandidates('zamek (budowla); pałac');
  assert.ok(candidatesWithParens.includes('zamek'));
  assert.ok(candidatesWithParens.includes('pałac'));
});

test('cleanTranslation adapts output to grammatical sentence blank', () => {
  const { cleanTranslation } = require('../src/translator.js');

  const s1 = 'The passengers were supposed to ______luka.';
  assert.equal(cleanTranslation('to board; embark', s1), 'board');
  assert.equal(cleanTranslation('board; embark', s1), 'board');
  assert.equal(cleanTranslation('to board', s1), 'board');
  assert.equal(cleanTranslation('board', s1), 'board');

  const s2 = 'I saw a ______ in the park.';
  assert.equal(cleanTranslation('a dog', s2), 'dog');
  assert.equal(cleanTranslation('an elephant', 'She met an ______ yesterday.'), 'elephant');

  const s3 = 'You can ______ whatever you want.';
  assert.equal(cleanTranslation('to choose', s3), 'choose');

  assert.equal(cleanTranslation('(to) board (a plane)', s1), 'board');
});
