const test = require('node:test');
const assert = require('node:assert/strict');
const Config = require('../src/config.js');

class MockElement {
  constructor(tag, id = '', className = '', textContent = '') {
    this.tagName = tag.toUpperCase();
    this.id = id;
    this.className = className;
    this.textContent = textContent;
    this.children = [];
    this.style = { display: 'block', visibility: 'visible', opacity: '1' };
  }

  querySelector(selector) {
    if (selector.startsWith('#')) {
      const id = selector.slice(1);
      if (this.id === id) return this;
      for (const child of this.children) {
        const found = child.querySelector(selector);
        if (found) return found;
      }
    } else if (selector.startsWith('.')) {
      const cls = selector.slice(1);
      if (this.className.split(' ').includes(cls)) return this;
      for (const child of this.children) {
        const found = child.querySelector(selector);
        if (found) return found;
      }
    }
    return null;
  }
}

test('Content parser finds prompt and sentence across standard instaling structures', () => {
  const root1 = new MockElement('div');
  const question1 = new MockElement('div', 'question');
  const translations1 = new MockElement('div', '', 'translations', 'samochód');
  const sentence1 = new MockElement('div', '', 'usage_example', 'This is a fast ...');
  const input1 = new MockElement('input', 'answer');
  question1.children.push(translations1, sentence1);
  root1.children.push(question1, input1);

  let foundPrompt = null;
  for (const sel of Config.SELECTORS.PROMPT_WORD) {
    const el = root1.querySelector(sel);
    if (el) {
      foundPrompt = el.textContent;
      break;
    }
  }
  assert.equal(foundPrompt, 'samochód');

  let foundSentence = null;
  for (const sel of Config.SELECTORS.SENTENCE) {
    const el = root1.querySelector(sel);
    if (el) {
      foundSentence = el.textContent;
      break;
    }
  }
  assert.equal(foundSentence, 'This is a fast ...');
  assert.ok(foundSentence.includes('...'), 'Identifies fill-in-the-blank pattern');
});

test('Content parser finds canonical feedback word', () => {
  const root = new MockElement('div');
  const answerPage = new MockElement('div', 'answer_page');
  const wordEl = new MockElement('div', 'word', '', 'car');
  const nextBtn = new MockElement('button', 'nextword', '', 'Dalej');
  answerPage.children.push(wordEl, nextBtn);
  root.children.push(answerPage);

  let canonical = null;
  for (const sel of Config.SELECTORS.CANONICAL_WORD) {
    const el = root.querySelector(sel);
    if (el) {
      canonical = el.textContent;
      break;
    }
  }
  assert.equal(canonical, 'car');

  let next = null;
  for (const sel of Config.SELECTORS.NEXT_BUTTON) {
    const el = root.querySelector(sel);
    if (el) {
      next = el;
      break;
    }
  }
  assert.ok(next);
  assert.equal(next.id, 'nextword');
});
