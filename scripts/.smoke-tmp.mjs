import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildCatalog } from '../src/data/parse.js';

const require = createRequire(import.meta.url);
const puppeteer = require('/usr/lib/node_modules/puppeteer');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = 'http://127.0.0.1:5173/';
const shots = path.join(root, 'screenshots');
const rawText = fs.readFileSync(path.join(root, 'sources/connectors.txt'), 'utf8');
const indexRows = JSON.parse(
  fs.readFileSync(path.join(root, 'sources/voices/index.json'), 'utf8'),
);
const catalog = buildCatalog({
  rawText,
  indexRows,
  audioUrls: Object.fromEntries(indexRows.map((row) => [row.file, `/audio/${row.file}`])),
});
const byId = new Map(catalog.entries.map((entry) => [entry.id, entry]));

const consoleErrors = [];
const pageErrors = [];
const failedRequests = [];
const badResponses = [];

fs.mkdirSync(shots, { recursive: true });

function log(message) {
  console.log(`• ${message}`);
}

async function screenshot(page, name, fullPage = false) {
  await page.screenshot({ path: path.join(shots, name), fullPage });
  log(`captura ${name}`);
}

async function readProgress(page) {
  return page.evaluate(() =>
    JSON.parse(localStorage.getItem('connectors-angles.progress.v1')),
  );
}

async function goHome(page) {
  await page.evaluate(() => {
    document.querySelector('.practice-topbar .icon-button')?.click();
    document.querySelector('.summary-actions .button.ghost')?.click();
    document.querySelector('.subpage-header .icon-button')?.click();
  });
  await page.waitForSelector('.view-start');
}

async function waitForNewCard(page, oldId) {
  await page.waitForFunction(
    (previous) => {
      const card = document.querySelector('.practice-card');
      return card && card.dataset.itemId !== previous && !document.querySelector('.feedback');
    },
    { timeout: 10000 },
    oldId,
  );
}

async function checkNoOverflow(page, label) {
  const sizes = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert.ok(
    sizes.scrollWidth <= sizes.innerWidth + 1,
    `${label}: desbordament horitzontal ${sizes.scrollWidth} > ${sizes.innerWidth}`,
  );
}

async function main() {
  const browser = await puppeteer.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });

  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(15000);
    await page.setViewport({
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });

    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('requestfailed', (request) => {
      failedRequests.push(`${request.method()} ${request.url()} ${request.failure()?.errorText}`);
    });
    page.on('response', (response) => {
      if (response.status() >= 400) {
        badResponses.push(`${response.status()} ${response.url()}`);
      }
    });

    await page.goto(base, { waitUntil: 'networkidle0' });
    await page.waitForSelector('.mode-card-audio');
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle0' });
    await page.waitForSelector('.mode-card-audio');

    log('inici carregat');
    await checkNoOverflow(page, 'inici 390');
    await screenshot(page, '01-inici-mobil.png', true);

    // --- Mode amb so ---
    await page.evaluate(() =>
      document.querySelector('.mode-card-audio button.primary').click(),
    );
    await page.waitForSelector('.practice-card[data-mode="audio"]');
    log('targeta amb so creada');

    const firstId = await page.$eval(
      '.practice-card',
      (card) => card.dataset.itemId,
    );
    const firstEntry = byId.get(Number(firstId));
    assert.ok(firstEntry, `entrada desconeguda ${firstId}`);

    const audioInfo = await page.evaluate(() => {
      const audio = document.querySelector('audio');
      return {
        src: audio?.src ?? '',
        duration: audio?.duration ?? 0,
        readyState: audio?.readyState ?? 0,
      };
    });
    assert.ok(audioInfo.src.includes('.mp3'), 'l’àudio no apunta a un MP3');
    log(`àudio: ${path.basename(new URL(audioInfo.src).pathname)}`);

    await page.click('.play-button');
    await page.waitForFunction(
      () => {
        const audio = document.querySelector('audio');
        return audio && audio.duration > 0 && audio.currentTime > 0;
      },
      { timeout: 10000 },
    );
    const playing = await page.evaluate(() => {
      const audio = document.querySelector('audio');
      return { paused: audio.paused, currentTime: audio.currentTime, duration: audio.duration };
    });
    assert.ok(playing.duration > 0, 'la durada de l’àudio és zero');
    assert.ok(!playing.paused || playing.currentTime > 0, 'l’àudio no s’ha reproduït');
    log(`reproducció OK (${playing.duration.toFixed(2)} s)`);

    await screenshot(page, '02-targeta-audio.png');
    await page.type('#answer-en', firstEntry.enVariants[0]);
    await page.type('#answer-ca', firstEntry.caVariants[0]);
    await page.click('form.answer-form button[type="submit"]');
    await page.waitForSelector('.feedback-correct');
    await screenshot(page, '03-feedback-audio.png');
    log(`resposta correcta: ${firstEntry.enVariants[0]} / ${firstEntry.caVariants[0]}`);

    let progress = await readProgress(page);
    let state = progress.tracks.audio.items[firstId];
    assert.equal(state.box, 1, 'el primer encert no ha pujat la box');
    assert.equal(state.correct, 1);
    assert.equal(progress.tracks.audio.stats.answers, 1);
    log('progrés desat després del primer encert');

    await page.click('.next-button');
    await waitForNewCard(page, firstId);
    const secondId = await page.$eval('.practice-card', (card) => card.dataset.itemId);
    assert.ok(secondId !== firstId);

    const revealDisabled = await page.$eval('.reveal-button', (button) => button.disabled);
    assert.equal(revealDisabled, false, '«Veure la resposta» hauria d’estar actiu');
    log('botó «Veure la resposta» present i actiu');

    await page.click('.reveal-button');
    await page.waitForSelector('.feedback-reveal');
    await screenshot(page, '04-feedback-revelar.png');

    progress = await readProgress(page);
    state = progress.tracks.audio.items[secondId];
    assert.equal(state.box, 0, 'revelar no ha reiniciat la box');
    assert.equal(state.wrong, 1, 'revelar no ha comptat com a error');
    log('«Veure la resposta» compta com a error');

    await page.click('.next-button');
    await page.waitForSelector('.practice-card');
    await page.click('.practice-topbar .link-button');
    await page.waitForSelector('.view-summary');
    await checkNoOverflow(page, 'resum 390');
    await screenshot(page, '05-resum.png', true);
    log('resum de la sessió');

    await page.evaluate(() =>
      [...document.querySelectorAll('.summary-actions button')]
        .find((button) => button.textContent.includes('Inici'))
        .click(),
    );
    await page.waitForSelector('.view-start');

    const hasErrorsButton = await page.evaluate(() =>
      [...document.querySelectorAll('.mode-card-audio button')].some((button) =>
        button.textContent.includes('Repassa els errors'),
      ),
    );
    assert.equal(hasErrorsButton, true, 'no apareix el botó de repassar errors');

    await page.evaluate(() =>
      [...document.querySelectorAll('.mode-card-audio button')]
        .find((button) => button.textContent.includes('Repassa els errors'))
        .click(),
    );
    await page.waitForSelector('.practice-card[data-mode="audio"]');
    log('sessió de repàs d’errors creada');
    await page.evaluate(() =>
      document.querySelector('.practice-topbar .icon-button').click(),
    );
    await page.waitForSelector('.view-start');

    const beforeReload = await readProgress(page);
    await page.reload({ waitUntil: 'networkidle0' });
    await page.waitForSelector('.view-start');
    const afterReload = await readProgress(page);
    assert.deepEqual(afterReload, beforeReload, 'el progrés no ha persistit');
    log('progrés persistent després de recarregar');

    // --- Mode sense so ---
    await page.evaluate(() =>
      document.querySelector('.mode-card-written button.primary').click(),
    );
    await page.waitForSelector('.practice-card[data-mode="written"]');

    const writtenId = await page.$eval(
      '.practice-card',
      (card) => card.dataset.itemId,
    );
    const writtenDirection = await page.$eval(
      '.practice-card',
      (card) => card.dataset.direction,
    );
    const writtenEntry = byId.get(Number(writtenId));
    const writtenAnswer =
      writtenDirection === 'en-ca'
        ? writtenEntry.caVariants[0]
        : writtenEntry.enVariants[0];

    await screenshot(page, '06-targeta-escrita.png');
    await page.type('#answer-main', writtenAnswer);
    await page.click('form.answer-form button[type="submit"]');
    await page.waitForSelector('.feedback-correct');

    progress = await readProgress(page);
    state = progress.tracks.written.items[writtenId];
    assert.equal(state.box, 1, 'el mode escrit no ha desat l’encert');
    log(`mode sense so OK (${writtenDirection}, ${writtenAnswer})`);

    await page.click('.next-button');
    await waitForNewCard(page, writtenId);
    const writtenRevealId = await page.$eval(
      '.practice-card',
      (card) => card.dataset.itemId,
    );
    await page.click('.reveal-button');
    await page.waitForSelector('.feedback-reveal');
    progress = await readProgress(page);
    assert.equal(
      progress.tracks.written.items[writtenRevealId].wrong,
      1,
      'revelar en mode escrit no compta com a error',
    );

    await page.click('.next-button');
    await page.waitForSelector('.practice-card');
    await page.click('.practice-topbar .link-button');
    await page.waitForSelector('.view-summary');
    await page.evaluate(() =>
      [...document.querySelectorAll('.summary-actions button')]
        .find((button) => button.textContent.includes('Inici'))
        .click(),
    );
    await page.waitForSelector('.view-start');
    log('mode sense so i resum OK');

    // --- Opcions ---
    await page.click('.hero .icon-button');
    await page.waitForSelector('.view-settings');
    await checkNoOverflow(page, 'opcions 390');
    await screenshot(page, '07-opcions.png', true);

    await page.evaluate(() =>
      [...document.querySelectorAll('.segment')]
        .find((button) => button.textContent.trim() === '20')
        .click(),
    );
    await page.click('.switch-row input');

    progress = await readProgress(page);
    assert.equal(progress.settings.sessionSize, 20);
    assert.equal(progress.settings.strictAccents, true);
    log('opcions desades');

    await page.reload({ waitUntil: 'networkidle0' });
    await page.waitForSelector('.view-start');
    await page.click('.hero .icon-button');
    await page.waitForSelector('.view-settings');

    const activeSize = await page.$eval('.segment.is-active', (button) =>
      button.textContent.trim(),
    );
    const strictChecked = await page.$eval('.switch-row input', (input) => input.checked);
    assert.equal(activeSize, '20');
    assert.equal(strictChecked, true);
    log('opcions restaurades després de recarregar');

    page.once('dialog', (dialog) => dialog.accept());
    await page.evaluate(() =>
      [...document.querySelectorAll('button')]
        .find((button) => button.textContent.includes('Reinicia tot el progrés'))
        .click(),
    );
    await new Promise((resolve) => setTimeout(resolve, 400));
    progress = await readProgress(page);
    assert.ok(
      Object.values(progress.tracks.audio.items).every((item) => item.box === 0),
      'el reset no ha netejat el mode amb so',
    );
    assert.ok(
      Object.values(progress.tracks.written.items).every((item) => item.box === 0),
      'el reset no ha netejat el mode sense so',
    );
    log('reset de progrés OK');

    // --- Responsive i mode fosc ---
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle0' });
    await page.waitForSelector('.view-start');

    await page.setViewport({
      width: 320,
      height: 568,
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    await page.waitForSelector('.view-start');
    await checkNoOverflow(page, 'inici 320');
    await screenshot(page, '08-inici-320.png', true);

    await page.evaluate(() =>
      document.querySelector('.mode-card-audio button.primary').click(),
    );
    await page.waitForSelector('.practice-card[data-mode="audio"]');
    await checkNoOverflow(page, 'pràctica 320');
    await screenshot(page, '09-practica-320.png');
    await page.evaluate(() =>
      document.querySelector('.practice-topbar .icon-button').click(),
    );
    await page.waitForSelector('.view-start');
    log('320 px sense desbordament');

    await page.setViewport({
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      isMobile: false,
      hasTouch: false,
    });
    await page.waitForSelector('.view-start');
    const columns = await page.$eval('.mode-grid', (grid) =>
      getComputedStyle(grid).gridTemplateColumns,
    );
    assert.equal(columns.split(' ').length, 2, 'les targetes no es col·loquen en dues columnes');
    await screenshot(page, '10-inici-escriptori.png', true);
    log('escriptori a dues columnes');

    await page.emulateMediaFeatures([
      { name: 'prefers-color-scheme', value: 'dark' },
    ]);
    const background = await page.evaluate(() =>
      getComputedStyle(document.body).backgroundColor,
    );
    assert.notEqual(background, 'rgb(246, 244, 239)', 'el mode fosc no s’ha aplicat');
    await screenshot(page, '11-inici-fosc.png', true);
    log('mode fosc OK');

    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle0' });
    await page.waitForSelector('.view-start');

    assert.equal(pageErrors.length, 0, `errors de pàgina: ${pageErrors.join(' | ')}`);
    assert.equal(consoleErrors.length, 0, `errors de consola: ${consoleErrors.join(' | ')}`);
    assert.equal(badResponses.length, 0, `respostes HTTP >=400: ${badResponses.join(' | ')}`);
    assert.equal(failedRequests.length, 0, `peticions fallides: ${failedRequests.join(' | ')}`);

    log('cap error de consola, pàgina ni xarxa');
    console.log('\nSMOKE OK');
  } finally {
    await browser.close();
  }
}

main().catch(async (error) => {
  console.error('\nSMOKE FAIL');
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
