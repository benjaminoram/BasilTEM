// One browser check for each fault that has been fixed, so that it cannot come back unnoticed.
// Usage: node tests/regressions.js [part of a check's name]
const assert = require('assert');
const path = require('path');
const { chromium } = require('playwright');

const APP = 'file://' + path.resolve(__dirname, '../index.html');
const current = page => page.evaluate(() => JSON.parse(localStorage['dratmech.current']));
const show = (page, name) => page.click(`nav a[href="#${name}"]`);

async function settled(page) {
  await page.waitForTimeout(500); // longer than the delay before a recalculation starts
  await page.waitForFunction(() => document.querySelector('#busy').style.display === 'none', null, { timeout: 60000 });
}
async function type(page, field, value) {
  await page.fill(field, value);
  await page.press(field, 'Tab');
}

const CHECKS = {
  // ui.js opened a bracket wall by its internal id, so it never followed the routes a person takes to find one.
  async 'helping hand brackets can be found from every page that offers walls'(page) {
    const group = 'Rainscreen on helping hand brackets';
    const cards = area => page.locator(`${area} .card`).count();
    await page.setViewportSize({ width: 390, height: 844 });
    await show(page, 'library');
    const all = await cards('#lib');
    await page.selectOption('#lqt', group);
    assert.equal(await cards('#lib'), 12);
    for (const words of ['helping hands', 'Helping-hand', 'bracket helping']) {
      await page.fill('#lq', words);
      await page.waitForTimeout(300);
      assert.equal(await cards('#lib'), 12, words);
    }
    await page.fill('#lq', '');
    await page.waitForTimeout(300);
    assert.equal(await cards('#lib'), all);

    await show(page, 'build');
    assert.match(await page.innerText('label[for=bk]'), /helping hand/i);
    await page.click('text=Add a layer on the outside');
    await page.fill('#pq', 'helping hands');
    assert.equal(await cards('#pl'), 1);
    await page.fill('#pq', '');
    await page.screenshot({ path: path.join(__dirname, 'shots/find_layer.png') });
    await page.click('[data-a=tobk]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'bk');
    const box = await page.locator('#bk').boundingBox();
    assert.ok(box.y > 70 && box.y + box.height < 844, 'bracket settings are not in view');
    await page.screenshot({ path: path.join(__dirname, 'shots/find_layer2.png') });
    await page.click('.nm >> nth=0'); // changing a layer's material offers materials only
    assert.equal(await page.locator('[data-a=tobk]').count(), 0);
    await page.click('[data-a=closepick]');
    await page.click('[data-a=hhwalls]');
    assert.equal(await cards('#pl'), 12);
    await page.screenshot({ path: path.join(__dirname, 'shots/find_picker.png') });
    await page.click('#pl .card >> nth=0');
    await show(page, 'build');
    assert.equal(await page.inputValue('#bk'), 'alu_c');
    await page.locator('#bk').scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(__dirname, 'shots/find_build.png') });

    await page.click('header >> text=Guided setup');
    await page.click('[data-a=zgoal][data-i=new]');
    await page.click('[data-a=znext]');
    await page.click('[data-a=zel][data-i=wall]');
    await page.click('[data-a=znext]');
    await page.selectOption('#zqt', group);
    assert.equal(await cards('#zl'), 12);
    await page.screenshot({ path: path.join(__dirname, 'shots/find_wizard.png') });
    await page.click('#zl .card >> nth=0');
    assert.match(await page.innerText('#wiz'), /helping hand brackets/i);
    assert.equal(await page.inputValue('#zqt'), group);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page is wider than the screen');
  },
  async 'household numbers survive a reload'(page) {
    await show(page, 'conditions');
    await page.selectOption('#room', 'household');
    await type(page, '#hn', '500');
    const used = (await current(page)).c.hh.n;
    await settled(page);
    await page.reload();
    await settled(page);
    assert.equal((await current(page)).c.hh.n, used);
    await show(page, 'conditions');
    assert.equal(await page.inputValue('#hn'), String(used));
  },
  async 'grid check is cleared when the design changes'(page) {
    await show(page, 'report');
    await page.click('[data-a=grid]');
    await page.waitForSelector('text=Compared with', { timeout: 60000 });
    await show(page, 'library');
    await page.click('[data-i=w_solid13]');
    await settled(page);
    await show(page, 'report');
    assert.equal(await page.isVisible('text=Compared with'), false);
  },
  async 'chosen chart position is kept after an edit'(page) {
    const chosen = () => page.innerText('button[data-a=sel][aria-pressed=true]');
    await page.locator('button[data-a=sel]', { hasText: 'On the room surface' }).click();
    await show(page, 'build');
    await type(page, '#d3', '65');
    await settled(page);
    await show(page, 'results');
    assert.match(await chosen(), /On the room surface/);
    await show(page, 'library');
    await page.click('[data-i=w_solid9]');
    await settled(page);
    assert.doesNotMatch(await chosen(), /On the room surface, 0\.0/);
  },
  async 'undo keys are ignored during the guided setup'(page) {
    await show(page, 'build');
    await type(page, '#d0', '300');
    await settled(page);
    await page.click('header >> text=Guided setup');
    await page.keyboard.press('Control+z');
    await page.click('[data-a=zquit]');
    assert.equal((await current(page)).layers[0].d, 300);
    assert.equal(await page.inputValue('#d0'), '300');
  },
  async 'a copy is not started while calculating'(page) {
    await show(page, 'build');
    await type(page, '#d0', '301');
    await show(page, 'saved');
    await page.click('[data-a=savecopy]');
    assert.doesNotMatch((await current(page)).name, /\(copy\)/);
  },
  async 'site altitude of 0 m is reported as 0 m'(page) {
    await show(page, 'conditions');
    await page.selectOption('#clim', 'Denver');
    await type(page, '#alt', '0');
    await settled(page);
    await show(page, 'report');
    assert.match(await page.innerText('.rep'), /Altitude\s+0 m/);
  },
  async 'felt fix is offered for old felt only'(page) {
    const offered = async layer => {
      await show(page, 'build');
      await page.click('.row [data-a=add][data-i="-1"]');
      await page.click(`[data-a=setmat][data-i=${layer}]`);
      await settled(page);
      await show(page, 'results');
      await page.click('[data-a=fixes]');
      await page.waitForSelector('[data-a=usefix]', { timeout: 60000 });
      return (await page.innerText('#fixsec')).includes('Replace the old felt');
    };
    assert.equal(await offered('kraft'), false);
    assert.equal(await offered('felt1f'), true);
  },
  async 'changing the goal takes back the damp settings'(page) {
    const before = (await current(page)).c;
    await page.click('header >> text=Guided setup');
    await page.click('[data-a=zgoal][data-i=damp]');
    await page.click('[data-a=zgoal][data-i=new]');
    await page.click('[data-a=znext]');
    await page.click('[data-a=znext]');
    await page.click('[data-a=zcon][data-i=w_new_full]');
    for (let i = 0; i < 5; i++) await page.click('[data-a=znext]');
    await settled(page);
    const { room, T, f0 } = (await current(page)).c;
    assert.deepEqual({ room, T, f0 }, { room: before.room, T: before.T, f0: before.f0 });
  },
};

async function runCheck(browser, name) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  try {
    await context.route('**/*googleapis*/**', route => route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(APP);
    await settled(page);
    // store the starting design, as any edit would
    await show(page, 'build');
    await type(page, '#nm', 'Check');
    await settled(page);
    await show(page, 'results');
    await CHECKS[name](page);
    assert.deepEqual(errors, []);
    console.log('ok   ' + name);
    return true;
  } catch (e) {
    console.log('FAIL ' + name + '\n     ' + e.message.split('\n').slice(0, 8).join('\n     '));
    return false;
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' }).catch(() => chromium.launch());
  const waiting = Object.keys(CHECKS).filter(name => name.includes(process.argv[2] || ''));
  let failed = 0;
  const worker = async () => { while (waiting.length) if (!await runCheck(browser, waiting.shift())) failed++; };
  await Promise.all([worker(), worker(), worker()]);
  await browser.close();
  if (failed) process.exitCode = 1;
})();
