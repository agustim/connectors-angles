import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCatalog, parseConnectors } from '../src/data/parse.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rawText = fs.readFileSync(path.join(root, 'sources/connectors.txt'), 'utf8');
const indexRows = JSON.parse(
  fs.readFileSync(path.join(root, 'sources/voices/index.json'), 'utf8'),
);
const audioUrls = Object.fromEntries(indexRows.map((row) => [row.file, `/audio/${row.file}`]));
const catalog = buildCatalog({ rawText, indexRows, audioUrls });
const byId = new Map(catalog.entries.map((entry) => [entry.id, entry]));

test('el full té 135 entrades i conserva l’ordre', () => {
  assert.equal(parseConnectors(rawText).length, 135);
  assert.equal(catalog.entries.length, 135);
  assert.equal(catalog.entries[0].english, 'in the first place, first, firstly');
  assert.equal(catalog.entries[0].catalan, 'en primer lloc');
  assert.equal(catalog.entries.at(-1).english, 'now and then');
  assert.equal(catalog.entries.at(-1).catalan, 'de tant en tant');
});

test('l’índex coincideix exactament amb el full', () => {
  assert.equal(indexRows.length, 135);

  for (const [index, row] of indexRows.entries()) {
    const entry = catalog.entries[index];
    assert.equal(row.n, index + 1);
    assert.equal(row.english, entry.english);
    assert.equal(row.catalan, entry.catalan);
    assert.equal(row.status, 'ok');
    assert.equal(entry.audioUrl, `/audio/${row.file}`);
  }

  assert.deepEqual(catalog.missingAudio, []);
});

test('tots els MP3 existeixen i tenen contingut', () => {
  for (const row of indexRows) {
    const file = path.join(root, 'sources/voices', row.file);
    assert.equal(fs.existsSync(file), true, `falta ${row.file}`);
    assert.ok(fs.statSync(file).size > 1024, `${row.file} és massa petit`);
    assert.ok(row.duration > 0.3, `${row.file} té una durada sospitosa`);
  }
});

test('les variants d’anglès i català no són buides', () => {
  for (const entry of catalog.entries) {
    assert.ok(entry.enVariants.length > 0, `entrada ${entry.id} sense anglès`);
    assert.ok(entry.caVariants.length > 0, `entrada ${entry.id} sense català`);

    for (const variants of [entry.enVariants, entry.caVariants]) {
      assert.equal(new Set(variants.map((value) => value.trim())).size, variants.length);
    }
  }
});

test('les alternatives amb barra es resolen amb frases completes', () => {
  assert.deepEqual(byId.get(1).enVariants, [
    'in the first place',
    'first',
    'firstly',
  ]);
  assert.deepEqual(byId.get(9).enVariants, ['to begin with', 'to start with']);
  assert.deepEqual(byId.get(17).enVariants, [
    'however',
    'nevertheless',
    'and yet',
    'yet',
  ]);
  assert.deepEqual(byId.get(34).enVariants, ['talking of', 'talking about']);
  assert.deepEqual(byId.get(50).enVariants, [
    'in the past',
    'in the future',
    'the future',
  ]);
  assert.deepEqual(byId.get(82).enVariants, [
    'on a journey',
    'on a trip',
    'on an excursion',
    'on holiday',
  ]);
  assert.deepEqual(byId.get(41).caVariants, [
    'en alguns casos',
    'en la majoria de casos',
  ]);
  assert.deepEqual(byId.get(50).caVariants, [
    'en temps passat',
    'en el futur',
    'en futur',
  ]);
  assert.ok(byId.get(82).caVariants.includes("d'excursió"));
  assert.ok(byId.get(82).caVariants.includes('de vacances'));
});

test('els placeholders SVC/NOUN no formen part de la resposta', () => {
  const why = byId.get(24);
  const noun = byId.get(25);

  assert.equal(why.hasPlaceholder, true);
  assert.equal(noun.hasPlaceholder, true);
  assert.deepEqual(why.enVariants, ['the reason why']);
  assert.deepEqual(noun.enVariants, ['the reason for']);
  assert.ok(why.answers.en.includes('the reason why'));
  assert.ok(noun.answers.en.includes('the reason for'));
});

test('les traduccions compartides uneixen les respostes correctes', () => {
  assert.ok(byId.get(17).answers.en.includes('even so'));
  assert.ok(byId.get(17).answers.en.includes('all the same'));
  assert.ok(byId.get(18).answers.en.includes('however'));
  assert.ok(byId.get(18).answers.en.includes('nevertheless'));

  assert.deepEqual(
    new Set(byId.get(10).answers.en),
    new Set(['to finish with', 'in conclusion']),
  );
  assert.deepEqual(
    new Set(byId.get(51).answers.en),
    new Set(['at times', 'sometimes']),
  );

  assert.ok(byId.get(31).answers.ca.includes('realment'));
  assert.ok(byId.get(31).answers.ca.includes('de fet'));
  assert.ok(byId.get(32).answers.ca.includes('en realitat'));
});

test('les entrades 34, 50, 82 i 24 marquen diferències amb l’àudio', () => {
  assert.equal(byId.get(34).spokenDiffers, true);
  assert.equal(byId.get(50).spokenDiffers, true);
  assert.equal(byId.get(82).spokenDiffers, true);
  assert.equal(byId.get(24).spokenDiffers, true);
});

test('un desajust de nombre o de text falla amb un error clar', () => {
  assert.throws(
    () => buildCatalog({ rawText, indexRows: indexRows.slice(0, -1) }),
    /135/,
  );

  const changed = indexRows.map((row, index) =>
    index === 0 ? { ...row, english: 'wrong english' } : row,
  );

  assert.throws(
    () => buildCatalog({ rawText, indexRows: changed }),
    /no coincideix/,
  );
});

test('si falta un MP3, l’entrada queda sense àudio', () => {
  const partial = { ...audioUrls };
  delete partial[indexRows[0].file];

  const result = buildCatalog({ rawText, indexRows, audioUrls: partial });

  assert.equal(result.entries[0].audioUrl, null);
  assert.equal(result.missingAudio.length, 1);
});
