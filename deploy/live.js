// Checks that the live site serves this version, and that it starts and calculates without errors.
// Usage: node deploy/live.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { ROOT } = require('./pass.js');

const SITE = 'https://benjaminoram.github.io/BasilTEM/';
const MOST_MINUTES = 5; // GitHub Pages usually needs less than one
const ASSETS = ['manifest.webmanifest', ...fs.readdirSync(path.join(ROOT, 'icons')).map(name => 'icons/' + name)];

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
// curl, because it follows the proxy settings of the machine
const download = name =>
  execFileSync('curl', ['-sSf', '--max-time', '30', `${SITE}${name}?t=${Date.now()}`], { maxBuffer: 1e8 });
function isLive(name) {
  try {
    return download(name).equals(fs.readFileSync(path.join(ROOT, name)));
  } catch (error) {
    console.log(`${name}: ${error.message.trim().split('\n').pop()}`);
    return false;
  }
}
async function waitUntilLive() {
  const end = Date.now() + MOST_MINUTES * 60000;
  let missing = ['index.html', ...ASSETS];
  while ((missing = missing.filter(name => !isLive(name))).length) {
    if (Date.now() > end)
      throw Error(`the live site still differs after ${MOST_MINUTES} minutes: ${missing.join(', ')}`);
    await pause(10000);
  }
}
// Opens the live address as a new visitor and waits for the first results
async function start() {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy,
    options = proxy ? { proxy: { server: proxy } } : {},
    browser = await chromium
      .launch({ ...options, executablePath: '/usr/bin/google-chrome' })
      .catch(() => chromium.launch(options)),
    errors = [];
  try {
    const page = await browser.newPage();
    await page.route('**/*googleapis*/**', route => route.abort()); // the font
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', m => m.type() === 'error' && !/ERR_FAILED/.test(m.text()) && errors.push(m.text()));
    await page.goto(`${SITE}?t=${Date.now()}`);
    await page.click('#accept-caution');
    await page.waitForSelector('#palette-result .kpi b', { timeout: 120000 });
    if (errors.length) throw Error('errors in the live page: ' + errors.join('\n'));
    return (await page.innerText('#ver')).split('\n')[0];
  } finally {
    await browser.close();
  }
}
async function checkLive() {
  await waitUntilLive();
  console.log('the live files are the ones here');
  console.log(`OK: ${await start()} is live, starts and calculates without errors`);
}
module.exports = { checkLive };
if (require.main === module)
  checkLive().catch(error => {
    console.log('FAIL ' + error.message);
    process.exitCode = 1;
  });
