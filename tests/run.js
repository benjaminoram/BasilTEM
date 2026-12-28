// Runs all tests, the quick ones side by side. Ends with an error code if any fails.
const { spawn } = require('child_process');
const path = require('path');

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
  await Promise.all(['engine', 'model', 'studs', 'junctions'].map(run));
  await run('constructions');
  await Promise.all(['regressions', 'ui'].map(run));
  console.log(process.exitCode ? 'Some tests FAILED' : 'All tests passed');
})();
