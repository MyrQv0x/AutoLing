# AutoLing

A Chrome extension (Manifest V3) that answers vocabulary exercises on [instaling.pl](https://instaling.pl/). It reads the Polish prompt, finds the English word and types it into the answer field.

<img src="docs/popup.png" width="336" alt="AutoLing popup with 412 learned words and 92% correct answers">

The site may not allow automated answers. Use it at your own risk.

## Features

- Learns from the site, so the answers come from your own exercises.
- Small offline Polish-English dictionary as a fallback for words it has not learned yet, with a Polish stemmer for inflected forms.
- Online translation fallback for words that are not found locally.
- Saves the correct answer from the site's feedback, per word and example sentence, in `chrome.storage.local`.
- Retries after synonym, typo and letter case feedback.
- Types key by key with a random delay.

The online fallback sends the unknown Polish word to Google Translate and MyMemory.

## Install

1. Clone or download this repository.
2. Open `chrome://extensions` (or `edge://extensions`, `brave://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the repository folder.

## Popup

| Control | What it does |
|---|---|
| Answer automatically | Finds the question and types the answer |
| Dry run | Finds the answer and logs it, but does not type it |
| Translate new words online | Uses online translation for words not found locally |
| Answer this word | Answers the current question once |
| Export | Downloads the learned words as a JSON file |
| Import | Adds words from an exported file. It opens the popup in a tab first, because the file picker closes the popup. |
| Delete | Deletes the learned words |

## Configuration

Page selectors and typing delays are in `src/config.js`. If instaling.pl changes its layout, update `SELECTORS` there.

## Development

There are no dependencies. You need Node.js to run the tests and Python 3 to build the zip.

```bash
npm test
npm run export:zip
```

```text
src/config.js       selectors, delays, storage keys
src/db.js           learned words and dictionary lookup
src/translator.js   stemmer, translation, spelling variants
src/typer.js        keystroke simulation
src/content.js      question detection and feedback handling
src/background.js   service worker
src/popup.*         popup interface
data/pl_en.json     offline dictionary
```

## License

GPL-3.0. See [LICENSE](LICENSE).
