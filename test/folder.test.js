import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOCUMENTS, FORMS } from '../js/content.js';
import { chosen, decode, encode, FORM_CODES, isDate, typedCode } from '../js/folder.js';
import { LANGUAGES, TEXTS } from '../js/texts.js';

const person = { firstName: 'Amira', lastName: 'Beispiel', birthDate: '01.01.1990', street: 'Musterweg', houseNumber: '5', postalCode: '12345', city: 'Musterstadt' };

test('encode: the example of FORMAT.md', () => {
  const text = encode({ counts: { HA: 1, KDU: 1, KI: 2 }, person, due: '15.01.2027' });
  assert.equal(text, 'BH1;F=HA,KDU,KI*2;V=Amira;N=Beispiel;G=19900101;S=Musterweg;H=5;P=12345;O=Musterstadt;D=20270115');
});

test('encode: without a form there is no code, even with a name', () => {
  assert.equal(encode({ counts: {}, person, due: '' }), '');
  assert.equal(encode({ counts: { HA: 0 }, person, due: '' }), '');
});

test('encode: a form about an illness or a pregnancy never carries a name', () => {
  for (const code of ['MEB', 'UH2']) {
    const text = encode({ counts: { HA: 1, [code]: 1 }, person, due: '15.01.2027' });
    assert.equal(text, `BH1;F=HA,${code};D=20270115`);
  }
});

test('encode: an incomplete or impossible date is left out', () => {
  assert.equal(encode({ counts: { HA: 1 }, person: { birthDate: '31.02.1990' }, due: '15.01' }), 'BH1;F=HA');
});

test('decode: gives back what was encoded, with separators and other scripts in a name', () => {
  const odd = { ...person, firstName: 'Zoë; N=X', lastName: 'Şahin-Müller 100%', street: 'Straße des 17. Juni', city: 'أمل' };
  const folder = { counts: { HA: 1, WEP: 3, KIND: 2 }, person: odd, due: '29.02.2028' };
  assert.deepEqual(decode(encode(folder)), folder);
});

test('decode: another QR code is not a folder', () => {
  for (const text of ['https://example.org', '', undefined, 'BH2;F=HA', 'bh1;F=HA']) assert.equal(decode(text), null);
});

test('decode: unknown forms, keys and wild numbers do no harm', () => {
  const folder = decode('BH1;F=HA*7,XYZ,KI*99,EK*0,KDU*x;Z=neu;V=A;D=99999999;kaputt');
  assert.deepEqual(folder, { counts: { HA: 1, KI: 9 }, person: { firstName: 'A' }, due: '' });
});

test('typedCode: the number stands in front, so UH2 stays a form', () => {
  assert.equal(typedCode({ KI: 2, HA: 1, UH2: 1, KIND: 3 }), 'HA-2KI-UH2-3KIND');
});

test('isDate: only real days', () => {
  assert.ok(isDate('29.02.2028'));
  for (const text of ['29.02.2027', '1.1.1990', '00.01.1990', '01.13.1990', '', undefined]) assert.ok(!isDate(text));
});

test('content: every form and document has a text in every language', () => {
  assert.deepEqual(Object.keys(FORMS), FORM_CODES);
  for (const { title, documents } of Object.values(FORMS)) {
    for (const language of LANGUAGES) assert.ok(title[language]);
    for (const id of documents) for (const language of LANGUAGES) assert.ok(DOCUMENTS[id][language]);
  }
});

test('texts: every language has every text', () => {
  const keys = Object.keys(TEXTS.de).sort();
  for (const language of LANGUAGES) {
    assert.deepEqual(Object.keys(TEXTS[language]).sort(), keys);
    assert.equal(TEXTS[language].steps.length, 3);
  }
});

test('chosen: keeps the order of the folder', () => {
  assert.deepEqual(chosen({ KIND: 1, HA: 1, EK: 1 }), [['HA', 1], ['EK', 1], ['KIND', 1]]);
});
