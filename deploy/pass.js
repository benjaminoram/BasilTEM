// Remembers which files passed all tests, so that publish.js can refuse files that did not, and need not test the same
// files twice. Every file of the repository counts, except the texts (.md).
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const RECORD = path.join(ROOT, '.test-pass.json'); // of this copy of the repository only, git leaves it out

function filesKey() {
  // new files count too, before they are committed
  const listed = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: ROOT }),
    names = [...new Set(listed.toString().split('\0'))].filter(name => name && !name.endsWith('.md')).sort(),
    hash = crypto.createHash('sha256');
  for (const name of names) {
    const file = path.join(ROOT, name);
    if (!fs.existsSync(file)) continue; // deleted, but not committed yet
    const content = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    hash.update(`${name}\0${content}\n`);
  }
  return hash.digest('hex');
}
const recordPass = key => fs.writeFileSync(RECORD, JSON.stringify({ key, at: new Date().toISOString() }));
// When the present files passed, or null
function passedAt() {
  try {
    const { key, at } = JSON.parse(fs.readFileSync(RECORD, 'utf8'));
    return key === filesKey() ? at : null;
  } catch {
    return null;
  }
}
module.exports = { ROOT, filesKey, recordPass, passedAt };
