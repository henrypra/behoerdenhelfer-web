// The text inside the QR code. FORMAT.md describes it; the app reads the same format.
// No DOM in here, so that Node can test it.

export const MAGIC = 'BH1';

/** Every form the app can fill in, in the order the folder lists them. */
export const FORM_CODES = ['HA', 'WBA', 'ANE', 'KDU', 'EK', 'VM', 'WEP', 'KI', 'HG', 'VE', 'SV', 'MEB', 'BB', 'UH1', 'UH2', 'UH3', 'KG1', 'KIND'];

/** One sheet per person. */
export const REPEATABLE = ['WEP', 'KI', 'KIND'];
export const MAX_COUNT = 9;

/** These name an illness or a pregnancy by themselves, so they never travel together with a name. */
export const SENSITIVE = ['MEB', 'UH2'];

/** Key in the code: field of the person. */
const PERSON_KEYS = { V: 'firstName', N: 'lastName', G: 'birthDate', S: 'street', H: 'houseNumber', P: 'postalCode', O: 'city' };
const DATE_KEYS = ['G', 'D'];

/** @typedef {{ counts: Record<string, number>, person: Record<string, string>, due: string }} Folder  Dates as TT.MM.JJJJ. */

export function sensitiveForms(counts) {
  return SENSITIVE.filter((code) => counts[code] > 0);
}

/** The text for the QR code, or '' while no form is chosen. Dates that aren't complete are left out. */
export function encode({ counts, person, due }) {
  const forms = chosen(counts);
  if (forms.length === 0) return '';
  const parts = [MAGIC, 'F=' + forms.map(([code, count]) => (count > 1 ? `${code}*${count}` : code)).join(',')];
  if (sensitiveForms(counts).length === 0) {
    for (const [key, field] of Object.entries(PERSON_KEYS)) {
      const value = DATE_KEYS.includes(key) ? dateToCode(person[field]) : clean(person[field]);
      if (value) parts.push(`${key}=${escape(value)}`);
    }
  }
  const dueDate = dateToCode(due);
  if (dueDate) parts.push(`D=${dueDate}`);
  return parts.join(';');
}

/** Reads a code back, as the app does. Null for any other QR code; forms and keys it doesn't know are skipped. */
export function decode(text) {
  const [magic, ...parts] = (text ?? '').split(';');
  if (magic !== MAGIC) return null;
  const data = Object.fromEntries(parts.filter((p) => p.includes('=')).map((p) => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)]));
  const counts = {};
  for (const form of (data.F ?? '').split(',')) {
    const [code, times = '1'] = form.split('*');
    const count = Number.parseInt(times, 10);
    if (FORM_CODES.includes(code) && count >= 1) counts[code] = REPEATABLE.includes(code) ? Math.min(count, MAX_COUNT) : 1;
  }
  const person = {};
  for (const [key, field] of Object.entries(PERSON_KEYS)) {
    if (data[key]) person[field] = DATE_KEYS.includes(key) ? dateFromCode(data[key]) : unescape(data[key]);
  }
  return { counts, person, due: data.D ? dateFromCode(data.D) : '' };
}

/** For phones that can't scan: the forms alone, "HA-KDU-2KI". The number stands in front, because "UH2" is a form. */
export function typedCode(counts) {
  return chosen(counts).map(([code, count]) => (count > 1 ? count + code : code)).join('-');
}

/** [code, count] of every chosen form, in the order of the folder. */
export function chosen(counts) {
  return FORM_CODES.filter((code) => counts[code] > 0).map((code) => [code, counts[code]]);
}

/** Whether [text] is a real day, written as TT.MM.JJJJ. */
export function isDate(text) {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(text ?? '');
  if (!match) return false;
  const [day, month, year] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return year >= 1900 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** 20270115, which sorts and compares as a number. */
export function dateToCode(text) {
  return isDate(text) ? text.split('.').reverse().join('') : '';
}

function dateFromCode(code) {
  const text = `${code.slice(6, 8)}.${code.slice(4, 6)}.${code.slice(0, 4)}`;
  return code.length === 8 && isDate(text) ? text : '';
}

function clean(text) {
  // Control characters have no place in a name, and pasted text brings some along.
  return (text ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
}

function escape(value) {
  return value.replace(/[%;=]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

function unescape(value) {
  return value.replace(/%(25|3B|3D)/g, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
}
