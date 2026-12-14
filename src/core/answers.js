import { normalizeText, splitParts } from './text.js';

/**
 * Comprova una resposta contra una llista de variants acceptades.
 *
 * - No distingeix majúscules, puntuació, apòstrofs ni accents (llevat que
 *   `strictAccents` sigui cert).
 * - Si la resposta conté diverses alternatives separades per comes, barres o
 *   punts i coma, totes han de ser variants acceptades.
 * - Retorna un avís quan l'única diferència és un accent: així es pot explicar
 *   l'error sense suspendre l'exercici.
 *
 * @param {string} input
 * @param {string[]} acceptedRaw
 * @param {{ strictAccents?: boolean }} options
 */
export function checkAnswer(input, acceptedRaw, { strictAccents = false } = {}) {
  const accepted = Array.isArray(acceptedRaw) ? acceptedRaw : [];
  const parts = splitParts(input);

  if (parts.length === 0) {
    return {
      ok: false,
      empty: true,
      accentWarning: false,
      matched: [],
      failedPart: '',
    };
  }

  const matched = [];
  let accentWarning = false;

  for (const part of parts) {
    const exact = findVariant(part, accepted, true);

    if (strictAccents) {
      if (!exact) {
        return {
          ok: false,
          empty: false,
          accentWarning: false,
          matched,
          failedPart: part,
        };
      }
      matched.push(exact);
      continue;
    }

    const loose = findVariant(part, accepted, false);
    if (!loose) {
      return {
        ok: false,
        empty: false,
        accentWarning,
        matched,
        failedPart: part,
      };
    }

    if (!exact) accentWarning = true;
    matched.push(loose);
  }

  return {
    ok: true,
    empty: false,
    accentWarning,
    matched: [...new Set(matched)],
    failedPart: null,
  };
}

function findVariant(input, accepted, strictAccents) {
  const key = normalizeText(input, { strictAccents });
  if (!key) return null;

  for (const candidate of accepted) {
    if (normalizeText(candidate, { strictAccents }) === key) return candidate;
  }

  return null;
}
