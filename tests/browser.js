// Helpers for the checks that run in a browser
const path = require('path');
const { chromium } = require('playwright');
const { runChecks } = require('./check.js');

const APP = 'file://' + path.resolve(__dirname, '../index.html');
const DESKTOP = { viewport: { width: 1280, height: 900 }, colorScheme: 'light' };
const PHONE = { viewport: { width: 390, height: 844 }, colorScheme: 'dark', isMobile: true, hasTouch: true };
const AT_ONCE = 3; // checks that run side by side

const stored = (page, key) => page.evaluate(k => JSON.parse(localStorage['basilwet.' + k]), key);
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

// Each check gets open(options), which starts the app as a new visitor and accepts the caution notice, unless keepCaution is set. Errors in the page fail the check.
async function runBrowserChecks(checks, only) {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' }).catch(() => chromium.launch()),
    names = Object.keys(checks);
  const isolated = name => async () => {
    const contexts = [],
      errors = [];
    const open = async ({ keepCaution, ...options } = DESKTOP) => {
      const context = await browser.newContext(options);
      contexts.push(context);
      await context.route('**/*googleapis*/**', route => route.abort()); // the font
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
  const chosen = names.filter(name => name.includes(only || '')),
    lists = Array.from({ length: AT_ONCE }, (_, i) => chosen.filter((_, k) => k % AT_ONCE === i)).filter(l => l.length);
  if (!chosen.length) lists.push([]);
  await Promise.all(lists.map(list => runChecks(Object.fromEntries(list.map(name => [name, isolated(name)])))));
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
