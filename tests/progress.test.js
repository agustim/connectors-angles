import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY,
  createMemoryStorage,
  createProgress,
  defaultDirection,
  loadProgress,
  resetAllProgress,
  resetTrack,
  sanitizeProgress,
  saveProgress,
  summarizeTrack,
} from '../src/core/progress.js';

function makeCatalog(count = 4) {
  return {
    fingerprint: 'fp-test',
    entries: Array.from({ length: count }, (_, index) => ({
      id: index + 1,
      n: index + 1,
      english: `english ${index + 1}`,
      catalan: `catalan ${index + 1}`,
    })),
  };
}

test('crea les dues pràctiques amb totes les entrades', () => {
  const catalog = makeCatalog(4);
  const progress = createProgress(catalog, 'fp-test');

  assert.equal(progress.version, 1);
  assert.equal(progress.fingerprint, 'fp-test');
  assert.deepEqual(Object.keys(progress.tracks.audio.items), ['1', '2', '3', '4']);
  assert.deepEqual(Object.keys(progress.tracks.written.items), ['1', '2', '3', '4']);
  assert.equal(progress.tracks.written.items['1'].nextDirection, 'en-ca');
  assert.equal(progress.tracks.written.items['2'].nextDirection, 'ca-en');
  assert.equal('nextDirection' in progress.tracks.audio.items['1'], false);
});

test('defaultDirection alterna segons el número', () => {
  assert.equal(defaultDirection(1), 'en-ca');
  assert.equal(defaultDirection(2), 'ca-en');
  assert.equal(defaultDirection(135), 'en-ca');
});

test('resumeix dominats, aprenentatge, errors i precisió', () => {
  const catalog = makeCatalog(4);
  const progress = createProgress(catalog, 'fp-test');
  const track = progress.tracks.audio;

  track.items['1'].box = 3;
  track.items['1'].seen = 3;
  track.items['1'].correct = 3;
  track.items['2'].box = 1;
  track.items['2'].seen = 1;
  track.items['2'].correct = 1;
  track.items['3'].wrong = 2;
  track.items['3'].seen = 2;
  track.stats.answers = 6;
  track.stats.correct = 5;

  const summary = summarizeTrack(progress, 'audio', catalog);

  assert.equal(summary.total, 4);
  assert.equal(summary.mastered, 1);
  assert.equal(summary.active, 3);
  assert.equal(summary.learning, 1);
  assert.equal(summary.errors, 1);
  assert.equal(summary.fresh, 1);
  assert.equal(summary.accuracy, 5 / 6);
});

test('les dades nul·les o corruptes es reinicien', () => {
  const catalog = makeCatalog(2);

  const empty = sanitizeProgress(null, { catalog, fingerprint: 'fp-test' });
  assert.equal(empty.notice, null);
  assert.equal(empty.progress.tracks.audio.items['1'].box, 0);

  const corrupt = sanitizeProgress('no soc un objecte', {
    catalog,
    fingerprint: 'fp-test',
  });
  assert.match(corrupt.notice, /No s'ha pogut llegir/);

  const noTracks = sanitizeProgress(
    { version: 1, fingerprint: 'fp-test', settings: {} },
    { catalog, fingerprint: 'fp-test' },
  );
  assert.match(noTracks.notice, /format esperat/);
});

test('una versió o fingerprint diferents reinicien conservant opcions', () => {
  const catalog = makeCatalog(2);

  const oldVersion = sanitizeProgress(
    {
      version: 2,
      fingerprint: 'fp-test',
      settings: { strictAccents: true, sessionSize: 20 },
      tracks: {},
    },
    { catalog, fingerprint: 'fp-test' },
  );

  assert.match(oldVersion.notice, /versió/);
  assert.equal(oldVersion.progress.settings.strictAccents, true);
  assert.equal(oldVersion.progress.settings.sessionSize, 20);

  const oldFingerprint = sanitizeProgress(
    {
      version: 1,
      fingerprint: 'un altre',
      settings: { autoplay: false },
      tracks: {},
    },
    { catalog, fingerprint: 'fp-test' },
  );

  assert.match(oldFingerprint.notice, /contingut/);
  assert.equal(oldFingerprint.progress.settings.autoplay, false);
});

test('saneja items, estadístiques i IDs desconeguts', () => {
  const catalog = makeCatalog(2);
  const raw = {
    version: 1,
    fingerprint: 'fp-test',
    settings: {
      sessionSize: 999,
      strictAccents: 'yes',
      slowAudio: true,
      autoplay: 'no',
    },
    tracks: {
      audio: {
        items: {
          1: {
            box: 99,
            correct: -4,
            wrong: 3.7,
            streak: 99,
            seen: '8',
            lastSeen: 'avui',
            lastWrong: 123,
          },
          9: { box: 1 },
        },
        stats: { answers: -2, correct: 1.8 },
      },
      written: {
        items: {
          2: { box: 1, nextDirection: 'invalid' },
        },
      },
    },
  };

  const result = sanitizeProgress(raw, { catalog, fingerprint: 'fp-test' });
  const audio = result.progress.tracks.audio;
  const written = result.progress.tracks.written;

  assert.equal(result.notice, null);
  assert.equal(audio.items['1'].box, 3);
  assert.equal(audio.items['1'].correct, 0);
  assert.equal(audio.items['1'].wrong, 3);
  assert.equal(audio.items['1'].streak, 3);
  assert.equal(audio.items['1'].seen, 8);
  assert.equal(audio.items['1'].lastSeen, null);
  assert.equal(audio.items['1'].lastWrong, 123);
  assert.equal(audio.items['9'], undefined);
  assert.equal(audio.stats.answers, 0);
  assert.equal(audio.stats.correct, 1);
  assert.equal(written.items['2'].nextDirection, 'ca-en');
  assert.equal(result.progress.settings.sessionSize, 10);
  assert.equal(result.progress.settings.strictAccents, false);
  assert.equal(result.progress.settings.slowAudio, true);
  assert.equal(result.progress.settings.autoplay, true);
});

test('loadProgress llegeix, desa i tolera errors d’emmagatzematge', () => {
  const catalog = makeCatalog(2);
  const storage = createMemoryStorage();
  const loaded = loadProgress({
    storage,
    catalog,
    fingerprint: 'fp-test',
  });

  assert.equal(loaded.storageOk, true);
  assert.equal(loaded.notice, null);
  assert.equal(loaded.progress.tracks.audio.items['1'].box, 0);

  loaded.progress.tracks.audio.items['1'].box = 2;
  assert.equal(saveProgress(storage, loaded.progress), true);

  const reloaded = loadProgress({
    storage,
    catalog,
    fingerprint: 'fp-test',
  });

  assert.equal(reloaded.progress.tracks.audio.items['1'].box, 2);

  const brokenJson = createMemoryStorage({ [STORAGE_KEY]: '{no json' });
  const broken = loadProgress({
    storage: brokenJson,
    catalog,
    fingerprint: 'fp-test',
  });
  assert.match(broken.notice, /No s'ha pogut llegir/);

  const unavailable = loadProgress({
    storage: null,
    catalog,
    fingerprint: 'fp-test',
  });
  assert.equal(unavailable.storageOk, false);
  assert.match(unavailable.notice, /emmagatzematge/);

  const throwingStorage = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
  };

  const throwing = loadProgress({
    storage: throwingStorage,
    catalog,
    fingerprint: 'fp-test',
  });
  assert.equal(throwing.storageOk, false);
  assert.match(throwing.notice, /emmagatzematge/);
  assert.equal(saveProgress(throwingStorage, loaded.progress), false);
});

test('resetTrack i resetAllProgress només esborren el que toca', () => {
  const catalog = makeCatalog(3);
  const progress = createProgress(catalog, 'fp-test');

  progress.tracks.audio.items['1'].box = 3;
  progress.tracks.written.items['2'].box = 2;

  resetTrack(progress, catalog, 'audio');
  assert.equal(progress.tracks.audio.items['1'].box, 0);
  assert.equal(progress.tracks.written.items['2'].box, 2);

  progress.tracks.audio.items['1'].box = 3;
  resetAllProgress(progress, catalog);
  assert.equal(progress.tracks.audio.items['1'].box, 0);
  assert.equal(progress.tracks.written.items['2'].box, 0);
});
