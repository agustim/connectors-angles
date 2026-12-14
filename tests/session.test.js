import test from 'node:test';
import assert from 'node:assert/strict';
import { createProgress } from '../src/core/progress.js';
import {
  createSession,
  itemWeight,
  selectSessionItems,
} from '../src/core/session.js';

function makeCatalog(count = 6) {
  return {
    fingerprint: 'test',
    entries: Array.from({ length: count }, (_, index) => ({
      id: index + 1,
      n: index + 1,
      english: `english ${index + 1}`,
      catalan: `catalan ${index + 1}`,
      audioUrl: `/audio/${index + 1}.mp3`,
    })),
  };
}

function makeState(count = 6) {
  const catalog = makeCatalog(count);
  const progress = createProgress(catalog, 'test');
  return { catalog, progress };
}

test('itemWeight prioritza les box baixes i els errors', () => {
  assert.equal(itemWeight({ box: 0, wrong: 0 }), 4);
  assert.equal(itemWeight({ box: 0, wrong: 4 }), 12);
  assert.equal(itemWeight({ box: 1, wrong: 0 }), 2);
  assert.equal(itemWeight({ box: 2, wrong: 0 }), 1);
  assert.ok(itemWeight({ box: 0, wrong: 2 }) > itemWeight({ box: 1, wrong: 0 }));
});

test('selectSessionItems respecta la mida i no repeteix', () => {
  const { catalog, progress } = makeState(8);
  const ids = selectSessionItems({
    catalog,
    trackState: progress.tracks.audio,
    mode: 'audio',
    size: 3,
    random: () => 0.4,
  });

  assert.equal(ids.length, 3);
  assert.equal(new Set(ids).size, 3);
});

test('selectSessionItems pot treballar tots els pendents', () => {
  const { catalog, progress } = makeState(8);
  const ids = selectSessionItems({
    catalog,
    trackState: progress.tracks.written,
    mode: 'written',
    size: 'all',
    random: () => 0.2,
  });

  assert.equal(ids.length, 8);
});

test('selectSessionItems exclou els dominats i, en àudio, els sense MP3', () => {
  const { catalog, progress } = makeState(5);
  catalog.entries[4].audioUrl = null;
  progress.tracks.audio.items['1'].box = 3;

  const ids = selectSessionItems({
    catalog,
    trackState: progress.tracks.audio,
    mode: 'audio',
    size: 'all',
    random: () => 0,
  });

  assert.deepEqual(new Set(ids), new Set([2, 3, 4]));
});

test('el mode errors només inclou les entrades fallades', () => {
  const { catalog, progress } = makeState(5);
  progress.tracks.written.items['2'].wrong = 1;
  progress.tracks.written.items['4'].wrong = 2;

  const ids = selectSessionItems({
    catalog,
    trackState: progress.tracks.written,
    mode: 'written',
    onlyErrors: true,
    size: 10,
    random: () => 0,
  });

  assert.deepEqual(new Set(ids), new Set([2, 4]));
});

test('tres encerts seguits dominen una entrada', () => {
  const { catalog, progress } = makeState(1);
  const track = progress.tracks.written;
  const session = createSession({
    ids: [1],
    mode: 'written',
    trackState: track,
    random: () => 0,
  });

  assert.equal(session.next(), 1);
  assert.equal(session.answer(true).mastered, false);
  assert.equal(track.items['1'].box, 1);
  assert.equal(track.items['1'].nextDirection, 'ca-en');

  assert.equal(session.next(), 1);
  assert.equal(session.answer(true).mastered, false);
  assert.equal(track.items['1'].box, 2);
  assert.equal(track.items['1'].nextDirection, 'en-ca');

  assert.equal(session.next(), 1);
  assert.equal(session.answer(true).mastered, true);
  assert.equal(track.items['1'].box, 3);
  assert.equal(session.isDone(), true);
  assert.equal(session.stats.masteredIds.has(1), true);
  assert.equal(session.stats.firstTryCorrect, 1);
  assert.equal(session.stats.correctCards, 3);
  assert.equal(session.stats.currentStreak, 3);
  assert.equal(track.stats.correct, 3);
  assert.equal(track.stats.answers, 3);
});

test('un error o veure la resposta reinicia la box i manté la direcció', () => {
  const { catalog, progress } = makeState(1);
  const track = progress.tracks.written;
  const session = createSession({
    ids: [1],
    mode: 'written',
    trackState: track,
    random: () => 0,
  });

  session.next();
  session.answer(true);
  assert.equal(track.items['1'].box, 1);
  assert.equal(track.items['1'].nextDirection, 'ca-en');

  session.next();
  session.answer(false);

  assert.equal(track.items['1'].box, 0);
  assert.equal(track.items['1'].wrong, 1);
  assert.equal(track.items['1'].streak, 0);
  assert.equal(track.items['1'].nextDirection, 'ca-en');
  assert.equal(session.stats.wrongIds.has(1), true);
  assert.equal(session.isDone(), false);
  assert.deepEqual(session.remainingIds, [1]);
});

test('el primer resultat correcte compta a la primera només si és el primer intent', () => {
  const { catalog, progress } = makeState(1);
  const track = progress.tracks.audio;
  const session = createSession({ ids: [1], mode: 'audio', trackState: track });

  session.next();
  session.answer(false);
  session.next();
  session.answer(true);

  assert.equal(session.stats.firstTryCorrect, 0);
  assert.equal(session.stats.attempts.get(1), 2);
});

test('una targeta amb cooldown no surt immediatament si n’hi ha d’altres', () => {
  const { catalog, progress } = makeState(4);
  const session = createSession({
    ids: [1, 2, 3, 4],
    mode: 'audio',
    trackState: progress.tracks.audio,
    random: () => 0,
  });

  const first = session.next();
  session.answer(true);
  const second = session.next();

  assert.notEqual(second, first);
});

test('amb una sola targeta es força la repetició', () => {
  const { catalog, progress } = makeState(1);
  const session = createSession({
    ids: [1],
    mode: 'audio',
    trackState: progress.tracks.audio,
    random: () => 0,
  });

  assert.equal(session.next(), 1);
  session.answer(false);
  assert.equal(session.next(), 1);
});

test('no es pot respondre sense targeta ni demanar dues targetes', () => {
  const { catalog, progress } = makeState(2);
  const session = createSession({
    ids: [1, 2],
    mode: 'audio',
    trackState: progress.tracks.audio,
  });

  assert.throws(() => session.answer(true), /No hi ha cap targeta/);
  session.next();
  assert.throws(() => session.next(), /pendent de respondre/);
});

test('el mode àudio no toca nextDirection', () => {
  const { catalog, progress } = makeState(1);
  const track = progress.tracks.audio;
  const session = createSession({
    ids: [1],
    mode: 'audio',
    trackState: track,
    random: () => 0,
  });

  assert.equal('nextDirection' in track.items['1'], false);
  session.next();
  session.answer(true);
  assert.equal('nextDirection' in track.items['1'], false);
});
