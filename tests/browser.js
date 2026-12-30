// Helpers for the checks that run in a browser
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { runChecks } = require('./check.js');

const APP = 'file://' + path.resolve(__dirname, '../index.html');
const DESKTOP = { viewport: { width: 1280, height: 900 }, colorScheme: 'light' };
const PHONE = { viewport: { width: 390, height: 844 }, colorScheme: 'dark', isMobile: true, hasTouch: true };
// Eight conditions for every edit would take most of the time of the tests, so the page starts with one: the same file with
// other defaults for three settings. open({ allConditions: true }) opens the file as it is.
const ONE_CONDITION = {
  "default: 'four'": "default: 'one'",
  "default: 'both'": "default: 'normal'",
  "default: 'two'": "default: 'cold'",
};
function pageWithOneCondition() {
  let html = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
  for (const [usual, single] of Object.entries(ONE_CONDITION)) {
    if (html.split(usual).length !== 2) throw Error(`index.html should have ${usual} once, see ONE_CONDITION`);
    html = html.replace(usual, single);
  }
  return html;
}
const AT_ONCE = 3; // checks that run side by side

const stored = (page, key) => page.evaluate(k => JSON.parse(localStorage['basiltem.' + k]), key);
const current = async page => {
  const { buildUps, current: index } = await stored(page, 'set');
  return buildUps[index].design;
};
async function show(page, name) {
  await page.click(`nav a[href="#${name}"]`);
  await page.waitForSelector(`nav a[href="#${name}"][aria-current]`);
}
const press = (page, action, value) =>
  page.click(`[data-action=${action}]${value == null ? '' : `[data-value="${value}"]`}`);
// On a phone a palette of the results page has to come out of the dock first
async function openPalette(page, id) {
  const tab = page.locator(`#dock [data-value=${id}]`);
  if ((await tab.isVisible()) && (await tab.getAttribute('aria-pressed')) === 'false') await tab.click();
}
// The large drawing of one day on the results page, in place of the twelve months
async function showDays(page) {
  await press(page, 'showDrawing', 'day');
  await page.waitForSelector('#section-drawing svg');
}
async function type(page, field, value) {
  await page.fill(field, value);
  await page.press(field, 'Tab');
}
// Waits until the calculation is done
async function settled(page) {
  await page.waitForTimeout(500); // longer than the delay before a recalculation starts
  await page.waitForFunction(() => document.querySelector('#busy').style.display === 'none', null, { timeout: 240000 });
}
const screenshot = (page, name, options) =>
  page.screenshot({ path: path.join(__dirname, 'shots', name + '.png'), ...options });

// Each check gets open(options), which starts the app as a new visitor with one condition to test, unless allConditions is
// set, and accepts the caution notice, unless keepCaution is set. Errors in the page fail the check.
async function runBrowserChecks(checks, only) {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' }).catch(() => chromium.launch()),
    names = Object.keys(checks),
    oneCondition = pageWithOneCondition();
  const isolated = name => async () => {
    const contexts = [],
      errors = [];
    const open = async ({ keepCaution, allConditions, ...options } = DESKTOP) => {
      const context = await browser.newContext(options);
      contexts.push(context);
      await context.route('**/*googleapis*/**', route => route.abort()); // the font
      if (!allConditions)
        await context.route(APP, route => route.fulfill({ contentType: 'text/html', body: oneCondition }));
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.stack.slice(0, 300)));
      page.on('console', m => m.type() === 'error' && !/ERR_FAILED/.test(m.text()) && errors.push(m.text()));
      await page.goto(APP);
      if (!keepCaution) await page.click('#accept-caution');
      await settled(page);
      return page;
    };
    try {
      const outcome = await checks[name](open);
      if (errors.length) throw Error('errors in the page: ' + errors.join('\n'));
      return outcome;
    } finally {
      await Promise.all(contexts.map(context => context.close()));
    }
  };
  const waiting = names.filter(name => name.includes(only || ''));
  if (!waiting.length) await runChecks({}, only);
  const work = async () => {
    while (waiting.length) {
      const name = waiting.shift();
      await runChecks({ [name]: isolated(name) });
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  await browser.close();
}
module.exports = {
  runBrowserChecks,
  DESKTOP,
  PHONE,
  stored,
  current,
  show,
  press,
  openPalette,
  showDays,
  type,
  settled,
  screenshot,
};
