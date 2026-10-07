const test = require('node:test');
const assert = require('node:assert/strict');
const HumanTyper = require('../src/typer.js');

function createMockInput() {
  let internalValue = '';
  let valueDirectlyAssigned = false;
  const events = [];

  const inputEl = {
    selectionStart: 0,
    selectionEnd: 0,
    focused: false,

    focus() {
      this.focused = true;
    },

    setRangeText(replacement, start, end, selectMode) {
      const before = internalValue.slice(0, start);
      const after = internalValue.slice(end);
      internalValue = before + replacement + after;
      this.selectionStart = start + replacement.length;
      this.selectionEnd = this.selectionStart;
    },

    dispatchEvent(event) {
      events.push({
        type: event.type,
        key: event.key,
        code: event.code,
        charCode: event.charCode,
        keyCode: event.keyCode,
        data: event.data,
        inputType: event.inputType,
      });
      return true;
    },

    get value() {
      return internalValue;
    },

    set value(v) {
      valueDirectlyAssigned = true;
      internalValue = v;
    },

    getEvents() {
      return events;
    },

    wasDirectValueAssigned() {
      return valueDirectlyAssigned;
    },
  };

  return inputEl;
}

test('HumanTyper maps characters to event parameters', () => {
  const typer = new HumanTyper();

  const charA = typer.getCharEventDetails('a');
  assert.equal(charA.key, 'a');
  assert.equal(charA.code, 'KeyA');
  assert.equal(charA.keyCode, 65);
  assert.equal(charA.shiftKey, false);

  const charUpperB = typer.getCharEventDetails('B');
  assert.equal(charUpperB.key, 'B');
  assert.equal(charUpperB.code, 'KeyB');
  assert.equal(charUpperB.shiftKey, true);

  const charDigit = typer.getCharEventDetails('7');
  assert.equal(charDigit.key, '7');
  assert.equal(charDigit.code, 'Digit7');

  const charSpace = typer.getCharEventDetails(' ');
  assert.equal(charSpace.key, ' ');
  assert.equal(charSpace.code, 'Space');
  assert.equal(charSpace.keyCode, 32);

  const charHyphen = typer.getCharEventDetails('-');
  assert.equal(charHyphen.key, '-');
  assert.equal(charHyphen.code, 'Minus');
});

test('HumanTyper dispatches complete event cycle for each character without .value =', async () => {
  const fastConfig = {
    TYPING_SPEED: {
      MIN_DELAY_MS: 1,
      MAX_DELAY_MS: 2,
      PUNCTUATION_PAUSE_MS: 1,
      INITIAL_FOCUS_PAUSE_MS: 1,
    },
  };

  const typer = new HumanTyper(fastConfig);
  const mockInput = createMockInput();

  const textToType = 'dog';
  const completed = await typer.typeText(mockInput, textToType);

  assert.equal(completed, true);
  assert.equal(mockInput.focused, true, 'Input should be focused');
  assert.equal(mockInput.value, 'dog', 'Input text should match');
  assert.equal(mockInput.wasDirectValueAssigned(), false, 'Direct element.value = must never be called');

  const events = mockInput.getEvents();
  const keydowns = events.filter(e => e.type === 'keydown');
  const keypresses = events.filter(e => e.type === 'keypress');
  const inputs = events.filter(e => e.type === 'input');
  const keyups = events.filter(e => e.type === 'keyup');

  assert.equal(keydowns.length, 3);
  assert.equal(keypresses.length, 3);
  assert.equal(inputs.length, 3);
  assert.equal(keyups.length, 3);

  assert.equal(keydowns[0].key, 'd');
  assert.equal(keypresses[0].key, 'd');
  assert.equal(keyups[0].key, 'd');
});

test('HumanTyper supports cancellation', async () => {
  const typer = new HumanTyper({
    TYPING_SPEED: {
      MIN_DELAY_MS: 50,
      MAX_DELAY_MS: 100,
      PUNCTUATION_PAUSE_MS: 50,
      INITIAL_FOCUS_PAUSE_MS: 50,
    },
  });

  const mockInput = createMockInput();
  const promise = typer.typeText(mockInput, 'supercalifragilistic');

  setTimeout(() => typer.cancel(), 20);

  const completed = await promise;
  assert.equal(completed, false, 'Typing should be cancelled');
  assert.ok(mockInput.value.length < 'supercalifragilistic'.length, 'Should not finish all characters');
});

test('Concurrent typeText calls never interleave characters', async () => {
  const typer = new HumanTyper({
    TYPING_SPEED: {
      MIN_DELAY_MS: 5,
      MAX_DELAY_MS: 10,
      PUNCTUATION_PAUSE_MS: 5,
      INITIAL_FOCUS_PAUSE_MS: 5,
    },
  });

  const mockInput = createMockInput();
  const p1 = typer.typeText(mockInput, 'antiques');
  await new Promise(r => setTimeout(r, 15));
  const p2 = typer.typeText(mockInput, 'antiques');

  const [res1, res2] = await Promise.all([p1, p2]);

  assert.equal(res1, false, 'First call should be aborted by session invalidation');
  assert.equal(res2, true, 'Second call should finish');
  assert.equal(mockInput.value, 'antiques', 'Value must be strictly "antiques" with zero interleaved characters');
});
