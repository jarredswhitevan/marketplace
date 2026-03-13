# Marketplace Vehicle Draft Helper (Personal Use)

A lightweight Chrome extension for **personal use only** that helps you import vehicle details from dealership pages and prepare a draft for Facebook Marketplace vehicle listings.

This project is intentionally simple and avoids risky automation patterns:
- No proxy support
- No account rotation
- No captcha bypass
- No stealth plugins / anti-detection systems
- No mass-posting workflow
- No auto-publish

Final publish is always manual.

## What the extension does

1. Scrapes vehicle details from the current dealership vehicle page.
2. Scrapes and deduplicates likely vehicle image URLs.
3. Generates a clean Marketplace-style title.
4. Generates a message-friendly description with a soft appointment CTA.
5. Saves the draft temporarily in `chrome.storage.local`.
6. Opens Facebook Marketplace vehicle create page.
7. Attempts to auto-fill common fields on Facebook.
8. Attempts image upload through the file input if available.
9. Stops before any final publish action.

## Project files

- `manifest.json`
- `popup.html`
- `styles.css`
- `popup.js`
- `content.js`
- `facebook.js`
- `background.js`

## Install in Chrome (Developer Mode)

1. Download or clone this folder locally.
2. Open Chrome and go to `chrome://extensions`.
3. Turn on **Developer mode** (top-right).
4. Click **Load unpacked**.
5. Select this project folder.
6. Pin the extension from the puzzle icon if desired.

## How to use

1. Open a dealership vehicle detail page.
2. Click the extension icon.
3. Click **Import Vehicle From Page**.
4. Review/edit title, price, mileage, and description.
5. Optionally save/update settings in popup.
6. Click **Open Facebook Marketplace**.
7. On Facebook create page, wait a few seconds while autofill tries.
8. Verify every field manually.
9. Click Publish manually only when ready.

## Autofill behavior on Facebook

The content script for Facebook:
- Detects URL containing `/marketplace/create/vehicle`
- Loads draft from `chrome.storage.local`
- Tries to fill title, price, mileage, and description
- Uses retries + mutation observer because Facebook DOM is dynamic
- Attempts file input image upload by fetching image URLs and converting to `File`
- Logs success/failure attempts into local extension log

It does **not** click Publish or submit for you.

## Draft data shape

Stored in `chrome.storage.local` as `draft`:

```json
{
  "title": "",
  "price": "",
  "mileage": "",
  "vin": "",
  "make": "",
  "model": "",
  "trim": "",
  "year": "",
  "description": "",
  "images": [],
  "sourceUrl": "",
  "updatedAt": ""
}
```

## Known limitations

- Dealership websites vary a lot, so some pages will only scrape partially.
- Facebook selectors can change without warning, reducing autofill reliability.
- Remote image fetch/upload may fail due to CORS restrictions.
- Some vehicle detail fields on Facebook may still require manual entry.
- This tool is designed for single-user personal workflow, not high-volume posting.

## Safety reminder

Use responsibly and comply with Facebook Marketplace and dealership site terms. Keep all claims accurate and non-deceptive. Always do a final manual review before publishing.
