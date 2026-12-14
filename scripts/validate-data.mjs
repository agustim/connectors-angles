#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCatalog } from '../src/data/parse.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = path.join(root, 'sources/connectors.txt');
const indexDir = path.join(root, 'sources/voices');
const indexPath = path.join(indexDir, 'index.json');

const errors = [];
const warnings = [];

function fail(message) {
  errors.push(message);
}

function warn(message) {
  warnings.push(message);
}

let rawText;
let indexRows;

try {
  rawText = fs.readFileSync(sourcePath, 'utf8');
} catch (error) {
  console.error(`✗ No es pot llegir ${sourcePath}: ${error.message}`);
  process.exit(1);
}

try {
  indexRows = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
} catch (error) {
  console.error(`✗ No es pot llegir ${indexPath}: ${error.message}`);
  process.exit(1);
}

if (!Array.isArray(indexRows)) {
  console.error('✗ index.json no és una llista.');
  process.exit(1);
}

if (indexRows.length !== 135) {
  fail(`S'esperaven 135 entrades i index.json en té ${indexRows.length}.`);
}

const audioUrls = Object.fromEntries(
  indexRows.map((row) => [row.file, `/audio/${row.file}`]),
);

let catalog;
try {
  catalog = buildCatalog({ rawText, indexRows, audioUrls });
} catch (error) {
  console.error(`✗ ${error.message}`);
  process.exit(1);
}

const filesOnDisk = fs
  .readdirSync(indexDir)
  .filter((file) => file.toLowerCase().endsWith('.mp3'));

if (filesOnDisk.length !== indexRows.length) {
  fail(
    `Hi ha ${filesOnDisk.length} MP3 a sources/voices, però index.json en descriu ${indexRows.length}.`,
  );
}

const described = new Set(indexRows.map((row) => row.file));

for (const extra of filesOnDisk.filter((file) => !described.has(file))) {
  warn(`MP3 sense entrada a index.json: ${extra}`);
}

let totalDuration = 0;

for (const [index, row] of indexRows.entries()) {
  const expectedNumber = index + 1;
  if (row.n !== expectedNumber) {
    fail(`index.json: l'entrada ${expectedNumber} té n=${row.n}.`);
  }

  if (row.status !== 'ok') {
    warn(`${row.file}: estat «${row.status}» (no és «ok»).`);
  }

  const file = path.join(indexDir, row.file);
  if (!fs.existsSync(file)) {
    fail(`Falta el fitxer ${row.file}.`);
    continue;
  }

  const size = fs.statSync(file).size;
  if (size <= 1024) fail(`${row.file} és massa petit (${size} bytes).`);
  if (!(Number(row.duration) > 0.3)) {
    fail(`${row.file} té una durada sospitosa (${row.duration}).`);
  }

  totalDuration += Number(row.duration) || 0;
}

if (catalog.missingAudio.length > 0) {
  fail(`Falten àudios per: ${catalog.missingAudio.join(', ')}`);
}

let englishVariants = 0;
let catalanVariants = 0;

for (const entry of catalog.entries) {
  if (entry.enVariants.length === 0) {
    fail(`L'entrada ${entry.id} no té variants en anglès.`);
  }
  if (entry.caVariants.length === 0) {
    fail(`L'entrada ${entry.id} no té variants en català.`);
  }
  if (entry.answers.en.length === 0 || entry.answers.ca.length === 0) {
    fail(`L'entrada ${entry.id} no té respostes acceptades.`);
  }

  englishVariants += entry.enVariants.length;
  catalanVariants += entry.caVariants.length;
}

const placeholderCount = catalog.entries.filter((entry) => entry.hasPlaceholder).length;
const spokenDifferCount = catalog.entries.filter((entry) => entry.spokenDiffers).length;

for (const message of warnings) console.warn(`! ${message}`);

if (errors.length > 0) {
  for (const message of errors) console.error(`✗ ${message}`);
  console.error(`\n${errors.length} problema(s) de dades.`);
  process.exit(1);
}

console.log(`✓ ${catalog.entries.length} entrades a connectors.txt`);
console.log(
  `✓ ${indexRows.length} MP3 (${(totalDuration / 60).toFixed(1)} min d'àudio)`,
);
console.log('✓ index.json coincideix exactament amb connectors.txt');
console.log(
  `✓ ${englishVariants} variants angleses i ${catalanVariants} catalanes`,
);
console.log(
  `✓ ${placeholderCount} entrades amb placeholders i ${spokenDifferCount} amb forma parlada diferent`,
);
