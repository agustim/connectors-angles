/**
 * Normalització de text per comparar respostes i per agrupar variants.
 *
 * És tolerant per defecte: no distingeix majúscules, accents, apòstrofs ni
 * puntuació. El mode estricte conserva els accents (útil per a català).
 */

const TYPOGRAPHIC_APOSTROPHES = /[\u2018\u2019\u201B\u0060\u00B4]/g;
const DASHES = /[\u2010-\u2015\u2212]/g;
const PUNCTUATION = /[.!?,;:¡¿"“”«»()\[\]{}]/g;
const APOSTROPHES_AND_MIDDOT = /[·'’`´]/g;

export function normalizeText(value, { strictAccents = false } = {}) {
  let text = String(value ?? '')
    .replace(TYPOGRAPHIC_APOSTROPHES, "'")
    .replace(DASHES, '-')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  if (!strictAccents) {
    text = text.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');
  }

  return text
    .replace(PUNCTUATION, ' ')
    .replace(APOSTROPHES_AND_MIDDOT, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Separa una resposta escrita en diverses alternatives.
 * Accepta coma, punt i coma, barra i salt de línia.
 */
export function splitParts(value) {
  return String(value ?? '')
    .split(/[\n;/,]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * Elimina variants repetides conservant la primera grafia trobada.
 * La comparació es fa amb la normalització tolerant.
 */
export function uniqueByNormalized(values, options = {}) {
  const seen = new Set();
  const result = [];

  for (const raw of values) {
    const key = normalizeText(raw, options);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(raw);
  }

  return result;
}
