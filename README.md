# Behördenhelfer für Beratungsstellen

A page for the PC of a social worker. They tick the forms somebody needs, that person scans a QR code with the Behördenhelfer app, and the forms are there, ready to fill in.

**Test version.** It needs the app from test.11 on; from test.12 on the forms open with the person's details already filled in. The imprint is missing.

## The three steps
1. **Anträge:** what the person comes for. Annexes that are always needed are ticked already, after the rules in the official forms; every other one says when it is needed.
2. **Person:** name, date of birth, address, hand-in date and language. All optional.
3. **Code:** the QR code in large, in the person's language, and the sheet to print.

The browser's "Back" goes back one step. Its history holds only the name of the step.

## Privacy
- No account, no server, no storage, no cookies, no statistics. What is typed stays in the browser's memory.
- "Alles löschen", closing the page or ten minutes without a touch delete it.
- The code isn't encrypted, so it holds little: see [FORMAT.md](FORMAT.md).
- Fonts and the QR library are part of this repository. The page loads nothing from anywhere else, and its Content-Security-Policy forbids it.

## Running it
Static files, no build step.

```
npm start      # http://localhost:8080
npm test       # the format and the texts
```

`js/content.js` comes from the app's own texts: `python3 tools/build_content.py <app repository>`.

## Hosting
GitHub Pages: Settings → Pages → Deploy from a branch → `main`, `/ (root)`. Fill in `impressum.html` and have `datenschutz.html` checked first.

## Licences of what is included
- [qrcode-generator](vendor/qrcode-generator) 2.0.4, MIT
- Atkinson Hyperlegible Next, Noto Sans, Noto Sans Arabic, SIL Open Font License 1.1, see [fonts](fonts)
