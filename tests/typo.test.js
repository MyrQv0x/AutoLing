const test = require('node:test');
const assert = require('node:assert/strict');
const Config = require('../src/config.js');
const AutoLingDB = require('../src/db.js');
const { generateSpellingVariations } = require('../src/translator.js');

test('generateSpellingVariations produces expected spelling and morphological variants', () => {
  const v1 = generateSpellingVariations('appartment');
  assert.ok(v1.includes('apartment'), 'Should reduce double p to single: appartment -> apartment');

  const vColour = generateSpellingVariations('colour');
  assert.ok(vColour.includes('color'), 'Should convert colour -> color');

  const vTheater = generateSpellingVariations('theatre');
  assert.ok(vTheater.includes('theater'), 'Should convert theatre -> theater');

  const vTravel = generateSpellingVariations('travelling');
  assert.ok(vTravel.includes('traveling'), 'Should convert travelling -> traveling');

  const vPractice = generateSpellingVariations('practice');
  assert.ok(vPractice.includes('practise'), 'Should convert practice -> practise');

  // -ck <-> -k (e.g. embarck -> embark)
  const vEmbark = generateSpellingVariations('embarck');
  assert.ok(vEmbark.includes('embark'), 'Should convert embarck -> embark');

  const vApples = generateSpellingVariations('apples');
  assert.ok(vApples.includes('apple'), 'Should convert apples -> apple');

  const vCat = generateSpellingVariations('cat');
  assert.ok(vCat.includes('cats'), 'Should produce plural cats');
});

test('generateSpellingVariations respects excluded words list', () => {
  const vars = generateSpellingVariations('appartment', ['apartment']);
  assert.equal(vars.includes('apartment'), false, 'Excluded word must not be returned');
  assert.equal(vars.includes('appartment'), false, 'Original word must never be returned');
});

test('Config contains TYPO_INDICATOR selectors and covers next buttons', () => {
  assert.ok(Array.isArray(Config.SELECTORS.TYPO_INDICATOR), 'TYPO_INDICATOR must be an array');
  assert.ok(Config.SELECTORS.TYPO_INDICATOR.includes('.literowka'));
  assert.ok(Config.SELECTORS.TYPO_INDICATOR.includes('#literowka'));

  assert.ok(Config.SELECTORS.NEXT_BUTTON.includes('#nextword'));
  assert.ok(Config.SELECTORS.NEXT_BUTTON.includes('.btn-next'));
});

test('Literówka typo handling does not save misspelled word into persistent DB', async () => {
  const db = new AutoLingDB(Config);
  const prompt = 'mieszkanie';

  const typoGuess = 'appartment';

  let words = await db.getAllWords();
  assert.equal(words[prompt], undefined, 'DB must remain empty when typo is displayed');

  await db.recordCorrect(prompt, typoGuess);
  let beforePurge = await db.lookup(prompt);
  assert.equal(beforePurge.answer, typoGuess);

  await db.removeRejectedSynonym(prompt, typoGuess);
  let afterPurge = await db.lookup(prompt);
  assert.equal(afterPurge, null, 'Typo word must be purged completely from DB');

  await db.recordCorrect(prompt, 'apartment');
  const corrected = await db.lookup(prompt);
  assert.ok(corrected);
  assert.equal(corrected.answer, 'apartment');
  assert.equal(corrected.stats.correctCount, 1);
});

test('AutoLingDB.lookup with excluded typo returns dictionary alternative or next option', async () => {
  const db = new AutoLingDB(Config);
  const mockDict = {
    'mieszkanie': 'apartment; flat',
  };

  const res1 = await db.lookup('mieszkanie', mockDict, ['flat']);
  assert.ok(res1);
  assert.equal(res1.answer, 'apartment');

  const res2 = await db.lookup('mieszkanie', mockDict, ['apartment']);
  assert.ok(res2);
  assert.equal(res2.answer, 'flat');
});
