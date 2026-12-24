# Behördenhelfer für Beratungsstellen

A page for the PC of a social worker. They tick the forms somebody needs, that person scans a QR code with the Behördenhelfer app, and the forms are there, ready to fill in.

**Test version.** It needs the app from test.11 on; from test.12 on the forms open with the person's details already filled in. The imprint is missing.

## The page
Everything is on one page, and the code on the right changes with every tick:

- **Worum geht es?** What the person comes for. The first application and the renewal exclude each other.
- **Anlagen:** always visible, each with a word about when it is needed. What is always needed is ticked with the application, after the rules in the official forms. Annexes can be chosen without an application too.
- **Angaben zur Person:** name, date of birth, address, hand-in date and language. All optional.
- **Antragsmappe:** the code, the list, "Code groß zeigen" and the sheet to print. It stays in sight while scrolling.

"Code groß zeigen" turns the screen over to the person, in their language. "Zurück" and the browser's own "Back" lead to the page as it was. The history holds only the name of the view.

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
