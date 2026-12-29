// One browser check for each fault that has been fixed, so that it cannot come back unnoticed.
// Usage: node tests/regressions.js [part of a check's name]
const assert = require('assert');
const {
  runBrowserChecks,
  openPalette,
  current,
  stored,
  show,
  showDays,
  type,
  settled,
  screenshot,
} = require('./browser.js');

const CHECKS = {
  // ui.js opened a bracket wall by its internal id, so it never followed the routes a person takes to find one.
  async 'helping hand brackets can be found from every page that offers walls'(page) {
    const group = 'Rainscreen on helping hand brackets';
    const cards = area => page.locator(`${area} .card`).count();
    await page.setViewportSize({ width: 390, height: 844 });
    await show(page, 'library');
    const all = await cards('#library-list');
    await page.selectOption('#library-type', group);
    assert.equal(await cards('#library-list'), 12);
    for (const words of ['helping hands', 'Helping-hand', 'bracket helping']) {
      await page.fill('#library-search', words);
      await page.waitForTimeout(300);
      assert.equal(await cards('#library-list'), 12, words);
    }
    await page.fill('#library-search', '');
    await page.waitForTimeout(300);
    assert.equal(await cards('#library-list'), all);

    await show(page, 'build');
    assert.match(await page.innerText('label[for=bracket-type]'), /helping hand/i);
    await page.click('text=Add a layer on the outside');
    await page.fill('#picker-search', 'helping hands');
    assert.equal(await cards('#picker-list'), 1);
    await page.fill('#picker-search', '');
    await screenshot(page, 'find_layer');
    await page.click('[data-action=showBracketSettings]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'bracket-type');
    const box = await page.locator('#bracket-type').boundingBox();
    assert.ok(box.y > 70 && box.y + box.height < 844, 'bracket settings are not in view');
    await screenshot(page, 'find_layer2');
    await page.click('.nm >> nth=0'); // changing a layer's material offers materials only
    assert.equal(await page.locator('[data-action=showBracketSettings]').count(), 0);
    await page.click('[data-action=closePicker]');
    await page.click('[data-action=pickBracketWall]');
    assert.equal(await cards('#picker-list'), 12);
    await screenshot(page, 'find_picker');
    await page.click('#picker-list .card >> nth=0');
    await show(page, 'build');
    assert.equal(await page.inputValue('#bracket-type'), 'alu_c');
    await page.locator('#bracket-type').scrollIntoViewIfNeeded();
    await screenshot(page, 'find_build');

    await page.click('header >> text=Guided setup');
    await page.click('[data-action=setupGoal][data-value=new]');
    await page.click('[data-action=setupNext]');
    await page.click('[data-action=setupElement][data-value=wall]');
    await page.click('[data-action=setupNext]');
    await page.selectOption('#setup-type', group);
    assert.equal(await cards('#setup-list'), 12);
    await screenshot(page, 'find_wizard');
    await page.click('#setup-list .card >> nth=0');
    assert.match(await page.innerText('#setup'), /helping hand brackets/i);
    assert.equal(await page.inputValue('#setup-type'), group);
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'page is wider than the screen',
    );
  },
  // ui.js never pointed at a chart, so nothing saw what happens to its readout.
  async 'the readout of a chart goes when the page scrolls or changes'(page) {
    const readout = () => page.isVisible('#tip'),
      point = async () => {
        await page.evaluate(() => scrollTo(0, 0));
        await page.waitForTimeout(100);
        const { x, y, width } = await page.locator('#section-drawing').boundingBox();
        await page.mouse.move(x + width / 2, y + 100);
        await page.mouse.move(x + width / 2 + 3, y + 100);
        assert.ok(await readout(), 'no readout at the pointer');
      };
    await showDays(page);
    await point();
    await page.evaluate(() => scrollTo(0, 200));
    await page.waitForTimeout(100);
    assert.equal(await readout(), false, 'it stays after scrolling');
    assert.equal(await page.locator('#section-drawing .cursor').getAttribute('d'), null);
    for (const leave of [
      () => (location.hash = 'conditions'),
      () => dispatchEvent(new PointerEvent('pointercancel')),
      () => document.querySelector('h1').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })),
    ]) {
      await show(page, 'results');
      await point();
      await page.evaluate(leave);
      await page.waitForTimeout(100);
      assert.equal(await readout(), false, 'it stays after ' + leave);
    }
  },
  async 'household numbers survive a reload'(page) {
    await show(page, 'conditions');
    await page.selectOption('#room', 'household');
    await type(page, '#household-people', '500');
    const used = (await current(page)).conditions.household.people;
    await settled(page);
    await page.reload();
    await settled(page);
    assert.equal((await current(page)).conditions.household.people, used);
    await show(page, 'conditions');
    assert.equal(await page.inputValue('#household-people'), String(used));
  },
  async 'grid check is cleared when the design changes'(page) {
    await show(page, 'report');
    await page.click('[data-action=checkGrid]');
    await page.waitForSelector('text=Compared with', { timeout: 60000 });
    await show(page, 'library');
    await page.click('[data-value=w_solid13]');
    await settled(page);
    await show(page, 'report');
    assert.equal(await page.isVisible('text=Compared with'), false);
  },
  async 'chosen chart position is kept after an edit'(page) {
    const chosen = () => page.innerText('button[data-action=selectPosition][aria-pressed=true]');
    await page.locator('button[data-action=selectPosition]', { hasText: 'On the room surface' }).click();
    await show(page, 'build');
    await type(page, '#layer-3-thickness', '65');
    await settled(page);
    await show(page, 'results');
    assert.match(await chosen(), /On the room surface/);
    await show(page, 'library');
    await page.click('[data-value=w_solid9]');
    await settled(page);
    assert.doesNotMatch(await chosen(), /On the room surface, 0\.0/);
  },
  async 'undo keys are ignored during the guided setup'(page) {
    await show(page, 'build');
    await type(page, '#layer-0-thickness', '300');
    await settled(page);
    await page.click('header >> text=Guided setup');
    await page.keyboard.press('Control+z');
    await page.click('[data-action=setupCancel]');
    assert.equal((await current(page)).layers[0].d, 300);
    assert.equal(await page.inputValue('#layer-0-thickness'), '300');
  },
  async 'a set saved while calculating gets the result afterwards'(page) {
    await show(page, 'build');
    await type(page, '#layer-0-thickness', '301');
    await show(page, 'saved');
    await page.click('[data-action=saveCopy]');
    const saved = async () => (await stored(page, 'sets'))[0];
    assert.match((await saved()).name, /\(copy\)$/);
    assert.equal((await saved()).buildUps[0].result, null);
    await settled(page);
    assert.ok((await saved()).buildUps[0].result.U > 0);
  },
  async 'site altitude of 0 m is reported as 0 m'(page) {
    await show(page, 'conditions');
    await page.selectOption('#climate', 'Denver');
    await type(page, '#altitude', '0');
    await settled(page);
    await show(page, 'report');
    assert.match(await page.innerText('.rep'), /Altitude\s+0 m/);
  },
  async 'felt fix is offered for old felt only'(page) {
    const offered = async layer => {
      await show(page, 'build');
      await page.click('.row [data-action=addLayer][data-value="-1"]');
      await page.click(`[data-action=setMaterial][data-value=${layer}]`);
      await settled(page);
      await show(page, 'results');
      await page.click('[data-action=testFixes]');
      await page.waitForSelector('[data-action=applyFix]', { timeout: 60000 });
      return (await page.innerText('#fixes')).includes('Replace the old felt');
    };
    assert.equal(await offered('kraft'), false);
    assert.equal(await offered('felt1f'), true);
  },
  async 'changing the goal takes back the damp settings'(page) {
    const before = (await current(page)).conditions;
    await page.click('header >> text=Guided setup');
    await page.click('[data-action=setupGoal][data-value=damp]');
    await page.click('[data-action=setupGoal][data-value=new]');
    await page.click('[data-action=setupNext]');
    await page.click('[data-action=setupNext]');
    await page.click('[data-action=setupConstruction][data-value=w_new_full]');
    for (let i = 0; i < 5; i++) await page.click('[data-action=setupNext]');
    await settled(page);
    const { room, roomTemperature, startHumidity } = (await current(page)).conditions;
    assert.deepEqual(
      { room, roomTemperature, startHumidity },
      { room: before.room, roomTemperature: before.roomTemperature, startHumidity: before.startHumidity },
    );
  },
  async 'a long value in the checks goes under its title'(page) {
    const overlaps = () =>
      page.$$eval('.chk > div', rows =>
        rows
          .filter(row => {
            const box = element => {
              const range = document.createRange();
              range.selectNodeContents(element);
              return range.getBoundingClientRect(); // of the text, which can be wider than its element
            };
            const [title, value] = [box(row.querySelector('h3')), box(row.querySelector('b'))];
            return title.right > value.left && title.bottom > value.top + 1 && value.bottom > title.top + 1;
          })
          .map(row => row.innerText),
      );
    await page.$$eval('.chk > div', rows => {
      rows[0].querySelector('h3').textContent = 'Change in total water, whole wall';
      rows[0].querySelector('b').textContent = 'Still rising slowly, by 10 g/m² a year';
    });
    for (const width of [1100, 1280, 1600]) {
      await page.setViewportSize({ width, height: 900 });
      assert.deepEqual(await overlaps(), [], `at ${width} px`);
      const lines = await page.$eval(
        '.chk h3',
        h => h.getClientRects()[0].height / parseFloat(getComputedStyle(h).fontSize),
      );
      assert.ok(lines < 3, `the title is squeezed at ${width} px`);
    }
    await screenshot(page, 'checks_long_value');
    await page.setViewportSize({ width: 390, height: 844 });
    await openPalette(page, 'checks');
    assert.deepEqual(await overlaps(), [], 'on a phone');
    await screenshot(page, 'checks_long_value_phone');
  },
  async 'the page stays where it is when another chart is chosen'(page) {
    const tabs = await page.$$eval('[data-action=showChart]', all => all.map(tab => tab.dataset.value));
    const place = () =>
      page.evaluate(() => [scrollY, document.querySelector('#palette-charts .palette-body').scrollTop].map(Math.round));
    const visitAll = async () => {
      const before = await place();
      for (const tab of [...tabs, ...tabs.toReversed()]) {
        await page.$eval(`[data-action=showChart][data-value=${tab}]`, button => button.click());
        await page.waitForTimeout(50);
        assert.equal(await page.getAttribute(`[data-action=showChart][data-value=${tab}]`, 'aria-selected'), 'true');
        assert.equal(await page.locator('[data-action=showChart][aria-selected=true]').count(), 1);
        assert.deepEqual(await place(), before, tab);
      }
    };
    await page.setViewportSize({ width: 1280, height: 600 });
    await page.$eval('#palette-charts', box => box.scrollIntoView({ block: 'start' }));
    assert.ok((await place())[0] > 100, 'the page is not scrolled');
    await visitAll();
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await visitAll();
    await page.setViewportSize({ width: 390, height: 600 });
    await openPalette(page, 'charts');
    await page.$eval('#palette-charts .palette-body', body => (body.scrollTop = 60));
    await visitAll();
  },
};

// Each check starts on the results page of a stored design, as after any edit.
async function openStoredDesign(open) {
  const page = await open();
  await show(page, 'build');
  await type(page, '#name', 'Check');
  await settled(page);
  await show(page, 'results');
  return page;
}
runBrowserChecks(
  Object.fromEntries(
    Object.entries(CHECKS).map(([name, check]) => [name, async open => check(await openStoredDesign(open))]),
  ),
  process.argv[2],
);
