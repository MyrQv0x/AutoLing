
const SafeEvent = typeof Event !== 'undefined'
  ? Event
  : class MockEvent {
      constructor(type, init = {}) {
        this.type = type;
        Object.assign(this, init);
      }
    };

const SafeKeyboardEvent = typeof KeyboardEvent !== 'undefined'
  ? KeyboardEvent
  : class MockKeyboardEvent extends SafeEvent {
      constructor(type, init = {}) {
        super(type, init);
        for (const [key, val] of Object.entries(init)) {
          try {
            if (!(key in this)) {
              this[key] = val;
            }
          } catch (e) {
          }
        }
      }
    };

const SafeInputEvent = typeof InputEvent !== 'undefined'
  ? InputEvent
  : class MockInputEvent extends SafeEvent {
      constructor(type, init = {}) {
        super(type, init);
        for (const [key, val] of Object.entries(init)) {
          try {
            if (!(key in this)) {
              this[key] = val;
            }
          } catch (e) {
          }
        }
      }
    };

class HumanTyper {
  constructor(config = (typeof AutoLingConfig !== 'undefined' ? AutoLingConfig : null)) {
    this.config = config || {
      TYPING_SPEED: {
        MIN_DELAY_MS: 40,
        MAX_DELAY_MS: 120,
        PUNCTUATION_PAUSE_MS: 150,
        INITIAL_FOCUS_PAUSE_MS: 180,
      },
    };
    this.isTyping = false;
    this._abortRequested = false;
  }

  _sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  _getRandomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  cancel() {
    this._abortRequested = true;
    this.isTyping = false;
  }

  getCharEventDetails(char) {
    const codePoint = char.charCodeAt(0);
    const isUpper = char >= 'A' && char <= 'Z';
    const isLower = char >= 'a' && char <= 'z';
    const isDigit = char >= '0' && char <= '9';

    let code = 'Unidentified';
    let keyCode = codePoint;
    let charCode = codePoint;
    let shiftKey = isUpper;

    if (isLower || isUpper) {
      const upperChar = char.toUpperCase();
      code = `Key${upperChar}`;
      keyCode = upperChar.charCodeAt(0);
    } else if (isDigit) {
      code = `Digit${char}`;
      keyCode = codePoint;
    } else {
      switch (char) {
        case ' ':
          code = 'Space';
          keyCode = 32;
          break;
        case '-':
        case '_':
          code = 'Minus';
          keyCode = 189;
          shiftKey = char === '_';
          break;
        case '\'':
        case '"':
          code = 'Quote';
          keyCode = 222;
          shiftKey = char === '"';
          break;
        case '.':
          code = 'Period';
          keyCode = 190;
          break;
        case ',':
          code = 'Comma';
          keyCode = 188;
          break;
        case '?':
          code = 'Slash';
          keyCode = 191;
          shiftKey = true;
          break;
        case '!':
          code = 'Digit1';
          keyCode = 49;
          shiftKey = true;
          break;
        default:
          code = 'Unidentified';
          keyCode = codePoint;
          break;
      }
    }

    return {
      key: char,
      code,
      keyCode,
      which: keyCode,
      charCode,
      shiftKey,
    };
  }

  async typeText(inputEl, text, options = {}) {
    if (!inputEl || typeof text !== 'string') return false;
    if (this.isTyping) {
      this.cancel();
      await this._sleep(30);
    }

    this.isTyping = true;
    this._abortRequested = false;

    const minDelay = options.minDelay ?? this.config.TYPING_SPEED.MIN_DELAY_MS;
    const maxDelay = options.maxDelay ?? this.config.TYPING_SPEED.MAX_DELAY_MS;
    const focusPause = options.focusPause ?? this.config.TYPING_SPEED.INITIAL_FOCUS_PAUSE_MS;
    const punctuationPause = options.punctuationPause ?? this.config.TYPING_SPEED.PUNCTUATION_PAUSE_MS;

    try {
      if (typeof inputEl.focus === 'function') {
        inputEl.focus();
      }

      await this._sleep(this._getRandomInt(Math.max(1, focusPause - 40), focusPause + 40));
      if (this._abortRequested) return false;

      if (typeof inputEl.setRangeText === 'function' && inputEl.value && inputEl.value.length > 0) {
        inputEl.setRangeText('', 0, inputEl.value.length, 'end');
        try {
          inputEl.dispatchEvent(new SafeInputEvent('input', {
            inputType: 'deleteContentBackward',
            bubbles: true,
            cancelable: false,
          }));
        } catch (e) {
          inputEl.dispatchEvent(new SafeEvent('input', { bubbles: true, cancelable: false }));
        }
      }

      for (let i = 0; i < text.length; i++) {
        if (this._abortRequested) return false;

        const char = text[i];
        const eventInfo = this.getCharEventDetails(char);

        const keydownEvent = new SafeKeyboardEvent('keydown', {
          key: eventInfo.key,
          code: eventInfo.code,
          keyCode: eventInfo.keyCode,
          which: eventInfo.which,
          charCode: 0,
          shiftKey: eventInfo.shiftKey,
          bubbles: true,
          cancelable: true,
          composed: true,
        });
        inputEl.dispatchEvent(keydownEvent);

        const keypressEvent = new SafeKeyboardEvent('keypress', {
          key: eventInfo.key,
          code: eventInfo.code,
          keyCode: eventInfo.charCode,
          which: eventInfo.charCode,
          charCode: eventInfo.charCode,
          shiftKey: eventInfo.shiftKey,
          bubbles: true,
          cancelable: true,
          composed: true,
        });
        inputEl.dispatchEvent(keypressEvent);

        try {
          const beforeInputEvent = new SafeInputEvent('beforeinput', {
            data: char,
            inputType: 'insertText',
            bubbles: true,
            cancelable: true,
            composed: true,
          });
          inputEl.dispatchEvent(beforeInputEvent);
        } catch (e) {
        }

        if (typeof inputEl.setRangeText === 'function') {
          const start = inputEl.selectionStart ?? (inputEl.value ? inputEl.value.length : 0);
          const end = inputEl.selectionEnd ?? start;
          inputEl.setRangeText(char, start, end, 'end');
        }

        try {
          const inputEvent = new SafeInputEvent('input', {
            data: char,
            inputType: 'insertText',
            bubbles: true,
            cancelable: false,
            composed: true,
          });
          inputEl.dispatchEvent(inputEvent);
        } catch (e) {
          inputEl.dispatchEvent(new SafeEvent('input', { bubbles: true, cancelable: false }));
        }

        const keyupEvent = new SafeKeyboardEvent('keyup', {
          key: eventInfo.key,
          code: eventInfo.code,
          keyCode: eventInfo.keyCode,
          which: eventInfo.which,
          charCode: 0,
          shiftKey: eventInfo.shiftKey,
          bubbles: true,
          cancelable: true,
          composed: true,
        });
        inputEl.dispatchEvent(keyupEvent);

        let delay = this._getRandomInt(minDelay, maxDelay);
        if (char === ' ' || char === ',' || char === '.' || char === '-') {
          delay += punctuationPause;
        }

        await this._sleep(delay);
      }

      inputEl.dispatchEvent(new SafeEvent('change', { bubbles: true }));

      return true;
    } finally {
      this.isTyping = false;
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = HumanTyper;
} else if (typeof window !== 'undefined') {
  window.HumanTyper = HumanTyper;
}
