// The engine, the data and the rules of the app, joined as build.sh does and without a page.
const fs = require('fs');
const path = require('path');

const read = file => fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
const parts = folder =>
  read(`${folder}/parts.txt`)
    .trim()
    .split('\n')
    .map(name => `${folder}/${name}`);

const engine = `const HX = (() => { 'use strict';\n${parts('engine').map(read).join('\n')}\nreturn HX; })();`;
const rules = parts('app').filter(file => file.includes('/model/') || file.endsWith('util.js'));
const names = [
  ...[
    'HX',
    'MATERIALS',
    'CONSTRUCTIONS',
    'CLIMATES',
    'ELEMENTS',
    'SETTINGS',
    'BRIDGES',
    'STUD_MATERIALS',
    'withStuds',
    'state',
    'GOALS',
  ],
  ...['newDesign', 'cleanDesign', 'changeSetting', 'changeLayer', 'putConstruction', 'setLayerMaterial', 'clone'],
  ...[
    'studPlace',
    'linesElsewhere',
    'sealableJoints',
    'placeStuds',
    'cleanDetail',
    'engineInput',
    'analysisOf',
    'possibleFixes',
    'placeName',
    'getPath',
    'cleanSetting',
    'warningSigns',
    'addSoil',
    'lacksSoil',
    'caseName',
  ],
  ...['startSetup', 'chooseGoal', 'chooseElement', 'chooseConstruction', 'chooseAddedInsulation'],
  ...['ADDED_INSULATION', 'commit', 'undo', 'redo', 'swapLayers', 'store'],
  ...['newSet', 'showBuildUp', 'addConstruction', 'duplicateBuildUp', 'removeBuildUp', 'openSet', 'changeLabel'],
  ...['importSets', 'savedSets', 'saveOpenSet', 'setRecordOf', 'recordOf', 'cleanSet', 'fullTitle'],
  ...[
    'adoptSingleAnalyses',
    'setAround',
    'comparisonOf',
    'changeComparison',
    'addOptions',
    'repeatOption',
    'matchThickness',
  ],
  ...['withOption', 'outcomeOf', 'versionsOf', 'rankVersions', 'NO_LAYER', 'MAX_OPTIONS'],
  ...[
    'JUNCTION_TYPES',
    'JUNCTION_SETTINGS',
    'newJunction',
    'junctionContext',
    'junctionInput',
    'addJunctions',
    'changeJunction',
  ],
  ...['cleanJunctions', 'drawingOf', 'readDrawing', 'putDrawing', 'currentJunction'],
  ...[
    'panel',
    'openInPanel',
    'readForPanel',
    'setAir',
    'materialOfWords',
    'plainParts',
    'chooseStuds',
    'changeStuds',
    'addSpaces',
    'removeSpaces',
    'voidOfDesign',
    'allParts',
    'fixForDetail',
    'layersWithMaterials',
  ],
  ...['casesOf', 'condensationOf', 'compareRisk', 'monthRanges', 'roomClimate'],
];
module.exports = new Function(
  'localStorage',
  `${engine}\n${read('data.js')}\n${rules.map(read).join('\n')}\nreturn { ${names.join(', ')} };`,
)(memoryStorage());

function memoryStorage() {
  const entries = new Map();
  return {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, String(value)),
  };
}
