// Publishes the commit in use: pushes it to main, which GitHub Pages serves, and checks the live site.
// Usage: node deploy/publish.js [--check]     --check stops before the push
// It stops unless everything is committed, the commit has all of main, index.html is built from src/, the version number is
// new, the format is right, and all tests passed on exactly these files. A pass of npm test counts, so it is not repeated.
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { ROOT, passedAt } = require('./pass.js');
const { checkLive } = require('./live.js');

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
const succeeds = (command, ...args) => spawnSync(command, args, { cwd: ROOT, stdio: 'inherit' }).status === 0;
const versionOf = text => +text.split(' ')[0];
function need(condition, problem) {
  if (!condition) throw Error(problem);
}

function checkCommit() {
  need(!git('status', '--porcelain'), 'there are changes that are not committed');
  git('fetch', '-q', 'origin', 'main');
  need(
    spawnSync('git', ['merge-base', '--is-ancestor', 'FETCH_HEAD', 'HEAD'], { cwd: ROOT }).status === 0,
    'main has commits that are missing here. Merge origin/main, build and test again',
  );
  need(succeeds('./build.sh'), 'the build failed');
  need(!git('status', '--porcelain'), 'index.html or VERSION was not built from this src/. Commit the new build');
  const version = versionOf(fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8')),
    live = versionOf(git('show', 'FETCH_HEAD:VERSION')),
    isSamePage = !git('diff', '--name-only', 'FETCH_HEAD', 'HEAD', '--', 'index.html');
  need(isSamePage || version > live, `version ${version} is not newer than the live version ${live}`);
  return isSamePage ? `no change of the app, which stays at version ${live}` : `version ${live} becomes ${version}`;
}
function checkTests() {
  need(succeeds('npm', 'run', '--silent', 'lint'), 'npm run lint found problems');
  const earlier = passedAt();
  if (earlier) return console.log(`all tests passed on these files at ${earlier}, so they are not run again`);
  need(succeeds('node', 'tests/run.js') && passedAt(), 'the tests did not pass');
}
async function publish() {
  const change = checkCommit();
  checkTests();
  if (process.argv.includes('--check')) return console.log(`ready to publish: ${change}. Nothing was pushed`);
  need(succeeds('git', 'push', 'origin', 'HEAD:main'), 'the push failed');
  console.log(`pushed ${git('rev-parse', '--short', 'HEAD')}: ${change}`);
  await checkLive();
}
publish().catch(error => {
  console.log('STOPPED: ' + error.message);
  process.exitCode = 1;
});
