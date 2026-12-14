import { fnv1a } from '../core/fingerprint.js';
import { normalizeText, splitParts, uniqueByNormalized } from '../core/text.js';
import {
  CATALAN_VARIANT_OVERRIDES,
  ENGLISH_VARIANT_OVERRIDES,
} from './overrides.js';

export class CatalogError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CatalogError';
  }
}

/**
 * Llegeix connectors.txt. Cada línia no buida té el format:
 *   <english>; <catalan>
 * Les línies sense `;` es conserven amb català buit perquè la validació
 * posterior les pugui detectar.
 */
export function parseConnectors(rawText) {
  const text = String(rawText ?? '').replace(/^\uFEFF/, '');
  const entries = [];

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const separator = trimmed.indexOf(';');
    const english = (separator >= 0 ? trimmed.slice(0, separator) : trimmed).trim();
    const catalan = (separator >= 0 ? trimmed.slice(separator + 1) : '').trim();

    if (!english) continue;
    entries.push({ n: entries.length + 1, english, catalan });
  }

  return entries;
}

/**
 * Construeix el catàleg complet a partir del text, l'índex d'àudio i el mapa
 * de fitxers MP3. És pur: no llegeix del disc ni depèn de Vite.
 *
 * @param {{
 *   rawText: string,
 *   indexRows: Array<Record<string, unknown>>,
 *   audioUrls?: Record<string, string>
 * }} input
 */
export function buildCatalog({ rawText, indexRows, audioUrls = {} }) {
  const parsed = parseConnectors(rawText);

  if (!Array.isArray(indexRows)) {
    throw new CatalogError("L'índex d'àudio no és una llista vàlida.");
  }

  if (parsed.length !== indexRows.length) {
    throw new CatalogError(
      `connectors.txt té ${parsed.length} entrades, però index.json en té ${indexRows.length}.`,
    );
  }

  const files = new Set();
  const missingAudio = [];

  const entries = parsed.map((entry, index) => {
    const row = indexRows[index] ?? {};

    if (row.n != null && Number(row.n) !== entry.n) {
      throw new CatalogError(
        `L'entrada ${entry.n} no coincideix amb la posició ${row.n} de index.json.`,
      );
    }

    if (row.english !== entry.english || row.catalan !== entry.catalan) {
      throw new CatalogError(
        `L'entrada ${entry.n} no coincideix amb index.json. Torna a generar els àudios si has canviat connectors.txt.`,
      );
    }

    const file = String(row.file ?? '').trim();
    if (!file) {
      throw new CatalogError(`L'entrada ${entry.n} no té fitxer d'àudio a index.json.`);
    }
    if (files.has(file)) {
      throw new CatalogError(`El fitxer d'àudio ${file} apareix més d'una vegada.`);
    }
    files.add(file);

    const englishVariants = uniqueByNormalized(
      ENGLISH_VARIANT_OVERRIDES[entry.n] ?? splitParts(row.spoken || entry.english),
    );
    const catalanVariants = uniqueByNormalized(
      CATALAN_VARIANT_OVERRIDES[entry.n] ?? splitParts(entry.catalan),
    );

    if (englishVariants.length === 0) {
      throw new CatalogError(`L'entrada ${entry.n} no té cap variant en anglès.`);
    }
    if (catalanVariants.length === 0) {
      throw new CatalogError(`L'entrada ${entry.n} no té cap variant en català.`);
    }

    const audioUrl = audioUrls[file] ?? null;
    if (!audioUrl) missingAudio.push(file);

    return {
      id: entry.n,
      n: entry.n,
      file,
      english: entry.english,
      catalan: entry.catalan,
      spoken: String(row.spoken ?? entry.english),
      duration: Number(row.duration) || 0,
      status: String(row.status ?? 'unknown'),
      audioUrl,
      hasPlaceholder: /\b(?:SVC|NOUN)\b/.test(entry.english),
      spokenDiffers:
        normalizeText(row.spoken ?? entry.english) !== normalizeText(entry.english),
      enVariants: englishVariants,
      caVariants: catalanVariants,
      answers: { en: [], ca: [] },
    };
  });

  // Mapes d'equivalències entre les dues bandes. Serveixen perquè els
  // connectors que comparteixen una traducció (per exemple "de tota manera")
  // acceptin qualsevol de les formes angleses correctes.
  const englishToCatalan = new Map();
  const catalanToEnglish = new Map();

  for (const entry of entries) {
    for (const english of entry.enVariants) {
      const key = normalizeText(english);
      if (!englishToCatalan.has(key)) englishToCatalan.set(key, []);
      englishToCatalan.get(key).push(...entry.caVariants);
    }

    for (const catalan of entry.caVariants) {
      const key = normalizeText(catalan);
      if (!catalanToEnglish.has(key)) catalanToEnglish.set(key, []);
      catalanToEnglish.get(key).push(...entry.enVariants);
    }
  }

  for (const entry of entries) {
    entry.answers.en = uniqueByNormalized(
      entry.caVariants.flatMap(
        (catalan) => catalanToEnglish.get(normalizeText(catalan)) ?? [],
      ),
    );
    entry.answers.ca = uniqueByNormalized(
      entry.enVariants.flatMap(
        (english) => englishToCatalan.get(normalizeText(english)) ?? [],
      ),
    );
  }

  return {
    fingerprint: fnv1a(String(rawText ?? '').replace(/\r\n/g, '\n').trim()),
    entries,
    missingAudio,
  };
}
