import { MASTERY_BOX } from './progress.js';

export const WRONG_COOLDOWN = 2;
export const CORRECT_COOLDOWNS = Object.freeze({ 1: 4, 2: 9 });

/** Pes de selecció: box baixa i errors recents tenen prioritat. */
export function itemWeight(item) {
  const base = [4, 2, 1][Math.min(item.box, 2)] ?? 1;
  return base * (1 + Math.min(item.wrong, 4) * 0.5);
}

function weightedPick(ids, weightFor, random) {
  const weights = ids.map((id) => Math.max(0.0001, weightFor(id)));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let ticket = random() * total;

  for (let index = 0; index < ids.length; index += 1) {
    ticket -= weights[index];
    if (ticket <= 0) return ids[index];
  }

  return ids[ids.length - 1];
}

/**
 * Tria les entrades d'una sessió. No inclou les ja dominades ni, en mode
 * àudio, les que no tenen MP3. En mode errors només inclou les que tenen
 * algun error previ.
 */
export function selectSessionItems({
  catalog,
  trackState,
  mode,
  onlyErrors = false,
  size = 10,
  random = Math.random,
}) {
  const candidates = catalog.entries.filter((entry) => {
    const item = trackState.items[String(entry.id)];
    if (!item || item.box >= MASTERY_BOX) return false;
    if (onlyErrors && item.wrong === 0) return false;
    if (mode === 'audio' && !entry.audioUrl) return false;
    return true;
  });

  if (candidates.length === 0) return [];

  const desired =
    size === 'all'
      ? candidates.length
      : Math.min(Math.max(1, Number(size) || 10), candidates.length);

  const pool = candidates.map((entry) => entry.id);
  const picked = [];

  for (let index = 0; index < desired; index += 1) {
    const id = weightedPick(
      pool,
      (candidateId) => itemWeight(trackState.items[String(candidateId)]),
      random,
    );
    picked.push(id);
    pool.splice(pool.indexOf(id), 1);
  }

  return picked;
}

/**
 * Sessió de pràctica. La cua i els cooldowns viuen en memòria; el progrés
 * (box, encerts, errors, direcció) es desa a `trackState.items`.
 */
export function createSession({
  ids,
  mode,
  trackState,
  random = Math.random,
  now = Date.now,
}) {
  if (!Array.isArray(ids)) throw new Error('La sessió necessita una llista d\'IDs.');
  if (mode !== 'audio' && mode !== 'written') {
    throw new Error(`Mode desconegut: ${mode}`);
  }

  const selectedIds = [...ids];
  const remaining = new Set(selectedIds);
  const cooldowns = new Map(selectedIds.map((id) => [id, 0]));
  const attempts = new Map();
  let currentId = null;

  const stats = {
    answeredCards: 0,
    correctCards: 0,
    firstTryCorrect: 0,
    currentStreak: 0,
    bestStreak: 0,
    masteredIds: new Set(),
    wrongIds: new Set(),
    attempts,
  };

  function next() {
    if (currentId != null) {
      throw new Error('Encara hi ha una targeta pendent de respondre.');
    }
    if (remaining.size === 0) return null;

    const idsLeft = [...remaining];
    let ready = idsLeft.filter((id) => (cooldowns.get(id) ?? 0) === 0);

    if (ready.length === 0) {
      const minimum = Math.min(...idsLeft.map((id) => cooldowns.get(id) ?? 0));
      ready = idsLeft.filter((id) => (cooldowns.get(id) ?? 0) === minimum);
    }

    const id = weightedPick(
      ready,
      (candidateId) => itemWeight(trackState.items[String(candidateId)]),
      random,
    );

    currentId = id;

    // Cada targeta presentada escombra un torn de cooldown de les altres.
    for (const other of remaining) {
      if (other === id) continue;
      const cooldown = cooldowns.get(other) ?? 0;
      if (cooldown > 0) cooldowns.set(other, cooldown - 1);
    }

    return id;
  }

  function answer(correct) {
    if (currentId == null) {
      throw new Error('No hi ha cap targeta pendent de respondre.');
    }

    const id = currentId;
    const key = String(id);
    const item = trackState.items[key];
    if (!item) throw new Error(`No existeix el progrés de l'entrada ${id}.`);

    const previousAttempts = attempts.get(id) ?? 0;
    attempts.set(id, previousAttempts + 1);

    item.seen += 1;
    item.lastSeen = now();
    trackState.stats.answers += 1;
    stats.answeredCards += 1;

    if (correct) {
      item.correct += 1;
      item.streak = Math.min(MASTERY_BOX, item.streak + 1);
      item.box = Math.min(MASTERY_BOX, item.box + 1);
      trackState.stats.correct += 1;
      stats.correctCards += 1;
      stats.currentStreak += 1;
      stats.bestStreak = Math.max(stats.bestStreak, stats.currentStreak);
      if (previousAttempts === 0) stats.firstTryCorrect += 1;

      if (mode === 'written') {
        item.nextDirection =
          item.nextDirection === 'en-ca' ? 'ca-en' : 'en-ca';
      }

      if (item.box >= MASTERY_BOX) {
        stats.masteredIds.add(id);
        remaining.delete(id);
        cooldowns.delete(id);
      } else {
        cooldowns.set(id, CORRECT_COOLDOWNS[item.box] ?? 0);
      }
    } else {
      item.wrong += 1;
      item.streak = 0;
      item.box = 0;
      item.lastWrong = item.lastSeen;
      stats.wrongIds.add(id);
      stats.currentStreak = 0;
      cooldowns.set(id, WRONG_COOLDOWN);
    }

    currentId = null;

    return {
      id,
      correct: Boolean(correct),
      box: item.box,
      mastered: item.box >= MASTERY_BOX,
    };
  }

  return {
    next,
    answer,
    isDone: () => remaining.size === 0 && currentId === null,
    get currentId() {
      return currentId;
    },
    get selectedIds() {
      return [...selectedIds];
    },
    get remainingIds() {
      return [...remaining].sort((a, b) => a - b);
    },
    stats,
  };
}
