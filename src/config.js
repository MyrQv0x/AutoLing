const Config = {
  DRY_RUN: false,
  AUTO_ASSIST: true,
  AUTO_TRANSLATE_UNKNOWN: true,
  ALLOW_ONLINE_TRANSLATION: true,
  CONFIDENCE_THRESHOLD: 'EXACT',

  TYPING_SPEED: {
    MIN_DELAY_MS: 40,
    MAX_DELAY_MS: 120,
    PUNCTUATION_PAUSE_MS: 150,
    INITIAL_FOCUS_PAUSE_MS: 180,
  },

  OBSERVER_DEBOUNCE_MS: 150,

  STORAGE_KEYS: {
    WORDS: 'autoling_words_db',
    SETTINGS: 'autoling_settings',
  },

  SELECTORS: {
    PROMPT_WORD: [
      '#question > div.caption > div.translations',
      '#question .translations',
      '#question > div.word_data > div.translation',
      '#question .translation',
      '.translations',
      '.translation'
    ],
    SENTENCE: [
      '#question > div.usage_example',
      '#question .usage_example',
      '.usage_example'
    ],
    INPUT_FIELD: [
      '#answer',
      'input[name="answer"]',
      '#answer_input'
    ],
    CHECK_BUTTON: [
      '#check',
      '#check_button',
      'button#check'
    ],
    NEXT_BUTTON: [
      '#nextword',
      '#next_word',
      '#next_word_button',
      'button#nextword',
      '.btn-next',
      '.next_word',
      '#answer_page #nextword',
      '#answer_page .button'
    ],
    FEEDBACK_PAGE: [
      '#answer_page',
      '#check_feedback',
      '.answer_result'
    ],
    CANONICAL_WORD: [
      '#word',
      '#answer_page #word',
      '#check_feedback .correct_word',
      '.correct_answer'
    ],
    CORRECT_INDICATOR: [
      '.correct',
      '.green',
      '#answer_page.correct',
      '#check_feedback.correct'
    ],
    WRONG_INDICATOR: [
      '.wrong',
      '.red',
      '#answer_page.wrong',
      '#check_feedback.wrong'
    ],
    NEW_WORD_FORM: [
      '#new_word_form'
    ],
    DONT_KNOW_NEW: [
      '#dont_know_new',
      '#skip'
    ],
    SESSION_RESULT: [
      '#session_result'
    ],
    START_SESSION_BTN: [
      '#start_session_button',
      '#continue_session_button'
    ],
    SYNONYM_INDICATOR: [
      '.synonim',
      '#synonim',
      '.synonym',
      '#synonym',
      '#answer_page.synonim',
      '#check_feedback.synonim',
      '#answer_result.synonim',
      '.answer_result .synonim',
      '#answer_page .synonim',
      '.answer_synonym',
      '.wrong_synonym'
    ],
    TYPO_INDICATOR: [
      '.literowka',
      '#literowka',
      '.typo',
      '#typo',
      '#answer_page.literowka',
      '#check_feedback.literowka',
      '#answer_result.literowka',
      '.answer_result .literowka',
      '#answer_page .literowka',
      '.answer_literowka',
      '.wrong_literowka'
    ],
    WRONG_CASE_INDICATOR: [
      '.zla_wielkosc_liter',
      '#zla_wielkosc_liter',
      '.wrong_case',
      '#wrong_case',
      '#answer_page.zla_wielkosc_liter',
      '#check_feedback.zla_wielkosc_liter',
      '#answer_result.zla_wielkosc_liter',
      '.answer_result .zla_wielkosc_liter',
      '#answer_page .zla_wielkosc_liter',
      '.answer_wrong_case',
      '.case_error'
    ],
  },
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Config;
} else if (typeof window !== 'undefined') {
  window.AutoLingConfig = Config;
}
