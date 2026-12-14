export const PROGRESS_VERSION = 1;
export const STORAGE_KEY = 'connectors-angles.progress.v1';
export const MASTERY_BOX = 3;
export const TRACKS = Object.freeze(['audio', 'written']);

export const DEFAULT_SETTINGS = Object.freeze({
  sessionSize: 10,
  strictAccents: false,
  slowAudio: false,
  autoplay: true,
});

const SESSION_SIZES = new Set([10, 20, 'all']);

export function defaultDirection(n) {
  return n % 2 === 1 ? 'en-ca' : 'ca-en';
}

export function defaultItem(n, track) {
  const item = {
    box: 0,
    correct: 0,
    wrong: 0,
    streak: 0,
    seen: 0,
    lastSeen: null,
    lastWrong: null,
  };

  if (track === 'written') item.nextDirection = defaultDirection(n);
  return item;
}

export function createTrack(catalog, track) {
  const items = {};

  for (const entry of catalog.entries) {
    items[String(entry.id)] = defaultItem(entry.id, track);
  }

  return { items, stats: { answers: 0, correct: 0 } };
}

export function createProgress(catalog, fingerprint, settings = DEFAULT_SETTINGS) {
  return {
    version: PROGRESS_VERSION,
    fingerprint,
    settings: sanitizeSettings(settings),
    tracks: {
      audio: createTrack(catalog, 'audio'),
      written: createTrack(catalog, 'written'),
    },
  };
}

export function sanitizeSettings(value) {
  const raw = value && typeof value === 'object' ? value : {};
  const sessionSize = SESSION_SIZES.has(raw.sessionSize)
    ? raw.sessionSize
    : DEFAULT_SETTINGS.sessionSize;

  return {
    sessionSize,
    strictAccents:
      typeof raw.strictAccents === 'boolean'
        ? raw.strictAccents
        : DEFAULT_SETTINGS.strictAccents,
    slowAudio:
      typeof raw.slowAudio === 'boolean'
        ? raw.slowAudio
        : DEFAULT_SETTINGS.slowAudio,
    autoplay:
      typeof raw.autoplay === 'boolean'
        ? raw.autoplay
        : DEFAULT_SETTINGS.autoplay,
  };
}

function clampInt(value, min, max, fallback = 0) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(number)));
}

function validTimestamp(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : null;
}

function sanitizeItem(value, n, track) {
  const raw = value && typeof value === 'object' ? value : {};
  const fallback = defaultItem(n, track);

  const item = {
    box: clampInt(raw.box, 0, MASTERY_BOX, fallback.box),
    correct: clampInt(raw.correct, 0, Number.MAX_SAFE_INTEGER, 0),
    wrong: clampInt(raw.wrong, 0, Number.MAX_SAFE_INTEGER, 0),
    streak: clampInt(raw.streak, 0, MASTERY_BOX, 0),
    seen: clampInt(raw.seen, 0, Number.MAX_SAFE_INTEGER, 0),
    lastSeen: validTimestamp(raw.lastSeen),
    lastWrong: validTimestamp(raw.lastWrong),
  };

  if (track === 'written') {
    item.nextDirection =
      raw.nextDirection === 'en-ca' || raw.nextDirection === 'ca-en'
        ? raw.nextDirection
        : fallback.nextDirection;
  }

  if (item.box === MASTERY_BOX) item.streak = MASTERY_BOX;

  return item;
}

function sanitizeStats(value) {
  const raw = value && typeof value === 'object' ? value : {};
  return {
    answers: clampInt(raw.answers, 0, Number.MAX_SAFE_INTEGER, 0),
    correct: clampInt(raw.correct, 0, Number.MAX_SAFE_INTEGER, 0),
  };
}

/**
 * Valida i completa un objecte de progrés. Si la versió o el fingerprint no
 * coincideixen, torna un estat net conservant les opcions.
 *
 * @returns {{ progress: object, notice: string | null }}
 */
export function sanitizeProgress(raw, { catalog, fingerprint }) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      progress: createProgress(catalog, fingerprint),
      notice: raw == null ? null : "No s'ha pogut llegir el progrés; s'ha reiniciat.",
    };
  }

  if (raw.version !== PROGRESS_VERSION) {
    return {
      progress: createProgress(catalog, fingerprint, raw.settings),
      notice: "La versió del progrés no és compatible; s'ha reiniciat.",
    };
  }

  if (raw.fingerprint !== fingerprint) {
    return {
      progress: createProgress(catalog, fingerprint, raw.settings),
      notice: 'El contingut dels connectors ha canviat; s\'ha reiniciat el progrés.',
    };
  }

  if (!raw.tracks || typeof raw.tracks !== 'object') {
    return {
      progress: createProgress(catalog, fingerprint, raw.settings),
      notice: "El progrés desat no tenia el format esperat; s'ha reiniciat.",
    };
  }

  const progress = {
    version: PROGRESS_VERSION,
    fingerprint,
    settings: sanitizeSettings(raw.settings),
    tracks: {},
  };

  for (const track of TRACKS) {
    const rawTrack = raw.tracks[track];
    const trackState = createTrack(catalog, track);

    if (rawTrack && typeof rawTrack === 'object') {
      trackState.stats = sanitizeStats(rawTrack.stats);

      for (const entry of catalog.entries) {
        const key = String(entry.id);
        if (rawTrack.items && Object.hasOwn(rawTrack.items, key)) {
          trackState.items[key] = sanitizeItem(rawTrack.items[key], entry.id, track);
        }
      }
    }

    progress.tracks[track] = trackState;
  }

  return { progress, notice: null };
}

export function getDefaultStorage() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const storage = window.localStorage;
    const probe = '__connectors_probe__';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

export function createMemoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));

  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    },
  };
}

/**
 * Carrega el progrés. Mai llança: si l'emmagatzematge falla, continua amb
 * un estat net i un avís.
 *
 * @returns {{ progress: object, notice: string | null, storage: object | null, storageOk: boolean }}
 */
export function loadProgress({
  storage,
  catalog,
  fingerprint,
  key = STORAGE_KEY,
}) {
  if (!storage) {
    return {
      progress: createProgress(catalog, fingerprint),
      notice: "No es pot accedir a l'emmagatzematge local; el progrés no es desarà.",
      storage: null,
      storageOk: false,
    };
  }

  let serialized;
  try {
    serialized = storage.getItem(key);
  } catch {
    return {
      progress: createProgress(catalog, fingerprint),
      notice: "No es pot accedir a l'emmagatzematge local; el progrés no es desarà.",
      storage: null,
      storageOk: false,
    };
  }

  if (serialized == null || serialized === '') {
    return {
      progress: createProgress(catalog, fingerprint),
      notice: null,
      storage,
      storageOk: true,
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    return {
      progress: createProgress(catalog, fingerprint),
      notice: "No s'ha pogut llegir el progrés; s'ha reiniciat.",
      storage,
      storageOk: true,
    };
  }

  const result = sanitizeProgress(parsed, { catalog, fingerprint });
  return { ...result, storage, storageOk: true };
}

export function saveProgress(storage, progress, key = STORAGE_KEY) {
  if (!storage) return false;

  try {
    storage.setItem(key, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

export function summarizeTrack(progress, track, catalog) {
  const state = progress.tracks[track];
  let mastered = 0;
  let learning = 0;
  let fresh = 0;
  let errors = 0;

  for (const entry of catalog.entries) {
    const item = state.items[String(entry.id)];
    if (!item) continue;

    if (item.box >= MASTERY_BOX) mastered += 1;
    else if (item.box > 0) learning += 1;
    else if (item.seen === 0) fresh += 1;

    if (item.wrong > 0 && item.box < MASTERY_BOX) errors += 1;
  }

  const total = catalog.entries.length;

  return {
    total,
    mastered,
    active: total - mastered,
    learning,
    fresh,
    errors,
    answers: state.stats.answers,
    correct: state.stats.correct,
    accuracy: state.stats.answers > 0 ? state.stats.correct / state.stats.answers : null,
  };
}

export function resetTrack(progress, catalog, track) {
  progress.tracks[track] = createTrack(catalog, track);
  return progress;
}

export function resetAllProgress(progress, catalog) {
  for (const track of TRACKS) resetTrack(progress, catalog, track);
  return progress;
}
