// Runs all tests, the quick ones side by side. Ends with an error code if any fails. If all pass, deploy/pass.js remembers it
// for these files, and deploy/publish.js asks for that.
const { spawn } = require('child_process');
const path = require('path');
const { filesKey, recordPass } = require('../deploy/pass.js');

const run = name =>
  new Promise(resolve => {
    const started = Date.now(),
      child = spawn(process.execPath, [path.join(__dirname, name + '.js')]);
    let output = '';
    child.stdout.on('data', text => (output += text));
    child.stderr.on('data', text => (output += text));
    child.on('close', code => {
      console.log(`${name}, ${((Date.now() - started) / 1000).toFixed()} s\n${output}`);
      if (code) process.exitCode = 1;
      resolve();
    });
  });
(async () => {
  const key = filesKey();
  await Promise.all(['engine', 'model', 'studs', 'junctions'].map(run));
  await run('constructions');
  await Promise.all(['regressions', 'ui'].map(run));
  if (process.exitCode) return console.log('Some tests FAILED');
  console.log('All tests passed');
  if (key === filesKey()) recordPass(key);
  else console.log('Files changed during the tests, so the pass is not recorded');
})();
