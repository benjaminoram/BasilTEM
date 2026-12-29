// ---------- materials that the types of basilcad stand for ----------
// Types are often named by hand: “Brick”, “walls-external-blockwork”, “100 PIR”. materialOfWords() finds the material that such
// a name means, or null for one that names none (“Wall new”). It is only a suggestion: the panel shows it, to be changed there.
// A λ in the name and the full name of a material are read before this, see materialOfType() in drawings.js.
//   PHRASES   [pattern, id]. The first that fits counts, so the special ones come first
//   WORDS     [pattern of one word, id], for the rest. The last word that fits counts: “brick insulation” is insulation
// ids are those of MATERIALS, LEFT_OUT or NO_MATERIAL (panel.js)
const PHRASES = [
  [/\bnot part of the section\b/, 'none'],
  [/\b(furniture|sanitary|annotations?|dimensions?|texts?|notes?|grid|hidden)\b/, null],
  [/\b(glass|mineral|rock|stone|slag) ?(wool|fib(re|er))\b|\b(rockwool|isover|dritherm|earthwool)\b/, 'mw35'],
  [/\b(loft roll|loft insulation)\b/, 'mw44'],
  [/\bwood ?wool\b/, 'wwb'],
  [/\bwood ?fib(re|er)\b|\b(gutex|steico|pavatex)\b/, 'wf_int'],
  [/\bsheep\b/, 'sheep'],
  [/\bcork\b/, 'cork'],
  [/\b(cellulose|warmcel)\b/, 'cel'],
  [/\b(phenolic|kooltherm)\b/, 'pf'],
  [/\b(pir|pur|polyiso\w*|polyurethane|celotex|kingspan|quinntherm|recticel)\b/, 'pir_f'],
  [/\b(xps|extruded polystyrene|styrofoam)\b/, 'xps'],
  [/\b(graphite|grey) eps\b/, 'eps31'],
  [/\beps beads?\b|\bbonded beads?\b/, 'epsb'],
  [/\b(eps|polystyrene)\b/, 'eps38'],
  [/\baerogel\b/, 'aero'],
  [/\b(vip|vacuum insulation)\b/, 'vip'],
  [/\b(foam ?glas|foamglas|cellular glass)\b/, 'foamg'],
  [/\bspray ?foam\b/, 'spf_o'],
  [/\bcalcium silicate board\b/, 'casi'],
  [/\b(hempcrete|hemp ?lime)\b/, 'hemp'],
  [/\b(hemp|flax)\b/, 'hempb'],
  [/\bstraw\b/, 'straw'],
  [/\bcurtain wall/, null],
  [
    /^(?!.*\b(sills?|cills?|boards?|reveals?|linings?|lintels?|heads?|surrounds?)\b).*\b(windows?|doors?|sash(es)?|casements?|frames?)\b(?<!\b(timber|wood|steel|metal|stud) frames?)/,
    'frame',
  ],
  [/\b(steel|metal|metsec) (frame|framing|studs?|studwork|joists?|channels?)\b/, 'steel'],
  [/\bstainless\b/, 'steel'],
  [
    /\b(steel|metal|universal|[ih]) ?(beams?|columns?|sections?|plates?|posts?)\b|\b(structural steel|steelwork|rsjs?|rolled steel|ubs?|ucs?|pfcs?|rhs|shs|chs)\b/,
    'steel_s',
  ],
  [/\b(aac|aircrete|autoclaved|thermalite|celcon|durox)\b/, 'aac600'],
  [/\b(dense|concrete) block/, 'block_dense'],
  [/\b(lightweight|light|aggregate) block/, 'block_lwt'],
  [/\bengineering brick/, 'brick_eng'],
  [/\b(old|existing|solid|soft|red) brick/, 'brick_soft'],
  [/\b(honeycomb|clay|porotherm) block/, 'brick_perf'],
  [/\b(reinforced|precast|cast|in ?situ) concrete\b|\brc (slab|beam|wall|column|frame)\b/, 'conc_r'],
  [/\bblinding\b/, 'conc_blind'],
  [/\blimecrete\b/, 'limecrete'],
  [/\b(cross laminated timber|clt)\b/, 'clt'],
  [/\b(glulam|glue laminated)\b/, 'glulam'],
  [/\b(fib(re|er) ?cement|cement board|hardie\w*|cembrit)\b/, 'fcb'],
  [/\bcement particle\b/, 'cbpb'],
  [/\b(acoustic|fire|soundbloc|fireline) (plaster|gypsum) ?board\b/, 'gyp_f'],
  [/\b(plaster ?board|gyps?um board|gypsum wall ?board|drywall|dry lining|gyproc|wallboard)\b/, 'gyp'],
  [/\b(lime (plaster|render|mortar))\b/, 'pl_lime'],
  [/\bclay plaster\b/, 'pl_clay'],
  [/\b(skim)\b/, 'pl_skim'],
  [/\b(silicone|acrylic) render\b/, 'pl_sil'],
  [/\b(oak|beech|hardwood)\b/, 'hw'],
  [/\b(larch|cedar|weather ?board(ing)?|timber cladding|wood cladding)\b/, 'larch'],
  [/\b(clay|roof) tiles?\b/, 'tile_c'],
  [/\bconcrete tiles?\b/, 'tile_k'],
  [/\b(ceramic|porcelain|floor|wall) tiles?\b/, 'fl_tile'],
  [/\b(vcl|dpm|dpc|damp proof|vapou?r (control|barrier)|membranes?|breather|polythene)\b/, 'pvc'],
  [/\b(roofing felt|bitumen|bituminous)\b/, 'bit'],
];
const WORDS = [
  [/^(insulation|insulant)$/, 'mw35'],
  [/^(brick|bricks|brickwork)$/, 'brick_f'],
  [/^(block|blocks|blockwork|blockwall)$/, 'block_med'],
  [/^(concrete|slab)$/, 'conc'],
  [/^screed$/, 'screed'],
  [/^mortar$/, 'mortar'],
  [/^(plaster|plasterwork)$/, 'pl_gyp'],
  [/^(render|rendering)$/, 'pl_cem'],
  [
    /^(timber|timbers|wood|softwood|stud|studs|studwork|joist|joists|rafter|rafters|batten|battens|purlin|noggin|noggins)$/,
    'sw',
  ],
  [/^(plywood|ply)$/, 'ply'],
  [/^osb\d?$/, 'osb'],
  [/^chipboard$/, 'chip'],
  [/^mdf$/, 'mdf'],
  [/^(limestone|stone|stonework|masonry)$/, 'lime_m'],
  [/^sandstone$/, 'sandst'],
  [/^granite$/, 'granite'],
  [/^marble$/, 'marble'],
  [/^(slate|slates)$/, 'tile_s'],
  [/^rubble$/, 'rubble'],
  [/^flint$/, 'flint'],
  [/^cob$/, 'cob'],
  [/^thatch$/, 'thatch'],
  [/^(steel|metal)$/, 'steel'],
  [/^(aluminium|aluminum)$/, 'alu'],
  [/^zinc$/, 'zinc'],
  [/^copper$/, 'copper'],
  [/^lead$/, 'lead'],
  [/^asphalt$/, 'asph'],
  [/^carpet$/, 'fl_carp'],
  [/^lino(leum)?$/, 'fl_lino'],
  [/^vinyl$/, 'fl_vinyl'],
  [/^laminate$/, 'fl_lam'],
  [/^(glass|glazing|pane|panes|dgu|igu)$/, 'glass'],
  [/^(cavity|void|air|airspaces?|airgap|gap)$/, 'cavity'],
];
// For the types of a drawing for a junction: { type name: id }, without those that stand for no material
const usualChoices = names => Object.fromEntries(names.map(name => [name, materialOfWords(name)]).filter(([, id]) => id && Object.hasOwn(MATERIALS, id) && !Object.hasOwn(LEFT_OUT, id))); // prettier-ignore
const plainWords = name =>
  name
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
function materialOfWords(name) {
  const plain = plainWords(name);
  const phrase = PHRASES.find(([pattern]) => pattern.test(plain));
  if (phrase) return phrase[1];
  for (const word of plain.split(' ').reverse()) {
    const found = WORDS.find(([pattern]) => pattern.test(word));
    if (found) return found[1];
  }
  return null;
}
