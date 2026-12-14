import test from 'node:test';
import assert from 'node:assert/strict';
import { checkAnswer } from '../src/core/answers.js';
import { normalizeText, splitParts } from '../src/core/text.js';

test('normalitza majúscules, espais i puntuació', () => {
  assert.equal(normalizeText('  In The First Place.  '), 'in the first place');
  assert.equal(normalizeText('al contrari, què va!'), 'al contrari que va');
  assert.equal(normalizeText('d’això'), 'daixo');
  assert.equal(normalizeText('il·localitzable'), 'illocalitzable');
});

test('els accents es toleren per defecte però s’avisen', () => {
  const accepted = ['no obstant això', 'què va!'];

  const exact = checkAnswer('no obstant això', accepted);
  assert.equal(exact.ok, true);
  assert.equal(exact.accentWarning, false);

  const missing = checkAnswer('no obstant aixo', accepted);
  assert.equal(missing.ok, true);
  assert.equal(missing.accentWarning, true);
});

test('el mode estricte no accepta accents que falten', () => {
  const accepted = ['no obstant això'];

  assert.equal(
    checkAnswer('no obstant aixo', accepted, { strictAccents: true }).ok,
    false,
  );
  assert.equal(
    checkAnswer('no obstant això', accepted, { strictAccents: true }).ok,
    true,
  );
});

test('accepta apòstrofs rectes o tipogràfics i el punt volat', () => {
  assert.equal(checkAnswer("d'això", ['d’això']).ok, true);
  assert.equal(checkAnswer('illocalitzable', ['il·localitzable']).ok, true);
});

test('accepta una alternativa o totes les alternatives', () => {
  const accepted = ['in the first place', 'first', 'firstly'];

  assert.equal(checkAnswer('first', accepted).ok, true);
  assert.equal(checkAnswer('firstly, first', accepted).ok, true);
  assert.equal(
    checkAnswer('in the first place, first, firstly', accepted).ok,
    true,
  );
});

test('rebutja una part incorrecta encara que n’hi hagi de correctes', () => {
  const accepted = ['first', 'firstly'];
  const result = checkAnswer('first, nonsense', accepted);

  assert.equal(result.ok, false);
  assert.equal(result.failedPart, 'nonsense');
});

test('una resposta buida no és correcta', () => {
  assert.equal(checkAnswer('', ['but']).ok, false);
  assert.equal(checkAnswer('   ,  ', ['but']).ok, false);
  assert.equal(checkAnswer('   ', ['but']).empty, true);
});

test('separa alternatives per comes, barres, punts i coma i línies', () => {
  assert.deepEqual(splitParts('a, b / c; d\ne'), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(splitParts('  '), []);
});

test('accepta formes amb i sense accents del catàleg real', () => {
  assert.equal(checkAnswer('de fet', ['de fet']).ok, true);
  assert.equal(checkAnswer('tambe', ['també']).ok, true);
  assert.equal(
    checkAnswer('tambe', ['també'], { strictAccents: true }).ok,
    false,
  );
});

test('les respostes multiparaula no es trenquen', () => {
  assert.equal(checkAnswer('and yet', ['and yet', 'yet']).ok, true);
  assert.equal(checkAnswer('as far as I know', ['as far as I know']).ok, true);
});
