const test = require('node:test');
const assert = require('node:assert/strict');
const Config = require('../src/config.js');

test('Config has required safety flags and valid defaults', () => {
  assert.equal(typeof Config.DRY_RUN, 'boolean');
  assert.equal(Config.DRY_RUN, false);
  assert.equal(Config.AUTO_ASSIST, true);
  assert.equal(Config.CONFIDENCE_THRESHOLD, 'EXACT');
});

test('Config specifies typing delay parameters', () => {
  assert.ok(Config.TYPING_SPEED.MIN_DELAY_MS >= 30);
  assert.ok(Config.TYPING_SPEED.MAX_DELAY_MS <= 150);
  assert.ok(Config.TYPING_SPEED.MIN_DELAY_MS <= Config.TYPING_SPEED.MAX_DELAY_MS);
});

test('Config defines all necessary DOM selectors as arrays', () => {
  const expectedSelectors = [
    'PROMPT_WORD',
    'SENTENCE',
    'INPUT_FIELD',
    'CHECK_BUTTON',
    'NEXT_BUTTON',
    'FEEDBACK_PAGE',
    'CANONICAL_WORD',
    'CORRECT_INDICATOR',
    'WRONG_INDICATOR',
    'NEW_WORD_FORM',
    'DONT_KNOW_NEW',
    'SESSION_RESULT',
    'START_SESSION_BTN',
    'SYNONYM_INDICATOR',
  ];

  for (const sel of expectedSelectors) {
    assert.ok(Array.isArray(Config.SELECTORS[sel]), `SELECTORS.${sel} should be an array`);
    assert.ok(Config.SELECTORS[sel].length > 0, `SELECTORS.${sel} should not be empty`);
  }
});
