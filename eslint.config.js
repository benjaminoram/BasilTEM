// The files in src/engine and src/app are joined by build.sh, so each one can use what the others declare. This config
// tells ESLint about those names, and reports a name that is declared but used nowhere.
const fs = require('fs');
const path = require('path');
const js = require('@eslint/js');
const globals = require('globals');

const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const partsOf = folder =>
  read(`src/${folder}/parts.txt`)
    .trim()
    .split('\n')
    .map(name => `src/${folder}/${name}`);
const declared = file =>
  [...read(file).matchAll(/^(?:const|let|class|(?:async )?function) +([\w$]+)/gm)].map(m => m[1]);
const alsoListed = file => [...read(file).matchAll(/^ {2}([A-Z][A-Z_]+) =/gm)].map(m => m[1]); // const A = 1,\n  B = 2
const namesIn = file => [...declared(file), ...alsoListed(file)];
const asGlobals = names => Object.fromEntries(names.map(name => [name, 'writable']));

const scripts = { engine: [], app: [...namesIn('src/data.js'), 'HX', 'SKY'], data: [] };
function configFor(file, otherFiles, others) {
  const text = otherFiles.map(read).join('\n'),
    usedElsewhere = namesIn(file).filter(name =>
      new RegExp(`(?<![\\w$])${name.replace('$', '\\$')}(?![\\w$])`).test(text),
    ),
    isModel = file.includes('/model/') || file.includes('/engine/');
  return {
    files: [file],
    languageOptions: {
      sourceType: 'script',
      globals: { ...(isModel ? { localStorage: 'readonly' } : globals.browser), ...asGlobals(others) },
    },
    rules: {
      ...js.configs.recommended.rules,
      'no-redeclare': 'off', // the names above include the file's own
      'no-unused-vars': [
        'error',
        { varsIgnorePattern: `^(?:${usedElsewhere.map(n => n.replace('$', '\\$')).join('|') || '-'})$` },
      ],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'prefer-const': 'error',
      'no-var': 'error',
    },
  };
}
const joinedParts = folder => {
  const files = partsOf(folder);
  return files.map(file =>
    configFor(
      file,
      files.filter(f => f !== file),
      [...scripts[folder], ...files.flatMap(namesIn)],
    ),
  );
};

module.exports = [
  { ignores: ['index.html', 'tools/**', 'tests/shots/**'] },
  ...joinedParts('engine'),
  ...joinedParts('app'),
  configFor('src/data.js', partsOf('app'), []),
  configFor('src/weather.js', partsOf('app'), []),
  {
    files: ['tests/*.js', 'deploy/*.js', 'eslint.config.js'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node, ...globals.browser, SKY: 'readonly' } },
    rules: { ...js.configs.recommended.rules },
  },
];
