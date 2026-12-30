// The app in a browser, on a desktop and a phone. Pictures of the pages go to tests/shots.
// Usage: node tests/ui.js [part of a check's name]
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const browser = require('./browser.js');
const { DESKTOP, PHONE, stored, current, show, press, openPalette, showDays, type, settled, screenshot } = browser;

const PAGES = ['results', 'build', 'compare', 'junctions', 'conditions', 'library', 'saved', 'report'];
const DEVICES = { desktop: DESKTOP, phone: PHONE };
const VERSION = fs.readFileSync(path.join(__dirname, '../VERSION'), 'utf8').split(' ')[0];

const isOpen = page => page.evaluate(() => !document.querySelector('#welcome').hidden);
async function openWithoutWelcome(open, device, options) {
  const page = await open({ ...DEVICES[device], ...options });
  if (await isOpen(page)) await page.click('text=Look around first');
  return page;
}
async function assertFits(page, what) {
  const excess = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(excess <= 0, `${what} is ${excess} px too wide`);
}
async function assertDialogFits(page, what) {
  const excess = await page.evaluate(() => {
    const body = document.querySelector('#setup .mid');
    return body.scrollWidth - body.clientWidth;
  });
  assert.ok(excess <= 0, `${what} is ${excess} px too wide`);
}
async function next(page, steps = 1) {
  for (let i = 0; i < steps; i++) await press(page, 'setupNext');
}
// Saves, imports the saved text again and returns the design
async function roundTrip(page) {
  await page.click('#save');
  const [record] = await stored(page, 'sets');
  await show(page, 'saved');
  await page.fill('#import-text', JSON.stringify(record));
  await press(page, 'importText');
  assert.equal(await page.innerText('#import-message'), `Imported “${record.name} (imported)”. It is open now.`);
  return current(page);
}

async function onlyOneCondition(page) {
  await show(page, 'conditions');
  await page.selectOption('#directions', 'one');
  await page.selectOption('#moistureLoads', 'normal');
}

// The usual junctions, one more, a changed detail with undo, saving, the hourly check and the report
async function junctions(open, device) {
  const page = await openWithoutWelcome(open, device),
    calculated = () =>
      page.waitForFunction(() => {
        const list = document.querySelector('#junction-list');
        return list?.querySelector('.ic') && !list.querySelector('.ic.none');
      }),
    psi = () => page.innerText('#junction-result .kpi b >> nth=0');
  await show(page, 'junctions');
  await assertFits(page, 'empty junctions page');
  await page.waitForSelector('section:first-child#junction-limits');
  await press(page, 'addUsualJunctions');
  await calculated();
  await page.waitForSelector('#junction-map canvas');
  assert.equal(await page.locator('[data-action=showJunction]').count(), 9);
  await assertFits(page, 'junctions page');
  await page.waitForSelector('section:first-child#junction-limits');
  await screenshot(page, `junctions-${device}`);

  await press(page, 'pickJunction');
  await page.fill('#picker-search', 'parapet');
  await screenshot(page, `junctions-picker-${device}`);
  await press(page, 'addJunction', 'parapet');
  await calculated();
  assert.equal(await page.locator('[data-action=showJunction]').count(), 10);
  // those with a slanted slope cannot be drawn in basilcad yet
  for (const [name, canBeDrawn] of [
    ['terrace', 1],
    ['dormer_roof', 0],
    ['dormer_cheek', 1],
    ['dormer_sill', 0],
    ['mansard', 0],
  ]) {
    await press(page, 'pickJunction');
    await press(page, 'addJunction', name);
    await calculated();
    await page.waitForSelector('#junction-map canvas');
    assert.equal(await page.locator('[data-action=editDrawing]').count(), canBeDrawn, name);
    await assertFits(page, name);
  }

  await press(page, 'showJunction', '0');
  await page.waitForSelector('#junction-map canvas');
  const before = await psi();
  await page.selectOption('#junction-lintel', 'steel');
  await calculated();
  assert.notEqual(await psi(), before);
  await page.click('#undo');
  await calculated();
  assert.equal(await psi(), before);
  await type(page, '#junction-length', '10');
  await calculated();
  assert.match(await page.innerText('#junction-list'), /W\/K/);
  await press(page, 'showJunctionView', 'materials');
  await page.waitForSelector('#junction-map canvas');
  await assertFits(page, 'materials of a junction');

  // to basilcad, and back with a thicker lining. The file was saved by basilcad b570
  const [download] = await Promise.all([page.waitForEvent('download'), press(page, 'exportDrawing')]);
  assert.equal(download.suggestedFilename(), 'window-or-door-head-basilcad.json');
  const usual = await psi();
  await page.setInputFiles('#drawing-file', path.join(__dirname, 'data/junction-head.basil'));
  await page.waitForSelector('[data-action=removeDrawing]');
  await calculated();
  assert.ok(+(await psi()) < +usual - 0.01, 'the drawing does not count');
  await assertFits(page, 'junction with a drawing');
  await screenshot(page, `junctions-drawing-${device}`);
  await press(page, 'removeDrawing');
  await calculated();
  assert.equal(await psi(), usual);
  await page.setInputFiles('#drawing-file', { name: 'x.json', mimeType: '', buffer: Buffer.from('{}') });
  await page.waitForSelector('text=The drawing was not imported');

  // straight to basilcad, and back by a link of the same kind and by pasting
  const link = await page.evaluate(async () => {
    const opened = new Promise(done => (window.open = url => done(url)));
    document.querySelector('[data-action=editDrawing]').click();
    return opened;
  });
  assert.match(link, /^https:\/\/basilcad\.com\/#junction=[\w-]+$/);
  await page.evaluate(packed => (location.hash = '#drawing=' + packed), link.split('=')[1]);
  await page.waitForSelector('[data-action=removeDrawing]');
  await calculated();
  assert.equal(await psi(), usual);
  assert.match(page.url(), /#junctions$/);
  await press(page, 'removeDrawing');
  await calculated();
  await page.evaluate(() => (navigator.clipboard.readText = () => Promise.reject(new Error('not allowed'))));
  await press(page, 'pasteDrawing');
  await page.fill('#pasted-drawing', fs.readFileSync(await download.path(), 'utf8'));
  await assertFits(page, 'box to paste a drawing into');
  await page.evaluate(() => dispatchEvent(new HashChangeEvent('hashchange'))); // draws the page again
  await press(page, 'usePastedDrawing');
  await page.waitForSelector('[data-action=removeDrawing]');
  await press(page, 'removeDrawing');
  await calculated();
  assert.equal(await psi(), usual);

  await page.click('#save');
  const [record] = await stored(page, 'sets');
  assert.equal(record.junctions.length, 15);
  assert.equal(record.junctions[0].length, 10);

  await show(page, 'report');
  await page.waitForFunction(() => /parapet/i.test(document.querySelector('#report-junctions').innerText));
  await assertFits(page, 'report with junctions');
  await show(page, 'junctions');
  await press(page, 'checkJunctionMould');
  await settled(page);
  const { conditions } = await current(page);
  assert.ok(conditions.weakSpot > 0.5 && conditions.weakSpot < 1, `weak spot ${conditions.weakSpot}`);
}

// A preset with brackets, an own value, saving and the guided setup
async function brackets(open, device) {
  const page = await openWithoutWelcome(open, device);
  await show(page, 'library');
  await page.fill('#library-search', 'helping hand');
  await screenshot(page, `brackets-library-${device}`);
  await press(page, 'useConstruction', 'w_hh_conc');
  await settled(page);
  await openPalette(page, 'checks');
  assert.ok(await page.isVisible('text=Heat lost through the helping hand brackets'));
  await screenshot(page, `brackets-results-${device}`, { fullPage: true });

  await show(page, 'build');
  await page.selectOption('#bracket-type', 'own');
  await type(page, '#bracket-loss', '0.05');
  await type(page, '#bracket-density', '3');
  await settled(page);
  await assertFits(page, 'build-up page');
  await screenshot(page, `brackets-build-up-${device}`, { fullPage: true });
  assert.match(await page.innerText('#main'), /without the brackets, which add 0\.15/);

  const design = await roundTrip(page);
  assert.deepEqual(design.bracket, { type: 'own', density: 3, loss: 0.05 });
  await show(page, 'report');
  await settled(page);
  assert.ok(await page.isVisible('text=Own value from the supplier'));

  await page.click('header >> text=Guided setup');
  await next(page, 2);
  await press(page, 'setupConstruction', 'w_solid9');
  await page.selectOption('#added-where', 'rainscreen');
  assert.equal(await page.inputValue('#added-type'), 'alu_m');
  await screenshot(page, `brackets-setup-${device}`);
  await next(page, 4);
  await screenshot(page, `brackets-setup-check-${device}`);
  await next(page);
  await settled(page);
  return page.innerText('#drawing h2');
}
// A preset with wind posts, an own value, saving, a wall without them, and the guided setup
async function windPosts(open, device) {
  const page = await openWithoutWelcome(open, device);
  await show(page, 'library');
  await page.fill('#library-search', 'wind post');
  await press(page, 'useConstruction', 'w_wp_part');
  await settled(page);
  await openPalette(page, 'checks');
  assert.ok(await page.isVisible('text=Heat lost through the wind posts'));
  await screenshot(page, `posts-results-${device}`);

  await show(page, 'build');
  const lossOf = async steel => {
    await page.selectOption('#post-steel', steel);
    await settled(page);
    return +(await page.innerText('#main')).match(/ψ = ([\d.]+)/)[1];
  };
  assert.ok((await lossOf('ss')) < (await lossOf('galv')));
  await page.selectOption('#post-type', 'own');
  await type(page, '#post-loss', '0.12');
  await type(page, '#post-spacing', '2');
  await settled(page);
  await assertFits(page, 'build-up page');
  await screenshot(page, `posts-build-up-${device}`, { fullPage: true });
  assert.match(await page.innerText('#main'), /wind posts add 0\.06/);

  const design = await roundTrip(page);
  assert.deepEqual(design.post, { type: 'own', steel: 'galv', spacing: 2, loss: 0.12 });
  await show(page, 'report');
  await settled(page);
  assert.ok(await page.isVisible('text=Own value from the supplier, 2 m apart'));

  await page.click('header >> text=Guided setup');
  await next(page, 2);
  await press(page, 'setupConstruction', 'w_solid9');
  assert.equal(await page.locator('#setup-post-type').count(), 0, 'posts are offered on a solid wall');
  await press(page, 'setupConstruction', 'w_cav_block');
  await page.selectOption('#added-where', 'cavity');
  await page.selectOption('#setup-post-type', 'angle');
  await page.selectOption('#added-type', 'epsb');
  assert.equal(await page.inputValue('#setup-post-type'), 'angle');
  await screenshot(page, `posts-setup-${device}`);
  await next(page, 4);
  assert.ok(await page.isVisible('#setup >> text=3 m apart'));
  await next(page);
  await settled(page);
  await openPalette(page, 'checks');
  assert.ok(await page.isVisible('text=Heat lost through the wind posts'));
}

// A preset with a chimney stack, a colder flue, saving, the report and the guided setup
async function chimneyStack(open, device) {
  const page = await openWithoutWelcome(open, device);
  await show(page, 'library');
  await page.fill('#library-search', 'chimney');
  await press(page, 'useConstruction', 'l_chim');
  await settled(page);
  await openPalette(page, 'checks');
  assert.ok(await page.isVisible('text=Heat conducted through the chimney stack'));
  await openPalette(page, 'chimney');
  assert.ok((await page.locator('#chimney-map canvas').boundingBox()).height > 200);
  await assertFits(page, 'results page');
  await page.locator('#chimney-map').scrollIntoViewIfNeeded();
  await screenshot(page, `chimney-results-${device}`, { fullPage: true });

  await show(page, 'build');
  assert.equal(await page.locator('#chimney-breastHeight').count(), 0);
  await page.selectOption('#chimney-type', 'outside');
  await type(page, '#chimney-flues', '2');
  await type(page, '#chimney-breastHeight', '5');
  await page.selectOption('#chimney-position', 'party');
  await settled(page);
  await assertFits(page, 'build-up page');
  await screenshot(page, `chimney-build-up-${device}`, { fullPage: true });
  assert.match(await page.innerText('#main'), /The chimney stack conducts [\d.]+ W\/K/);
  await show(page, 'results');
  await settled(page);
  assert.match(await page.innerText('#palette-result'), /chimney stack/);
  await screenshot(page, `chimney-cold-${device}`, { fullPage: true });

  const design = await roundTrip(page),
    { type: flue, flues, breastHeight, position } = design.chimney;
  assert.deepEqual([flue, flues, breastHeight, position], ['outside', 2, 5, 'party']);
  await show(page, 'report');
  await settled(page);
  assert.ok(await page.isVisible('text=5 m of chimney breast in heated rooms'));

  await page.click('header >> text=Guided setup');
  await next(page);
  await press(page, 'setupElement', 'wall');
  await next(page);
  assert.equal(await page.locator('#setup-chimney-type').count(), 0, 'a stack is offered on a wall');
  await press(page, 'setupBack');
  await press(page, 'setupElement', 'loft');
  await next(page);
  await press(page, 'setupConstruction', 'l_cold');
  await page.selectOption('#setup-chimney-type', 'open');
  await assertDialogFits(page, 'chimney step');
  await screenshot(page, `chimney-setup-${device}`);
  await next(page, 4);
  assert.ok(await page.isVisible('#setup >> text=Open fireplace, no fire lit, 2 flues'));
  await next(page);
  await settled(page);
  await openPalette(page, 'chimney');
  assert.ok(await page.isVisible('text=Heat leaving with air up the flue'));
}

// A preset with steel studs, other studs, saving, and the guided setup
async function studs(open, device) {
  const page = await openWithoutWelcome(open, device);
  await show(page, 'library');
  await press(page, 'useConstruction', 'w_iwi_mwn');
  await page.waitForSelector('#palette-result >> text=so far', { timeout: 30000 }); // the plain area comes first
  await openPalette(page, 'studs');
  await page.waitForSelector('#stud-map canvas', { timeout: 240000 });
  await settled(page);
  await assertFits(page, 'results page');
  await page.locator('#stud-map').scrollIntoViewIfNeeded();
  await screenshot(page, `studs-results-${device}`, { fullPage: true });
  assert.match(await page.innerText('.headline'), /where the studs meet/);
  await openPalette(page, 'checks');
  assert.ok(await page.isVisible('h3 >> text=Mould along the studs'));
  assert.ok(await page.isVisible('text=Moisture in the timber studs'));
  await openPalette(page, 'studs');
  await showDays(page);
  const label = await page.innerText('#stud-day-label');
  await page.locator('#stud-day').fill('30');
  assert.notEqual(await page.innerText('#stud-day-label'), label);
  assert.equal(await page.innerText('#film-day-label'), await page.innerText('#stud-day-label'));

  await show(page, 'build');
  await assertFits(page, 'build-up page');
  await screenshot(page, `studs-build-up-${device}`, { fullPage: true });
  const drawing = () => page.locator('#section-drawing').textContent();
  assert.match(await drawing(), /600 mm.*Between the studs, °C.*Beside a stud, °C/);
  const day = await page.innerText('#film-day-label');
  await page.locator('#film-day').fill('24');
  assert.notEqual(await page.innerText('#film-day-label'), day);
  const U = async () => +(await page.innerText('.form p b'));
  const timber = await U();
  // studs that start inside the insulation
  const deep = +(await page.inputValue('#stud-depth'));
  await type(page, '#stud-cold', '20');
  await type(page, '#stud-depth', String(deep - 50));
  assert.equal(await page.inputValue('#stud-cold'), '20');
  assert.match(await page.getAttribute('.stud-picture', 'aria-label'), /mm deep, 20 mm from the cold side/);
  await screenshot(page, `studs-position-${device}`, { fullPage: true });
  await type(page, '#stud-depth', '');
  assert.deepEqual([await page.inputValue('#stud-cold'), await page.inputValue('#stud-depth')], ['0', String(deep)]);
  await page.selectOption('#stud-material', 'steel');
  assert.equal(await page.inputValue('#stud-width'), '50');
  assert.equal(await page.locator('#frameShare').count(), 0);
  assert.ok((await U()) > timber);
  await type(page, '#stud-spacing', '400');
  await page.click('#save'); // the result follows once the studs are checked
  assert.equal((await stored(page, 'sets'))[0].buildUps[0].result, null);
  await settled(page);
  await page.waitForFunction(() => !/Checking|Calculating/.test(document.querySelector('#busy').textContent), null, {
    timeout: 240000,
  });
  assert.match(await drawing(), /400 mm.*Beside a steel stud, °C/);
  // text that is being typed when the studs are done is kept
  await type(page, '#stud-spacing', '401');
  await page.waitForFunction(() =>
    /still being calculated/.test(document.querySelector('#section-drawing').textContent),
  );
  await page.locator('#stud-spacing').fill('400');
  await page.waitForFunction(() => /Beside a/.test(document.querySelector('#section-drawing').textContent), null, {
    timeout: 240000,
  });
  assert.equal(await page.inputValue('#stud-spacing'), '400');
  await page.press('#stud-spacing', 'Tab');
  await page.waitForTimeout(600);
  await page.waitForFunction(() => document.querySelector('#busy').style.display === 'none', null, { timeout: 240000 });
  await show(page, 'report');
  await screenshot(page, `studs-report-${device}`, { fullPage: true });
  assert.match(await page.innerText('.rep'), /Light steel C-section, 50 mm wide of 1.6 mm steel, 400 mm apart/);
  assert.match(await page.innerText('.rep'), /Section across a steel stud/);
  await assertFits(page, 'report page');
  const { stud } = await roundTrip(page);
  assert.deepEqual(stud, { material: 'steel', width: 50, thickness: 1.6, spacing: 400 });

  await page.click('header >> text=Guided setup');
  await next(page, 2);
  await press(page, 'setupConstruction', 'w_solid9');
  assert.equal(await page.locator('#setup-stud-material').count(), 0, 'studs are offered on a solid wall');
  await page.selectOption('#added-where', 'inside');
  await page.selectOption('#added-type', 'mw35');
  await type(page, '#setup-stud-spacing', '400');
  await type(page, '#added-thickness', '80');
  assert.equal(await page.inputValue('#setup-stud-spacing'), '400');
  await assertDialogFits(page, 'studs in the setup');
  await screenshot(page, `studs-setup-${device}`);
  await next(page, 4);
  assert.ok(await page.isVisible('#setup >> text=400 mm apart'));
}

// Materials for one layer side by side, with the same figures as when each is the build-up in use
const compared = page =>
  page
    .waitForSelector('#comparison .versions, #comparison p')
    .then(() => page.waitForSelector('[data-action=stopComparison]', { state: 'detached', timeout: 240000 }));
const figuresOf = (page, name) =>
  page.evaluate(wanted => {
    const row = [...document.querySelectorAll('.versions tbody tr')].find(tr => tr.querySelector('b').textContent.startsWith(wanted)); // prettier-ignore
    return Object.fromEntries([...row.querySelectorAll('td.n')].map(td => [td.dataset.label, td.textContent]));
  }, name);
async function compareMaterials(open, device) {
  const page = await openWithoutWelcome(open, device, { allConditions: true });
  await show(page, 'build');
  await page.click('.ops [data-action=pickMaterial][data-value="3"]');
  await press(page, 'compareFrom', '3');
  assert.equal(await page.getAttribute('[data-action=compareLayer][data-value="3"]', 'aria-pressed'), 'true');
  await press(page, 'pickOptions');
  await page.fill('#picker-search', 'pir');
  await press(page, 'toggleOption', 'pir_f');
  await page.fill('#picker-search', 'calcium');
  await press(page, 'toggleOption', 'casi');
  await screenshot(page, `compare-picker-${device}`);
  await press(page, 'addPicked');
  await press(page, 'repeatOption', '1');
  await type(page, '#option-2-thickness', '30');
  await press(page, 'addOption', 'none');
  await press(page, 'runComparison');
  await compared(page);
  assert.equal(await page.locator('.versions tbody tr').count(), 5);
  await assertFits(page, 'compare page');
  await screenshot(page, `compare-${device}`, { fullPage: true });
  await press(page, 'showComparisonChart', 'humidity');
  assert.ok(await page.isVisible('#chart-comparison svg'));

  // one more option needs only its own calculation
  await type(page, '#option-2-thickness', '40');
  assert.equal(await page.innerText('[data-action=runComparison]'), 'Calculate the rest');
  await press(page, 'runComparison');
  await compared(page);
  const row = await figuresOf(page, 'PIR board');
  assert.match(await page.innerText('.versions'), /of 8 conditions/);
  await press(page, 'addOptionToSet', '0');
  assert.equal((await stored(page, 'set')).buildUps.length, 2);
  await press(page, 'useOption', '0');
  assert.equal((await current(page)).layers[3].id, 'pir_f');
  await settled(page);
  assert.equal(await page.locator('[data-action=runComparison]').count(), 0, 'known results are lost');
  await show(page, 'results');
  const [mould, U] = await page.locator('#palette-result .kpi b').allInnerTexts();
  assert.deepEqual([row['Mould index'], row['U-value, W/m²K']], [mould, U]);
  await page.click('#undo');
  await show(page, 'compare');
  assert.ok(await page.isVisible('.versions >> text=PIR board'));
  await settled(page);
}
// The check along the studs follows the plain area
async function compareStuds(open, device) {
  const page = await openWithoutWelcome(open, device);
  await show(page, 'library');
  await press(page, 'useConstruction', 'w_iwi_mwn');
  await show(page, 'compare');
  await press(page, 'pickOptions');
  await press(page, 'toggleOption', 'wf_flex');
  await press(page, 'addPicked');
  await press(page, 'runComparison');
  await page.waitForSelector('.versions >> text=Still to check along the studs', { timeout: 60000 });
  await press(page, 'stopComparison');
  await press(page, 'runComparison');
  await compared(page);
  assert.equal(await page.locator('.versions >> text=Still to check').count(), 0);
  assert.match(await page.innerText('.versions'), /studs meet/);
  await screenshot(page, `compare-studs-${device}`, { fullPage: true });
}

// Share of the weather background on which white text has a contrast below 4.5 to 1
function lowContrastShare(scene) {
  SKY.show(scene);
  const linear = v => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  let low = 0,
    all = 0;
  for (const canvas of document.querySelectorAll('.sky')) {
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < data.length; i += 4) {
      const luminance = 0.2126 * linear(data[i]) + 0.7152 * linear(data[i + 1]) + 0.0722 * linear(data[i + 2]);
      all++;
      if (1.05 / (luminance + 0.05) < 4.5) low++;
    }
  }
  return low / all;
}
// Ten minutes of weather: how many scenes, and the largest change of colour within half a second. The colour is the mean of
// a patch, so that a single snowflake or raindrop does not count.
function watchWeather() {
  const canvas = document.querySelector('.sky'),
    meanColour = () => {
      const { data } = canvas.getContext('2d').getImageData(0, canvas.height - 20, 80, 20),
        sums = [0, 0, 0];
      data.forEach((v, i) => i % 4 < 3 && (sums[i % 4] += v));
      return sums.map(sum => (sum * 4) / data.length);
    },
    seen = new Set();
  SKY.run(false);
  let jump = 0,
    before = meanColour();
  for (let i = 0; i < 6000; i++) {
    SKY.step(0.1);
    seen.add(SKY.name);
    if (i % 5) continue;
    SKY.paint();
    const now = meanColour();
    jump = Math.max(jump, ...now.map((v, k) => Math.abs(v - before[k])));
    before = now;
  }
  return { scenes: seen.size, jump };
}
async function skyAndVersion(open, options) {
  const page = await open(options),
    { width, height } = options.viewport;
  assert.ok((await page.innerText('#ver')).startsWith('v' + VERSION), 'version label');
  for (const scene of await page.evaluate(() => Object.keys(SKY.SCENES))) {
    const low = await page.evaluate(lowContrastShare, scene);
    assert.ok(low <= 0.005, `${scene}: ${(low * 100).toFixed(2)}% of the sky has too little contrast`);
  }
  await screenshot(page, `sky-${width}-${options.colorScheme}`, { clip: { x: 0, y: 0, width, height: 190 } });
  const label = await page.locator('#ver').boundingBox(),
    setup = await page.locator('header .pri').boundingBox();
  assert.ok(label.x + label.width < setup.x, 'the version runs into the button');
  await page.evaluate(top => scrollTo(0, top), height);
  await page.waitForTimeout(100);
  assert.equal((await page.locator('nav').boundingBox()).y, 0, 'the tabs do not stay at the top');
  await assertFits(page, 'page');
}

// Naming, adding, switching, saving and opening again, and swapping layers
async function sets(open, device) {
  const page = await openWithoutWelcome(open, device),
    header = () => page.innerText('#current'),
    U = () => page.innerText('.form p b');
  await show(page, 'build');
  await type(page, '#location', 'North wall');
  await type(page, '#shortName', 'EW1');
  assert.match(await header(), /^EW1 · North wall\n/);
  await screenshot(page, `sets-names-${device}`);
  const firstU = await U();

  await page.click('#current');
  await press(page, 'addBuildUp');
  await press(page, 'addConstruction', 'w_cav_block');
  assert.equal(await page.inputValue('#shortName'), 'EW2');
  await settled(page);
  await type(page, '#location', '<b>South</b>');
  const secondU = await U();
  assert.notEqual(secondU, firstU);
  await page.click('#current');
  assert.equal(await page.locator('#switcher [data-action=showBuildUp]').count(), 2);
  await screenshot(page, `sets-menu-${device}`);
  await press(page, 'showBuildUp', '0');
  assert.equal(await U(), firstU);
  assert.match(await header(), /^EW1/);
  await settled(page);
  // results that are there already are shown at once
  await page.click('#current');
  await press(page, 'showBuildUp', '1');
  assert.match(await page.textContent('#section-drawing'), /°C/);
  assert.equal(await page.evaluate(() => document.querySelector('#busy').style.display), 'none');

  const layers = async () => (await current(page)).layers,
    before = await layers();
  await page.click('.ops [data-action=pickMaterial][data-value="0"]');
  await screenshot(page, `sets-swap-${device}`);
  await press(page, 'swapLayers', '2');
  const after = await layers();
  assert.deepEqual([after[0], after[1], after[2]], [before[2], before[1], before[0]]);
  await page.click('.ops [data-action=pickMaterial][data-value="0"]');
  await press(page, 'setMaterial', 'kraft');
  assert.equal((await layers())[0].id, 'kraft');
  await assertFits(page, 'build-up page');
  await page.click('#undo');
  await page.click('#undo');
  assert.deepEqual(await layers(), before);
  await settled(page);

  await show(page, 'saved');
  await type(page, '#set-name', 'House');
  await press(page, 'save');
  await assertFits(page, 'sets page');
  await page.click('.saved-set summary');
  await screenshot(page, `sets-page-${device}`, { fullPage: true });
  await press(page, 'removeBuildUp', '1');
  assert.match(await page.innerText('.head p'), /not saved/);
  await page.click('[data-action=openSet]');
  await screenshot(page, `sets-leaving-${device}`);
  await press(page, 'cancelLeaving');
  assert.equal((await stored(page, 'set')).buildUps.length, 1);
  await page.click('[data-action=openSet]');
  await press(page, 'leaveUnsaved');
  const { buildUps, name } = await stored(page, 'set');
  assert.deepEqual([name, buildUps.length, buildUps[1].design.location], ['House', 2, '<b>South</b>']);

  await show(page, 'saved');
  await press(page, 'newSet');
  await press(page, 'startSet', 'w_solid9');
  await settled(page);
  await page.click('#save');
  await page.click('#current');
  await page.click('#switcher [data-action=openSet]');
  assert.equal((await stored(page, 'set')).name, 'House');
  await page.reload();
  assert.match(await header(), /^EW1 · North wall/);
}

// The palettes round the drawing
const CHARTS = {
  mould: '#chart-mould svg',
  growth: '#chart-growth svg',
  humidity: '#chart-humidity canvas',
  water: '#chart-water svg',
  air: '#chart-air svg',
  dew: '#chart-condensation svg',
};
async function palettes(open, device) {
  const page = await openWithoutWelcome(open, device);
  await openPalette(page, 'charts');
  for (const [tab, drawing] of Object.entries(CHARTS)) {
    await press(page, 'showChart', tab);
    assert.ok((await page.locator(drawing).first().boundingBox()).height > 100, tab + ' is not drawn');
  }
  await assertFits(page, 'results page');
  await screenshot(page, `palettes-charts-${device}`);
  await openPalette(page, 'layers');
  const drawing = () => page.locator('#months button:nth-child(2) svg').innerHTML(),
    plain = await drawing();
  await press(page, 'pickLayer', '1');
  assert.notEqual(await drawing(), plain);
  await screenshot(page, `palettes-layers-${device}`);
  await press(page, 'pickLayer', '1');
  assert.equal(await drawing(), plain);
  return page;
}

// The conditions tested, and the graphs of the twelve months
async function monthsAndCases(open, device) {
  const page = await openWithoutWelcome(open, device, { allConditions: true }),
    cases = page.locator('[data-action=chooseCase]'),
    rings = () => page.locator('#months .condenses').count(),
    pressed = () => page.locator('[data-action=chooseCase][aria-pressed=true]').getAttribute('data-value');
  await show(page, 'library');
  await press(page, 'useConstruction', 'w_new_part');
  await settled(page);
  assert.equal(await cases.count(), 8);
  assert.equal(await page.locator('#months svg').count(), 12);
  assert.equal(await page.locator('.cases em').count(), 1);
  assert.match(await page.innerText('#palette-result'), /Worst of 8 conditions tested/);
  const likely = +(await page.innerText('#drawing')).match(/likely in (\d+) months/)[1];
  assert.equal(await rings(), likely);
  await assertFits(page, 'results page');
  await screenshot(page, `months-${device}`, { fullPage: true });
  const worst = await pressed();
  await press(page, 'chooseCase', 'S-normal');
  assert.equal(await pressed(), 'S-normal');
  assert.match(await page.innerText('#palette-result'), /Not the worst[^]*facing south, normal/);
  assert.ok((await rings()) < likely);
  await press(page, 'chooseCase', worst);
  assert.equal(await rings(), likely);

  await press(page, 'showMonth', '0');
  assert.match(await page.innerText('#film-day-label'), /Jan$/);
  await press(page, 'showDrawing', 'months');
  await show(page, 'report');
  assert.match(await page.innerText('.rep'), /Facing west, high indoor moisture/);
  await assertFits(page, 'report page');

  await show(page, 'conditions');
  assert.equal(await page.locator('#orientation').count(), 0);
  await page.selectOption('#directions', 'one');
  await page.selectOption('#orientation', 'E');
  await page.selectOption('#moistureLoads', 'normal');
  await settled(page);
  await show(page, 'results');
  assert.equal(await cases.count(), 0);
  assert.match(await page.innerText('#drawing'), /Facing east/);
}

const CHECKS = {
  async 'months and conditions on a desktop'(open) {
    await monthsAndCases(open, 'desktop');
  },
  async 'months and conditions on a phone'(open) {
    await monthsAndCases(open, 'phone');
  },
  async 'roofs and floors are drawn the way they are built'(open) {
    const page = await openWithoutWelcome(open, 'desktop');
    // what the readout says near the top and near the bottom of a drawing
    const ends = async (selector, [below, above] = [34, 30]) => {
      const { x, y, width, height } = await page.locator(selector).boundingBox(),
        texts = [];
      for (const at of [y + below, y + height - above]) {
        await page.mouse.move(x + width * 0.5, at);
        texts.push(await page.innerText('#tip b'));
      }
      return texts;
    };
    for (const [id, note, first, last] of [
      ['f_warm_sp', 'outside at the top', 'Outside', 'Room air'],
      ['g_slab', 'room at the top', 'Room air', 'Outside'],
    ]) {
      await show(page, 'library');
      await press(page, 'useConstruction', id);
      await settled(page);
      await show(page, 'results');
      assert.ok((await page.innerText('#drawing')).includes(note), id);
      // the lists have the same order, and an arrow moves a layer the way it points
      await openPalette(page, 'layers');
      const listed = () => page.locator('.L .nm').allInnerTexts();
      assert.ok((await page.innerText('.layer-list li')).includes({ f_warm_sp: 'PVC', g_slab: 'Ceramic' }[id]));
      await show(page, 'build');
      const before = await listed();
      await page.locator('.L').nth(1).locator('button', { hasText: '↑' }).click();
      assert.deepEqual(await listed(), [before[1], before[0], ...before.slice(2)]);
      await page.locator('.L').nth(0).locator('button', { hasText: '↓' }).click();
      assert.deepEqual(await listed(), before);
      await settled(page);
      await show(page, 'results');
      await showDays(page);
      await page.locator('#section-drawing').scrollIntoViewIfNeeded();
      assert.deepEqual(await ends('#section-drawing svg'), [first, last]);
      await openPalette(page, 'charts');
      await press(page, 'showChart', 'humidity');
      const readout = (await ends('#chart-humidity canvas', [5, 5])).map(name => name.split(',')[0]),
        names = { f_warm_sp: 'PVC single-ply membrane', g_slab: 'Ceramic or porcelain tile' };
      assert.equal(readout[0], names[id]);
      await screenshot(page, `stacked-${id}`, { fullPage: true });
      await press(page, 'showDrawing', 'months');
    }
  },
  async 'the ground below a floor can be set, removed and added again'(open) {
    const page = await openWithoutWelcome(open, 'desktop'),
      check = title => page.locator('.chk > div', { hasText: title }).innerText();
    await show(page, 'library');
    await press(page, 'useConstruction', 'b_none');
    await settled(page);
    await show(page, 'results');
    await openPalette(page, 'checks');
    const moist = await check('Humidity where the wall meets the soil');
    assert.match(
      await check('Temperature where the wall meets the soil'),
      /U-value of the whole wall with the ground is 0\.\d\d/,
    );
    await press(page, 'showChart', 'ground');
    for (const id of ['temperature', 'humidity']) await page.waitForSelector(`#chart-ground-${id} svg`);
    await screenshot(page, 'ground', { fullPage: true });
    await show(page, 'conditions');
    assert.equal(await page.inputValue('#ground-place'), 'cold');
    await page.selectOption('#ground-moisture', 'wet');
    await settled(page);
    await screenshot(page, 'ground_conditions', { fullPage: true });
    await show(page, 'results');
    assert.notEqual(await check('Humidity where the wall meets the soil'), moist);
    await show(page, 'build');
    await press(page, 'removeLayer', 0);
    await settled(page);
    assert.equal(await page.locator('.L').count(), 2);
    await press(page, 'addSoil');
    await settled(page);
    assert.ok((await page.innerText('.L .nm')).includes('soil'));
    assert.equal(await page.locator('[data-action=addSoil]').count(), 0);
    await show(page, 'library');
    await press(page, 'useConstruction', 'g_lime');
    await settled(page);
    await show(page, 'conditions');
    await page.waitForSelector('#ground-area');
    await show(page, 'results');
    const edge = await check('Temperature where the floor meets the soil');
    await show(page, 'conditions');
    await page.selectOption('#ground-place', 'two');
    await settled(page);
    await show(page, 'results');
    assert.match(await page.innerText('.cases thead'), /Edge\s+Middle/);
    await press(page, 'chooseCase', 'deep-normal');
    assert.notEqual(await check('Temperature where the floor meets the soil'), edge);
    await screenshot(page, 'ground_floor', { fullPage: true });
    await show(page, 'report');
    assert.ok((await page.innerText('main')).includes('two-dimensional calculation of the ground'));
  },
  async 'studs are checked in every condition'(open) {
    const page = await openWithoutWelcome(open, 'desktop', { allConditions: true });
    await show(page, 'library');
    await press(page, 'useConstruction', 'w_tf80');
    const waiting = () => page.locator('[data-action=chooseCase]', { hasText: '…' }).count();
    await page.waitForSelector('text=for now', { timeout: 60000 });
    assert.equal(await waiting(), 8);
    await settled(page);
    assert.equal(await waiting(), 0);
    await show(page, 'report');
    assert.doesNotMatch(await page.innerText('.rep'), /not yet checked/);
  },
  async 'the months show the line with the higher risk and say why'(open) {
    const page = await openWithoutWelcome(open, 'phone');
    await show(page, 'library');
    await press(page, 'useConstruction', 'w_cont_mw');
    await page.waitForSelector('text=for now', { timeout: 60000 });
    await settled(page);
    await screenshot(page, 'months-studs', { fullPage: true });
    const text = await page.innerText('#drawing');
    assert.match(text, /Shown (beside a|between the) studs?, where the condensation risk is higher/);
    return text.match(/Shown .*/)[0];
  },
  async 'palettes on a desktop can be folded and moved'(open) {
    const page = await palettes(open, 'desktop'),
      box = () => page.locator('#palette-checks').boundingBox(),
      before = await box();
    await page.mouse.move(before.x + 60, before.y + 15);
    await page.mouse.down();
    await page.mouse.move(before.x + 20, before.y + 45, { steps: 4 });
    await page.mouse.up();
    const after = await box();
    assert.deepEqual([after.x - before.x, after.y - before.y].map(Math.round), [-40, 30]);
    assert.ok(await page.isVisible('#palette-checks .palette-body'), 'moving a palette folds it');
    await press(page, 'foldPalette', 'checks');
    await page.reload();
    await settled(page);
    assert.equal(await page.isVisible('#palette-checks .palette-body'), false);
    assert.ok(await page.isVisible('#palette-result .palette-body'));
  },
  async 'palettes on a phone come out of the dock one at a time'(open) {
    const page = await palettes(open, 'phone');
    await openPalette(page, 'checks');
    assert.equal(await page.isVisible('#palette-layers'), false);
    await page.click('#dock [data-value=checks]');
    assert.equal(await page.isVisible('#palette-checks'), false);
    assert.ok(await page.isVisible('#palette-result'));
  },
  async 'every page on a desktop'(open) {
    const page = await open({ ...DESKTOP, allConditions: true });
    for (const name of PAGES) {
      await show(page, name);
      await page.waitForTimeout(150);
      await assertFits(page, name);
      await screenshot(page, `desktop-${name}`, { fullPage: name !== 'library' });
    }
  },
  async 'every page on a phone'(open) {
    const page = await open({ ...PHONE, allConditions: true });
    for (const name of PAGES) {
      await show(page, name);
      await page.waitForTimeout(150);
      await assertFits(page, name);
      await screenshot(page, `phone-${name}`, { fullPage: name !== 'library' });
    }
  },
  async 'suggested changes are tested and used'(open) {
    const page = await open();
    await press(page, 'testFixes');
    await page.waitForSelector('[data-action=applyFix]', { timeout: 90000 });
    const best = await page.innerText('#fixes tbody tr:nth-child(2) b'),
      before = await current(page).catch(() => null);
    await press(page, 'applyFix', 0);
    await settled(page);
    assert.notDeepEqual(await current(page), before);
    return 'best is: ' + best;
  },
  async 'benchmark and grid check'(open) {
    const page = await open();
    await show(page, 'report');
    await press(page, 'runBenchmark');
    await page.waitForSelector('text=48 of 48 reference values matched', { timeout: 60000 });
    await press(page, 'checkGrid');
    await page.waitForSelector('text=Compared with', { timeout: 90000 });
    return page.innerText('text=Compared with');
  },
  async 'files can be downloaded'(open) {
    const page = await open();
    await show(page, 'report');
    const file = async action => {
      const [download] = await Promise.all([page.waitForEvent('download'), press(page, action)]);
      return fs.readFileSync(await download.path(), 'utf8');
    };
    const { result, input } = JSON.parse(await file('exportJson')),
      csv = (await file('exportCsv')).split('\n');
    assert.equal(input.version, 2);
    assert.equal(csv.length, 1 + 365 * result.years);
    assert.ok(csv.every(line => line.split(',').length === csv[0].split(',').length));
    assert.match(await file('exportReport'), /Hygrothermal calculation report[^]*Positions assessed/);
  },
  async 'a weather file is used'(open) {
    const page = await open(),
      hour = (month, day, h) => {
        const values = Array(35).fill('0');
        Object.assign(values, [2020, month, day, h, 0, '', '9.0', '6.0', '80', '101325']);
        Object.assign(values, { 13: 100, 14: 50, 15: 60, 20: 225, 21: '4.0', 33: '0.1' });
        return values.join(',');
      };
    const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31],
      hours = days.flatMap((n, m) =>
        Array.from({ length: n * 24 }, (_, i) => hour(m + 1, Math.floor(i / 24) + 1, (i % 24) + 1)),
      ),
      location = 'LOCATION,Testville,-,GBR,Test,0,51.5,-0.1,0,12';
    const use = text =>
      page.setInputFiles('#weather-file', { name: 'test.epw', mimeType: 'text/plain', buffer: Buffer.from(text) });
    await show(page, 'conditions');
    await use('nonsense');
    await page.waitForSelector('#busy:has-text("not an EPW file")');
    await use([location, ...Array(7).fill('-'), ...hours].join('\n'));
    await page.waitForSelector('text=Using Testville');
    await settled(page);
    await show(page, 'report');
    assert.match(await page.innerText('.rep'), /Hourly weather file, Testville[^]*Altitude\s+12 m/);
    await show(page, 'conditions');
    await press(page, 'dropWeatherFile');
    assert.equal((await current(page)).conditions.useWeatherFile, false);
  },
  async 'guided setup on a phone, then save, reload and import'(open) {
    const page = await open(PHONE);
    await page.click('header >> text=Guided setup');
    const step = async number => {
      await screenshot(page, `setup-${number}`);
      await assertDialogFits(page, 'setup step ' + number);
      await next(page);
    };
    await step(1);
    await press(page, 'setupElement', 'wall');
    await step(2);
    await press(page, 'setupConstruction', 'w_solid9');
    await page.selectOption('#added-where', 'inside');
    await page.selectOption('#added-type', 'pir_f');
    await step(3);
    await page.selectOption('#setup-climate', 'Glasgow');
    await page.selectOption('#setup-drivingRain', 'main');
    await step(4);
    await page.selectOption('#setup-room', 'household');
    await step(5);
    await step(6);
    await step(7);
    await settled(page);
    const name = await page.innerText('#drawing h2'),
      made = await current(page);
    assert.match(name, /insulated inside/);
    assert.deepEqual([made.conditions.climate, made.conditions.room], ['Glasgow', 'household']);
    await page.click('#save');
    await show(page, 'saved');
    assert.ok((await page.innerText('table')).includes(name));

    await page.reload();
    await settled(page);
    await show(page, 'results');
    assert.equal(await page.innerText('#drawing h2'), name);
    assert.deepEqual(await roundTrip(page), made);
    await page.fill('#import-text', '{"layers":[{"id":"<img src=x onerror=alert(1)>"}],"element":"wall","version":2}');
    await press(page, 'importText');
    assert.match(await page.innerText('#import-message'), /Unknown material/);
  },
  'sets of build-ups on a desktop': open => sets(open, 'desktop'),
  'sets of build-ups on a phone': open => sets(open, 'phone'),
  async 'cancelling the guided setup changes nothing'(open) {
    const page = await open();
    await show(page, 'conditions');
    await type(page, '#altitude', '100');
    const before = await current(page);
    await page.click('header >> text=Guided setup');
    await press(page, 'setupGoal', 'damp');
    await next(page, 2);
    await press(page, 'setupConstruction', 'w_solid13');
    await next(page);
    await page.selectOption('#setup-climate', 'Oslo');
    await page.keyboard.press('Escape');
    assert.equal(await page.inputValue('#climate'), 'London');
    await settled(page);
    assert.deepEqual(await current(page), before);
  },
  async 'what version 8 stored in the browser is kept'(open) {
    const page = await open({ ...DESKTOP, allConditions: true }),
      record = require('./data/version-1.json');
    await page.evaluate(saved => {
      localStorage.clear();
      localStorage['dratmech.saved'] = JSON.stringify([saved]);
      localStorage['dratmech.current'] = JSON.stringify(saved.input);
      localStorage['dratmech.seen'] = '1';
    }, record);
    await page.reload();
    await settled(page);
    await page.click('#accept-caution');
    assert.equal(await isOpen(page), false, 'the welcome note is shown again');
    assert.equal(await page.innerText('#drawing h2'), record.name);
    await show(page, 'saved');
    await press(page, 'openSet', (await stored(page, 'sets'))[0].id);
    await settled(page);
    for (const name of PAGES) {
      await show(page, name);
      await page.waitForTimeout(100);
    }
    await onlyOneCondition(page); // the one that version 8 calculated
    await settled(page);
    await show(page, 'results');
    assert.equal(await page.innerText('.headline'), record.result.head);
  },
  'brackets on a desktop': open => brackets(open, 'desktop'),
  'brackets on a phone': open => brackets(open, 'phone'),
  'wind posts on a desktop': open => windPosts(open, 'desktop'),
  'wind posts on a phone': open => windPosts(open, 'phone'),
  'a chimney stack on a desktop': open => chimneyStack(open, 'desktop'),
  'a chimney stack on a phone': open => chimneyStack(open, 'phone'),
  'junctions on a desktop': open => junctions(open, 'desktop'),
  'junctions on a phone': open => junctions(open, 'phone'),
  'studs on a desktop': open => studs(open, 'desktop'),
  'studs on a phone': open => studs(open, 'phone'),
  'compare materials on a desktop': open => compareMaterials(open, 'desktop'),
  'compare materials on a phone': open => compareMaterials(open, 'phone'),
  'compare materials between studs': open => compareStuds(open, 'phone'),
  'sky and version on a desktop, light': open => skyAndVersion(open, DESKTOP),
  'sky and version on a desktop, dark': open => skyAndVersion(open, { ...DESKTOP, colorScheme: 'dark' }),
  'sky and version on a phone, light': open => skyAndVersion(open, { ...PHONE, colorScheme: 'light' }),
  'sky and version on a phone, dark': open => skyAndVersion(open, PHONE),
  async 'the caution notice stays until it is accepted, then moves to the header'(open) {
    for (const device of [DESKTOP, PHONE]) {
      const page = await open({ ...device, keepCaution: true }),
        { width } = device.viewport,
        shown = () => page.evaluate(() => document.querySelector('#caution').open),
        icon = page.locator('#show-caution');
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(100);
      assert.ok((await shown()) && !(await icon.isVisible()), 'Escape closes the first notice');
      await page.reload();
      assert.ok(await shown(), 'the notice is gone before it was accepted');
      await screenshot(page, `caution-${width}`);
      await page.click('text=I understand');
      assert.ok(!(await shown()) && (await icon.isVisible()));
      await page.reload();
      assert.ok(!(await shown()) && (await icon.isVisible()), 'the notice opens again after it was accepted');
      await settled(page);
      await screenshot(page, `header-${width}`, { clip: { x: 0, y: 0, width, height: 190 } });
      await icon.click();
      assert.equal(await page.innerText('#accept-caution'), 'Close');
      await page.keyboard.press('Escape');
      assert.equal(await shown(), false);
    }
  },
  async 'the header names the analysis and its icons undo, redo and save'(open) {
    const page = await open({ ...PHONE, viewport: { width: 340, height: 640 } }),
      name = () => page.innerText('#current-name'),
      first = await name();
    await show(page, 'build');
    await type(page, '#name', 'A name that is much too long for the header of a small phone');
    await settled(page);
    assert.match(await name(), /^A name that is/);
    await assertFits(page, 'header');
    await page.click('#undo');
    assert.equal(await name(), first);
    await page.click('#redo');
    await settled(page);
    await page.click('#save');
    assert.ok(await page.evaluate(() => document.querySelector('#save').classList.contains('done')), 'no tick');
    assert.match((await stored(page, 'sets'))[0].buildUps[0].name, /^A name that is/);
  },
  async 'weather changes gradually and can be paused'(open) {
    const page = await open(),
      { scenes, jump } = await page.evaluate(watchWeather),
      label = () => page.getAttribute('#sky', 'aria-label');
    assert.ok(scenes >= 4 && jump <= 15, `${scenes} scenes, colour step ${jump}`);
    await page.click('#sky');
    assert.equal(await label(), 'Pause the weather background');
    await page.click('#sky');
    await page.reload();
    assert.equal(await label(), 'Play the weather background');
    const still = await open({ ...DESKTOP, reducedMotion: 'reduce' });
    assert.equal(await still.evaluate(() => SKY.on), false);
  },
  // Until version 43 the app was called BasilWET, and stored entries, drawings and messages said so
  async 'what BasilWET stored in the browser is kept'(open) {
    const page = await open(DESKTOP);
    await show(page, 'junctions');
    await press(page, 'addUsualJunctions');
    await settled(page);
    await page.click('#save');
    const entries = await page.evaluate(() => {
      const kept = Object.entries(localStorage).map(([key, value]) => [key.replace('basiltem.', 'basilwet.'), value]);
      localStorage.clear();
      for (const [key, value] of kept) localStorage[key] = value;
      return kept;
    });
    assert.ok(entries.length > 3 && entries.every(([key]) => key.startsWith('basilwet.')));
    await page.reload();
    await settled(page);
    assert.equal(await isOpen(page), false, 'the welcome note is shown again');
    assert.equal(
      await page.locator('#caution[open], #caution:not([hidden]):visible').count(),
      0,
      'the caution is back',
    );
    const after = await page.evaluate(() => ({ ...localStorage }));
    for (const [key, value] of entries) {
      assert.equal(after[key], value, `${key} was changed`);
      assert.deepEqual(JSON.parse(after[key.replace('basilwet.', 'basiltem.')]), JSON.parse(value), key);
    }
  },
  async 'a full browser storage moves what BasilWET stored'(open) {
    const page = await open(DESKTOP);
    await page.click('#save');
    const sets = await page.evaluate(() => {
      const sets = localStorage['basiltem.sets'],
        set = localStorage['basiltem.set'];
      localStorage.clear();
      Object.assign(localStorage, { 'basilwet.sets': sets, 'basilwet.set': set, 'basilwet.cautionAccepted': '1' });
      let room = 6e6; // fill what is left
      for (let n = 0; room >= 1; n++)
        try {
          localStorage['other' + n] = 'x'.repeat(room);
        } catch {
          room = Math.floor(room / 2);
        }
      return sets;
    });
    await page.reload();
    await settled(page);
    const after = await page.evaluate(() => ({ ...localStorage }));
    assert.equal(after['basiltem.sets'], sets);
    assert.equal(after['basilwet.sets'], undefined);
  },
  async 'a basilcad that still says BasilWET is understood'(open) {
    const page = await open(DESKTOP);
    await show(page, 'junctions');
    await press(page, 'addUsualJunctions');
    await settled(page);
    const [download] = await Promise.all([page.waitForEvent('download'), press(page, 'exportDrawing')]),
      drawing = JSON.parse(fs.readFileSync(await download.path(), 'utf8')),
      psi = await page.innerText('#junction-result b'),
      app = page.url().split('#')[0],
      holder = app.replace('index.html', 'holder.html');
    assert.deepEqual(drawing['x-basilwet'], drawing['x-basiltem']);
    delete drawing['x-basiltem'];
    for (const type of drawing.types) {
      type['x-basilwet'] = type['x-basiltem'];
      delete type['x-basiltem'];
    }
    await page.route(holder, route =>
      route.fulfill({
        contentType: 'text/html',
        body: `<iframe src="${app}#panel" style="width:340px;height:800px"></iframe>
          <script>window.heard = []; addEventListener('message', ({ data }) => heard.push(data));</script>`,
      }),
    );
    await page.goto(holder);
    await page.waitForFunction(() => window.heard.length === 2);
    assert.deepEqual(await page.evaluate(() => window.heard.map(m => m.ready && m.kind)), [
      'basiltem-panel',
      'basilwet-panel',
    ]);
    await page.evaluate(d => frames[0].postMessage({ kind: 'basilwet-live', id: 'a', drawing: d, selected: [] }, '*'), drawing); // prettier-ignore
    const frame = page.frames()[1];
    await frame.waitForFunction(value => document.querySelector('.figures b')?.textContent === value, psi);
    await frame.click('[data-action=panelTab][data-value=heat]'); // so that it has the focus
    await frame.press('body', 'Control+z');
    await page.waitForFunction(() => window.heard.at(-1).step === 'undo');
    assert.equal(await page.evaluate(() => window.heard.at(-1).kind), 'basilwet-panel');
  },
  async 'the panel in basilcad calculates each drawing it is sent'(open) {
    const page = await open(DESKTOP);
    await show(page, 'junctions');
    await press(page, 'addUsualJunctions');
    await settled(page);
    const [download] = await Promise.all([page.waitForEvent('download'), press(page, 'exportDrawing')]),
      drawing = JSON.parse(fs.readFileSync(await download.path(), 'utf8')),
      app = page.url().split('#')[0],
      holder = app.replace('index.html', 'holder.html');
    const psi = await page.innerText('#junction-result b');
    // a page that stands for basilcad
    await page.route(holder, route =>
      route.fulfill({
        contentType: 'text/html',
        body: `<body style="margin:0"><iframe src="${app}#panel" style="border:0;width:340px;height:800px"></iframe>
          <script>window.heard = [];
          addEventListener('message', ({ data }) => heard.push(data));
          window.send = message => frames[0].postMessage({ kind: 'basiltem-live', ...message }, '*');</script>`,
      }),
    );
    await page.goto(holder);
    await page.waitForFunction(() => window.heard.some(m => m.ready));
    const frame = page.frames()[1],
      figure = () => frame.innerText('.figures b'),
      tab = name => frame.click(`[data-action=panelTab][data-value=${name}]`),
      isWide = () => frame.evaluate(() => document.documentElement.scrollWidth),
      // a material for the layer with this text
      choose = async (layer, material) => {
        await tab('build');
        await frame.click(`.layer:has-text("${layer}")`);
        await frame.click(`.option[data-value=${material}]`);
      };
    await page.evaluate(d => window.send({ id: 'a', drawing: d, selected: [], theme: 'dark' }), drawing);
    await frame.waitForFunction(value => document.querySelector('.figures b')?.textContent === value, psi);
    await tab('heat');
    await frame.waitForSelector('#panel-map canvas');
    assert.equal(await isWide(), 340);
    // the frosted palette shows through: a frame is see-through only without a background and in the scheme of the page around it
    assert.deepEqual(
      await frame.evaluate(
        () =>
          [...document.querySelectorAll('html, body, #panel, #panel-head, #panel-scroll, #panel-body')]
            .map(e => getComputedStyle(e))
            .filter(
              ({ backgroundColor, backgroundImage }) =>
                backgroundColor !== 'rgba(0, 0, 0, 0)' || backgroundImage !== 'none',
            ).length,
      ),
      0,
    );
    assert.deepEqual(
      await frame.evaluate(() => [document.documentElement, document.body].map(e => getComputedStyle(e).colorScheme)),
      ['light', 'dark'],
    );
    // a tap on a layer selects its shapes in the drawing, and a material goes to them
    await choose('Plasterboard', 'xps');
    await page.waitForFunction(() => window.heard.some(m => m.id === 'a' && /^XPS/.test(m.material?.name)));
    const [selected, given] = await page.evaluate(() => [window.heard.find(m => m.select).select, window.heard.at(-1)]);
    assert.ok(selected.length && selected.every(Boolean));
    assert.deepEqual(given.shapes, selected);

    // a drawing of its own: a solid wall, whose room has to be named
    const wall = { id: 1, kind: 'rect', type: 'Brick wall', start: [0, -1000], end: [215, 1000] },
      slab = { id: 2, kind: 'rect', type: 'Slab', start: [-600, -100], end: [1000, 100] },
      own = {
        format: 'basil-drawing',
        version: 10,
        types: [{ name: wall.type }, { name: slab.type }],
        objects: [wall, slab],
      };
    await page.evaluate(d => window.send({ id: 'b', drawing: d, selected: [], theme: 'light' }), own);
    await frame.waitForSelector('text=Which side is the room?');
    for (let n = 0; n < 2; n++) {
      const right = await frame.$$eval('.air.outdoors', list => {
        const places = list.map(b => parseFloat(b.style.left));
        return places.indexOf(Math.max(...places));
      });
      await frame.click(`.air.outdoors >> nth=${right}`);
      await page.waitForTimeout(300);
    }
    await frame.waitForFunction(() => +document.querySelector('.figures b').textContent > 0.1);
    assert.equal(await page.evaluate(() => window.heard.at(-1).detail.airs.length), 2);
    // every name stands clear of the picture and of the others, and has an arrow that ends in the picture
    const { boxes, map, tips } = await frame.evaluate(() => {
      const edges = e => (({ left, top, right, bottom }) => [left, top, right, bottom])(e.getBoundingClientRect());
      return {
        boxes: [...document.querySelectorAll('.air')].map(edges),
        map: edges(document.querySelector('#panel-map .map')),
        tips: [...document.querySelectorAll('.arrows path[fill="var(--ink)"]')].map(edges),
      };
    });
    const meet = ([a, b, c, d], [e, f, g, h]) => a < g && e < c && b < h && f < d;
    assert.equal(boxes.length, 4);
    assert.equal(tips.length, 4);
    assert.ok(boxes.every((box, n) => [map, ...boxes.slice(n + 1)].every(other => !meet(box, other))));
    assert.ok(tips.every(tip => meet(tip, map)));
    // the rooms are tinted, and what meets a side that continues goes on past it
    const sides = await frame.evaluate(() => {
      const beyond = document.querySelector('#panel-map .beyond'),
        { data } = beyond.getContext('2d').getImageData(0, 0, beyond.width, beyond.height);
      return {
        words: ['left', 'right', 'top', 'bottom'].map(side => document.querySelector(`#panel-map .side.${side}`).innerText.trim()), // prettier-ignore
        isDrawn: data.some(Boolean),
        rooms: document.querySelector('#panel-map .rooms path').getAttribute('d').length,
      };
    });
    assert.deepEqual(sides.words, ['Continues', 'Continues', 'Continues', 'Continues']);
    assert.ok(sides.isDrawn && sides.rooms);
    // the materials come from the names, and can be changed for the type
    await tab('build');
    assert.match(await frame.innerText('.layer >> nth=0'), /^Facing brick, clay\s+Brick wall, 1 shape/);
    const usual = await figure();
    await choose('Facing brick', 'aac460');
    await page.waitForFunction(() => window.heard.at(-1).detail?.materials['Brick wall'] === 'aac460');
    await frame.waitForFunction(was => document.querySelector('.figures b').textContent !== was, usual);
    await choose('Brick wall', 'brick_f');
    await frame.waitForFunction(was => document.querySelector('.figures b').textContent === was, usual);
    // a list of materials follows what is selected in the drawing
    await frame.click('.layer >> nth=0');
    await page.evaluate(() => window.send({ id: 'b', selected: [2] }));
    await frame.waitForSelector('text=Material of “Slab”');
    await frame.fill('#panel-search', '0.035');
    await frame.waitForSelector('text=With a λ close to this');
    assert.equal(await frame.locator('.option:has-text("Facing brick")').count(), 0);
    // selected lines can become a membrane: they close that list, and are offered on every tab
    await page.evaluate(() => window.send({ id: 'b', selected: [], lines: [9] }));
    await frame.waitForSelector('.chosen:has-text("1 line selected")');
    await tab('heat');
    await frame.click('.chosen [data-action=panelLines]');
    await page.evaluate(() => window.send({ id: 'b', selected: [], lines: [8] })); // the open list is for the lines selected now
    await frame.click('.option[data-value=vcl_pe]');
    await page.waitForFunction(() => window.heard.at(-1).membrane && window.heard.at(-1).lines[0] === 8);
    await page.evaluate(() => window.send({ id: 'b', selected: [], lines: [] }));
    await frame.waitForSelector('.chosen', { state: 'detached' });
    // moisture in the plain wall, which is out of date after a change: the mark on the tab checks it again
    await tab('setup');
    await frame.selectOption('#panel-directions', 'four');
    await tab('moisture');
    await frame.click('.run [data-action=panelMoisture]');
    await frame.waitForSelector('.part .st');
    assert.match(await frame.innerText('.part'), /No moisture problem found[^]*Shown: facing/);
    assert.equal(await frame.locator('.grid button').count(), 4);
    assert.equal(await frame.locator('#months svg').count(), 12);
    await frame.click('#months button >> nth=1');
    assert.equal(await frame.locator('#months svg').count(), 1);
    await frame.waitForSelector('.tab .ic.ok');
    // another detail and back: the results are still there, and not out of date. A detail that has changed meanwhile says so
    const checkedPart = await frame.innerText('.part'),
      { detail } = await page.evaluate(() => window.heard.findLast(m => m.detail)),
      go = (id, sent, about) => page.evaluate(m => window.send({ selected: [], ...m }), { id, drawing: sent, detail: about }); // prettier-ignore
    await go('c', own, null);
    await frame.waitForSelector('text=Which side is the room?');
    await go('b', own, detail);
    await frame.waitForSelector('.part .st', { timeout: 5000 });
    assert.equal(await frame.innerText('.part'), checkedPart);
    assert.equal(await frame.locator('.run, .part.old').count(), 0);
    assert.equal(await figure(), usual);
    await go('c', own, null);
    await frame.waitForSelector('.part', { state: 'detached' });
    await go('b', own, { ...detail, airtightness: 10 });
    await frame.waitForSelector('.part.old');
    await go('b', own, detail);
    await frame.waitForSelector('.part:not(.old)');
    // with studs the check takes longer, and it goes on while another detail is shown
    const wool = structuredClone(own),
      studs = { wall: { layer: 'Mineral wool, 0.035', material: 'timber', spacing: 400 } };
    wool.types[0].name = wool.objects[0].type = 'Mineral wool';
    await go('d', wool, { ...detail, studs });
    await tab('moisture');
    await frame.click('.run [data-action=panelMoisture]');
    await frame.waitForSelector('text=The check along them follows');
    await go('b', own, detail);
    await frame.waitForSelector('text=/Shown: facing/');
    assert.equal(await frame.innerText('.part'), checkedPart);
    await go('d', wool, { ...detail, studs });
    await frame.waitForSelector('text=/Checked along the studs too/', { timeout: 60000 });
    assert.equal(await frame.locator('.run, .part.old').count(), 0);
    await go('b', own, detail);
    await tab('setup');
    assert.equal(await frame.locator('.again').count(), 0);
    await frame.selectOption('#panel-airtightness', { index: 1 });
    await frame.click('.again');
    await frame.waitForSelector('.turning');
    await frame.waitForSelector('.turning', { state: 'detached' });
    assert.equal(await frame.locator('.again').count(), 0);
    assert.equal(await isWide(), 340);
    // a change that helps can be used here if it is one of the conditions
    await tab('moisture');
    await frame.click('[data-action=panelFixes]');
    const cream = '.fix:has-text("water-repellent cream") button';
    await frame.waitForSelector(cream, { timeout: 60000 });
    await frame.click(cream);
    await page.waitForFunction(() => window.heard.at(-1).detail?.coating === 'cream');
    // studs need insulation, and add heat loss
    await choose('Brick wall', 'mw35');
    await frame.click('[data-action=panelStuds]');
    await frame.selectOption('#panel-studs-0', { index: 1 });
    await frame.fill('#panel-stud-0-spacing', '400');
    await frame.press('#panel-stud-0-spacing', 'Tab');
    await page.waitForFunction(() => window.heard.at(-1).detail?.studs[0]?.spacing === 400);
    await frame.fill('#panel-stud-0-cold', '20');
    await frame.press('#panel-stud-0-cold', 'Tab');
    await page.waitForFunction(() => window.heard.at(-1).detail?.studs[0]?.cold === 20);
    assert.match(await frame.getAttribute('.stud-picture', 'aria-label'), /20 mm from the cold side/);
    assert.equal(await isWide(), 340);
    await tab('heat');
    await frame.click('details[data-kept=more] summary');
    await frame.waitForSelector('text=/Spread evenly: λ 0.035 of Mineral wool/');
    // the wall opens in the whole app as a build-up
    await tab('build');
    await frame.waitForSelector('.bracket:has-text("at 400")');
    const link = await frame.getAttribute('a.open:not([hidden])', 'href');
    await frame.press('body', 'Control+z');
    await page.waitForFunction(() => window.heard.at(-1).step === 'undo');
    assert.equal(await page.evaluate(() => window.heard.at(-1).kind), 'basiltem-panel');
    await screenshot(page, 'panel');
    // a void between a floor and the soil: no pass until its ventilation is chosen
    const latestB = await page.evaluate(() => window.heard.findLast(m => m.detail).detail),
      overSoil = {
        ...{ format: 'basil-drawing', version: 10 },
        types: ['Clay or silt soil', 'Mineral wool', 'Loft roll, 0.044'].map(name => ({ name })),
        objects: [
          { id: 1, kind: 'rect', type: 'Clay or silt soil', start: [-2000, -1200], end: [0, -500] },
          { id: 2, kind: 'rect', type: 'Mineral wool', start: [0, -1200], end: [215, 2000] },
          { id: 3, kind: 'rect', type: 'Loft roll, 0.044', start: [-2000, 0], end: [0, 100] },
        ],
      };
    await go('v', overSoil, { moistureLoads: 'normal', directions: 'one', cuts: { left: true, top: true, right: false, bottom: false }, airs: [{ at: [-1000, 1000], kind: 'room' }] }); // prettier-ignore
    await tab('moisture');
    await frame.click('.run [data-action=panelMoisture]');
    await frame.waitForSelector('.part .st');
    await frame.click('.parts button:has-text("void")');
    assert.match(await frame.innerText('.part'), /Assumes a ventilated void/);
    assert.equal(await frame.locator('.parts button:has-text("void") .ic.info').count(), 1);
    await screenshot(page, 'panel-void');
    await frame.click('[data-action=panelVoid][data-value=none]');
    await page.waitForFunction(() => window.heard.findLast(m => m.detail).detail.voidAir === 'none');
    await frame.waitForSelector('.parts button:has-text("unventilated void")');
    await frame.waitForSelector('.run', { state: 'detached', timeout: 60000 });
    await frame.click('.parts button:has-text("void")');
    assert.match(await frame.innerText('.part'), /mould risk|Mould is likely/);
    assert.equal(await isWide(), 340);
    await screenshot(page, 'panel-void-closed');
    await tab('build');
    await frame.waitForSelector('.layer:has-text("Unventilated void")');
    await screenshot(page, 'panel-void-build');
    await go('b', own, latestB);
    // the picture and the tables for a sheet, once without and once with the moisture check
    const reports = await page.evaluate(
        async message => {
          const before = window.heard.length,
            list = () => window.heard.slice(before).filter(m => m.report);
          window.send(message);
          while (!list().length || list().at(-1).report.busy) await new Promise(resolve => setTimeout(resolve, 50));
          return list();
        },
        {
          id: 'c',
          drawing: own,
          detail: latestB,
          selected: [],
          theme: 'light',
          wants: { key: 'sheet', moisture: true },
        },
      ),
      [first, last] = reports.map(m => m.report);
    assert.deepEqual(
      [reports.length, reports[0].id, first.key, first.problem, first.busy],
      [2, 'c', 'sheet', null, true],
    );
    assert.deepEqual(first.picture.box.map(Math.round), [-600, -1000, 1000, 1000]);
    assert.match(first.picture.image, /^data:image\/png;base64,/);
    assert.match(first.picture.edges + first.picture.isotherms, /^(M-?[\d.]+ -?[\d.]+L-?[\d.]+ -?[\d.]+)+$/);
    assert.deepEqual(Object.keys(first.tables), ['heat', 'materials', 'elements', 'conditions']);
    assert.deepEqual(Object.keys(last.tables), [...Object.keys(first.tables), 'moisture', 'checks', 'layers']);
    assert.deepEqual(
      [first.graphs, Object.keys(last.graphs)],
      [undefined, ['months', 'mould', 'hours', 'water', 'timber']],
    );
    assert.equal(last.graphs.months.groups[0].panels.length, 12);
    assert.equal(first.tables.heat.figures.length, 3);
    for (const { x, y, lines = [], bars = [] } of Object.values(last.graphs).flatMap(({ groups }) =>
      groups.flatMap(({ panels }) => panels),
    )) {
      assert.ok(lines.length + bars.length);
      for (const { points } of lines)
        assert.ok(
          points.length > 3 && points.every((v, n) => (n % 2 ? v >= y.low && v <= y.high : v >= x.low && v <= x.high)),
        );
    }
    for (const { columns, rows } of Object.values(last.tables))
      assert.ok(
        rows.length && rows.every(cells => cells.length === columns.length && !/<|undefined|NaN/.test(cells.join())),
      );
    await page.goto('about:blank');
    await page.goto(link);
    await page.waitForFunction(() => document.getElementById('current-name')?.textContent === 'Wall from basilcad');
    assert.match(await page.innerText('main'), /Mineral wool, 0.035/);
  },
};
browser.runBrowserChecks(CHECKS, process.argv[2]);
