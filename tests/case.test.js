const test = require('node:test');
const assert = require('node:assert/strict');
const Config = require('../src/config.js');
const AutoLingDB = require('../src/db.js');
const {
  cleanSingleWord,
  cleanTranslationAlternatives,
  cleanTranslation,
  generateCaseVariations,
} = require('../src/translator.js');

test('cleanSingleWord preserves known acronyms in uppercase', () => {
  assert.equal(cleanSingleWord('pin'), 'PIN');
  assert.equal(cleanSingleWord('vip'), 'VIP');
  assert.equal(cleanSingleWord('usa'), 'USA');
  assert.equal(cleanSingleWord('enter your pin'), 'enter your PIN');
  assert.equal(cleanSingleWord('your id card'), 'your ID card');
});

test('cleanSingleWord preserves uppercase tokens present in prompt', () => {
  const prompt = 'Wprowadź swój PIN';
  const raw = 'enter your pin';
  assert.equal(cleanSingleWord(raw, '', prompt), 'enter your PIN');

  const customPrompt = 'Numer PESEL użytkownika';
  const rawPesel = 'user pesel number';
  assert.equal(cleanSingleWord(rawPesel, '', customPrompt), 'user PESEL number');
});

test('cleanSingleWord capitalizes proper nouns (days, months, languages)', () => {
  assert.equal(cleanSingleWord('monday'), 'Monday');
  assert.equal(cleanSingleWord('on monday'), 'on Monday');
  assert.equal(cleanSingleWord('january'), 'January');
  assert.equal(cleanSingleWord('english'), 'English');
  assert.equal(cleanSingleWord('speak english'), 'speak English');
});

test('cleanSingleWord capitalizes sentence-initial blanks', () => {
  const sentence = '______ is the first day of the week.';
  assert.equal(cleanSingleWord('it', sentence), 'It');
  assert.equal(cleanSingleWord('today', sentence), 'Today');
});

test('cleanTranslationAlternatives passes prompt context to retain casing', () => {
  const prompt = 'Podaj swój PIN';
  const alts = cleanTranslationAlternatives('enter your pin; input your pin', '', prompt);
  assert.deepEqual(alts, ['enter your PIN', 'input your PIN']);
  assert.equal(cleanTranslation('enter your pin', '', prompt), 'enter your PIN');
});

test('generateCaseVariations generates acronym and capitalized variants', () => {
  const prompt = 'Wprowadź swój PIN';
  const variations = generateCaseVariations('enter your pin', prompt);

  assert.ok(variations.includes('enter your PIN'), 'Should produce acronym variant "enter your PIN"');
  assert.ok(variations.includes('Enter your pin'), 'Should produce capitalized first letter');
  assert.ok(variations.includes('Enter your PIN'), 'Should produce capitalized first letter with acronym');
  assert.ok(variations.includes('ENTER YOUR PIN'), 'Should produce uppercase variant');
  assert.equal(variations.includes('enter your pin'), false, 'Should not return original input');
});

test('generateCaseVariations respects excluded words list', () => {
  const prompt = 'Wprowadź swój PIN';
  const variations = generateCaseVariations('enter your pin', prompt, '', ['enter your PIN']);

  assert.equal(variations.includes('enter your PIN'), false, 'Excluded variation must not be included');
});

test('Config contains WRONG_CASE_INDICATOR selectors', () => {
  assert.ok(Array.isArray(Config.SELECTORS.WRONG_CASE_INDICATOR), 'WRONG_CASE_INDICATOR must be an array');
  assert.ok(Config.SELECTORS.WRONG_CASE_INDICATOR.includes('.zla_wielkosc_liter'));
  assert.ok(Config.SELECTORS.WRONG_CASE_INDICATOR.includes('#zla_wielkosc_liter'));
  assert.ok(Config.SELECTORS.WRONG_CASE_INDICATOR.includes('.wrong_case'));
});

test('Case error handling does not save lowercase word into persistent DB', async () => {
  const db = new AutoLingDB(Config);
  const prompt = 'Wprowadź swój PIN';
  const wrongCaseGuess = 'enter your pin';

  let words = await db.getAllWords();
  assert.equal(words[prompt], undefined, 'DB must remain empty when case error is displayed');

  await db.recordCorrect(prompt, wrongCaseGuess);
  let beforePurge = await db.lookup(prompt);
  assert.equal(beforePurge.answer, wrongCaseGuess);

  await db.removeRejectedSynonym(prompt, wrongCaseGuess);
  let afterPurge = await db.lookup(prompt);
  assert.equal(afterPurge, null, 'Incorrect casing must be purged from DB');
});
