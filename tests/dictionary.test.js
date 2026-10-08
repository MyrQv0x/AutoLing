const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

test('data/pl_en.json exists and is valid JSON', () => {
  const dictPath = path.join(__dirname, '..', 'data', 'pl_en.json');
  assert.ok(fs.existsSync(dictPath), 'pl_en.json should exist');

  const content = fs.readFileSync(dictPath, 'utf8');
  const dict = JSON.parse(content);
  assert.equal(typeof dict, 'object');
  assert.ok(!Array.isArray(dict));

  const count = Object.keys(dict).length;
  assert.ok(count >= 1000, `Dictionary should contain at least 1,000 clean entries (found: ${count})`);
});

test('Dictionary keys and values are properly normalized strings', () => {
  const dictPath = path.join(__dirname, '..', 'data', 'pl_en.json');
  const dict = JSON.parse(fs.readFileSync(dictPath, 'utf8'));

  for (const [key, val] of Object.entries(dict)) {
    assert.equal(typeof key, 'string');
    assert.equal(typeof val, 'string');
    assert.ok(key.length > 0, 'Key must not be empty');
    assert.ok(val.length > 0, 'Value must not be empty');
    assert.equal(key, key.trim(), `Key "${key}" should be trimmed`);
    assert.equal(val, val.trim(), `Val "${val}" should be trimmed`);
    assert.equal(key, key.toLowerCase(), `Key "${key}" should be lowercase`);
  }
});

test('Essential vocabulary words are present in offline dictionary', () => {
  const dictPath = path.join(__dirname, '..', 'data', 'pl_en.json');
  const dict = JSON.parse(fs.readFileSync(dictPath, 'utf8'));

  const coreWords = ['pies', 'kot', 'dom', 'książka', 'szkoła', 'woda', 'chleb', 'samochód'];
  for (const w of coreWords) {
    assert.ok(dict[w], `Core word "${w}" should be in offline dictionary`);
  }
});
