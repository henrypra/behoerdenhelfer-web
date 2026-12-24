// The page. Everything lives in [state], in memory only: no storage, no request, nothing in the address (README, "Privacy").
import qrcode from '../vendor/qrcode-generator/qrcode.mjs';
import { DOCUMENTS, FORMS } from './content.js';
import { chosen, dateToCode, encode, isDate, MAX_COUNT, REPEATABLE, sensitiveForms, typedCode } from './folder.js';
import { LANGUAGES, TEXTS } from './texts.js';

const APPLICATIONS = { HA: 'Hauptantrag (HA)', WBA: 'Antrag WBA', ANE: 'Zum Beispiel Urlaub' };
const KINDERGELD = { KG1: 'Hauptantrag KG 1', KIND: 'Anlage Kind, eine pro Kind' };
const ANNEXES = [
  ['Wohnen und Geld', ['KDU', 'EK', 'VM']],
  ['Wer mit im Haushalt lebt', ['WEP', 'KI', 'HG', 'VE']],
  ['Gesundheit und besonderer Bedarf', ['SV', 'MEB', 'BB']],
  ['Unterhalt', ['UH1', 'UH2', 'UH3']],
];
const PRESETS = [
  ['Erstantrag, zur Miete', ['HA', 'KDU', 'EK', 'VM']],
  ['Familie mit Kindern', ['HA', 'KDU', 'EK', 'VM', 'KI', 'KG1', 'KIND']],
  ['Weiterbewilligung', ['WBA']],
  ['Nur Kindergeld', ['KG1', 'KIND']],
];
const FIELDS = [
  { id: 'firstName', label: 'Vorname' },
  { id: 'lastName', label: 'Nachname' },
  { id: 'birthDate', label: 'Geburtsdatum', type: 'past' },
  { id: 'due', label: 'Abgeben bis', type: 'future' },
  { id: 'street', label: 'Straße' },
  { id: 'houseNumber', label: 'Hausnummer', max: 10 },
  { id: 'postalCode', label: 'Postleitzahl', type: 'postalCode' },
  { id: 'city', label: 'Ort' },
];
const LANGUAGE_NAMES = { de: 'Deutsch', en: 'Englisch', ar: 'Arabisch', fa: 'Farsi', ru: 'Russisch' };

// Shared PCs: after nine minutes without a touch the page asks, a minute later it deletes.
const IDLE_MS = 9 * 60_000;
const ANSWER_MS = 60_000;

const $ = (id) => document.getElementById(id);
const empty = () => ({ counts: {}, values: {}, language: 'de', view: 'choose' });
let state = empty();
let idleTimer;
let lastTouch = Date.now();

const isEmptyState = () => chosen(state.counts).length === 0 && Object.values(state.values).every((v) => !v);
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

// ---- Choosing ----

const rows = new Map();

function formRow(template, code, fill) {
  const row = $(template).content.firstElementChild.cloneNode(true);
  fill(row);
  row.querySelector('input').addEventListener('change', (event) => setCount(code, event.target.checked ? 1 : 0));
  if (REPEATABLE.includes(code)) {
    const stepper = $('tpl-stepper').content.firstElementChild.cloneNode(true);
    const title = FORMS[code].title.de;
    stepper.querySelector('.less').setAttribute('aria-label', `${title}: eine weniger`);
    stepper.querySelector('.more').setAttribute('aria-label', `${title}: eine mehr`);
    stepper.querySelector('.less').addEventListener('click', () => setCount(code, state.counts[code] - 1));
    stepper.querySelector('.more').addEventListener('click', () => setCount(code, state.counts[code] + 1));
    row.append(stepper);
  }
  rows.set(code, row);
  return row;
}

function tile([code, hint]) {
  return formRow('tpl-tile', code, (row) => {
    row.querySelector('strong').textContent = FORMS[code].title.de;
    row.querySelector('small').textContent = hint;
  });
}

function annex(code) {
  return formRow('tpl-annex', code, (row) => {
    row.querySelector('.code').textContent = code;
    row.querySelector('.title').textContent = FORMS[code].title.de;
  });
}

const inputs = new Map();

function field({ id, label, type, max = 60 }) {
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
  return element('label', { className: 'field', text: label }, input, error);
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
  render();
}

function buildChoose() {
  for (const [label, codes] of PRESETS) {
    const button = element('button', { text: label });
    button.type = 'button';
    button.addEventListener('click', () => {
      state.counts = Object.fromEntries(codes.map((code) => [code, 1]));
      render();
    });
    $('presets').append(button);
  }
  $('applications').append(...Object.entries(APPLICATIONS).map(tile));
  $('kindergeld').append(...Object.entries(KINDERGELD).map(tile));
  $('annexes').append(...ANNEXES.map(([label, codes]) => element('div', {}, element('h3', { text: label }), ...codes.map(annex))));
  $('fields').append(...FIELDS.map(field));
  for (const language of LANGUAGES) {
    const option = element('option', { text: LANGUAGE_NAMES[language] });
    option.value = language;
    $('language').append(option);
    const button = element('button', { text: TEXTS[language].name, lang: language });
    button.type = 'button';
    button.dataset.language = language;
    button.addEventListener('click', () => setLanguage(language));
    $('languages').append(button);
  }
  $('language').addEventListener('change', (event) => setLanguage(event.target.value));
}

function setLanguage(language) {
  state.language = language;
  render();
}

// ---- Drawing the state ----

function render() {
  const forms = chosen(state.counts);
  const secret = sensitiveForms(state.counts);
  const name = secret.length ? '' : [state.values.firstName, state.values.lastName].map((v) => v?.trim()).filter(Boolean).join(' ');
  const code = encode(folder());
  const due = isDate(state.values.due) ? state.values.due : '';

  for (const [formCode, row] of rows) {
    const count = state.counts[formCode] ?? 0;
    row.classList.toggle('on', count > 0);
    row.querySelector('input').checked = count > 0;
    const stepper = row.querySelector('.stepper');
    if (stepper) {
      stepper.hidden = count === 0;
      stepper.querySelector('output').textContent = count;
      stepper.querySelector('.more').disabled = count >= MAX_COUNT;
    }
  }

  setText('slip-name', name && `für ${name}`);
  setText('slip-due', due && `Abgeben bis ${due}`);
  setText('slip-private', secret.length ? privateText(secret) : '');
  $('slip-empty').hidden = forms.length > 0;
  $('slip-forms').replaceChildren(...forms.map(([formCode, count]) => element('li', {},
    element('b', { text: formName(formCode) }), element('span', { text: FORMS[formCode].title.de }), element('strong', { text: times(count) }))));
  $('slip-qr').replaceChildren(...(code ? [qrCode(code)] : []));
  $('slip-typed').hidden = !code;
  $('slip-typed').querySelector('strong').textContent = typedCode(state.counts);
  $('show').disabled = !code;
  $('print').disabled = !code;
  $('language').value = state.language;

  if (code) {
    renderPerson(forms, code, name, due);
    renderSheet(forms, code, name, due);
  } else {
    $('sheet').replaceChildren();
    $('person-qr').replaceChildren();
    $('person-forms').replaceChildren();
  }
  for (const view of ['choose', 'code', 'gone']) $(`view-${view}`).hidden = state.view !== view;
  restartIdle();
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
  for (const button of $('languages').children) button.setAttribute('aria-pressed', String(button.dataset.language === language));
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

/** Drops everything about the person: the state, the fields, both codes and the sheet. */
function wipe() {
  state = empty();
  for (const { input } of inputs.values()) input.value = '';
  for (const id of inputs.keys()) showError(id, null);
  if ($('idle').open) $('idle').close();
  show('gone');
}

const actions = {
  show: () => show('code'),
  back: () => show('choose'),
  next: () => show('choose'),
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
  buildChoose();
  render();
} else {
  // Never inside another site's frame.
  document.body.replaceChildren();
}
