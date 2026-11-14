const test = require('node:test');
const assert = require('node:assert/strict');
const AutoLingDB = require('../src/db.js');
const Config = require('../src/config.js');

test('AutoLingDB initializes properly with mock storage', async () => {
  const db = new AutoLingDB(Config);
  const words = await db.getAllWords();
  assert.deepEqual(words, {});

  const stats = await db.getStats();
  assert.equal(stats.totalWords, 0);
  assert.equal(stats.totalCorrect, 0);
  assert.equal(stats.totalWrong, 0);
});

test('AutoLingDB normalizes prompts and answers', () => {
  const db = new AutoLingDB(Config);
  assert.equal(db.normalizePrompt('  Pies.  '), 'pies');
  assert.equal(db.normalizePrompt('„Jabłko”'), 'jabłko');
  assert.equal(db.normalizeAnswer('  DOG  '), 'dog');
});

test('AutoLingDB records correct answers and updates statistics', async () => {
  const db = new AutoLingDB(Config);

  await db.recordCorrect('pies', 'dog');
  let lookup = await db.lookup('pies');
  assert.ok(lookup);
  assert.equal(lookup.answer, 'dog');
  assert.equal(lookup.source, 'db');
  assert.equal(lookup.stats.correctCount, 1);
  assert.equal(lookup.stats.wrongCount, 0);

  await db.recordCorrect('pies', 'dog');
  lookup = await db.lookup('pies');
  assert.equal(lookup.stats.correctCount, 2);

  const stats = await db.getStats();
  assert.equal(stats.totalWords, 1);
  assert.equal(stats.totalCorrect, 2);
  assert.equal(stats.totalWrong, 0);
});

test('AutoLingDB records wrong answers, overwrites canonical answer, and records wrongCount', async () => {
  const db = new AutoLingDB(Config);

  await db.recordCorrect('zamek', 'castle');
  let lookup = await db.lookup('zamek');
  assert.equal(lookup.answer, 'castle');

  await db.recordWrong('zamek', 'lock', 'castle');
  lookup = await db.lookup('zamek');
  assert.equal(lookup.answer, 'lock');
  assert.equal(lookup.stats.wrongCount, 1);
  assert.equal(lookup.stats.correctCount, 1);
  assert.deepEqual(lookup.entry.englishList, ['lock', 'castle']);
});

test('AutoLingDB falls back to dictionary when word is not in local DB', async () => {
  const db = new AutoLingDB(Config);
  const mockDict = {
    'drzewo': 'tree',
  };

  const lookup = await db.lookup('drzewo', mockDict);
  assert.ok(lookup);
  assert.equal(lookup.answer, 'tree');
  assert.equal(lookup.source, 'dict');

  const absent = await db.lookup('nieznane_slowo_xyz', mockDict);
  assert.equal(absent, null);
});

test('AutoLingDB clearDb and import/export functionality', async () => {
  const db = new AutoLingDB(Config);
  await db.recordCorrect('kot', 'cat');
  await db.recordCorrect('ptak', 'bird');

  const jsonStr = await db.exportJson();
  assert.ok(jsonStr.includes('cat'));
  assert.ok(jsonStr.includes('bird'));

  await db.clearDb();
  const emptyWords = await db.getAllWords();
  assert.deepEqual(emptyWords, {});

  const importedCount = await db.importJson(jsonStr);
  assert.equal(importedCount, 2);
  const reloaded = await db.lookup('kot');
  assert.equal(reloaded.answer, 'cat');
});

test('AutoLingDB decomposes multi-synonym prompts and matches sub-parts', async () => {
  const db = new AutoLingDB(Config);
  const mockDict = {
    'zaokrętować': 'board',
  };

  const lookup = await db.lookup('wsiąść na pokład; zaokrętować', mockDict);
  assert.ok(lookup, 'Should match candidate synonym zaokrętować');
  assert.equal(lookup.answer, 'board');
  assert.equal(lookup.source, 'dict');
  assert.equal(lookup.matchedCandidate, 'zaokrętować');
});

test('AutoLingDB records correct answers across all candidate synonyms', async () => {
  const db = new AutoLingDB(Config);

  await db.recordCorrect('wsiąść na pokład; zaokrętować', 'board');

  const full = await db.lookup('wsiąść na pokład; zaokrętować');
  assert.ok(full);
  assert.equal(full.answer, 'board');

  const part1 = await db.lookup('wsiąść na pokład');
  assert.ok(part1);
  assert.equal(part1.answer, 'board');

  const part2 = await db.lookup('zaokrętować');
  assert.ok(part2);
  assert.equal(part2.answer, 'board');
});

test('AutoLingDB stores words and settings under autoling keys', async () => {
  const db = new AutoLingDB(Config);
  await db._saveAllWords({ pies: { english: 'dog', preferred: 'dog' } });
  await db.saveSettings({ dryRun: true });

  const stored = await db.storage.get(['autoling_words_db', 'autoling_settings']);
  assert.equal(stored['autoling_words_db']['pies'].english, 'dog');
  assert.equal(stored['autoling_settings'].dryRun, true);
});

test('AutoLingDB seedDictionary populates empty database from dictionary object', async () => {
  const AutoLingDB = require('../src/db.js');
  const db = new AutoLingDB(Config);

  const mockDict = {
    'kot': 'cat',
    'pies': 'dog',
    'drzewo': 'tree'
  };

  const initialWords = await db.getAllWords();
  assert.deepEqual(initialWords, {});

  const seededTotal = await db.seedDictionary(mockDict);
  assert.equal(seededTotal, 3);

  const storedWords = await db.getAllWords();
  assert.ok(storedWords['kot']);
  assert.equal(storedWords['kot'].english, 'cat');
  assert.equal(storedWords['pies'].english, 'dog');
  assert.equal(storedWords['drzewo'].english, 'tree');

  storedWords['kot'].correctCount = 10;
  await db._saveAllWords(storedWords);

  await db.seedDictionary(mockDict, false);
  const afterCheck = await db.getAllWords();
  assert.equal(afterCheck['kot'].correctCount, 10);
});

test('Remembers a separate answer for each sentence of the same word', async () => {
  const db = new AutoLingDB(Config);
  const king = 'The king lives in a ______.';
  const sand = 'She built a ______ of sand.';
  const answer = async (sentence, exclude = [], source = db) =>
    (await source.lookup('budowla', {}, exclude, sentence)).answer;

  await db.recordWrong('budowla', 'Palace', 'castle', king);
  await db.recordCorrect('budowla', 'castle', sand);

  assert.equal(await answer(king), 'Palace');
  assert.equal(await answer('the king  lives in a ___.'), 'Palace');
  assert.equal(await answer(sand), 'castle');
  assert.equal(await answer('Another ______.'), 'castle');
  assert.equal(await answer(''), 'castle');
  assert.equal(await answer(king, ['palace']), 'castle');

  const copy = new AutoLingDB(Config);
  await copy.importJson(await db.exportJson());
  assert.equal(await answer(king, [], copy), 'Palace');

  await db.removeRejectedSynonym('budowla', 'castle', sand);
  assert.equal(await answer(sand), 'palace');
  assert.equal(await answer(king), 'Palace');

  await db.recordCorrect('okno', 'window', '');
  assert.equal((await db.getAllWords()).okno.contexts, undefined);
});
