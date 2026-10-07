const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

test('All extension scripts have valid JavaScript syntax and parse without error', () => {
  const scripts = [
    'src/config.js',
    'src/db.js',
    'src/typer.js',
    'src/translator.js',
    'src/content.js',
    'src/background.js',
    'src/popup.js',
  ];

  for (const relPath of scripts) {
    const fullPath = path.join(__dirname, '..', relPath);
    assert.ok(fs.existsSync(fullPath), `${relPath} should exist`);
    const code = fs.readFileSync(fullPath, 'utf8');

    assert.doesNotThrow(() => {
      new vm.Script(code, { filename: relPath });
    }, `Script ${relPath} must have valid syntax and parse without errors`);
  }
});
