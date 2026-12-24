// The page. Everything lives in [state], in memory only: no storage, no request, nothing in the address (README, "Privacy").
import qrcode from '../vendor/qrcode-generator/qrcode.mjs';
import { DOCUMENTS, FORMS } from './content.js';
import { chosen, dateToCode, encode, isDate, MAX_COUNT, REPEATABLE, sensitiveForms, typedCode } from './folder.js';
import { LANGUAGES, TEXTS } from './texts.js';

// What the person comes for. The first three of a folder exclude each other: an application is either the first or a renewal.
const OCCASIONS = [
  { id: 'HA', title: 'Grundsicherungsgeld zum ersten Mal', hint: 'Erstantrag, früher Bürgergeld' },
  { id: 'WBA', title: 'Grundsicherungsgeld verlängern', hint: 'Weiterbewilligung' },
  { id: 'KG1', title: 'Kindergeld', hint: 'Antrag KG 1, eine Anlage pro Kind' },
  { id: 'annexes', title: 'Nur Anlagen nachreichen', hint: 'Zu einem laufenden Antrag', small: true },
  { id: 'ANE', title: 'Abwesenheit melden', hint: 'Zum Beispiel Urlaub', small: true },
];
const BASIC = ['HA', 'WBA', 'annexes'];

// Needed according to the rules of the official forms (the app's form.json, "annexes"); housing costs because nearly everybody has them.
const TYPICAL = { HA: ['VM', 'EK', 'KDU'], WBA: ['VM'], annexes: [] };
const DETAILS = {
  HA: ['Was gehört zum Erstantrag?', 'Was fast immer nötig ist, ist schon angehakt.'],
  WBA: ['Was gehört zur Weiterbewilligung?', 'Was immer nötig ist, ist schon angehakt. Anlagen kommen dazu, wenn sich etwas geändert hat.'],
  annexes: ['Welche Anlagen?', 'Sie kommen in der App zu dem Antrag, der dort schon offen ist.'],
};
const ANNEXES = [
  ['Geld und Wohnung', { VM: 'Bei jedem Antrag', EK: 'Für jede Person ab 15 Jahren', KDU: 'Kosten für Wohnung und Heizung' }],
  ['Wer wohnt noch dort?', {
    KI: 'Eine Anlage pro Kind', WEP: 'Partner oder Kinder bis 24',
    HG: 'Zum Beispiel Großeltern', VE: 'Zusammen, aber nicht verwandt',
  }],
  ['Trifft etwas davon zu?', {
    SV: 'Privat, freiwillig oder nicht versichert', UH1: 'Getrennt oder geschieden', UH2: 'Schwanger und nicht verheiratet',
    UH3: 'Ein Elternteil lebt woanders', MEB: 'Aus medizinischen Gründen', BB: 'Zum Beispiel für den Umgang mit Kindern',
  }],
];
const ANNEX_CODES = ANNEXES.flatMap(([, codes]) => Object.keys(codes));
const FIELDS = [
  { id: 'firstName', label: 'Vorname', width: 4 },
  { id: 'lastName', label: 'Nachname', width: 4 },
  { id: 'birthDate', label: 'Geburtsdatum', type: 'past', width: 4 },
  { id: 'street', label: 'Straße', width: 5 },
  { id: 'houseNumber', label: 'Hausnummer', max: 10, width: 2 },
  { id: 'postalCode', label: 'Postleitzahl', type: 'postalCode', width: 2 },
  { id: 'city', label: 'Ort', width: 3 },
];
const DUE = { id: 'due', label: 'Abgeben bis', type: 'future' };
const DUE_CHOICES = [['in 1 Woche', 7], ['in 2 Wochen', 14], ['in 4 Wochen', 28]];
// Shared PCs: after nine minutes without a touch the page asks, a minute later it deletes.
const IDLE_MS = 9 * 60_000;
const ANSWER_MS = 60_000;

const $ = (id) => document.getElementById(id);
/** [basic]: which of BASIC is chosen. [byHand]: the annexes the advisor has decided about, which no default changes any more. */
const empty = () => ({ counts: {}, basic: null, byHand: new Set(), values: {}, language: 'de', view: 'forms' });
let state = empty();
let idleTimer;
let lastTouch = Date.now();

const isEmptyState = () => chosen(state.counts).length === 0 && !state.basic && Object.values(state.values).every((v) => !v);
const folder = () => ({ counts: state.counts, person: state.values, due: state.values.due });
const formName = (code) => (code === 'KIND' ? 'Kind' : code);
const times = (count) => (count > 1 ? `× ${count}` : '');

function element(tag, { className, text, lang, dir } = {}, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  if (lang) node.lang = lang;
  if (dir) node.dir = dir;
  node.append(...children);
  return node;
}

/** An SVG, so that the code is sharp at every size and on paper. */
function qrCode(text) {
  // Its default keeps one byte per letter and breaks names such as Şahin.
  qrcode.stringToBytes = (value) => Array.from(new TextEncoder().encode(value));
  const code = qrcode(0, 'M');
  code.addData(text, 'Byte');
  code.make();
  const size = code.getModuleCount();
  const quiet = 4;
  let path = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) if (code.isDark(y, x)) path += `M${x + quiet} ${y + quiet}h1v1h-1z`;
  }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${size + 2 * quiet} ${size + 2 * quiet}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'QR-Code mit der Antragsmappe');
  const dark = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  dark.setAttribute('d', path);
  svg.append(dark);
  return svg;
}

// ---- Steps 1 and 2 ----

const tiles = new Map();
const rows = new Map();
let childCount;

function describe(row, { code, title, hint }) {
  if (code) row.querySelector('.code').textContent = formName(code);
  row.querySelector('strong').textContent = title;
  row.querySelector('small').textContent = hint;
}

function stepper(code, title, least) {
  const node = $('tpl-stepper').content.firstElementChild.cloneNode(true);
  const [less, more] = [node.querySelector('.less'), node.querySelector('.more')];
  less.setAttribute('aria-label', `${title}: eine weniger`);
  more.setAttribute('aria-label', `${title}: eine mehr`);
  less.addEventListener('click', () => decide(code, (state.counts[code] ?? 0) - 1));
  more.addEventListener('click', () => decide(code, (state.counts[code] ?? 0) + 1));
  node.update = () => {
    const count = state.counts[code] ?? 0;
    node.querySelector('output').textContent = count;
    less.disabled = count <= least;
    more.disabled = count >= MAX_COUNT;
  };
  return node;
}

function occasionTile({ id, title, hint, small }) {
  const tile = $('tpl-tile').content.firstElementChild.cloneNode(true);
  describe(tile, { title, hint });
  tile.classList.toggle('small', Boolean(small));
  tile.querySelector('input').addEventListener('change', (event) => choose(id, event.target.checked));
  tiles.set(id, tile);
  return tile;
}

function annexRow([code, hint]) {
  const isCounted = REPEATABLE.includes(code);
  const row = $(isCounted ? 'tpl-counted' : 'tpl-annex').content.firstElementChild.cloneNode(true);
  const title = FORMS[code].title.de;
  describe(row, { code, title, hint });
  if (isCounted) {
    const count = stepper(code, title, 0);
    row.append(count);
    row.update = count.update;
  } else {
    row.querySelector('input').addEventListener('change', (event) => decide(code, event.target.checked ? 1 : 0));
  }
  rows.set(code, row);
  return row;
}

const inputs = new Map();

function field({ id, label, type, max = 60, width = 12 }) {
  const input = element('input');
  input.type = 'text';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.maxLength = max;
  if (type) input.inputMode = 'numeric';
  if (type === 'past' || type === 'future') {
    input.placeholder = 'TT.MM.JJJJ';
    input.maxLength = 10;
  }
  if (type === 'postalCode') input.maxLength = 5;
  const error = element('span', { className: 'error' });
  error.id = `error-${id}`;
  error.hidden = true;
  input.setAttribute('aria-describedby', error.id);
  input.addEventListener('input', () => {
    if (input.placeholder && document.activeElement === input) input.value = withDots(input.value, state.values[id] ?? '');
    state.values[id] = input.value;
    showError(id, null);
    render();
  });
  input.addEventListener('blur', () => showError(id, errorOf(type, input.value)));
  inputs.set(id, { input, error });
  const node = element('label', { className: `field w${width}`, text: label }, input, error);
  return node;
}

/** The dots come by themselves while typing: 01011990 becomes 01.01.1990. Deleting stays possible. */
function withDots(text, before) {
  if (text.length < before.length) return text;
  const digits = text.replace(/\D/g, '').slice(0, 8);
  if (/^\d{1,2}\.$|^\d{1,2}\.\d{1,2}\.$/.test(text)) return text.split('.').map((part, i, all) => (i < all.length - 1 ? part.padStart(2, '0') : part)).join('.');
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('.');
}

function errorOf(type, value) {
  if (!value) return null;
  if (type === 'postalCode') return /^\d{5}$/.test(value) ? null : 'Bitte 5 Ziffern';
  if (type !== 'past' && type !== 'future') return null;
  if (!isDate(value)) return 'Bitte TT.MM.JJJJ';
  const now = new Date();
  const today = String(now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate());
  if (type === 'past' && dateToCode(value) > today) return 'Liegt in der Zukunft';
  if (type === 'future' && dateToCode(value) < today) return 'Liegt in der Vergangenheit';
  return null;
}

function showError(id, message) {
  const { input, error } = inputs.get(id);
  error.textContent = message ?? '';
  error.hidden = !message;
  input.setAttribute('aria-invalid', String(Boolean(message)));
}

function setCount(code, count) {
  if (count > 0) state.counts[code] = Math.min(count, MAX_COUNT);
  else delete state.counts[code];
}

/** The advisor's own word about an annex. It outlasts every default. */
function decide(code, count) {
  state.byHand.add(code);
  setCount(code, count);
  // The same children, so nobody counts them twice. The advisor can still set another number.
  if (code === 'KI' && state.counts.KG1 && !state.byHand.has('KIND')) setCount('KIND', Math.max(1, count));
  render();
}

function choose(id, isOn) {
  if (BASIC.includes(id)) {
    state.basic = isOn ? id : null;
    setCount('HA', id === 'HA' && isOn ? 1 : 0);
    setCount('WBA', id === 'WBA' && isOn ? 1 : 0);
    if (!isOn) state.byHand = new Set([...state.byHand].filter((code) => !ANNEX_CODES.includes(code)));
    for (const code of ANNEX_CODES) {
      if (!isOn || !state.byHand.has(code)) setCount(code, isOn && TYPICAL[id].includes(code) ? 1 : 0);
    }
  } else {
    setCount(id, isOn ? 1 : 0);
    if (id === 'KG1') {
      setCount('KIND', isOn ? Math.max(1, state.counts.KI ?? 0) : 0);
      state.byHand.delete('KIND');
    }
  }
  render();
}

function choice(text, onClick, { lang } = {}) {
  const button = element('button', { text, lang });
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

function dateIn(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return [date.getDate(), date.getMonth() + 1].map((n) => String(n).padStart(2, '0')).concat(date.getFullYear()).join('.');
}

function buildWork() {
  $('occasions').append(...OCCASIONS.map(occasionTile));
  $('annexes').append(...ANNEXES.map(([label, codes]) => element('div', {}, element('h3', { text: label }), ...Object.entries(codes).map(annexRow))));
  childCount = stepper('KIND', 'Kinder', 1);
  $('children').append(childCount);
  $('fields').append(...FIELDS.map(field));
  $('due').append(field(DUE));
  $('due-choices').append(...DUE_CHOICES.map(([label, days]) => choice(label, () => {
    state.values.due = dateIn(days);
    inputs.get('due').input.value = state.values.due;
    showError('due', null);
    render();
  })));
  for (const language of LANGUAGES) {
    for (const place of ['language', 'languages']) {
      const button = choice(TEXTS[language].name, () => setLanguage(language), { lang: language });
      button.dataset.language = language;
      $(place).append(button);
    }
  }
  for (const id of inputs.keys()) {
    inputs.get(id).input.addEventListener('keydown', (event) => event.key === 'Enter' && forward());
  }
  for (const button of $('steps').querySelectorAll('button')) button.addEventListener('click', () => go(button.dataset.view));
}

function setLanguage(language) {
  state.language = language;
  render();
}

// ---- Drawing the state ----

const VIEWS = ['forms', 'person', 'code'];
let shownForms = [];

function render() {
  const { counts, values, view } = state;
  const forms = chosen(counts);
  const secret = sensitiveForms(counts);
  const name = secret.length ? '' : [values.firstName, values.lastName].map((v) => v?.trim()).filter(Boolean).join(' ');
  const code = encode(folder());
  const due = isDate(values.due) ? values.due : '';

  for (const [id, tile] of tiles) {
    const isOn = id === 'annexes' ? state.basic === id : counts[id] > 0;
    tile.classList.toggle('on', isOn);
    tile.querySelector('input').checked = isOn;
  }
  for (const [formCode, row] of rows) {
    const isOn = counts[formCode] > 0;
    row.classList.toggle('on', isOn);
    const box = row.querySelector('input');
    if (box) box.checked = isOn;
    row.update?.();
  }
  $('children').hidden = !counts.KG1;
  childCount.update();
  $('details').hidden = !state.basic;
  if (state.basic) [$('details-title').textContent, $('details-hint').textContent] = DETAILS[state.basic];

  setText('private', secret.length ? privateText(secret) : '');
  $('fields').hidden = secret.length > 0;
  mark($('language'));
  mark($('languages'));

  setText('slip-name', name && `für ${name}`);
  setText('slip-due', due && `Abgeben bis ${due}`);
  $('slip-empty').hidden = forms.length > 0;
  $('slip-forms').replaceChildren(...forms.map(([formCode, count]) => {
    const line = element('li', {}, element('b', { text: formName(formCode) }), element('span', { text: FORMS[formCode].title.de }), element('strong', { text: times(count) }));
    if (!shownForms.includes(formCode)) line.className = 'new';
    return line;
  }));
  shownForms = forms.map(([formCode]) => formCode);
  const total = forms.reduce((sum, [, count]) => sum + count, 0);
  $('count').textContent = total === 0 ? '' : total === 1 ? '1 Formular' : `${total} Formulare`;
  $('next').textContent = view === 'person' ? 'Code zeigen' : 'Weiter';
  $('next').disabled = !code;
  $('wipe').disabled = isEmptyState();

  if (code) {
    renderPerson(forms, code, name, due);
    renderSheet(forms, code, name, due);
  } else {
    for (const id of ['sheet', 'person-qr', 'person-forms', 'person-typed']) $(id).replaceChildren();
  }
  for (const button of $('steps').querySelectorAll('button')) {
    const step = button.dataset.view;
    button.disabled = !code && step !== 'forms';
    button.classList.toggle('done', VIEWS.indexOf(step) < VIEWS.indexOf(view));
    if (step === view) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  }
  $('work').hidden = view !== 'forms' && view !== 'person';
  for (const id of [...VIEWS, 'gone']) $(`view-${id}`).hidden = view !== id;
  restartIdle();
}

function mark(group) {
  for (const button of group.children) button.setAttribute('aria-pressed', String(button.dataset.language === state.language));
}

function setText(id, text) {
  $(id).textContent = text || '';
  $(id).hidden = !text;
}

function privateText(secret) {
  const what = secret.length > 1 ? 'Die Anlagen MEB und UH2 sagen etwas über die Gesundheit.'
    : secret[0] === 'MEB' ? 'Anlage MEB sagt etwas über eine Krankheit.' : 'Anlage UH2 sagt etwas über eine Schwangerschaft.';
  return `Ohne Namen. ${what} Damit ein fotografierter Code nichts verrät, stehen Name, Geburtsdatum und Anschrift nicht darin.`;
}

/** The view turned to the person, in their language. */
function renderPerson(forms, code, name, due) {
  const { language, values } = state;
  const text = TEXTS[language];
  const isNamed = sensitiveForms(state.counts).length === 0;
  $('person').lang = language;
  $('person').dir = text.dir;
  $('person-title').textContent = text.title;
  $('person-steps').replaceChildren(...text.steps.map((step, i) => element('li', {}, element('b', { text: i + 1 }), element('span', { text: step }))));
  $('person-forms').replaceChildren(...forms.map(([formCode, count]) => element('li', {},
    element('b', { text: formName(formCode), dir: 'ltr' }), element('span', { text: FORMS[formCode].title[language] }), ...(count > 1 ? [element('b', { text: times(count) })] : []))));
  const parts = [
    text.parts.forms,
    name && text.parts.name,
    isNamed && isDate(values.birthDate) && text.parts.birthDate,
    isNamed && (values.street || values.postalCode || values.city) && text.parts.address,
    due && text.parts.due,
  ];
  $('person-contains').textContent = `${text.contains}: ${parts.filter(Boolean).join(' · ')}`;
  $('person-qr').replaceChildren(qrCode(code));
  $('person-typed').replaceChildren(`${text.typed} `, element('strong', { text: typedCode(state.counts), dir: 'ltr' }));
}

/** The printed sheet: German for the office and the advisor, next to it the person's language. */
function renderSheet(forms, code, name, due) {
  const { language } = state;
  const de = TEXTS.de;
  const own = language === 'de' ? null : TEXTS[language];
  const inOwn = (tag, text, className) => (own ? [element(tag, { text, className, lang: language, dir: own.dir })] : []);
  const heading = (key) => element('h2', {}, element('span', { text: de[key].replace('{date}', due) }), ...inOwn('span', own?.[key].replace('{date}', due)));
  const documents = [...new Set(forms.flatMap(([formCode]) => FORMS[formCode].documents))];

  const sheet = [
    element('header', {}, element('div', {}, element('h1', { text: de.title }), element('p', { text: name })), ...inOwn('div', own?.title, 'other')),
    element('div', { className: 'scan' },
      element('div', { className: 'qr' }, qrCode(code)),
      element('ol', {},
        ...de.steps.map((step, i) => element('li', {}, element('b', { text: i + 1 }), element('div', {}, ...inOwn('span', own?.steps[i], 'own'), element('span', { text: step, className: own ? '' : 'own' })))),
        element('li', {}, element('b'), element('div', { text: 'Ohne Kamera: ' }, element('strong', { text: typedCode(state.counts) }))))),
    element('section', {}, heading(due ? 'fillInBy' : 'fillIn'),
      ...forms.map(([formCode, count]) => element('div', { className: 'row' },
        element('strong', { text: formName(formCode) }),
        element('span', { text: `${FORMS[formCode].title.de} ${times(count)}` }),
        ...inOwn('span', `${FORMS[formCode].title[language]} ${times(count)}`)))),
    ...(documents.length ? [element('section', {}, heading('documents'),
      ...documents.map((id) => element('div', { className: 'row document' },
        element('i'), element('span', { text: DOCUMENTS[id].de }), ...inOwn('span', DOCUMENTS[id][language]))))] : []),
    element('footer', {}, element('div', { text: 'Keine Behörde. Was nötig ist, entscheidet das Amt.' }), element('div', { className: 'stamp', text: 'Stempel oder Telefon der Beratung' })),
  ];
  $('sheet').className = own ? 'sheet' : 'sheet single';
  $('sheet').replaceChildren(...sheet);
}

// ---- Moving on, and deleting ----

function show(view) {
  state.view = view;
  render();
  window.scrollTo(0, 0);
  $(`view-${view}`).querySelector('h1').focus();
}

/** To another step. The browser's own "Back" goes back one step too; the history holds nothing but the name of the step. */
function go(view) {
  if (view === state.view || (view !== 'forms' && !encode(folder()))) return;
  if (view === 'code' && !checkFields()) return;
  history.pushState({ view }, '');
  show(view);
}

/** An unfinished date would be missing in the code without a word, so it has to be finished or cleared first. */
function checkFields() {
  const wrong = [...FIELDS, DUE].filter(({ id, type }) => {
    const isHidden = id !== 'due' && $('fields').hidden;
    const message = isHidden ? null : errorOf(type, state.values[id]);
    showError(id, message);
    return message;
  });
  if (wrong.length === 0) return true;
  if (state.view !== 'person') go('person');
  inputs.get(wrong[0].id).input.focus();
  return false;
}

function forward() {
  go(VIEWS[VIEWS.indexOf(state.view) + 1]);
}

window.addEventListener('popstate', (event) => {
  const view = event.state?.view ?? 'forms';
  show(VIEWS.includes(view) && (view === 'forms' || encode(folder())) ? view : 'forms');
});

/** Drops everything about the person: the state, the fields, both codes and the sheet. */
function wipe() {
  state = empty();
  for (const { input } of inputs.values()) input.value = '';
  for (const id of inputs.keys()) showError(id, null);
  if ($('idle').open) $('idle').close();
  show('gone');
}

const actions = {
  forward,
  back: () => go(VIEWS[VIEWS.indexOf(state.view) - 1]),
  next: () => show('forms'),
  wipe,
  print: () => window.print(),
  stay: () => $('idle').close(),
};
document.addEventListener('click', (event) => actions[event.target.closest('[data-action]')?.dataset.action]?.());

function restartIdle() {
  lastTouch = Date.now();
  clearTimeout(idleTimer);
  if (isEmptyState()) return;
  idleTimer = setTimeout(() => {
    if (!$('idle').open) $('idle').showModal();
    idleTimer = setTimeout(wipe, ANSWER_MS);
  }, IDLE_MS);
}
for (const event of ['pointerdown', 'keydown', 'input']) document.addEventListener(event, restartIdle);
// Timers stand still while the PC sleeps.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !isEmptyState() && Date.now() - lastTouch > IDLE_MS + ANSWER_MS) wipe();
});

// The browser keeps a page it left and brings it back with "Back", filled in as it was.
window.addEventListener('pageshow', (event) => event.persisted && wipe());

if (window.top === window.self) {
  buildWork();
  render();
} else {
  // Never inside another site's frame.
  document.body.replaceChildren();
}
