// ===== Preset library =====
// Materials. Columns: id | name | group | density kg/m3 | conductivity W/mK | specific heat J/kgK | mu dry | mu wet | w80 kg/m3 | w_f kg/m3 | A kg/m2s^0.5 | porosity | mould class | flags | source
// mould class: 0 very sensitive, 1 sensitive, 2 medium resistant, 3 resistant (VTT 2010)
// flags: g soil of the ground, whose conductivity and heat capacity already hold its natural moisture (BS EN ISO 13370), m mineral, w solid wood, p wood panel, h organic hygroscopic, i insulation, x practically vapour tight
// source: I = density, conductivity, heat capacity and mu from EN ISO 10456 tables; M = EN 1745 / masonry convention; P = typical product literature. Moisture storage and A-values are typical literature values.
const MATERIAL_ROWS = `
brick_f|Facing brick, clay|Masonry|1750|0.77|1000|16|10|10|220|0.10|0.33|2|m|M
brick_soft|Old solid brick, soft red|Masonry|1650|0.70|850|12|9|9|230|0.25|0.36|2|m|P
brick_hist|Historic brick, very absorbent|Masonry|1550|0.60|850|10|8|6|260|0.36|0.40|2|m|P
brick_med|Solid brick, medium absorption|Masonry|1985|0.908|850|23|16|9|188|0.183|0.28|2|m|P
brick_eng|Engineering brick, class A/B|Masonry|2200|1.10|1000|60|40|14|90|0.012|0.15|2|m|P
brick_in|Inner-leaf brick, clay|Masonry|1700|0.56|1000|12|8|9|220|0.12|0.34|2|m|M
brick_perf|Honeycomb clay block|Masonry|800|0.16|1000|10|5|8|190|0.12|0.60|2|m|P
brick_perf12|Clay block, insulating grade|Masonry|650|0.09|1000|10|5|6|180|0.10|0.70|2|m|P
brick_cs|Calcium silicate brick|Masonry|1800|0.99|1000|25|15|28|250|0.045|0.30|2|m|M
block_dense|Dense concrete block|Masonry|1950|1.13|1000|15|10|32|200|0.03|0.22|2|m|M
block_med|Medium concrete block|Masonry|1450|0.57|1000|10|6|28|230|0.05|0.35|2|m|M
block_lwt|Lightweight aggregate block|Masonry|1100|0.35|1000|10|5|25|250|0.05|0.45|2|m|M
aac350|Aircrete (AAC) 350|Masonry|350|0.09|1000|10|5|14|300|0.06|0.85|2|m|P
aac460|Aircrete (AAC) 460|Masonry|460|0.11|1000|10|5|18|330|0.07|0.80|2|m|M
aac600|Aircrete (AAC) 600|Masonry|600|0.16|1000|10|5|22|360|0.08|0.75|2|m|M
aac730|Aircrete (AAC) 730|Masonry|730|0.19|1000|10|5|28|370|0.08|0.70|2|m|M
mortar|Masonry mortar, cement-lime|Masonry|1750|0.88|1000|20|12|28|230|0.03|0.30|2|m|M
rubble|Rubble stone and lime core|Stone|1900|1.30|900|15|10|14|220|0.06|0.28|2|m|P
conc_l|Concrete, medium density|Concrete|2000|1.35|1000|100|60|70|160|0.018|0.18|2|m|I
conc|Concrete, high density|Concrete|2400|2.00|1000|130|80|85|150|0.012|0.15|2|m|I
conc_r|Reinforced concrete, 1% steel|Concrete|2300|2.30|1000|130|80|85|150|0.012|0.15|2|m|I
conc_r2|Reinforced concrete, 2% steel|Concrete|2400|2.50|1000|130|80|85|150|0.012|0.15|2|m|I
conc_blind|Blinding / lean concrete|Concrete|2200|1.65|1000|120|70|60|160|0.03|0.18|2|m|I
screed|Sand and cement screed|Concrete|2000|1.20|1000|50|30|40|200|0.03|0.22|2|m|P
screed_an|Anhydrite (calcium sulphate) screed|Concrete|2000|1.40|1000|20|12|4|230|0.10|0.25|2|m|P
limecrete|Limecrete with expanded clay|Concrete|900|0.25|1000|8|6|20|200|0.10|0.55|2|m|P
no_fines|No-fines concrete|Concrete|1800|1.10|1000|15|8|45|180|0.04|0.28|2|m|P
granite|Granite|Stone|2600|2.80|1000|10000|10000|2|15|0.002|0.02|3|m|I
slate_s|Slate|Stone|2400|2.20|1000|1000|800|4|15|0.002|0.03|3|m|I
marble|Marble|Stone|2800|3.50|1000|10000|10000|1|8|0.001|0.01|3|m|I
basalt|Basalt / whinstone|Stone|2850|3.50|1000|10000|10000|2|15|0.002|0.02|3|m|I
lime_x|Limestone, extra soft (tuff type)|Stone|1600|0.85|1000|30|20|8|260|0.20|0.38|2|m|I
lime_s|Limestone, soft (Bath, Caen type)|Stone|1800|1.10|1000|40|25|8|220|0.10|0.30|2|m|I
lime_m|Limestone, semi-hard (Portland type)|Stone|2000|1.40|1000|50|40|7|160|0.04|0.24|2|m|I
lime_h|Limestone, hard|Stone|2200|1.70|1000|200|150|5|100|0.01|0.16|2|m|I
sandst|Sandstone, dense|Stone|2600|2.30|1000|40|30|12|70|0.02|0.08|2|m|I
sandst_p|Sandstone, porous (blonde/red)|Stone|2100|1.70|850|20|14|15|170|0.08|0.21|2|m|P
flint|Flint in lime mortar|Stone|2300|1.90|950|60|40|10|90|0.02|0.12|2|m|P
cob|Cob / rammed earth|Earth and plant|1800|0.90|1000|14|8|28|300|0.15|0.33|2|m|P
adobe|Light earth / adobe|Earth and plant|1200|0.45|1000|10|6|25|350|0.15|0.50|2|m|P
hemp|Hemp-lime (hempcrete)|Earth and plant|330|0.07|1560|5|4|20|450|0.08|0.75|2|hi|P
straw|Straw bale|Earth and plant|110|0.055|2000|2|1.5|12|450|0.02|0.90|0|hi|P
gravel|Gravel or sharp sand|Ground|1900|2.00|1000|50|50|8|180|0|0.28|2|m|I
soil|Clay or silt soil|Ground|1500|1.50|2000|50|50|150|400|0.01|0.43|2|mg|I
soil_sand|Sand or gravel soil|Ground|1700|2.00|1180|50|50|8|300|0.05|0.35|2|mg|I
soil_rock|Solid rock below ground|Ground|2500|3.50|800|200|150|5|50|0.003|0.06|3|mg|I
hardcore|Hardcore|Ground|2000|1.60|1000|20|20|10|180|0|0.25|2|m|P
growing|Green roof growing medium|Ground|900|0.55|1200|5|5|50|450|0.05|0.60|2|m|P
pl_gyp|Gypsum plaster|Plaster and render|1000|0.40|1000|10|6|5|320|0.25|0.60|2|m|I
pl_skim|Gypsum skim coat|Plaster and render|1200|0.43|1000|10|6|6|320|0.20|0.52|2|m|I
pl_sand|Gypsum and sand plaster|Plaster and render|1600|0.80|1000|10|6|6|280|0.15|0.38|2|m|I
pl_lime|Lime and sand plaster / render|Plaster and render|1600|0.80|1000|10|6|18|250|0.13|0.36|2|m|I
pl_cem|Cement and sand render|Plaster and render|1800|1.00|1000|25|15|35|210|0.02|0.28|2|m|I
pl_cl|Cement-lime render|Plaster and render|1800|0.90|1000|15|10|32|230|0.04|0.30|2|m|P
pl_thin|Thin-coat mineral render, water repellent|Plaster and render|1700|0.80|1000|25|20|25|200|0.002|0.30|2|m|P
pl_acr|Acrylic thin-coat render|Plaster and render|1700|0.70|1000|120|80|15|120|0.0015|0.25|2|m|P
pl_sil|Silicone resin render|Plaster and render|1700|0.70|1000|60|40|15|120|0.0010|0.25|2|m|P
pl_clay|Clay plaster|Plaster and render|1700|0.80|1000|10|6|25|320|0.10|0.36|2|m|P
pl_ins|Insulating lime plaster (perlite, cork)|Plaster and render|300|0.066|1000|6|4|10|300|0.06|0.80|2|mi|P
pl_aero|Aerogel lime plaster|Plaster and render|220|0.028|1000|5|4|6|200|0.02|0.90|2|mi|P
adh|Mineral adhesive mortar|Plaster and render|1400|0.60|1000|20|14|30|300|0.02|0.40|2|m|P
gyp|Plasterboard|Boards|700|0.21|1000|10|4|6|380|0.10|0.70|1||I
gyp_f|Plasterboard, fire or acoustic grade|Boards|900|0.25|1000|10|4|8|380|0.10|0.64|1||I
gyp_mr|Plasterboard, moisture resistant|Boards|750|0.21|1000|10|6|6|250|0.02|0.68|2||P
gyp_fib|Gypsum fibreboard|Boards|1150|0.32|1100|13|10|14|320|0.06|0.52|1||P
gyp_sh|Glass-faced gypsum sheathing|Boards|800|0.20|1000|10|7|7|250|0.01|0.65|2||P
osb|OSB/3|Boards|650|0.13|1700|50|30|75|430|0.0022|0.60|1|p|I
ply|Plywood, softwood|Boards|500|0.13|1600|200|70|65|350|0.003|0.65|1|p|I
ply_h|Plywood, hardwood|Boards|700|0.17|1600|220|90|85|400|0.002|0.55|1|p|I
chip|Chipboard (particleboard)|Boards|600|0.14|1700|50|15|70|450|0.005|0.60|1|p|I
cbpb|Cement-bonded particleboard|Boards|1200|0.23|1500|50|30|95|350|0.008|0.42|2|m|I
mdf|MDF|Boards|600|0.14|1700|20|12|65|450|0.004|0.60|1|p|I
mdf_v|Vapour-open MDF sheathing|Boards|600|0.10|1700|11|11|62|400|0.003|0.60|1|p|P
fcb|Fibre cement board|Boards|1500|0.45|1000|60|40|55|280|0.012|0.35|2|m|P
mgo|Magnesium oxide board|Boards|1000|0.25|1000|20|15|60|350|0.02|0.50|2|m|P
bit_fb|Bitumen-impregnated fibreboard|Boards|270|0.05|1700|6|5|30|400|0.002|0.80|1|p|P
sw|Softwood (spruce, pine)|Timber|450|0.12|1600|50|20|70|600|0.004|0.70|1|w|I
sw_sap|Pine sapwood, untreated|Timber|500|0.13|1600|50|20|78|600|0.008|0.67|0|w|I
hw|Hardwood (oak, beech)|Timber|700|0.18|1600|200|50|105|550|0.002|0.55|1|w|I
clt|Cross-laminated timber|Timber|470|0.12|1600|50|25|73|550|0.003|0.68|1|w|P
glulam|Glulam|Timber|450|0.12|1600|50|20|70|600|0.003|0.70|1|w|I
larch|Larch or cedar cladding|Timber|550|0.14|1600|80|40|82|520|0.002|0.62|1|w|P
log|Log, softwood|Timber|480|0.12|1600|50|20|74|600|0.004|0.68|1|w|I
sarking|Timber sarking boards|Timber|450|0.13|1600|40|20|70|600|0.004|0.70|1|w|I
mw32|Mineral wool, 0.032|Insulation|45|0.032|1030|1|1|1|45|0|0.97|2|i|I
mw35|Mineral wool, 0.035|Insulation|30|0.035|1030|1|1|0.8|45|0|0.98|2|i|I
mw40|Mineral wool roll, 0.040|Insulation|15|0.040|1030|1|1|0.6|45|0|0.98|2|i|I
mw44|Loft roll, 0.044|Insulation|12|0.044|1030|1|1|0.5|45|0|0.98|2|i|I
rw38|Rock wool slab, dense 0.037|Insulation|110|0.037|1030|1|1|1.5|45|0|0.95|2|i|I
rw35r|Rock wool rainscreen slab, 0.035|Insulation|50|0.035|1030|1|1|1|45|0|0.97|2|i|P
mwb|Blown mineral wool, cavity|Insulation|25|0.036|1030|1|1|0.8|45|0|0.98|2|i|I
eps38|EPS, white 0.038|Insulation|15|0.038|1450|60|60|0.5|20|0|0.97|2|i|I
eps31|EPS, graphite 0.031|Insulation|15|0.031|1450|60|60|0.5|20|0|0.97|2|i|I
epsb|EPS beads, bonded cavity fill|Insulation|12|0.033|1450|15|15|0.5|25|0|0.97|2|i|P
xps|XPS|Insulation|33|0.034|1450|150|150|0.3|10|0|0.95|2|i|I
pir|PIR board, core only|Insulation|32|0.022|1400|60|60|0.5|15|0|0.95|2|i|I
pir_f|PIR board, foil faced|Insulation|32|0.022|1400|10000|10000|0.5|15|0|0.95|3|ix|P
pir_g|PIR board, glass-tissue faced|Insulation|32|0.025|1400|80|80|0.5|15|0|0.95|2|i|P
pf|Phenolic board, foil faced|Insulation|35|0.019|1400|10000|10000|1|25|0|0.94|3|ix|P
pf_o|Phenolic board, tissue faced|Insulation|35|0.021|1400|50|50|1|25|0|0.94|2|i|I
spf_o|Spray foam, open cell|Insulation|8|0.038|1400|4|3|0.5|40|0|0.98|1|i|P
spf_c|Spray foam, closed cell|Insulation|35|0.027|1400|60|60|0.5|15|0|0.95|2|i|I
uf|Urea formaldehyde cavity foam|Insulation|10|0.040|1400|2|2|1|60|0|0.98|2|i|I
wf_flex|Wood fibre, flexible batt|Insulation|50|0.038|2100|2|1.5|6|300|0.005|0.96|1|hi|P
wf_int|Wood fibre board, internal lining|Insulation|155|0.042|2100|3|3|18|500|0.007|0.89|1|hi|P
wf_ext|Wood fibre board, external render|Insulation|180|0.043|2100|4|3|20|400|0.003|0.88|1|hi|P
wf_sark|Wood fibre sarking board|Insulation|200|0.045|2100|5|3|23|300|0.002|0.86|1|hi|P
cel|Cellulose, blown|Insulation|50|0.039|2000|2|2|6.5|400|0.10|0.96|1|hi|I
cork|Expanded cork board|Insulation|115|0.040|1560|10|5|5|150|0.001|0.90|2|hi|I
sheep|Sheep's wool|Insulation|20|0.039|1700|2|1.5|3|120|0|0.98|1|hi|P
hempb|Hemp or flax batt|Insulation|40|0.039|1700|2|1.5|4.5|250|0|0.97|1|hi|P
casi|Calcium silicate climate board|Insulation|240|0.062|1000|6|4|5|800|0.80|0.90|2|mi|P
casi_l|Mineral foam board (light AAC)|Insulation|115|0.045|1000|5|3|6|250|0.01|0.95|2|mi|P
perl|Perlite board|Insulation|150|0.050|900|5|5|3|200|0.02|0.93|2|mi|I
aero|Aerogel blanket|Insulation|150|0.015|1000|5|5|2|60|0|0.92|2|i|P
foamg|Cellular glass|Insulation|115|0.038|1000|1000000|1000000|0.1|2|0|0.90|3|ix|I
foamgg|Foamed glass gravel|Insulation|160|0.085|850|3|3|1|60|0|0.90|3|i|P
vip|Vacuum insulation panel|Insulation|190|0.007|800|1000000|1000000|0.1|2|0|0.50|3|ix|P
wwb|Wood wool cement board|Insulation|350|0.080|1470|5|3|15|250|0.01|0.75|2|hi|I
mf|Multifoil quilt|Insulation|60|0.040|1200|20000|20000|0.3|10|0|0.95|3|ix|P
tile_c|Clay roof tile|Roofing and cladding|2000|1.00|800|40|30|8|200|0.03|0.25|2|m|I
tile_k|Concrete roof tile|Roofing and cladding|2100|1.50|1000|100|60|40|150|0.008|0.18|2|m|I
tile_s|Slate roof covering|Roofing and cladding|2400|2.20|1000|1000|800|4|15|0.001|0.03|3|m|I
thatch|Thatch (water reed)|Roofing and cladding|190|0.090|1800|3|2|20|200|0.001|0.80|1|h|P
acm|Aluminium composite panel, mineral core|Roofing and cladding|1900|0.44|1000|1000000|1000000|0.1|1|0|0.001|3|x|P
hpl|High-pressure laminate panel (HPL)|Roofing and cladding|1400|0.30|1500|200|150|20|70|0.0005|0.08|2||P
terra|Terracotta rainscreen panel|Roofing and cladding|2000|1.00|800|40|30|8|150|0.02|0.20|2|m|P
bit|Bitumen felt|Roofing and cladding|1100|0.23|1000|50000|50000|0.5|3|0|0.01|3|x|I
asph|Mastic asphalt|Roofing and cladding|2100|0.70|1000|50000|50000|0.5|3|0|0.01|3|x|I
epdm|EPDM membrane|Roofing and cladding|1200|0.25|1000|60000|60000|0.5|3|0|0.01|3|x|P
pvc|PVC single-ply membrane|Roofing and cladding|1390|0.17|900|20000|20000|0.5|3|0|0.01|3|x|P
tpo|TPO/FPO single-ply membrane|Roofing and cladding|950|0.20|1800|90000|90000|0.5|3|0|0.01|3|x|P
grp|GRP roof laminate|Roofing and cladding|1600|0.30|1200|20000|20000|0.5|3|0|0.01|3|x|P
steel|Steel sheet|Metal and glass|7800|50|450|1000000|1000000|0.1|1|0|0.001|3|x|I
steel_s|Structural steel, solid|Metal and glass|7800|50|450|1000000|1000000|0.1|1|0|0.001|3|x|I
alu|Aluminium sheet|Metal and glass|2800|160|880|1000000|1000000|0.1|1|0|0.001|3|x|I
zinc|Zinc sheet|Metal and glass|7200|110|380|1000000|1000000|0.1|1|0|0.001|3|x|I
copper|Copper sheet|Metal and glass|8900|380|380|1000000|1000000|0.1|1|0|0.001|3|x|I
lead|Lead sheet|Metal and glass|11300|35|130|1000000|1000000|0.1|1|0|0.001|3|x|I
glass|Glass|Metal and glass|2500|1.00|750|1000000|1000000|0.1|1|0|0.001|3|x|I
fl_vinyl|Vinyl or PVC flooring|Floor finishes|1700|0.25|1400|10000|10000|0.5|3|0|0.01|3|x|I
fl_lino|Linoleum|Floor finishes|1200|0.17|1400|1000|800|10|60|0|0.10|1||I
fl_rub|Rubber flooring|Floor finishes|1200|0.17|1400|10000|10000|0.5|3|0|0.01|3|x|I
fl_carp|Carpet|Floor finishes|200|0.06|1300|5|5|8|150|0|0.80|1|h|I
fl_tile|Ceramic or porcelain tile|Floor finishes|2300|1.30|840|200|150|2|20|0.001|0.02|3|m|I
fl_lam|Laminate floor|Floor finishes|850|0.17|1700|300|200|80|300|0.001|0.45|1|p|P
fl_cork|Cork tile|Floor finishes|450|0.065|1500|40|20|18|120|0.001|0.70|2|h|I
air|Air layer|Air|1.2|0.1|1006|1|1|0.4|2|0|0.999|3|a|I
air_r|Air layer, foil-faced (low emissivity)|Air|1.2|0.1|1006|1|1|0.4|2|0|0.999|3|ar|I
`;
// Membranes and films: id | name | sd in m, or humidity:sd pairs | mould class | note
const MEMBRANE_ROWS = `
brm|Breather membrane, vapour open|0.03|3|Typical LR underlay or wall membrane, sd 0.02 to 0.05 m
brm_air|Airtight breather membrane|0.10|3|Vapour open and airtight
felt1f|Old bituminous sarking felt (1F)|30|2|Vapour tight roof underlay used in UK roofs before about 2000
kraft|Kraft paper facing|3|1|Common facing on mineral wool
vcl_pe|Polythene vapour control layer, 0.15 mm|50|3|Nominal product value 50 m; EN ISO 10456 lists 50 m for 0.15 mm PE
vcl_pe25|Polythene, 0.25 mm (1000 gauge)|100|3|EN ISO 10456: sd 100 m for 0.25 mm PE
vcl_foil|Foil vapour barrier|1500|3|EN ISO 10456: aluminium foil 0.05 mm, sd 1500 m
vcl_br|Vapour check, moderate|5|3|Constant sd of about 5 m
vcl_smart|Variable vapour control layer, nylon type|0.25:4.4,0.45:4,0.6:1.5,0.7:0.5,0.8:0.2,0.9:0.08|3|Typical polyamide film
vcl_hv|Variable vapour control layer, high range|0.25:26,0.45:20,0.6:9,0.7:4,0.8:1.2,0.9:0.25|3|Typical high-range airtight membrane, sd 0.25 to over 25 m
dpm|Damp-proof membrane, 0.3 mm polythene|120|3|1200 gauge polythene
liq|Liquid-applied vapour control|10|3|Brush or spray-applied airtight coating
paint_v|Vinyl emulsion paint, 2 coats|0.10|1|sd about 0.1 m
paint_o|Oil or gloss paint|3|1|EN ISO 10456: gloss paint 3 m
paint_br|Mineral or silicate paint|0.02|2|Vapour open paint
paper|Wallpaper, standard|0.05|0|Paper with paste, very sensitive to mould
paper_v|Vinyl wallpaper|2|0|EN ISO 10456: vinyl wallcovering 2 m
`;
// What each flag letter sets on a material, besides the numbers. mk: rise of conductivity with moisture
const FLAGS = {
  m: () => ({ min: 1 }), // mineral
  w: () => ({ wood: 1, h: 1, mk: 1.5 }), // solid timber
  p: () => ({ wood: 2, h: 1, mk: 1.5 }), // wood-based panel
  h: () => ({ h: 1 }), // hygroscopic, stores moisture like wood
  i: () => ({ ins: 1 }), // insulation
  x: () => ({ tight: 1 }), // practically vapour tight
  a: () => ({ air: 1 }),
  g: () => ({ soil: 1, mk: 0 }), // natural ground, see engine/ground.js
  r: () => ({ refl: 1 }), // low-emissivity air layer
};
const NUMBER_COLUMNS = ['rho', 'k', 'c', 'mu', 'muw', 'w80', 'wf', 'A', 'por', 'sens']; // columns 4 to 13. sens: mould class
const tableRows = text =>
  text
    .trim()
    .split('\n')
    .map(row => row.split('|'));

const MATERIALS = {};
for (const row of tableRows(MATERIAL_ROWS)) {
  const [id, name, cat] = row,
    flags = row[13],
    m = { id, name, cat, src: row[14] };
  NUMBER_COLUMNS.forEach((key, i) => (m[key] = +row[i + 3]));
  if (flags.includes('m')) m.mk = flags.includes('i') ? 0 : m.rho > 1400 ? 10 : 5;
  for (const letter of flags) Object.assign(m, FLAGS[letter]());
  MATERIALS[id] = m;
}
for (const [id, name, sd, sens, note] of tableRows(MEMBRANE_ROWS)) {
  const pairs = sd.split(',').map(pair => pair.split(':').map(Number));
  MATERIALS[id] = {
    id,
    name,
    cat: 'Membranes and coatings',
    mem: 1,
    sd: sd.includes(':') ? pairs : +sd,
    sens: +sens,
    note,
    src: /10456/.test(note) ? 'I' : 'P',
  };
}

// Constructions: id | name | element | group | layers outside to inside (material:mm, ~n after an air layer = ventilated at n air changes/h, * = bridged by framing) | options | note
// element: wall, pitch, flat, loft, floor (on ground), susp (over void), bwall (basement)
// options: q50 airtightness, frame timber share, room, coat outer coating, bk and bn bracket type and number per m2,
// wp and ws wind post type and spacing, ch chimney stack
const CONSTRUCTION_ROWS = `
w_solid9|Solid brick, 9 inch, uninsulated|wall|Existing walls|brick_soft:215,pl_lime:15|q50=10|The most common pre-1919 house wall in Britain. Cold surfaces, but the wall can dry both ways.
w_solid13|Solid brick, 13 inch, uninsulated|wall|Existing walls|brick_soft:328,pl_lime:15|q50=10|Thicker solid wall found in larger Victorian buildings and lower storeys.
w_cav_empty|Cavity wall, unfilled, 1930s to 1970s|wall|Existing walls|brick_f:102,air:50,brick_in:102,pl_gyp:13|q50=10|Brick outer and inner leaf with a clear cavity.
w_cav_block|Cavity wall, unfilled, block inner leaf|wall|Existing walls|brick_f:102,air:60,block_med:100,pl_gyp:13|q50=10|Typical 1960s to early 1980s cavity wall.
w_stone|Rubble stone wall with lime plaster|wall|Existing walls|rubble:500,pl_lime:25|q50=12|Traditional stone wall. Use the sandstone or granite presets if you know the stone.
w_sandst|Sandstone tenement wall, lath and plaster|wall|Existing walls|sandst_p:600,air:30,pl_lime:25|q50=12|Scottish tenement wall with plaster on laths and a small air gap.
w_granite|Granite wall, lath and plaster|wall|Existing walls|granite:500,air:30,pl_lime:25|q50=12|Dense stone that hardly absorbs rain. Water travels in the mortar joints, which this 1D model does not show.
w_cob|Cob wall, lime rendered|wall|Existing walls|pl_lime:20,cob:550,pl_lime:20|q50=12|Earth wall. Keep every layer vapour open.
w_nofines|No-fines concrete, rendered|wall|Existing walls|pl_cl:20,no_fines:250,pl_gyp:13|q50=8|Post-war system-built housing, often with surface mould at cold spots.
w_conc|Solid concrete panel, 1960s|wall|Existing walls|conc_r:180,pl_gyp:10|q50=8|Uninsulated tower-block panel with very cold inner surfaces.
w_tf80|Timber frame, 1980s, 90 mm|wall|Existing walls|brick_f:102,air:50~10,brm:0,ply:9,mw40:90*,vcl_pe:0,gyp:12.5|q50=7,frame=.15|Early UK timber frame with a brick skin.
w_iwi_wf|Solid brick + wood fibre internal insulation|wall|Internal insulation|brick_soft:215,pl_lime:15,adh:5,wf_int:60,pl_lime:10|q50=5|Vapour-open internal insulation, bonded with no air gap.
w_iwi_pir|Solid brick + foil-faced PIR internal insulation|wall|Internal insulation|brick_soft:215,pl_lime:15,air:10,pir_f:50,gyp:12.5|q50=5|Vapour-tight lining. The wall behind can no longer dry to the room.
w_iwi_casi|Solid brick + calcium silicate board|wall|Internal insulation|brick_soft:215,pl_lime:15,adh:8,casi:50,pl_lime:5|q50=5|Capillary-active board that moves condensate back towards the room.
w_iwi_mw|Solid brick + studs, mineral wool and polythene|wall|Internal insulation|brick_soft:215,pl_lime:15,mw35:75*,vcl_pe:0,gyp:12.5|q50=5,frame=.1|Relies fully on the vapour control layer staying intact.
w_iwi_mwn|Solid brick + studs and mineral wool, no vapour control|wall|Internal insulation|brick_soft:215,pl_lime:15,mw35:75*,gyp:12.5|q50=7,frame=.1|A common mistake. Room moisture condenses on the cold brick.
w_iwi_aero|Solid brick + aerogel lime plaster|wall|Internal insulation|brick_soft:215,pl_lime:15,pl_aero:30,pl_lime:5|q50=5|Thin, vapour-open lining for reveals and heritage rooms.
w_iwi_cork|Solid brick + cork lime plaster|wall|Internal insulation|brick_soft:215,pl_ins:50,pl_lime:5|q50=5|Modest insulation that keeps the wall vapour open.
w_iwi_stone|Rubble stone + wood fibre internal insulation|wall|Internal insulation|rubble:500,pl_lime:25,adh:5,wf_int:60,pl_lime:10|q50=6|Internal insulation on a thick stone wall.
w_iwi_hemp|Solid brick + hemp-lime lining|wall|Internal insulation|brick_soft:215,hemp:100,pl_lime:15|q50=5|Cast or sprayed hemp-lime against the brick.
w_ewi_eps|Solid brick + EPS external insulation|wall|External insulation|pl_sil:7,eps31:100,adh:8,brick_soft:215,pl_lime:15|q50=6|Keeps the brick warm and dry. The usual low-risk upgrade.
w_ewi_mw|Solid brick + rock wool external insulation|wall|External insulation|pl_sil:7,rw38:120,adh:8,brick_soft:215,pl_lime:15|q50=6|Vapour-open and non-combustible external insulation.
w_ewi_wf|Solid brick + wood fibre external insulation|wall|External insulation|pl_thin:8,wf_ext:120,adh:8,brick_soft:215,pl_lime:15|q50=6|Vapour open throughout.
w_ewi_pf|Concrete panel + phenolic external insulation|wall|External insulation|pl_sil:7,pf_o:80,adh:8,conc_r:180,pl_gyp:10|q50=5|Slim external insulation for system-built housing.
w_cwi_mw|Cavity wall + blown mineral wool|wall|Cavity insulation|brick_f:102,mwb:60,block_med:100,pl_gyp:13|q50=8|Retrofit cavity fill. Check rain exposure before filling.
w_cwi_eps|Cavity wall + bonded EPS beads|wall|Cavity insulation|brick_f:102,epsb:60,block_med:100,pl_gyp:13|q50=8|Free-draining retrofit cavity fill.
w_new_full|New cavity wall, 150 mm full fill|wall|New masonry walls|brick_f:102,mw32:150,aac600:100,gyp:12.5|q50=5|Meets current UK new-build values.
w_new_part|New cavity wall, partial fill PIR|wall|New masonry walls|brick_f:102,air:50~5,pir_f:100,aac600:100,gyp:12.5|q50=5|50 mm clear cavity kept for drainage.
w_wp_part|Cavity wall, partial fill PIR, angle wind posts|wall|New cavity walls with wind posts|brick_f:102,air:50~5,pir_f:100,block_med:100,gyp:12.5|q50=5,wp=angle,ws=3|Stainless angle posts built into the block and passing through the insulation.
w_wp_part_th|Cavity wall, partial fill PIR, thermal wind posts|wall|New cavity walls with wind posts|brick_f:102,air:50~5,pir_f:100,block_med:100,gyp:12.5|q50=5,wp=therm,ws=3|The same wall with slotted, insulated posts that lose much less heat.
w_wp_chan|Cavity wall, partial fill PIR, channel wind posts|wall|New cavity walls with wind posts|brick_f:102,air:50~5,pir_f:100,block_med:100,gyp:12.5|q50=5,wp=channel,ws=3|Channel posts that stand in the cavity and leave the blockwork whole.
w_wp_full|Cavity wall, full fill wool, angle wind posts|wall|New cavity walls with wind posts|brick_f:102,mw32:150,block_med:100,gyp:12.5|q50=5,wp=angle,ws=3|Wool cut tightly around the posts. Gaps beside a post raise the heat loss.
w_wp_hall|School or sports hall, fair-faced block, wind posts|wall|New cavity walls with wind posts|brick_f:102,mw32:150,block_dense:140|q50=5,wp=angle,ws=2.5|Tall, unplastered blockwork panels with closely spaced posts.
w_new_aac|Rendered aircrete, single leaf|wall|New masonry walls|pl_cl:15,aac350:365,pl_gyp:10|q50=3|Monolithic wall common in central Europe.
w_new_clay|Rendered clay block, single leaf|wall|New masonry walls|pl_cl:20,brick_perf12:365,pl_gyp:15|q50=3|Monolithic insulating clay block wall.
w_new_cs|Calcium silicate brick + EPS render system|wall|New masonry walls|pl_thin:8,eps31:160,adh:5,brick_cs:175,pl_gyp:10|q50=2|German-style external insulation wall.
w_icf|Insulated concrete formwork|wall|New masonry walls|pl_acr:8,eps31:100,conc_r:150,eps31:60,gyp:12.5|q50=2|Concrete core takes years to dry out between the foam faces.
w_tf_brick|Timber frame, brick skin, 140 mm|wall|Timber frame walls|brick_f:102,air:50~10,brm:0,osb:9,mw35:140*,vcl_pe:0,gyp:12.5|q50=5,frame=.15|Typical UK new-build timber frame.
w_tf_pir|Timber frame + PIR lining, brick skin|wall|Timber frame walls|brick_f:102,air:50~10,brm:0,osb:9,mw35:140*,pir_f:50,air:25,gyp:12.5|q50=3,frame=.15|Internal PIR lining cuts frame bridging and acts as vapour control.
w_tf_clad|Timber frame, ventilated timber cladding|wall|Timber frame walls|larch:21,air:38~50,brm:0,osb:9,mw35:140*,vcl_pe:0,gyp:12.5|q50=4,frame=.15|Rainscreen cladding on battens.
w_tf_open|Timber frame, vapour open, wood fibre|wall|Timber frame walls|larch:21,air:38~50,wf_sark:60,cel:200*,osb:15,wf_flex:40,gyp:12.5|q50=1.5,frame=.12|Low-energy wall with the OSB as airtight layer on the warm side.
w_tf_render|Timber frame, direct render on wood fibre|wall|Timber frame walls|pl_thin:8,wf_ext:80,wf_flex:160*,osb:15,gyp:12.5|q50=2,frame=.12|No ventilated cavity, so the render has to keep rain out.
w_tf_usa|North American 2x6, vinyl siding|wall|Timber frame walls|fl_vinyl:1.2,air:10~10,brm:0,osb:11,mw35:140*,vcl_pe:0,gyp:12.5|q50=5,frame=.2,ss=406|Standard cold-climate wood frame wall. Swap the interior polythene for paint in hot humid climates.
w_tf_stucco|North American stucco on OSB|wall|Timber frame walls|pl_cem:22,brm:0,osb:11,mw35:140*,vcl_pe:0,gyp:12.5|q50=5,frame=.2,ss=406|Stucco without a drainage gap, a build-up with a known damage record.
w_tf_nz|New Zealand 90 mm frame, weatherboard|wall|Timber frame walls|sw:18,air:20~20,brm:0,mw35:90*,gyp:10|q50=7,frame=.18,sw=45|Cavity-battened weatherboard with building wrap.
w_sip|SIP panel, brick skin|wall|Timber frame walls|brick_f:102,air:50~10,brm:0,osb:11,eps38:140,osb:11,air:25,gyp:12.5|q50=2,frame=.04|Structural insulated panel. Joints between panels are the weak point.
w_clt|CLT with external mineral wool|wall|Timber frame walls|larch:21,air:38~50,brm:0,rw38:180,clt:100,gyp:12.5|q50=1.5|Structure stays warm and dry.
w_clt_int|CLT with internal PIR insulation|wall|Timber frame walls|larch:21,air:38~50,brm:0,clt:100,pir_f:80,gyp:12.5|q50=2|Structure is left on the cold side. Compare it with the external version.
w_lsf|Light steel frame|wall|Steel and panel walls|brick_f:102,air:50~10,pir_f:80,gyp_sh:12.5,mw35:100*,vcl_pe:0,gyp:12.5|q50=5,stud=steel|Warm-frame light steel wall.
w_sand|Composite steel sandwich panel|wall|Steel and panel walls|steel:0.6,pir:100,steel:0.5|q50=5|Warehouse and cold-store panel. Vapour tight on both faces.
w_clad|Built-up steel cladding|wall|Steel and panel walls|steel:0.7,mw40:180,vcl_pe:0,steel:0.5|q50=7|Condensation forms behind the outer sheet if the liner leaks.
w_cont|Shipping container, spray foam lined|wall|Steel and panel walls|steel:2,spf_c:75,gyp:12.5|q50=5|Closed-cell foam bonded straight to the steel.
w_cont_mw|Shipping container, mineral wool lined|wall|Steel and panel walls|steel:2,mw35:75*,vcl_pe:0,ply:12|q50=7,frame=.1|Condensation runs down the steel unless the vapour layer is perfect.
w_curt|Curtain wall spandrel panel|wall|Steel and panel walls|glass:8,air:20,rw38:120,steel:1.5,gyp:12.5|q50=3|Opaque spandrel with a steel back pan.
w_rs_tf|Timber frame, fibre cement rainscreen on battens|wall|Rainscreen walls|fcb:8,air:38~50,brm:0,osb:9,mw35:140*,vcl_pe:0,gyp:12.5|q50=5,frame=.15|Panels on vertical battens with a drained and ventilated cavity. No brackets.
w_rs_tf_pir|Timber frame, insulated sheathing, HPL rainscreen|wall|Rainscreen walls|hpl:8,air:38~50,brm:0,wf_sark:60,osb:9,mw35:140*,vcl_pe:0,gyp:12.5|q50=3,frame=.15|Wood fibre outside the frame keeps the OSB warmer. Battens are screwed through it.
w_rs_zinc|Timber frame, zinc rainscreen on boards|wall|Rainscreen walls|zinc:0.8,sarking:18,air:50~50,brm:0,osb:9,mw35:140*,vcl_pe:0,gyp:12.5|q50=5,frame=.15|Standing-seam zinc on boards, with the ventilated cavity behind the boards.
w_rs_block|Block wall, rainscreen on battens, wool between|wall|Rainscreen walls|fcb:8,air:38~50,brm:0,rw35r:100*,block_dense:215,gyp:12.5|q50=5,frame=.1|Timber battens fixed to the block with insulation between them. They bridge the wool.
w_rs_steel|Composite steel panel, rainscreen on rails|wall|Rainscreen walls|acm:4,air:50~50,steel:0.6,pir:120,steel:0.5|q50=3|Rails fix to the outer steel skin only, so no brackets pass through the insulation.
w_hh_conc|Concrete, aluminium panels, aluminium brackets|wall|Rainscreen on helping hand brackets|acm:4,air:50~50,brm:0,rw35r:180,conc_r:200,gyp:12.5|q50=3,bk=alu_c,bn=2|The common new-build detail. The brackets add a large share of the heat loss.
w_hh_conc_ss|Concrete, aluminium panels, stainless brackets|wall|Rainscreen on helping hand brackets|acm:4,air:50~50,brm:0,rw35r:180,conc_r:200,gyp:12.5|q50=3,bk=ss,bn=2|The same wall with stainless steel brackets, which conduct far less heat.
w_hh_conc_tb|Concrete, terracotta, thermally broken brackets|wall|Rainscreen on helping hand brackets|terra:30,air:50~50,brm:0,rw35r:200,conc_r:200,gyp:12.5|q50=3,bk=tb,bn=2|Polymer or composite brackets. Check their fire and load ratings with the supplier.
w_hh_block|Dense block, fibre cement, aluminium brackets|wall|Rainscreen on helping hand brackets|fcb:8,air:50~50,brm:0,rw35r:150,block_dense:215,gyp:12.5|q50=5,bk=alu_m,bn=2|Blockwork inner leaf. Brackets into block lose less heat than into dense concrete.
w_hh_sfs|Steel frame infill, aluminium panels, aluminium brackets|wall|Rainscreen on helping hand brackets|acm:4,air:50~50,brm:0,rw35r:120,gyp_sh:12.5,mw35:100*,vcl_pe:0,gyp:12.5|q50=3,stud=steel,bk=alu_m,bn=2|Light steel framing with sheathing board. Brackets must land on the studs.
w_hh_sfs_ss|Steel frame infill, terracotta, stainless brackets|wall|Rainscreen on helping hand brackets|terra:30,air:50~50,brm:0,rw35r:150,gyp_sh:12.5,mw35:100*,vcl_pe:0,gyp:12.5|q50=3,stud=steel,bk=ss,bn=2.5|Heavier cladding needs closer brackets.
w_hh_sfs_warm|Steel frame infill, all insulation outside|wall|Rainscreen on helping hand brackets|fcb:8,air:50~50,brm:0,rw35r:200,vcl_pe:0,gyp_sh:12.5,air:100,gyp:12.5|q50=3,bk=ss,bn=2|Empty stud zone kept warm. Vapour control sits on the sheathing.
w_hh_clt|CLT, timber cladding, stainless brackets|wall|Rainscreen on helping hand brackets|larch:21,air:50~50,brm:0,rw35r:180,clt:100,gyp_f:15|q50=2,bk=ss,bn=2|Structure stays warm. Check the fire rules for combustible walls on taller buildings.
w_hh_brick|Solid brick overclad, fibre cement, aluminium brackets|wall|Rainscreen on helping hand brackets|fcb:8,air:50~50,brm:0,rw35r:120,brick_soft:215,pl_lime:15|q50=6,bk=alu_m,bn=2|Retrofit that keeps rain off the old brick. Test the fixings in weak masonry.
w_hh_tower|1960s concrete panel, overclad|wall|Rainscreen on helping hand brackets|acm:4,air:50~50,brm:0,rw35r:150,conc_r:180,pl_gyp:10|q50=5,bk=ss,bn=2.5|Tower block retrofit with non-combustible wool and stainless brackets.
w_hh_nofines|No-fines concrete, overclad|wall|Rainscreen on helping hand brackets|fcb:8,air:50~50,brm:0,rw35r:120,pl_cl:20,no_fines:250,pl_gyp:13|q50=6,bk=alu_m,bn=2|System-built housing, overclad with the old render left in place.
w_hh_stone|Concrete, granite panels, large aluminium brackets|wall|Rainscreen on helping hand brackets|granite:30,air:50~50,brm:0,rw35r:200,conc_r:200,gyp:12.5|q50=3,bk=alu_l,bn=2|Heavy stone needs large brackets, which lose the most heat.
w_log|Solid log wall|wall|Timber and natural walls|log:220|q50=8,coat=wood|Joints between logs leak air. They are not part of this model.
w_cabin|Garden room / cabin, 95 mm|wall|Timber and natural walls|larch:19,air:25~30,brm:0,osb:11,pir_f:50*,vcl_pe:0,gyp:12.5|q50=8,frame=.15|Garden office with partial-fill PIR.
w_park|Park home or static caravan wall|wall|Timber and natural walls|ply:9,mw40:50*,vcl_pe:0,ply:4|q50=12,frame=.2,coat=wood|Thin insulated wall with a painted ply face.
w_straw|Straw bale, lime rendered|wall|Timber and natural walls|pl_lime:30,straw:450,pl_clay:30|q50=3|Render detailing and roof overhangs decide its success.
w_hemp|Hemp-lime wall, 350 mm|wall|Timber and natural walls|pl_lime:20,hemp:350,pl_lime:15|q50=3|Takes months to dry after casting.
w_oak|Oak frame infill, wood fibre and lime|wall|Timber and natural walls|pl_lime:20,wf_ext:100,pl_lime:15|q50=10|Insulated infill panel between oak posts.
r_warm|Warm pitched roof, PIR over rafters|pitch|Pitched roofs|tile_k:15,air:50~50,brm:0,pir_f:120,sarking:20,air:100,gyp:12.5|q50=4|Rafters stay on the warm side.
r_raft_v|Rafter-level mineral wool, ventilated gap|pitch|Pitched roofs|tile_k:15,air:25~50,felt1f:0,air:50~20,mw35:150*,vcl_pe:0,gyp:12.5|q50=7,frame=.1|Loft conversion with old felt and a 50 mm ventilated gap under it.
r_raft_o|Rafters fully filled, breather membrane|pitch|Pitched roofs|tile_k:15,air:50~50,brm:0,mw35:200*,vcl_pe:0,gyp:12.5|q50=5,frame=.1|Unventilated below the membrane. Needs an open membrane and tight VCL.
r_raft_pir|Loft conversion, PIR between and under rafters|pitch|Pitched roofs|tile_k:15,air:25~50,felt1f:0,air:50~20,pir_f:100*,pir_f:40,gyp:12.5|q50=6,frame=.1|The common UK loft conversion. The 50 mm gap must stay open at the eaves.
r_raft_wf|Rafters with wood fibre and variable membrane|pitch|Pitched roofs|tile_c:15,air:50~50,wf_sark:60,cel:200*,vcl_hv:0,air:25,gyp:12.5|q50=1.5,frame=.1|Vapour-open low-energy roof.
r_spf|Spray foam onto old roofing felt|pitch|Pitched roofs|tile_s:8,air:25~50,felt1f:0,spf_o:120*|q50=8,frame=.1|Open-cell foam sprayed between rafters onto vapour-tight felt. A frequent problem in UK surveys.
r_spf_br|Spray foam onto breather membrane|pitch|Pitched roofs|tile_s:8,air:50~50,brm:0,spf_o:120*,gyp:12.5|q50=5,frame=.1|The same foam on a vapour-open membrane.
r_sark|Slate on timber sarking, mineral wool|pitch|Pitched roofs|tile_s:8,air:5~30,brm:0,sarking:20,mw35:150*,vcl_pe:0,gyp:12.5|q50=6,frame=.1|Scottish sarked roof with no gap above the boards.
r_metal|Standing-seam zinc on boards, unventilated|pitch|Pitched roofs|zinc:0.8,brm:0,sarking:24,mw35:180*,vcl_hv:0,gyp:12.5|q50=3,frame=.1|The metal traps moisture on the outside, so drying must be inwards. A ventilated or structural-mat version is safer.
r_thatch|Thatched roof, room in roof|pitch|Pitched roofs|thatch:350,air:50,gyp:12.5|q50=12|Old thatch with a plasterboard ceiling.
l_cold|Cold loft, 270 mm mineral wool, felt|loft|Lofts and ceilings|tile_k:15,air:25~50,felt1f:0,air:1000~3,mw44:270,gyp:12.5|q50=10|Condensation appears on the underside of the felt when room air leaks into the loft.
l_cold_br|Cold loft, 270 mm mineral wool, breather membrane|loft|Lofts and ceilings|tile_k:15,air:25~50,brm:0,air:1000~3,mw44:270,gyp:12.5|q50=10|The same loft with a modern underlay.
l_cold_100|Cold loft, 100 mm insulation|loft|Lofts and ceilings|tile_k:15,air:25~50,felt1f:0,air:1000~3,mw44:100,gyp:12.5|q50=12|1980s level of loft insulation.
l_cold_sark|Cold loft with timber sarking|loft|Lofts and ceilings|tile_s:8,air:5~30,brm:0,sarking:18,air:1000~2,mw44:270,gyp:12.5|q50=10|Scottish cold roof. Watch mould on the sarking.
f_warm|Warm flat roof, PIR and bitumen|flat|Flat roofs|bit:8,pir_g:150,vcl_foil:0,ply:18,air:175,gyp:12.5|q50=4|Insulation above the deck, the safest flat roof.
f_warm_sp|Warm flat roof, single-ply on concrete deck|flat|Flat roofs|pvc:1.5,pir_g:160,vcl_pe25:0,conc_r:200,pl_skim:3|q50=2|Common commercial roof.
f_cold|Cold flat roof, ventilated 50 mm|flat|Flat roofs|bit:8,ply:18,air:50~5,mw40:150*,vcl_pe:0,gyp:12.5|q50=8,frame=.1|Relies on cross-ventilation above the insulation.
f_cold_nv|Cold flat roof, unventilated|flat|Flat roofs|bit:8,ply:18,air:50,mw40:125*,gyp:12.5|q50=10,frame=.1|The classic failing flat roof with no ventilation and no vapour control.
f_hybrid|Unventilated flat roof, variable membrane|flat|Flat roofs|epdm:1.5,osb:22,cel:240*,vcl_hv:0,air:25,gyp:12.5|q50=1.5,frame=.1|Works only with a dark, unshaded roof that can dry inwards in summer.
f_inv|Inverted roof, XPS and gravel|flat|Flat roofs|gravel:50,xps:160,asph:20,conc_r:200,pl_skim:3|q50=2|Waterproofing sits warm under the insulation.
f_green|Extensive green roof on warm deck|flat|Flat roofs|growing:80,epdm:1.5,pir_g:150,vcl_foil:0,ply:18,air:175,gyp:12.5|q50=3|Growing medium keeps the membrane cool and wet.
f_grp|GRP dormer roof, PIR between joists|flat|Flat roofs|grp:3,osb:18,pir_f:120*,vcl_foil:0,gyp:12.5|q50=6,frame=.1|Hybrid roof with the deck on the cold side.
f_metal|Metal deck roof, mineral wool|flat|Flat roofs|tpo:1.5,rw38:180,vcl_pe25:0,steel:0.9|q50=3|Lightweight industrial roof.
g_uninsulated|Concrete ground slab, uninsulated|floor|Ground floors|soil:500,conc_blind:50,dpm:0,conc:150,screed:50,fl_carp:8|q50=3|Older solid floor with a membrane.
g_slab|Ground slab, PIR under screed|floor|Ground floors|soil:500,hardcore:150,dpm:0,conc:150,pir_f:100,screed:65,fl_tile:10|q50=2|Common new-build ground floor.
g_under|Ground slab, EPS below concrete|floor|Ground floors|soil:500,hardcore:150,eps31:150,dpm:0,conc_r:150,fl_tile:10|q50=2|Insulation below the slab keeps the concrete warm.
g_raft|Insulated raft, XPS and foamed glass|floor|Ground floors|soil:500,foamgg:200,xps:200,dpm:0,conc_r:250,fl_lam:10|q50=1|Low-energy raft foundation.
g_lime|Limecrete floor on foamed glass|floor|Ground floors|soil:500,foamgg:200,limecrete:100,pl_lime:50,fl_tile:15|q50=5|Vapour-open floor for old buildings, no plastic membrane.
g_chip|Slab with floating chipboard, no membrane|floor|Ground floors|soil:500,conc:125,eps38:50,chip:18,fl_vinyl:3|q50=3|Vinyl on chipboard over a damp slab.
s_timber|Suspended timber floor, uninsulated|susp|Suspended floors|sw:22,fl_carp:8|q50=15|Draughty Victorian floor over a vented void.
s_timber_mw|Suspended timber floor, mineral wool in netting|susp|Suspended floors|brm:0,mw40:150*,sw:22,fl_carp:8|q50=10,frame=.1|Insulated from below with a breather membrane.
s_timber_pir|Suspended timber floor, PIR between joists|susp|Suspended floors|pir_f:100*,sw:22,vcl_pe:0,fl_lam:10|q50=8,frame=.1|Rigid boards cut between joists.
s_timber_spf|Suspended timber floor, closed-cell spray foam|susp|Suspended floors|spf_c:100*,sw:22,fl_vinyl:3|q50=5,frame=.1|Foam encapsulates the joists.
s_beam|Beam and block, PIR and screed|susp|Suspended floors|block_dense:100,pir_f:120,screed:65,fl_tile:10|q50=4|Precast floor over a vented void.
s_soffit|Exposed soffit over a car park|susp|Suspended floors|pl_sil:7,rw38:150,conc_r:200,screed:50,fl_carp:8|q50=3|Concrete floor insulated from below.
b_none|Basement wall, uninsulated brick|bwall|Basements|soil:500,brick_eng:215,pl_cem:15|q50=2|Earth-retaining cellar wall.
b_ext|Basement wall, external XPS|bwall|Basements|soil:500,xps:140,bit:4,conc_r:250,pl_gyp:10|q50=2|Concrete kept on the warm side.
b_int|Basement wall, internal PIR|bwall|Basements|soil:500,bit:4,conc_r:250,pir_f:80,air:25,gyp:12.5|q50=2|Internal lining to a tanked basement.
b_int_mw|Basement wall, internal studs and mineral wool|bwall|Basements|soil:500,bit:4,conc_r:250,mw35:90*,vcl_pe:0,gyp:12.5|q50=4,frame=.15|Summer moisture can condense from the wall side.
c_cold|Cold store wall, sandwich panel|wall|Special buildings|steel:0.6,pir:150,steel:0.5|q50=3,room=coldstore|Vapour is driven inwards all year.
c_pool|Pool hall wall, blockwork and external wool|wall|Special buildings|pl_sil:7,rw38:180,adh:8,block_dense:215,pl_cem:12|q50=2,room=pool|Pool hall wall with all insulation outside.
c_pool_cav|Pool hall, cavity wall with full fill|wall|Special buildings|brick_f:102,mw32:150,block_dense:100,pl_cem:12|q50=3,room=pool|A standard cavity wall under a pool-hall humidity load.
c_museum|Museum wall, solid brick with cavity lining|wall|Special buildings|brick_soft:440,pl_lime:15,air:50,mw35:50,vcl_foil:0,gyp_f:15|q50=3,room=museum|Humidified gallery in a historic building.
c_barn|Barn conversion, stone with inner frame|wall|Special buildings|rubble:500,air:50~2,brm:0,mw35:100*,vcl_pe:0,gyp:12.5|q50=6,frame=.15|New insulated frame held off the stone by a ventilated gap.
l_chim|Cold loft, 270 mm mineral wool, disused chimney stack|loft|Chimney stacks through ceilings and roofs|tile_k:15,air:25~50,brm:0,air:1000~3,mw44:270,gyp:12.5|q50=10,ch=sealed|A closed brick stack passes through the ceiling insulation into the cold loft.
l_chim_open|Cold loft, 270 mm mineral wool, open fireplace|loft|Chimney stacks through ceilings and roofs|tile_k:15,air:25~50,brm:0,air:1000~3,mw44:270,gyp:12.5|q50=12,ch=open|The same ceiling with a working fireplace. Far more heat leaves with the air than through the brickwork.
r_chim|Loft conversion, PIR rafters, disused chimney stack|pitch|Chimney stacks through ceilings and roofs|tile_k:15,air:25~50,brm:0,pir_f:100*,pir_f:40,gyp:12.5|q50=6,frame=.1,ch=sealed|The stack rises through a heated attic room and out through the roof.
`;
// Options in the table above, as paths of design settings
const OPTION_SETTINGS = {
  q50: 'conditions.airtightness',
  frame: 'frameShare',
  stud: 'stud.material',
  sw: 'stud.width',
  ss: 'stud.spacing',
  room: 'conditions.room',
  coat: 'conditions.coating',
  bk: 'bracket.type',
  bn: 'bracket.density',
  wp: 'post.type',
  ws: 'post.spacing',
  ch: 'chimney.type',
};
function parseLayer(text) {
  const [, id, d, airChanges, bridged] = text.match(/^(\w+):([\d.]+)(?:~([\d.]+))?(\*)?$/);
  return { id, d: +d, ...(airChanges && { airChanges: +airChanges }), ...(bridged && { bridged: 1 }) };
}
const parseOptions = text =>
  Object.fromEntries(
    text
      .split(',')
      .filter(Boolean)
      .map(pair => pair.split('='))
      .map(([key, value]) => [OPTION_SETTINGS[key], isNaN(value) ? value : +value]),
  );
// existing: an old wall as found, to which the guided setup can add insulation
const CONSTRUCTIONS = tableRows(CONSTRUCTION_ROWS).map(([id, name, element, group, layers, options, note]) => ({
  id,
  name,
  element,
  group,
  existing: group === 'Existing walls',
  layers: layers.split(',').map(parseLayer),
  settings: parseOptions(options),
  note,
}));

// tilt in degrees. flow: direction of heat flow. outside: what is outside, null for open air
const ELEMENTS = {
  wall: {
    name: 'External wall',
    tilt: 90,
    flow: 'side',
    outside: null,
    hint: 'Any wall with outdoor air on the other side.',
  },
  pitch: {
    name: 'Pitched roof',
    tilt: 40,
    flow: 'up',
    outside: null,
    hint: 'Sloping roof with the insulation at rafter level, such as a loft conversion.',
  },
  loft: {
    name: 'Ceiling below a cold loft',
    tilt: 35,
    flow: 'up',
    outside: null,
    hint: 'Insulation lies on the ceiling and the loft above is cold.',
  },
  flat: { name: 'Flat roof', tilt: 2, flow: 'up', outside: null, hint: 'Roof with little or no slope.' },
  floor: {
    name: 'Floor on the ground',
    tilt: 0,
    flow: 'down',
    outside: 'ground',
    hint: 'Solid floor with soil directly below.',
  },
  susp: {
    name: 'Suspended floor',
    tilt: 0,
    flow: 'down',
    outside: 'void',
    hint: 'Floor above a vented void, garage or open space.',
  },
  bwall: { name: 'Basement wall', tilt: 90, flow: 'side', outside: 'ground', hint: 'Wall with soil against it.' },
};
// VTT mould sensitivity classes, by number (material key "sens"). Ojanen and others, 2010
const MOULD_CLASSES = [
  { name: 'Very sensitive', examples: 'untreated pine sapwood, wallpaper' },
  { name: 'Sensitive', examples: 'planed timber, OSB, plasterboard paper, wood fibre' },
  { name: 'Medium resistant', examples: 'concrete, brick, plaster, mineral wool, plastic foam' },
  { name: 'Resistant', examples: 'glass, metal, foil, products with biocide' },
];
// Meaning of the VTT mould index, 0 to 6
const MOULD_INDEX = [
  'No growth',
  'Small amounts, seen only under a microscope',
  'Several local patches under a microscope',
  'Visible patches, less than 10% cover',
  'Visible patches, 10 to 50% cover',
  'Plentiful growth, more than 50% cover',
  'Heavy, tight growth, about 100% cover',
];

// Rooms. BS EN 15026 climate model for homes and offices; fixed, class-based or moisture balance for others.
const ROOMS = {
  medium5: {
    name: 'Home or office, design value',
    T: 20,
    mode: 'en',
    lo: 35,
    group: 'Homes and offices (BS EN 15026)',
    hint: 'Medium moisture load plus 5% humidity as a safety margin. Use this unless you have a reason not to.',
  },
  medium: {
    name: 'Home or office, medium moisture load',
    T: 20,
    mode: 'en',
    lo: 30,
    group: 'Homes and offices (BS EN 15026)',
    hint: 'Normal occupancy without the design margin. Good for comparing with measurements.',
  },
  high: {
    name: 'Home, high moisture load',
    T: 20,
    mode: 'en',
    lo: 40,
    group: 'Homes and offices (BS EN 15026)',
    hint: 'Crowded homes, little ventilation, washing dried indoors.',
  },
  low: {
    name: 'Home or office, low moisture load',
    T: 20,
    mode: 'en',
    lo: 25,
    group: 'Homes and offices (BS EN 15026)',
    hint: 'Few people and good mechanical ventilation.',
  },
  household: {
    name: 'My household, from daily habits',
    T: 20,
    mode: 'bal',
    group: 'Homes and offices (BS EN 15026)',
    hint: 'Works out humidity from people, cooking, drying clothes and ventilation.',
  },
  coldhome: {
    name: 'Under-heated home, 16 °C',
    T: 16,
    mode: 'class',
    cls: 3,
    float: 1,
    group: 'Homes in difficulty',
    hint: 'Fuel poverty case: low temperature with normal moisture production.',
  },
  damphome: {
    name: 'Under-heated and crowded, 17 °C',
    T: 17,
    mode: 'class',
    cls: 4,
    float: 1,
    group: 'Homes in difficulty',
    hint: 'Low heating, many people and little ventilation.',
  },
  storage: {
    name: 'Unheated store or garage',
    T: 8,
    mode: 'class',
    cls: 1,
    float: 1,
    group: 'Other buildings (ISO 13788)',
    hint: 'Humidity class 1, kept frost free.',
  },
  office: {
    name: 'Shop or office, ventilated',
    T: 20,
    mode: 'class',
    cls: 2,
    float: 1,
    group: 'Other buildings (ISO 13788)',
    hint: 'Humidity class 2.',
  },
  school: {
    name: 'Classroom',
    T: 20,
    mode: 'class',
    cls: 3,
    float: 1,
    group: 'Other buildings (ISO 13788)',
    hint: 'Humidity class 3.',
  },
  sports: {
    name: 'Sports hall, commercial kitchen, canteen',
    T: 20,
    mode: 'class',
    cls: 4,
    float: 1,
    group: 'Other buildings (ISO 13788)',
    hint: 'Humidity class 4.',
  },
  laundry: {
    name: 'Laundry or brewery',
    T: 22,
    mode: 'class',
    cls: 5,
    float: 1,
    group: 'Other buildings (ISO 13788)',
    hint: 'Humidity class 5, needs specialist design.',
  },
  pool: {
    name: 'Swimming pool hall',
    T: 30,
    mode: 'const',
    rh: 60,
    group: 'Controlled climates',
    hint: 'About 30 °C and 60% all year.',
  },
  museum: {
    name: 'Museum or archive',
    T: 20,
    mode: 'const',
    rh: 50,
    group: 'Controlled climates',
    hint: 'Held at 20 °C and 50%.',
  },
  hospital: {
    name: 'Hospital ward, humidified',
    T: 22,
    mode: 'const',
    rh: 45,
    group: 'Controlled climates',
    hint: 'About 22 °C and 45%.',
  },
  datahall: {
    name: 'Data hall',
    T: 24,
    mode: 'const',
    rh: 45,
    group: 'Controlled climates',
    hint: 'About 24 °C and 45%.',
  },
  aircon: {
    name: 'Air-conditioned building, hot climate',
    T: 23,
    mode: 'const',
    rh: 50,
    group: 'Controlled climates',
    hint: 'Cooled to 23 °C, which reverses the vapour flow.',
  },
  coldstore: {
    name: 'Chilled store, 2 °C',
    T: 2,
    mode: 'const',
    rh: 85,
    group: 'Controlled climates',
    hint: 'Chilled food storage.',
  },
  freezer: {
    name: 'Freezer store, −20 °C',
    T: -20,
    mode: 'const',
    rh: 80,
    group: 'Controlled climates',
    hint: 'Frozen storage. Ice can build up in the insulation.',
  },
  custom: {
    name: 'Fixed temperature and humidity',
    T: 21,
    mode: 'const',
    rh: 50,
    group: 'Controlled climates',
    hint: 'Type your own values, for example from a data logger.',
  },
};
// factor on driving rain
const EXPOSURES = {
  sheltered: { name: 'Sheltered', factor: 0.7, hint: 'Town centre, trees or other buildings close by' },
  normal: { name: 'Normal', factor: 1, hint: 'Suburban street or low-rise estate' },
  severe: { name: 'Severe', factor: 1.4, hint: 'Hilltop, coast, open fields or above four storeys' },
};
// deposition factor (after ASHRAE 160), and mean share of driving rain that hits this direction
const DRIVING_RAIN = {
  no: {
    name: 'Protected from rain',
    deposition: 0,
    share: 0,
    hint: 'Deep eaves, porch, balcony above or cladding over the whole face',
  },
  some: {
    name: 'Some driving rain',
    deposition: 0.35,
    share: 0.4,
    hint: 'Below a pitched roof with normal eaves, not facing the main wind',
  },
  main: {
    name: 'Faces the rain-bearing wind',
    deposition: 0.5,
    share: 0.65,
    hint: 'Often south-west in the UK and Ireland. Small or no eaves',
  },
  full: {
    name: 'Fully exposed or with run-off',
    deposition: 1,
    share: 0.65,
    hint: 'Parapet, gable, tower, or water running down from above',
  },
};
// azimuth in degrees from south, west positive
const ORIENTATIONS = {
  S: { name: 'South', azimuth: 0 },
  SW: { name: 'South-west', azimuth: 45 },
  W: { name: 'West', azimuth: 90 },
  NW: { name: 'North-west', azimuth: 135 },
  N: { name: 'North', azimuth: 180 },
  NE: { name: 'North-east', azimuth: -135 },
  E: { name: 'East', azimuth: -90 },
  SE: { name: 'South-east', azimuth: -45 },
};
// which directions and indoor moisture loads are tested, see model/cases.js
const DIRECTION_CHOICES = {
  four: { name: 'North, east, south and west' },
  one: { name: 'One direction only' },
};
const MOISTURE_CHOICES = {
  both: { name: 'Normal and high' },
  normal: { name: 'Normal only, the room use as chosen' },
  high: { name: 'High only' },
};
// solar absorptance of the outer surface
const SURFACE_COLOURS = {
  light: { name: 'Light', absorptance: 0.3 },
  mid: { name: 'Medium, such as red brick', absorptance: 0.6 },
  dark: { name: 'Dark, such as slate or felt', absorptance: 0.8 },
  shade: { name: 'Always shaded', absorptance: 0.05 },
};
// by q50, air changes an hour at 50 Pa
const AIRTIGHTNESS = {
  1: { name: 'Very airtight, tested (q50 = 1)' },
  3: { name: 'Good new build (q50 = 3)' },
  5: { name: 'Typical new build (q50 = 5)' },
  7: { name: 'Average (q50 = 7)' },
  10: { name: 'Leaky older building (q50 = 10)' },
  15: { name: 'Very draughty (q50 = 15)' },
};
// Cladding brackets ("helping hand"). loss: point thermal transmittance chi, W/K. BR 443 (2019) clause 4.8.5: U = U0 + n chi, or U0 + 0.30 when unknown.
// Aluminium and stainless: published manufacturer results on concrete (Hilti MFT). Brick, block or framed wall: URSA rainscreen tables, 0.036 W/K. Large and polymer types: published ranges.
const BRACKETS = {
  none: {
    name: 'No brackets through the insulation',
    loss: 0,
    hint: 'Choose this for battens or rails that stay outside the insulation.',
  },
  alu_c: {
    name: 'Aluminium with isolator pad, on concrete',
    loss: 0.064,
    hint: 'Medium bracket fixed to dense concrete.',
  },
  alu_l: { name: 'Aluminium, large, on concrete', loss: 0.108, hint: 'Large load-bearing bracket for heavy cladding.' },
  alu_m: {
    name: 'Aluminium with isolator pad, on brick, block or frame',
    loss: 0.036,
    hint: 'Walls that conduct less heat than concrete.',
  },
  ss: { name: 'Stainless steel', loss: 0.017, hint: 'Conducts about a tenth as much as aluminium.' },
  tb: { name: 'Polymer or composite, thermally broken', loss: 0.0035, hint: 'Confirm the value with the supplier.' },
  unk: {
    name: 'Not known, use the BR 443 default',
    loss: 0,
    hint: 'Adds 0.30 W/m²K to the U-value, as BR 443 asks when no calculation exists. This is severe on purpose.',
  },
  own: {
    name: 'Own value from the supplier',
    loss: 0.03,
    hint: 'Use a 3D calculation to BS EN ISO 10211 for your wall and insulation thickness.',
  },
};
// Masonry wind posts. loss: linear thermal transmittance psi, W/mK. calculated: worked out for the wall in two dimensions instead.
// shape: how the post crosses the insulation, missing if it does not.
// BR 443 (2019) clause 4.8.4: U = U0 + psi L / A, psi 0.18 when not calculated. Thermal posts: Ancon TWP2 brochure, 0.04 to 0.06.
const POSTS = {
  none: {
    name: 'No wind posts',
    loss: 0,
    hint: 'Posts stiffen long or tall masonry panels. Your structural engineer decides if they are needed.',
  },
  angle: {
    name: 'Angle, one leg built into the inner leaf',
    calculated: true,
    shape: 'angle',
    hint: 'The common type. A 6 mm angle passes through the insulation into the blockwork.',
  },
  channel: {
    name: 'Channel, standing in the cavity',
    calculated: true,
    shape: 'channel',
    hint: 'A 4 mm channel in the cavity. The blockwork is not cut.',
  },
  therm: {
    name: 'Thermal post, slotted and insulated',
    loss: 0.06,
    shape: 'angle',
    hint: 'Uses 0.06 W/mK, the top of the maker’s published range. Insulation must fit tightly.',
  },
  spine: {
    name: 'Flat plate inside the inner leaf only',
    loss: 0,
    hint: 'Does not pass through the insulation, so BR 443 adds nothing to the U-value.',
  },
  br443: {
    name: 'Not known, use the BR 443 value',
    loss: 0.18,
    shape: 'angle',
    hint: 'BR 443 allows 0.18 W/mK when no calculation exists.',
  },
  own: {
    name: 'Own value from the supplier',
    shape: 'angle',
    hint: 'Use a 2D calculation to BS EN ISO 10211 for your wall and insulation thickness.',
  },
};
// Studs, rafters and joists. id: the material they are made of. width and spacing in mm: usual sizes in walls, and in
// roofs and floors
const STUD_MATERIALS = {
  timber: {
    name: 'Softwood',
    id: 'sw',
    wall: { width: 38, spacing: 600 },
    other: { width: 47, spacing: 400 },
    hint: 'Timber conducts about four times as much as mineral wool and holds moisture itself.',
  },
  steel: {
    name: 'Light steel C-section',
    id: 'steel',
    steel: true,
    wall: { width: 50, spacing: 600 },
    other: { width: 50, spacing: 600 },
    hint: 'Steel carries far more heat, so the U-value comes from a two-dimensional calculation.',
  },
};
// conductivity in W/mK
// Chimney stacks. air: what fills the flues, see engine/chimney.js. flow: room air rising in each flue, m3/h, as SAP 10.2
// counts an open and a blocked chimney
const CHIMNEYS = {
  none: { name: 'No chimney stack', hint: 'Choose what the flue is like if a masonry stack passes through here.' },
  sealed: {
    name: 'Disused, closed at both ends',
    air: 'still',
    hint: 'Still air in the flue. A closed flue needs a little ventilation, or damp from rain and old soot stays in the brickwork.',
  },
  vented: {
    name: 'Disused, capped, with a vent to the room',
    air: 'room',
    flow: 20,
    hint: 'A little room air rises through the flue and keeps the brickwork warm. 20 m³/h, as SAP counts a blocked chimney.',
  },
  open: {
    name: 'Open fireplace, no fire lit',
    air: 'room',
    flow: 80,
    hint: 'Room air rises freely through the flue. 80 m³/h, as SAP counts an open chimney.',
  },
  outside: {
    name: 'Disused, vented to outdoors top and bottom',
    air: 'outside',
    hint: 'Outdoor air fills the flue and cools the whole chimney breast. Also the safe assumption for cold air falling down an open flue.',
  },
  filled: {
    name: 'Disused, filled with loose insulation',
    air: 'fill',
    hint: 'The flue is filled with loose insulation past the ceiling. The brickwork still conducts.',
  },
};
const CHIMNEY_POSITIONS = {
  free: { name: 'Clear of other walls', hint: 'The ceiling meets the stack on all four sides.' },
  party: {
    name: 'On a party wall, heated next door',
    hint: 'No heat crosses to the neighbour. The party wall itself is not included.',
  },
};
const CHIMNEY_MASONRY = {
  brick_f: { name: 'Brick' },
  brick_eng: { name: 'Engineering brick' },
  block_dense: { name: 'Dense concrete block' },
  sandst_p: { name: 'Sandstone' },
  lime_m: { name: 'Limestone' },
  granite: { name: 'Granite' },
  rubble: { name: 'Rubble stone' },
};
const POST_STEELS = {
  ss: { name: 'Stainless steel', conductivity: 17 },
  galv: { name: 'Galvanised carbon steel', conductivity: 50 },
};
// Coldest surface to check, by temperature factor f. BEHIND_FURNITURE stands for a value worked out for the wall in use
const BEHIND_FURNITURE = -1;
const WEAK_SPOTS = [
  { name: 'Plain wall only, no weak spot', factor: 0 },
  { name: 'Behind a wardrobe or sofa on an outside wall', factor: BEHIND_FURNITURE },
  { name: 'Well-designed new junction', factor: 0.85 },
  { name: 'UK design target for homes', factor: 0.75 },
  { name: 'Corner of an uninsulated cavity wall', factor: 0.62 },
  { name: 'Unlined window reveal in an insulated solid wall', factor: 0.55 },
  { name: 'Concrete lintel or balcony slab passing through', factor: 0.5 },
  { name: 'Corner of an uninsulated solid wall', factor: 0.45 },
];
// sd of the room-side finish in m, and its mould class
const FINISHES = {
  std: { name: 'Emulsion paint', sd: 0.1, mouldClass: 1 },
  open: { name: 'Mineral or clay paint', sd: 0.02, mouldClass: 2 },
  paper: { name: 'Wallpaper', sd: 0.15, mouldClass: 0 },
  vinyl: { name: 'Vinyl wallpaper', sd: 2, mouldClass: 0 },
  gloss: { name: 'Gloss or oil paint', sd: 3, mouldClass: 1 },
  tiles: { name: 'Ceramic tiles', sd: 2, mouldClass: 3 },
  bare: { name: 'No coating', sd: 0, mouldClass: 3 },
};
// Places where a floor or basement wall meets the ground. of: their names in a floor and in a wall
const GROUND_PLACES = {
  two: { name: 'Both, the coldest and the most sheltered' },
  cold: { name: 'Edge of the floor, or top of the wall', of: ['Edge', 'Top'], strip: ['outer half metre of the floor', 'top half metre of the wall below ground'] },
  deep: { name: 'Middle of the floor, or foot of the wall', of: ['Middle', 'Foot'], strip: ['middle of the floor', 'lowest half metre of the wall'] },
};
// humidity: far down in the soil, 0 to 1
const GROUND_MOISTURE = {
  moist: { name: 'Moist, the usual ground', humidity: 0.99, hint: 'Damp ground that drains, with the water table well below the building.' },
  wet: { name: 'Wet, standing water or a high water table', humidity: 1, hint: 'Saturated soil. Water without pressure can soak into whatever touches it. Water under pressure is not modelled.' },
};
// uptake: share of rain still absorbed. sd in m
const COATINGS = {
  none: { name: 'Bare or as built', uptake: 1, sd: 0 },
  paint: { name: 'Masonry paint', uptake: 0.15, sd: 0.1 },
  cream: { name: 'Water-repellent cream', uptake: 0.1, sd: 0.02 },
  wood: { name: 'Exterior wood paint or stain', uptake: 0.015, sd: 0.5 },
};
// temperature shift in K
const DESIGN_YEARS = {
  cold: { name: 'Cold design year (−2 °C)', shift: -2 },
  mean: { name: 'Average year', shift: 0 },
  warm: { name: 'Warm design year (+2 °C)', shift: 2 },
};
// Climate normals 2010 to 2019. name, country, lat, lon, altitude, station, then monthly: T °C, vapour pressure Pa, daily range K, day-to-day s.d. K, lag-1 autocorrelation, wind m/s, wet-day share, rain mm/day, sun W/m2
// T, humidity and wind: NOAA Global Surface Summary of the Day. Rain and sun: NASA POWER (MERRA-2 and CERES SYN1deg grid averages).
// prettier-ignore
const CLIMATES = [
["London","UK",51.48,-0.46,25,"London Heathrow",[5.3,5.7,7.7,10.5,13.5,16.6,19.1,18.0,15.5,12.4,8.4,6.7],[757,744,790,871,1051,1279,1420,1434,1313,1184,957,856],[6.0,6.4,8.0,9.6,9.6,9.8,10.1,9.5,9.4,7.4,6.3,6.0],[3.3,3.1,3.0,3.0,3.1,2.7,2.7,2.4,2.4,2.8,3.2,3.7],0.77,[4.2,4.3,4.2,3.9,3.9,4.1,3.9,4.0,3.8,3.9,3.8,4.5],[0.39,0.35,0.3,0.26,0.26,0.26,0.24,0.32,0.26,0.3,0.39,0.37],[2.2,2.0,1.7,1.5,1.8,1.9,1.9,2.2,1.5,2.5,2.6,2.4],[35,63,110,168,203,221,212,174,135,77,41,28]],
["Manchester","UK",53.35,-2.27,78,"Manchester",[4.3,4.7,6.2,8.9,11.8,14.7,16.6,15.7,13.6,10.9,7.1,5.5],[726,715,749,837,1010,1240,1406,1391,1267,1105,884,804],[5.1,5.8,7.7,8.7,8.7,8.8,8.8,7.9,7.8,6.7,5.8,5.5],[3.2,3.1,2.9,2.8,3.0,2.5,2.4,2.0,2.4,2.9,3.3,3.8],0.74,[4.1,4.1,4.0,3.8,3.9,3.5,3.4,3.6,3.5,3.9,3.7,4.0],[0.47,0.44,0.39,0.36,0.39,0.46,0.48,0.49,0.44,0.49,0.5,0.5],[2.9,2.6,2.2,1.9,2.2,2.8,3.0,3.1,2.6,3.1,3.2,3.2],[27,55,105,164,204,210,200,167,120,67,33,20]],
["Birmingham","UK",52.45,-1.75,100,"Birmingham",[4.3,4.7,6.4,9.0,12.1,15.1,17.5,16.4,14.1,11.1,7.2,5.6],[740,733,766,850,1031,1260,1392,1391,1272,1131,920,825],[5.5,5.9,7.9,9.3,9.2,9.0,9.4,8.5,8.6,6.8,5.7,5.5],[3.4,3.2,3.1,2.8,2.9,2.6,2.5,2.1,2.3,2.9,3.3,3.9],0.75,[3.9,4.1,3.9,3.9,3.8,3.6,3.5,3.5,3.5,3.8,3.7,3.9],[0.38,0.36,0.34,0.33,0.37,0.39,0.4,0.4,0.34,0.43,0.41,0.4],[2.1,1.9,1.7,1.6,2.0,2.2,2.3,2.3,1.7,2.5,2.4,2.3],[32,62,108,166,204,214,208,171,130,74,39,26]],
["Bristol","UK",51.38,-2.72,190,"Bristol",[4.5,4.6,6.1,8.7,11.5,14.4,16.5,15.4,13.7,11.0,7.5,6.0],[774,744,787,874,1070,1306,1456,1462,1333,1168,950,864],[4.7,4.9,6.4,7.6,7.7,7.7,7.9,6.8,6.8,5.5,4.5,4.4],[3.2,3.0,2.9,2.6,2.7,2.5,2.4,1.8,2.1,2.7,3.1,3.5],0.78,[5.2,5.3,5.2,4.8,4.7,4.6,4.3,4.3,4.4,4.8,4.8,5.3],[0.41,0.38,0.36,0.34,0.36,0.38,0.39,0.4,0.34,0.45,0.47,0.45],[2.4,2.1,1.9,1.7,1.9,2.1,2.2,2.3,1.7,2.7,2.9,2.7],[33,62,111,171,209,222,210,173,134,75,40,26]],
["Cardiff","UK",51.4,-3.34,67,"Cardiff",[5.5,5.5,6.8,9.3,12.0,14.9,16.9,16.2,14.6,12.0,8.5,6.9],[816,786,831,925,1116,1350,1505,1504,1383,1217,993,906],[4.7,5.0,6.1,7.3,7.3,6.9,7.4,6.7,6.5,5.5,4.9,4.8],[3.1,2.7,2.7,2.4,2.5,2.3,2.2,1.6,2.0,2.6,3.2,3.4],0.78,[5.1,5.1,5.0,4.6,4.6,4.6,4.3,4.5,4.5,4.8,4.9,5.1],[0.48,0.44,0.4,0.36,0.38,0.41,0.44,0.45,0.38,0.5,0.52,0.52],[3.0,2.6,2.3,1.9,2.1,2.4,2.6,2.7,2.1,3.2,3.4,3.4],[33,62,111,171,209,222,210,173,134,75,40,26]],
["Plymouth","UK",50.35,-4.12,27,"Plymouth/Mountbatte",[6.6,6.4,7.5,9.6,12.0,14.8,16.9,16.1,14.7,12.4,9.3,7.9],[862,830,864,939,1134,1363,1556,1548,1427,1262,1040,961],[5.1,5.4,6.4,7.4,7.5,7.4,7.7,7.1,7.0,5.9,5.2,4.8],[2.9,2.7,2.5,2.2,2.2,2.1,2.0,1.4,1.8,2.4,3.0,3.2],0.77,[5.7,5.8,5.2,4.6,4.6,4.7,4.3,4.6,4.7,5.3,5.6,6.3],[0.55,0.52,0.43,0.34,0.35,0.38,0.31,0.42,0.33,0.5,0.54,0.57],[4.0,3.4,2.8,2.3,2.3,2.6,2.9,3.1,2.3,4.0,4.3,4.2],[34,67,117,186,226,242,223,190,145,82,43,27]],
["Camborne, Cornwall","UK",50.22,-5.33,88,"Camborne",[7.2,6.8,7.5,9.3,11.4,14.0,16.0,15.7,14.5,12.5,9.7,8.5],[860,819,866,940,1128,1351,1539,1517,1414,1237,1021,947],[4.3,4.5,5.0,5.5,5.4,5.6,5.7,5.4,5.3,4.7,4.2,4.0],[2.6,2.5,2.4,2.0,1.9,1.9,1.6,1.2,1.6,2.0,2.6,2.6],0.78,[5.8,6.0,5.4,5.1,4.7,4.6,4.2,4.4,4.9,5.1,5.7,6.2],[0.57,0.51,0.41,0.31,0.32,0.34,0.29,0.44,0.37,0.42,0.59,0.61],[3.5,3.1,2.6,2.1,2.0,2.1,2.5,2.4,2.1,3.4,3.9,3.6],[34,67,117,186,226,242,223,190,145,82,43,27]],
["Norfolk coast","UK",52.68,1.28,20,"Weybourne",[4.7,5.0,6.5,8.8,11.5,14.5,16.9,16.8,14.6,12.1,8.2,6.1],[752,743,803,908,1076,1328,1504,1477,1351,1184,959,830],[4.8,5.1,6.4,7.2,7.1,7.1,7.7,8.1,7.6,6.0,5.2,4.9],[2.8,2.9,2.8,2.6,2.6,2.5,2.1,2.1,2.3,2.5,2.6,3.1],0.72,[7.0,7.0,6.4,5.9,5.7,5.4,5.1,5.6,5.9,6.6,6.6,7.5],[0.42,0.38,0.28,0.28,0.27,0.32,0.3,0.36,0.28,0.4,0.47,0.4],[1.9,1.9,1.6,1.3,1.8,2.3,2.3,2.3,1.7,2.3,2.2,2.1],[31,60,109,171,206,215,208,175,132,76,38,25]],
["Leeds","UK",53.87,-1.66,208,"Leeds Bradford",[3.4,3.8,5.2,7.5,10.4,13.3,15.5,14.6,12.5,9.7,6.0,4.7],[715,713,747,817,990,1220,1388,1354,1232,1078,864,788],[4.4,4.9,6.3,7.9,7.9,7.8,8.1,7.2,6.9,5.7,4.8,4.6],[3.0,2.9,2.9,2.9,3.0,2.5,2.4,2.1,2.3,2.7,3.0,3.4],0.75,[5.2,5.0,4.8,4.4,4.5,4.0,4.0,4.2,4.2,4.5,4.6,5.5],[0.46,0.43,0.39,0.37,0.39,0.49,0.49,0.52,0.44,0.49,0.49,0.48],[2.8,2.5,2.2,2.0,2.2,3.1,3.1,3.4,2.6,3.1,3.1,3.0],[28,57,103,160,199,202,199,163,122,69,35,23]],
["Newcastle","UK",55.04,-1.69,81,"Newcastle",[3.8,4.3,5.6,7.7,10.5,13.3,15.4,14.9,12.9,10.0,6.4,4.8],[703,701,739,827,980,1190,1388,1357,1234,1066,862,765],[4.9,5.9,7.5,8.4,8.4,8.5,8.7,8.4,8.0,6.6,5.8,5.4],[3.1,2.9,2.7,2.7,2.8,2.2,2.2,1.9,2.3,2.7,3.2,3.7],0.72,[4.4,4.2,4.3,3.9,3.8,3.3,3.2,3.4,3.6,3.5,3.8,4.5],[0.39,0.38,0.35,0.34,0.35,0.44,0.47,0.5,0.39,0.46,0.44,0.4],[2.2,2.1,1.8,1.7,1.8,2.6,2.9,3.2,2.2,2.8,2.6,2.3],[23,50,100,168,218,217,207,170,121,63,29,16]],
["Edinburgh","UK",55.95,-3.37,41,"Edinburgh",[3.8,4.2,5.6,7.8,10.4,13.2,15.0,14.4,12.6,9.8,6.0,4.5],[696,696,739,820,976,1198,1370,1336,1212,1036,831,755],[5.6,6.6,7.4,8.5,8.7,8.2,8.6,8.4,8.1,7.4,6.7,6.2],[3.3,3.0,2.8,2.5,2.5,2.0,1.9,1.7,2.2,2.8,3.3,4.2],0.7,[4.4,4.4,4.7,4.4,4.3,3.8,3.7,3.8,4.1,4.2,3.9,4.8],[0.41,0.38,0.36,0.35,0.36,0.45,0.48,0.5,0.38,0.48,0.44,0.4],[2.4,2.1,1.9,1.8,1.9,2.7,3.0,3.2,2.1,3.0,2.6,2.3],[23,50,94,153,196,190,183,152,110,61,30,17]],
["Glasgow","UK",55.87,-4.43,8,"Glasgow",[3.9,4.3,5.7,8.1,11.0,13.7,15.3,14.4,12.7,9.8,6.1,4.6],[715,716,752,824,986,1209,1380,1348,1232,1050,839,774],[5.4,6.4,7.4,8.8,9.1,8.7,8.4,8.2,7.7,7.1,6.6,5.9],[3.4,3.0,2.7,2.4,2.8,2.1,2.1,1.6,2.2,2.8,3.6,4.3],0.73,[4.3,4.3,4.6,4.4,4.3,3.8,3.7,3.8,4.0,4.2,3.8,4.7],[0.63,0.55,0.48,0.43,0.48,0.54,0.58,0.63,0.54,0.66,0.65,0.61],[4.4,3.6,3.0,2.5,3.0,3.5,3.9,4.4,3.5,4.6,4.5,4.2],[21,49,96,157,199,198,187,153,108,59,28,15]],
["Aberdeen","UK",57.2,-2.2,66,"Aberdeen Dyce",[3.5,4.0,5.5,7.3,9.8,12.4,14.5,14.0,12.3,9.4,6.1,4.3],[658,671,702,790,930,1141,1321,1292,1174,996,819,709],[6.0,6.5,7.5,8.0,8.4,7.5,7.8,7.8,7.5,7.0,6.2,6.5],[2.8,2.8,2.8,2.7,2.6,2.2,2.2,1.9,2.2,2.6,3.1,3.5],0.7,[4.6,4.6,4.4,4.2,4.2,3.9,3.7,3.8,4.3,4.3,4.3,4.6],[0.43,0.4,0.36,0.39,0.34,0.38,0.42,0.41,0.38,0.39,0.48,0.39],[2.5,2.2,2.1,1.9,2.0,2.9,3.1,3.2,2.1,3.5,3.1,2.4],[18,46,89,149,193,189,184,147,105,56,24,12]],
["Aviemore, Highlands","UK",57.21,-3.83,228,"Aviemore",[2.0,2.6,4.0,6.4,9.2,11.9,14.0,12.8,11.2,7.8,4.2,2.8],[609,612,650,721,861,1070,1215,1183,1078,898,727,662],[5.5,6.5,7.9,9.7,10.4,9.2,9.4,9.0,8.4,7.8,6.4,6.0],[3.3,3.4,3.2,3.2,3.5,2.7,2.7,2.1,2.6,3.2,3.5,4.3],0.73,[2.5,2.7,2.7,2.4,2.3,1.9,1.9,1.8,2.2,2.2,2.3,2.6],[0.55,0.48,0.44,0.4,0.46,0.42,0.48,0.51,0.48,0.49,0.52,0.55],[3.9,3.5,3.1,2.8,3.3,4.1,4.3,4.8,3.5,4.4,4.1,3.6],[18,46,89,149,193,189,184,147,105,56,24,12]],
["Stornoway","UK",58.21,-6.33,8,"Stornoway",[4.9,5.0,6.0,7.6,9.5,12.1,13.8,13.4,12.0,9.7,6.9,5.4],[736,737,769,839,950,1149,1306,1295,1206,1021,846,785],[5.5,6.0,6.8,7.5,7.4,6.6,6.9,6.6,6.4,6.5,6.3,5.9],[2.5,2.4,2.2,2.2,2.3,1.6,1.8,1.4,1.8,2.3,2.7,3.2],0.7,[6.6,6.4,6.2,5.5,5.4,5.1,4.7,5.0,5.6,5.8,6.0,6.7],[0.66,0.66,0.51,0.54,0.52,0.41,0.48,0.57,0.61,0.61,0.68,0.72],[4.6,3.9,3.4,2.5,2.9,3.0,3.3,3.8,4.0,4.6,4.5,4.7],[13,37,84,148,196,199,184,151,98,50,19,8]],
["Belfast","UK",54.66,-6.22,82,"Belfast Aldergrove",[4.4,4.7,5.8,8.1,10.8,13.6,15.2,14.5,12.8,10.1,6.7,5.2],[773,767,783,865,1029,1250,1407,1387,1269,1098,903,835],[5.5,6.2,7.7,8.6,9.1,8.6,8.3,7.5,7.4,6.9,6.2,5.8],[3.0,2.8,2.7,2.6,2.8,2.3,2.2,1.6,2.1,2.6,3.1,3.9],0.74,[4.7,4.6,4.6,4.4,4.3,3.9,3.8,4.0,4.3,4.3,4.3,4.7],[0.51,0.49,0.44,0.37,0.42,0.42,0.46,0.54,0.42,0.41,0.51,0.49],[3.0,2.6,2.4,2.1,2.5,3.0,3.2,3.4,2.7,3.5,3.5,3.1],[25,53,97,155,193,195,181,149,110,64,31,19]],
["Dublin","Ireland",53.42,-6.27,74,"Dublin",[5.1,5.3,6.1,8.1,10.9,13.6,15.5,14.7,13.1,10.6,7.3,6.0],[771,766,776,859,1015,1213,1380,1346,1240,1093,899,829],[6.0,6.6,8.0,9.0,8.9,9.2,8.9,8.4,8.2,7.2,6.3,6.1],[3.1,3.0,2.8,2.4,2.4,2.2,2.0,1.8,2.3,2.7,3.2,3.7],0.71,[6.3,6.0,5.7,5.2,5.2,4.7,4.6,4.9,5.1,5.3,5.6,6.2],[0.42,0.43,0.38,0.36,0.35,0.35,0.38,0.45,0.4,0.42,0.48,0.47],[2.8,2.5,2.2,2.0,2.2,2.5,2.6,2.9,2.5,3.3,3.5,3.1],[30,59,105,161,203,207,190,159,122,72,38,23]],
["Cork","Ireland",51.84,-8.49,153,"Cork",[5.7,5.7,6.4,8.3,10.8,13.5,15.2,14.4,13.1,10.8,7.6,6.6],[849,827,831,916,1073,1270,1448,1401,1331,1171,960,910],[5.3,5.7,6.5,6.9,7.1,7.3,7.2,7.1,6.6,5.9,5.4,5.3],[2.8,2.6,2.5,2.0,2.1,2.2,2.0,1.4,1.8,2.3,2.9,3.1],0.73,[5.6,5.9,5.4,5.3,5.1,4.8,4.5,4.8,4.9,5.1,5.4,5.8],[0.6,0.53,0.45,0.38,0.41,0.38,0.4,0.4,0.45,0.49,0.56,0.6],[3.8,3.1,2.8,2.6,2.7,3.0,3.1,3.3,3.0,3.9,4.1,4.0],[34,63,111,177,216,235,215,183,133,78,42,26]],
["Paris","France",48.73,2.36,77,"Paris-Montsouris",[5.2,5.4,9.0,12.4,15.2,19.0,21.3,20.5,17.1,13.3,8.8,6.4],[731,688,770,860,1103,1383,1464,1458,1312,1185,943,788],[4.7,6.0,7.8,9.6,9.6,10.0,10.4,10.3,9.1,7.1,5.1,4.9],[3.8,3.8,3.5,3.6,3.5,3.5,3.5,3.0,2.7,3.3,3.3,3.6],0.8,[3.2,3.4,3.3,3.0,2.9,2.9,2.8,2.5,2.5,2.7,2.9,3.2],[0.38,0.35,0.3,0.23,0.34,0.3,0.22,0.26,0.24,0.31,0.37,0.4],[1.7,1.7,1.7,1.4,2.1,2.0,1.8,1.9,1.4,1.9,2.0,2.1],[40,74,126,189,219,242,235,200,156,92,49,33]],
["Lyon","France",45.73,5.09,250,"Lyon Saint Exupery",[3.9,4.3,8.7,12.6,15.5,20.3,22.5,21.9,17.9,13.5,8.2,5.1],[678,642,758,885,1128,1446,1544,1548,1340,1188,909,741],[5.8,7.5,9.8,10.6,10.2,10.8,11.5,11.6,10.9,8.6,7.0,6.5],[4.2,4.4,3.6,3.6,3.9,3.7,3.6,3.6,3.4,4.0,4.1,4.3],0.8,[3.5,3.7,3.6,3.7,3.5,3.3,3.1,3.1,3.1,3.2,3.3,3.5],[0.34,0.34,0.31,0.26,0.37,0.3,0.26,0.23,0.17,0.28,0.34,0.34],[1.7,1.6,1.7,2.0,2.6,2.2,2.1,2.1,2.1,2.6,2.8,2.0],[55,91,146,197,227,267,267,229,173,108,63,46]],
["Marseille","France",43.44,5.21,23,"Marseille Provence",[7.4,7.5,11.2,14.7,17.9,22.8,25.5,24.8,21.1,17.1,12.1,8.7],[763,729,877,1034,1215,1536,1699,1695,1530,1363,1063,865],[8.8,9.7,10.4,10.7,10.9,11.2,11.6,11.8,11.2,10.1,8.8,9.1],[3.4,3.7,2.6,2.4,2.6,2.8,2.1,2.1,2.5,3.2,3.6,3.3],0.78,[4.8,4.8,4.8,4.9,5.2,4.7,5.0,4.4,4.4,4.5,4.5,4.1],[0.19,0.22,0.21,0.18,0.15,0.1,0.06,0.09,0.13,0.19,0.28,0.15],[1.4,1.2,1.2,1.6,1.4,0.9,0.5,0.7,1.8,2.4,2.9,1.5],[75,116,171,224,268,308,309,266,201,130,84,65]],
["Brussels","Belgium",50.9,4.48,56,"Brussels Natl",[3.6,3.7,6.8,10.2,13.3,16.7,18.8,18.1,15.0,11.6,7.3,5.2],[686,657,742,855,1080,1347,1488,1493,1311,1133,889,769],[4.9,5.9,8.2,10.4,10.1,10.3,10.5,10.0,9.3,7.5,5.7,4.9],[4.0,4.2,3.7,3.7,3.7,3.1,3.2,2.8,2.8,3.5,3.5,3.9],0.81,[4.3,4.3,3.9,3.4,3.3,3.2,3.1,3.2,3.1,3.5,3.7,4.7],[0.44,0.34,0.28,0.27,0.29,0.32,0.27,0.37,0.27,0.33,0.38,0.48],[2.2,2.1,1.8,1.3,1.9,2.1,2.4,2.6,1.8,2.0,2.3,2.5],[34,63,114,177,210,226,218,183,141,82,41,27]],
["Amsterdam","Netherlands",52.31,4.76,-3,"Schiphol",[3.7,3.6,6.4,10.0,13.3,16.3,18.6,17.9,15.2,11.8,7.4,5.5],[711,682,769,902,1117,1385,1570,1577,1401,1185,920,810],[5.4,6.3,8.2,9.3,9.3,9.0,9.2,8.9,8.4,7.2,6.0,5.3],[3.8,3.8,3.3,3.3,3.7,2.7,2.9,2.4,2.5,2.9,3.3,3.7],0.81,[5.6,5.5,5.1,4.7,4.6,4.5,4.3,4.3,4.3,4.7,4.8,5.9],[0.48,0.41,0.28,0.28,0.29,0.32,0.32,0.43,0.38,0.43,0.43,0.55],[2.4,2.3,1.7,1.3,1.9,2.1,2.6,2.9,2.3,2.5,2.5,2.6],[29,58,111,179,217,227,219,182,131,74,34,22]],
["Berlin","Germany",52.38,13.52,48,"Schonefeld / Brandenburg",[0.4,1.2,4.9,10.2,14.4,18.4,20.2,19.5,15.1,10.1,5.5,2.8],[570,549,648,806,1050,1311,1481,1484,1252,1033,815,671],[4.7,6.7,8.8,10.8,11.1,10.9,10.6,11.0,10.0,8.0,5.6,5.0],[4.7,4.5,4.2,4.1,4.1,3.5,3.4,3.3,3.1,3.5,3.7,4.4],0.81,[4.7,4.4,4.4,4.2,4.0,3.8,3.7,3.5,3.7,3.9,4.0,4.8],[0.34,0.3,0.29,0.26,0.34,0.36,0.44,0.36,0.33,0.32,0.33,0.32],[1.7,1.4,1.3,1.0,1.7,1.9,2.6,1.9,1.6,1.5,1.6,1.5],[27,56,102,168,203,220,206,177,129,71,33,20]],
["Munich","Germany",48.35,11.79,453,"Munchen",[0.1,0.3,5.0,9.7,13.3,17.5,19.3,18.6,13.9,9.3,4.6,1.6],[555,532,642,807,1102,1428,1523,1534,1260,1001,761,608],[5.9,7.6,10.4,11.8,10.6,11.2,11.8,12.1,11.0,9.5,6.8,6.6],[4.3,4.7,3.8,3.9,3.6,3.5,3.1,3.2,3.1,3.3,3.8,3.8],0.79,[3.9,3.4,3.8,3.3,3.1,2.7,2.8,2.5,2.5,2.7,3.2,3.7],[0.38,0.35,0.35,0.34,0.49,0.52,0.49,0.51,0.4,0.37,0.35,0.36],[2.1,1.8,1.8,1.7,3.1,3.4,3.1,3.3,2.3,2.0,1.8,1.9],[42,77,128,185,213,237,232,198,144,89,46,34]],
["Bavarian Alps foreland","Germany",47.8,11.01,760,"Altenstadt",[-0.7,-0.7,4.1,8.3,11.8,16.4,18.0,17.5,12.8,8.8,3.7,1.0],[508,477,589,756,1016,1319,1440,1460,1194,952,692,548],[5.7,7.3,9.4,10.6,9.7,10.1,10.4,10.6,9.4,8.7,6.9,7.2],[4.4,4.8,4.1,4.3,4.1,3.9,3.3,3.6,3.1,3.7,4.1,3.8],0.78,[4.2,3.7,4.1,3.3,3.5,3.1,3.2,2.8,2.9,3.0,3.3,3.9],[0.43,0.38,0.39,0.4,0.59,0.66,0.62,0.65,0.49,0.43,0.38,0.39],[2.5,2.1,2.2,2.3,4.0,4.6,4.3,4.5,3.1,2.5,2.1,2.2],[55,91,137,179,204,228,226,198,148,102,59,44]],
["Zurich","Switzerland",47.38,8.57,558,"Zuerich-Fluntern",[1.2,1.2,5.9,10.2,13.2,17.7,19.5,18.9,14.8,10.3,5.5,2.3],[566,533,633,792,1054,1390,1523,1558,1303,1057,777,617],[4.6,6.1,8.5,9.8,9.4,9.7,9.9,9.7,8.6,6.9,5.1,4.9],[3.8,4.5,4.1,4.3,4.0,3.8,3.5,3.4,3.0,3.5,3.7,3.6],0.81,[2.4,2.1,2.3,2.0,2.0,1.8,1.7,1.6,1.7,1.7,1.9,2.2],[0.44,0.32,0.31,0.31,0.47,0.37,0.41,0.37,0.3,0.34,0.29,0.36],[3.0,2.6,3.0,3.0,4.6,4.6,4.6,4.7,3.4,3.2,2.9,3.3],[49,83,134,186,214,242,239,205,154,97,54,39]],
["Vienna","Austria",48.11,16.57,183,"Wien Schwechat",[0.6,1.8,6.6,11.6,15.3,20.0,21.8,21.3,16.4,10.8,6.4,2.0],[529,543,644,875,1196,1514,1617,1622,1317,1037,813,583],[5.8,7.1,10.2,11.2,10.3,11.1,11.6,11.5,10.1,8.6,6.3,5.8],[4.3,4.8,4.4,4.0,3.5,3.5,3.2,3.5,3.2,3.5,4.0,3.9],0.81,[4.9,5.0,4.9,4.7,4.6,4.2,4.1,3.7,4.2,4.1,4.6,4.8],[0.28,0.24,0.21,0.25,0.39,0.28,0.36,0.28,0.24,0.27,0.23,0.26],[1.3,1.3,1.3,1.2,2.3,2.4,2.2,2.2,2.3,1.6,1.4,1.3],[40,74,124,190,221,240,235,206,148,89,45,32]],
["Innsbruck","Austria",47.26,11.34,581,"Innsbruck",[-0.9,0.7,6.0,10.7,13.8,18.2,19.4,18.9,14.5,10.1,4.9,0.3],[499,503,620,804,1062,1390,1565,1573,1269,970,703,533],[8.0,9.8,12.2,12.8,11.8,12.2,12.1,12.1,11.2,11.1,9.5,8.2],[3.5,4.3,3.6,4.0,3.9,3.8,3.1,3.2,3.1,3.6,4.1,3.2],0.79,[1.9,2.1,2.4,2.7,2.4,2.3,2.1,2.0,1.8,2.0,2.1,1.9],[0.37,0.28,0.25,0.33,0.49,0.44,0.5,0.49,0.34,0.33,0.25,0.31],[2.7,2.3,2.6,2.8,4.8,5.8,5.6,6.0,3.9,2.9,2.3,2.4],[55,91,137,179,204,228,226,198,148,102,59,44]],
["Prague","Czechia",50.1,14.26,380,"Ruzyne",[-0.7,-0.1,4.5,9.5,13.3,17.5,19.5,19.1,14.3,9.1,4.7,1.3],[516,500,599,782,1070,1353,1456,1466,1203,951,755,586],[5.5,7.0,9.4,11.1,11.2,11.7,12.0,11.7,10.1,8.5,5.8,5.6],[4.6,4.8,4.3,4.3,3.8,3.6,3.4,3.6,3.4,3.5,3.8,4.1],0.81,[4.5,4.0,4.3,3.8,3.7,3.5,3.6,3.3,3.5,3.6,3.7,4.6],[0.35,0.2,0.21,0.23,0.34,0.33,0.35,0.32,0.26,0.26,0.24,0.23],[1.4,1.1,1.2,1.2,2.2,2.6,2.6,2.6,1.7,1.5,1.4,1.3],[34,65,110,172,207,223,214,185,133,78,36,26]],
["Warsaw","Poland",52.17,20.97,110,"Okecie / Warsaw Chopin",[-2.2,-0.6,4.0,9.9,15.0,18.8,20.3,19.9,14.7,9.0,4.9,1.1],[484,509,591,785,1144,1397,1617,1561,1263,946,785,599],[5.7,6.7,9.3,11.4,11.2,11.5,11.1,11.7,10.3,9.1,5.9,5.8],[5.4,5.2,4.6,4.5,4.2,3.5,3.3,3.6,3.5,3.8,4.0,4.7],0.82,[4.1,3.8,4.0,3.9,3.5,3.5,3.2,3.0,3.3,3.5,3.6,3.8],[0.39,0.26,0.24,0.26,0.35,0.32,0.36,0.27,0.32,0.26,0.27,0.35],[1.5,1.4,1.2,1.4,2.4,2.2,2.4,2.0,1.7,1.6,1.4,1.4],[28,58,110,174,218,235,219,189,133,73,31,20]],
["Copenhagen","Denmark",55.62,12.66,5,"Kastrup",[1.3,1.3,3.7,7.8,12.4,16.0,18.4,17.8,14.6,10.5,6.5,3.6],[592,582,651,771,1049,1323,1549,1560,1336,1076,867,712],[4.5,4.9,6.8,8.6,9.0,8.7,8.6,8.3,7.1,5.4,4.5,4.7],[3.2,3.2,3.1,2.8,3.3,2.3,2.6,2.1,2.1,2.5,3.0,3.4],0.81,[5.9,5.7,5.2,4.9,4.6,4.6,4.4,4.6,5.0,5.5,5.5,6.1],[0.38,0.27,0.26,0.23,0.25,0.28,0.29,0.37,0.31,0.38,0.38,0.5],[2.0,1.7,1.4,1.1,1.5,2.1,2.2,2.7,1.8,2.3,2.1,2.0],[20,46,104,176,226,244,226,182,126,64,25,13]],
["Stockholm","Sweden",59.65,17.92,42,"Arlanda",[-3.1,-2.1,0.9,5.7,11.5,15.1,18.2,16.5,12.3,6.8,3.0,-0.3],[462,477,502,609,876,1150,1414,1414,1173,859,705,561],[5.9,6.8,8.9,11.2,12.3,11.4,11.7,10.8,9.7,7.8,5.5,5.8],[4.9,4.7,4.1,3.5,4.2,3.1,3.1,2.6,2.9,3.5,4.0,4.8],0.8,[4.2,4.3,4.5,4.4,4.4,4.3,4.1,3.9,4.1,4.3,4.3,4.7],[0.32,0.3,0.29,0.28,0.33,0.44,0.39,0.4,0.35,0.37,0.37,0.34],[1.5,1.4,1.3,1.2,1.6,2.6,2.2,2.3,1.8,2.0,2.0,1.7],[13,38,97,164,214,241,221,173,112,51,17,8]],
["Gothenburg","Sweden",57.66,12.28,154,"Landvetter",[-1.8,-1.4,1.6,6.2,11.2,14.2,16.7,15.3,12.2,7.6,3.6,0.8],[495,501,551,650,926,1168,1398,1395,1178,908,737,607],[5.2,5.3,7.4,9.6,10.0,9.0,9.1,8.0,7.5,6.2,4.7,5.2],[4.2,4.0,3.4,3.5,4.3,2.8,3.0,2.2,2.5,3.0,3.8,4.8],0.82,[4.6,4.6,4.5,4.4,4.2,4.2,3.9,4.0,4.4,4.7,4.7,5.1],[0.48,0.43,0.37,0.35,0.39,0.49,0.51,0.55,0.46,0.54,0.5,0.51],[3.0,2.5,2.0,1.8,2.2,3.1,3.3,3.6,2.8,3.5,3.2,3.3],[16,41,99,164,212,231,212,168,115,56,21,11]],
["Oslo","Norway",60.19,11.1,208,"Gardermoen / Oslo",[-5.8,-4.2,-0.1,4.9,10.6,14.3,17.0,14.7,11.1,5.3,0.5,-3.4],[372,404,441,537,807,1022,1275,1255,1017,740,582,442],[5.9,6.7,9.0,10.5,10.4,9.6,9.9,9.1,8.6,7.0,5.1,6.1],[5.4,5.1,4.3,3.5,4.4,2.7,3.0,2.1,2.7,3.5,4.4,5.6],0.79,[2.2,2.6,2.8,2.9,3.3,3.2,3.0,2.8,2.9,2.8,2.7,2.5],[0.35,0.33,0.23,0.21,0.38,0.35,0.32,0.45,0.33,0.36,0.34,0.32],[2.6,2.2,1.8,2.1,3.0,3.1,3.6,4.0,3.2,3.4,3.3,2.6],[11,38,96,154,198,229,207,161,105,48,16,7]],
["Bergen","Norway",60.29,5.22,52,"Flesland / Bergen",[1.4,1.7,3.3,6.2,9.9,12.3,14.7,14.5,12.2,8.5,4.8,3.0],[554,566,618,705,893,1108,1336,1324,1156,902,718,653],[4.9,5.2,5.8,7.2,7.5,6.7,6.5,6.3,6.2,6.0,5.1,5.2],[3.6,3.2,2.7,2.9,3.7,2.2,2.8,2.1,2.5,2.9,3.7,4.0],0.81,[4.3,4.4,4.1,3.9,4.2,3.9,3.7,3.7,3.8,4.2,3.9,5.0],[0.7,0.7,0.7,0.63,0.56,0.6,0.66,0.7,0.7,0.7,0.7,0.7],[8.3,6.7,5.9,4.4,3.7,4.1,4.6,5.8,7.8,8.0,8.6,8.8],[10,33,78,145,202,216,193,149,90,45,15,6]],
["Helsinki","Finland",60.32,24.96,55,"Helsinki Vantaa",[-6.0,-4.5,-1.2,4.6,11.6,15.3,18.6,16.7,12.0,5.7,2.3,-1.1],[382,425,449,575,855,1138,1480,1430,1183,800,666,531],[6.7,6.7,8.7,9.9,11.7,10.8,10.8,10.4,8.8,6.9,5.1,5.5],[6.6,6.5,4.3,3.3,4.4,3.4,3.4,2.9,3.0,3.7,4.3,5.1],0.82,[4.2,4.1,4.3,3.9,3.9,4.2,3.7,3.6,3.8,4.1,4.4,4.8],[0.39,0.41,0.27,0.31,0.25,0.3,0.29,0.34,0.39,0.33,0.42,0.51],[1.8,1.6,1.4,1.5,1.7,2.5,2.3,2.3,2.1,2.5,2.3,2.2],[11,34,92,157,215,224,216,167,100,45,14,6]],
["Tallinn","Estonia",59.41,24.83,40,"Lennart Meri Tallinn",[-4.8,-3.7,-0.5,5.0,11.3,15.0,18.4,16.8,12.6,6.4,2.9,-0.4],[419,449,484,611,907,1206,1558,1491,1219,841,693,557],[6.4,6.5,8.3,10.3,12.4,11.1,10.5,10.5,9.0,7.4,5.2,5.2],[5.8,6.0,3.9,3.2,4.2,3.2,3.2,2.7,2.6,3.6,3.8,4.6],0.83,[3.9,3.9,4.3,4.0,3.8,4.2,3.8,3.5,3.7,4.0,4.3,4.7],[0.5,0.48,0.35,0.3,0.25,0.36,0.3,0.39,0.41,0.43,0.49,0.52],[1.7,1.5,1.3,1.3,1.6,2.4,2.1,2.3,1.9,2.3,2.3,1.9],[12,35,96,164,228,237,226,176,106,47,15,7]],
["Reykjavik","Iceland",64.13,-21.94,15,"Reykjavik",[1.1,1.5,1.9,4.0,6.9,10.2,12.0,11.3,8.9,5.4,2.7,0.5],[523,524,526,586,698,911,1054,999,877,686,572,498],[5.6,5.6,6.0,6.3,6.4,6.2,6.2,6.1,5.7,5.5,5.3,5.7],[3.4,3.2,3.0,2.8,2.4,1.7,1.6,1.7,2.3,2.9,3.5,3.6],0.75,[5.5,5.8,5.4,5.4,4.7,3.9,3.6,3.8,4.7,4.7,5.1,5.3],[0.7,0.7,0.7,0.59,0.48,0.46,0.5,0.58,0.7,0.68,0.7,0.7],[5.5,5.4,5.0,4.0,3.0,2.8,3.2,3.9,6.0,4.8,5.0,5.5],[5,22,74,146,198,213,189,147,84,37,9,2]],
["Madrid","Spain",40.47,-3.56,610,"Adolfo Suarez Madrid Barajas",[5.7,6.7,10.0,13.5,17.7,23.4,27.1,26.6,21.8,15.9,9.8,6.2],[701,652,729,897,974,1067,1088,1118,1117,1096,911,751],[10.6,11.5,12.5,12.7,14.5,15.4,16.4,16.1,14.8,13.2,10.1,11.0],[2.9,2.8,2.7,3.3,3.8,4.2,2.7,2.5,3.0,3.2,3.1,2.9],0.79,[2.7,3.4,3.3,3.1,2.9,3.0,2.9,2.8,2.4,2.2,2.7,2.2],[0.19,0.2,0.24,0.25,0.17,0.11,0.05,0.04,0.09,0.21,0.24,0.14],[1.2,1.4,1.5,1.7,1.4,0.7,0.3,0.4,0.8,2.1,1.8,1.3],[88,127,177,227,273,311,324,282,216,145,97,80]],
["Barcelona","Spain",41.3,2.08,4,"Barcelona",[9.7,10.0,12.4,14.9,17.7,22.1,25.1,25.3,22.5,18.8,13.6,10.5],[842,832,998,1211,1450,1841,2220,2248,1945,1635,1140,916],[8.5,8.6,8.3,7.6,7.6,7.4,7.1,7.4,7.7,7.8,8.4,8.7],[2.5,2.6,2.1,1.8,2.1,2.2,1.5,1.5,1.9,2.5,3.1,2.3],0.79,[4.4,4.3,4.3,4.1,3.9,3.7,3.8,3.6,3.7,3.7,4.1,4.4],[0.13,0.16,0.17,0.2,0.15,0.1,0.07,0.12,0.21,0.24,0.18,0.1],[1.1,1.1,1.4,1.7,1.6,0.9,0.9,1.3,2.0,2.3,1.8,1.0],[85,122,175,218,261,294,289,251,189,134,92,74]],
["Lisbon","Portugal",38.78,-9.14,114,"Lisboa",[11.3,11.4,13.2,15.4,18.1,20.3,21.9,22.8,21.5,18.8,14.0,11.8],[1101,1028,1105,1254,1349,1515,1669,1660,1615,1534,1293,1161],[6.2,7.0,7.6,8.0,9.1,9.5,9.9,10.8,9.9,8.2,6.3,6.5],[2.2,2.1,2.1,2.8,3.2,3.2,2.7,2.7,2.5,2.7,2.3,2.4],0.77,[3.7,4.3,4.2,4.1,4.5,4.6,5.1,4.7,4.2,3.7,3.7,3.5],[0.4,0.36,0.37,0.36,0.27,0.19,0.16,0.17,0.25,0.45,0.49,0.38],[2.3,1.9,2.0,1.9,1.1,0.4,0.1,0.2,0.9,2.7,3.1,2.1],[94,136,186,242,288,303,304,277,220,153,105,86]],
["Rome","Italy",41.8,12.24,5,"Fiumicino",[8.6,9.1,11.5,14.6,17.6,22.4,25.0,25.0,21.5,17.7,13.7,9.5],[854,871,1001,1227,1470,1878,2175,2162,1856,1548,1266,925],[9.4,9.6,10.2,10.9,10.6,11.2,10.9,11.4,10.4,10.5,9.0,9.9],[2.9,3.2,2.2,2.1,2.2,2.2,1.6,1.6,2.1,2.4,3.1,3.2],0.76,[3.7,4.0,3.9,3.5,3.6,3.5,3.5,3.3,3.4,3.4,3.7,3.6],[0.25,0.32,0.25,0.18,0.19,0.07,0.07,0.06,0.15,0.21,0.37,0.24],[2.4,2.7,2.2,1.9,1.8,1.1,0.8,0.9,2.3,2.6,3.8,3.0],[76,115,169,227,277,312,316,275,202,139,86,68]],
["Milan","Italy",45.63,8.72,234,"Malpensa",[2.4,3.9,8.7,13.3,16.6,21.7,24.0,23.3,18.9,13.3,7.9,3.0],[560,611,736,971,1233,1672,1835,1800,1504,1215,914,619],[10.8,11.1,12.6,12.3,12.1,11.8,12.5,12.3,11.8,10.5,9.4,11.0],[2.8,3.3,3.2,3.0,3.1,2.9,2.5,2.8,2.7,3.2,3.3,3.0],0.8,[1.7,1.7,2.2,2.4,2.4,2.2,2.2,2.2,1.9,1.7,1.8,1.6],[0.16,0.26,0.2,0.26,0.27,0.2,0.15,0.14,0.14,0.21,0.35,0.17],[1.4,2.1,2.0,2.9,3.5,2.7,2.2,2.8,2.6,3.0,4.7,2.2],[62,95,148,190,232,268,274,231,173,104,61,50]],
["Athens","Greece",37.94,23.94,94,"Eleftherios Venizelos Intl",[9.2,10.4,12.2,15.4,20.0,24.6,27.4,27.6,23.5,18.2,14.8,10.5],[818,888,914,1010,1244,1497,1556,1583,1520,1348,1191,887],[8.1,8.3,9.2,11.1,11.5,11.2,10.8,9.5,10.4,9.1,8.5,8.7],[3.4,3.0,2.6,2.5,2.5,2.8,1.9,1.8,2.4,2.6,2.9,3.1],0.77,[3.7,4.0,3.9,3.6,3.4,3.8,4.5,5.3,4.0,3.9,3.7,3.5],[0.38,0.38,0.34,0.26,0.23,0.22,0.19,0.18,0.26,0.33,0.4,0.46],[2.1,2.1,1.7,1.0,0.7,0.6,0.4,0.3,1.0,1.6,2.3,2.8],[92,125,182,238,282,319,323,290,224,155,104,79]],
["New York","USA",40.64,-73.76,3,"John F Kennedy International Airport",[0.7,1.7,5.3,10.9,16.4,21.6,25.4,24.3,21.0,15.1,8.4,4.5],[426,458,538,794,1317,1752,2200,2106,1786,1215,724,592],[9.6,10.2,10.6,11.2,10.8,10.7,9.9,9.2,9.9,9.9,10.1,8.6],[5.1,4.6,4.3,3.5,3.5,3.1,2.3,2.0,3.0,3.7,4.2,4.6],0.67,[5.8,5.7,5.9,5.6,4.5,4.5,4.4,4.2,4.4,5.1,5.3,5.3],[0.33,0.37,0.29,0.34,0.37,0.33,0.29,0.26,0.25,0.28,0.25,0.36],[3.2,3.4,3.6,3.5,3.3,3.8,3.7,3.7,3.2,4.0,3.4,4.3],[78,115,160,209,233,256,258,227,185,127,89,66]],
["Boston","USA",42.36,-71.01,3,"Gen E L Logan International Airport",[-0.8,0.1,3.5,9.5,15.0,19.8,24.1,23.1,19.4,13.6,7.0,2.7],[395,407,492,719,1155,1519,1949,1875,1594,1101,663,523],[10.0,10.8,10.5,11.5,11.3,10.9,10.9,10.3,10.4,9.9,10.3,9.2],[5.3,5.2,4.9,4.3,4.3,3.9,3.1,2.6,3.5,3.8,4.5,4.9],0.65,[5.4,5.3,5.5,5.3,4.5,4.5,4.3,4.2,4.3,4.9,4.9,5.0],[0.31,0.35,0.3,0.39,0.32,0.36,0.26,0.23,0.28,0.37,0.32,0.36],[2.6,3.0,3.5,3.6,3.1,3.8,3.0,3.0,3.0,4.0,3.2,3.8],[76,111,154,197,221,238,248,221,178,116,82,62]],
["Chicago","USA",41.99,-87.93,205,"Chicago O'Hare International Airport",[-4.4,-2.7,3.5,9.4,16.1,21.4,24.4,23.2,19.5,12.4,4.5,-0.4],[368,396,549,720,1181,1632,1942,1883,1551,1014,616,485],[9.8,10.4,11.2,13.5,13.6,13.2,12.2,11.8,12.1,11.9,10.7,9.1],[6.7,6.4,6.2,4.9,5.4,3.8,3.2,2.5,4.3,4.9,5.5,5.9],0.73,[4.8,4.7,4.7,5.0,4.4,4.0,3.6,3.3,3.8,4.3,4.6,4.5],[0.28,0.32,0.31,0.37,0.4,0.4,0.3,0.3,0.26,0.32,0.26,0.28],[1.4,1.8,2.0,3.1,3.9,3.7,3.2,3.4,2.9,2.9,1.9,1.9],[68,104,149,196,224,254,257,223,183,122,81,59]],
["Minneapolis","USA",44.88,-93.23,254,"Minneapolis-St Paul International Ap",[-8.7,-7.1,1.3,8.2,15.7,21.4,24.3,22.6,18.3,10.2,1.7,-5.1],[280,288,472,621,1059,1595,1917,1812,1426,827,506,361],[10.2,11.2,11.7,13.0,13.3,12.3,11.9,11.8,12.6,11.8,10.5,8.9],[7.4,6.6,6.9,5.7,5.2,3.2,2.9,2.9,4.4,4.9,6.0,6.4],0.76,[4.0,4.0,4.2,4.7,4.2,4.0,3.6,3.4,3.9,4.1,4.2,3.9],[0.19,0.23,0.24,0.37,0.37,0.37,0.31,0.28,0.29,0.27,0.22,0.25],[0.6,0.9,1.4,2.7,3.5,4.3,3.0,3.4,3.0,2.3,1.1,1.2],[76,124,153,194,226,252,267,223,173,113,74,54]],
["Denver","USA",39.83,-104.66,1680,"Front Range Airport",[0.6,0.9,6.3,9.9,13.9,22.0,24.6,23.3,19.6,11.5,4.9,-0.1],[358,349,430,553,810,1014,1227,1112,864,601,421,333],[11.9,12.1,14.2,14.1,12.9,14.8,14.2,14.5,15.5,14.0,13.7,12.5],[5.8,7.1,5.8,5.4,5.2,4.2,3.4,3.3,4.4,6.0,6.1,6.2],0.66,[3.7,4.2,4.6,4.9,4.3,4.2,4.0,3.9,3.8,4.0,3.9,3.8],[0.19,0.22,0.26,0.33,0.38,0.33,0.34,0.32,0.27,0.25,0.22,0.2],[0.4,0.6,1.0,1.6,2.1,1.6,1.7,1.5,1.1,0.9,0.6,0.5],[108,148,197,240,269,301,292,263,224,166,120,95]],
["Atlanta","USA",33.63,-84.44,308,"Hartsfield-Jackson Atlanta Intl Ap",[6.4,9.2,13.0,18.0,22.3,25.7,26.8,26.4,24.3,18.5,11.9,9.3],[660,788,915,1236,1708,2189,2407,2335,1965,1381,923,864],[12.8,13.0,13.4,13.9,12.4,11.3,11.0,10.9,11.6,13.0,13.5,11.6],[5.8,5.5,5.1,3.7,3.5,2.2,1.8,2.0,3.0,4.1,4.5,5.1],0.75,[4.0,4.1,4.1,3.8,3.2,3.0,2.9,2.9,3.0,3.4,3.6,3.8],[0.31,0.37,0.34,0.29,0.24,0.35,0.34,0.3,0.21,0.18,0.26,0.35],[3.3,4.2,3.9,3.4,3.0,3.6,3.8,3.3,3.1,2.7,3.1,4.2],[115,137,182,233,257,258,251,229,201,166,129,99]],
["Miami","USA",25.79,-80.32,1,"Miami International Airport",[20.3,21.8,22.5,25.1,26.7,28.2,28.8,28.8,28.2,26.7,23.8,22.3],[1729,1893,1811,2154,2405,2770,2848,2934,2888,2515,2110,2001],[10.4,9.9,10.1,8.7,8.1,8.1,8.2,8.1,7.7,7.6,8.6,9.1],[3.9,3.2,2.8,1.6,1.4,1.2,1.1,1.1,1.1,1.8,2.6,3.5],0.75,[3.4,3.6,3.9,4.1,4.0,3.2,2.9,2.8,2.9,3.5,3.3,3.4],[0.21,0.19,0.17,0.23,0.34,0.53,0.52,0.61,0.53,0.38,0.28,0.25],[1.2,1.6,1.5,2.1,3.8,6.6,5.8,6.1,6.2,3.2,1.7,1.4],[154,186,230,259,260,237,245,235,207,187,162,144]],
["Houston","USA",29.98,-95.36,28,"G Bush Intercontinental Ap/Houston Ap",[11.5,14.1,17.7,21.2,24.8,28.2,29.0,29.3,26.8,22.1,16.5,13.4],[1006,1243,1460,1790,2236,2710,2811,2801,2578,1910,1443,1218],[13.5,13.1,13.2,13.0,12.0,11.3,11.1,11.7,11.6,14.1,13.7,12.7],[5.5,5.8,4.6,3.4,2.8,1.9,1.6,2.0,2.0,3.7,5.3,5.3],0.7,[3.4,3.8,3.8,4.1,4.0,3.1,2.6,2.7,2.7,3.0,3.3,3.4],[0.29,0.26,0.21,0.2,0.25,0.26,0.24,0.19,0.27,0.18,0.24,0.25],[2.9,2.5,2.7,2.9,3.8,4.2,3.6,4.0,4.0,4.0,3.3,3.1],[122,139,186,221,250,262,255,244,209,184,139,110]],
["Phoenix","USA",33.43,-112.0,339,"Phoenix Sky Harbor Intl Airport",[13.7,15.6,20.0,24.0,27.5,34.4,35.4,34.9,31.9,25.4,18.6,13.4],[617,634,607,538,599,741,1557,1654,1381,954,708,685],[14.2,14.4,15.5,15.9,15.6,15.8,13.4,13.4,13.8,14.7,14.4,13.4],[3.0,3.8,3.6,3.5,3.7,2.6,2.5,2.6,3.1,3.1,3.6,3.0],0.79,[2.1,2.5,2.8,3.3,3.4,3.2,3.6,3.1,2.9,2.5,2.3,2.1],[0.1,0.1,0.06,0.04,0.02,0.01,0.11,0.15,0.07,0.07,0.08,0.13],[1.1,1.1,0.7,0.3,0.2,0.1,1.0,1.1,0.7,0.5,0.6,1.0],[143,185,245,303,340,354,312,288,257,209,158,128]],
["Seattle","USA",47.44,-122.31,112,"Seattle-Tacoma International Airport",[5.9,6.1,8.2,10.3,13.9,16.3,19.2,19.7,16.6,11.9,7.9,5.5],[749,726,784,859,1037,1189,1341,1399,1294,1072,846,720],[7.2,7.4,9.3,9.9,11.5,11.6,13.3,13.1,10.8,8.7,7.6,6.4],[3.1,3.2,2.8,2.8,3.1,3.0,2.8,2.7,2.6,2.2,3.4,3.0],0.77,[3.4,3.8,3.9,3.7,3.2,3.3,3.1,2.9,3.0,3.1,3.6,3.6],[0.54,0.57,0.53,0.47,0.26,0.25,0.09,0.1,0.28,0.43,0.55,0.55],[5.6,3.8,4.5,3.2,2.3,1.7,0.6,1.0,1.9,4.0,6.2,5.7],[43,80,118,173,219,238,264,226,163,95,51,36]],
["San Francisco","USA",37.62,-122.36,3,"San Francisco International Airport",[11.0,11.8,12.8,13.8,14.5,16.3,16.9,17.2,17.8,16.9,13.6,11.2],[998,1010,1077,1068,1115,1251,1362,1425,1390,1249,1110,979],[8.0,9.0,9.5,10.0,9.4,10.6,9.9,9.4,11.1,11.2,9.2,8.1],[2.0,2.4,2.1,2.0,2.0,2.0,1.7,1.8,2.6,2.5,2.3,2.3],0.75,[2.7,3.9,4.3,5.4,6.1,5.9,5.6,5.3,5.0,3.9,3.0,3.0],[0.26,0.28,0.3,0.21,0.05,0.03,0.0,0.0,0.01,0.09,0.21,0.3],[2.9,3.1,2.4,1.3,0.5,0.2,0.0,0.1,0.1,0.8,1.8,3.7],[102,140,192,249,279,303,273,243,214,165,117,89]],
["Anchorage","USA",61.17,-150.03,38,"Ted Stevens Anchorage Intl",[-6.7,-5.0,-2.8,3.6,9.4,13.7,15.7,14.5,10.2,4.0,-3.6,-6.0],[320,332,346,494,702,1020,1255,1224,953,611,386,333],[8.1,8.5,9.5,9.9,10.3,9.6,8.7,8.3,8.3,8.0,7.6,8.1],[6.4,4.4,4.6,3.3,3.0,2.6,2.4,2.0,2.8,3.8,5.5,5.5],0.83,[2.4,2.3,2.6,2.9,3.4,3.3,2.7,2.7,2.7,2.6,2.7,2.6],[0.22,0.27,0.15,0.12,0.15,0.23,0.33,0.43,0.41,0.29,0.26,0.29],[1.7,1.8,1.3,1.3,1.5,2.0,2.7,3.5,3.9,2.9,2.4,2.1],[12,38,106,172,200,225,198,155,99,47,17,6]],
["Toronto","Canada",43.68,-79.63,173,"Lester B Pearson Intl",[-4.7,-4.0,0.6,6.8,14.9,19.4,23.0,21.7,18.0,11.0,4.1,-0.7],[359,358,450,612,1095,1453,1774,1768,1494,1000,613,471],[8.5,8.6,9.9,11.7,12.0,11.4,11.7,10.8,11.0,9.8,8.8,7.3],[6.1,5.9,5.8,4.4,4.8,3.4,2.9,2.6,4.1,4.3,4.7,5.0],0.71,[5.1,5.1,5.0,5.0,4.2,4.2,4.0,3.9,3.8,4.4,4.7,4.8],[0.31,0.34,0.25,0.34,0.34,0.36,0.24,0.28,0.28,0.37,0.29,0.3],[1.8,1.7,1.7,2.4,2.4,2.4,2.4,1.9,2.2,2.4,2.2,2.0],[60,89,140,188,229,253,250,220,174,104,67,49]],
["Montreal","Canada",45.47,-73.74,30,"Montreal/Trudeau Int",[-8.2,-6.8,-1.3,6.3,14.9,19.0,22.6,21.4,17.2,10.0,2.3,-4.2],[282,291,390,579,1041,1428,1804,1756,1434,911,540,385],[9.0,9.3,9.3,10.9,12.4,11.1,10.9,10.6,10.9,9.6,8.8,7.7],[6.8,6.0,5.8,4.5,4.5,3.4,2.8,2.4,4.1,4.3,5.0,6.3],0.7,[5.0,5.0,4.8,5.0,4.4,4.1,4.0,4.0,3.8,4.5,4.6,4.6],[0.39,0.43,0.35,0.37,0.36,0.4,0.34,0.34,0.31,0.38,0.37,0.46],[2.3,2.4,2.4,3.1,3.0,3.6,3.1,3.1,2.9,3.7,2.7,3.2],[60,99,148,185,219,240,240,211,165,98,60,43]],
["Vancouver","Canada",49.2,-123.18,4,"Vancouver Intl",[4.5,4.5,7.0,9.5,13.3,15.8,18.4,18.6,15.3,10.6,6.6,4.1],[753,703,797,904,1134,1290,1489,1575,1393,1102,853,721],[6.0,6.7,7.6,7.9,8.6,8.5,9.2,9.2,8.3,7.2,6.7,5.8],[3.2,3.3,2.3,1.9,2.2,2.0,1.6,1.6,2.1,2.2,3.5,3.2],0.8,[3.4,3.6,4.1,4.2,3.7,3.8,3.8,3.5,3.5,3.3,3.7,3.7],[0.52,0.54,0.55,0.44,0.26,0.24,0.12,0.14,0.33,0.46,0.55,0.6],[6.2,3.7,4.6,2.9,1.9,1.6,0.8,1.1,2.4,4.5,6.8,5.7],[36,72,107,162,216,230,258,219,151,84,42,28]],
["Calgary","Canada",51.11,-114.02,1081,"Calgary Intl Cs",[-5.7,-7.4,-2.0,4.1,10.2,14.1,17.1,16.3,11.5,5.1,-2.5,-6.6],[287,266,353,449,638,918,1135,1085,785,519,364,269],[11.4,11.6,11.8,13.5,14.1,13.2,14.1,14.7,13.6,13.0,11.2,11.1],[8.2,8.5,7.8,5.1,4.7,3.3,3.1,3.3,5.0,5.2,7.2,7.5],0.76,[2.1,2.4,2.2,2.5,2.2,2.4,2.2,2.0,1.9,2.2,1.9,2.1],[0.14,0.13,0.15,0.17,0.25,0.38,0.32,0.32,0.26,0.15,0.13,0.15],[0.6,0.7,0.8,1.4,2.2,3.6,1.9,1.9,1.6,0.9,0.8,0.6],[48,91,145,187,222,242,263,217,152,95,51,37]],
["Winnipeg","Canada",49.9,-97.24,239,"Winnipeg Intl / James Armstrong Richardson Intl",[-15.0,-14.4,-5.1,3.7,12.2,17.8,20.5,19.3,13.8,6.0,-4.0,-12.2],[187,188,372,503,847,1376,1695,1539,1127,702,409,235],[9.3,9.8,10.3,12.7,13.7,12.4,12.6,14.0,12.1,9.8,7.9,8.1],[8.4,7.0,8.1,6.2,5.2,3.3,2.9,3.4,4.6,5.2,6.7,7.7],0.75,[5.2,5.0,5.2,5.3,5.2,4.6,4.2,4.2,5.0,5.4,5.3,5.1],[0.1,0.05,0.09,0.09,0.15,0.14,0.08,0.09,0.08,0.06,0.06,0.04],[0.7,0.6,1.1,1.2,2.5,2.9,2.2,2.0,1.9,1.3,0.8,0.8],[63,117,166,204,231,248,261,214,155,92,54,42]],
["Auckland","New Zealand",-37.01,174.79,7,"Auckland Intl",[20.0,20.4,19.0,16.8,14.3,12.3,11.2,11.9,13.1,14.5,16.2,18.7],[1770,1839,1716,1554,1392,1233,1139,1176,1220,1299,1422,1651],[6.9,7.2,7.3,6.9,6.6,6.0,6.3,6.2,6.1,6.1,6.5,6.5],[1.7,1.4,1.5,1.9,2.4,2.2,2.1,1.7,1.6,1.3,1.8,1.6],0.65,[5.1,4.2,4.1,4.0,4.0,4.1,4.2,4.3,5.3,5.6,5.2,5.1],[0.36,0.4,0.4,0.46,0.57,0.54,0.56,0.51,0.46,0.43,0.34,0.44],[1.9,2.3,2.3,2.8,3.8,3.5,3.7,3.3,2.8,2.5,1.7,2.6],[286,248,203,144,97,78,88,122,169,218,259,277]],
["Wellington","New Zealand",-41.33,174.81,12,"Wellington Aero Aws",[17.6,17.7,16.5,14.7,13.2,10.9,10.2,10.5,11.5,12.9,14.4,16.6],[1508,1522,1451,1307,1191,1043,963,1001,1027,1114,1218,1419],[7.1,7.2,6.9,6.1,5.9,6.1,6.0,6.0,6.0,6.7,6.6,6.9],[2.3,2.2,2.2,2.1,2.3,2.0,1.9,1.9,1.8,1.8,1.9,2.1],0.57,[7.5,6.8,6.7,6.9,6.7,6.4,6.8,6.3,7.2,7.4,7.5,7.1],[0.21,0.19,0.24,0.26,0.36,0.41,0.37,0.39,0.35,0.31,0.24,0.27],[1.7,2.0,1.9,2.4,2.5,3.1,2.8,2.6,2.3,2.5,2.1,2.2],[280,248,191,129,86,65,74,110,161,216,266,279]],
["Christchurch","New Zealand",-43.49,172.53,37,"Christchurch Intl",[17.0,16.6,15.0,12.0,9.7,6.8,6.5,7.5,9.4,11.4,13.6,16.0],[1338,1359,1297,1102,962,841,781,848,886,973,1088,1264],[10.8,10.9,10.4,10.6,10.3,9.2,10.0,9.5,10.3,11.3,11.3,10.5],[3.1,2.9,2.8,2.8,3.2,2.9,2.8,2.6,2.8,2.9,3.2,3.0],0.47,[4.9,4.5,4.1,3.6,3.3,3.1,3.1,3.5,4.0,4.3,4.5,4.7],[0.39,0.38,0.36,0.43,0.44,0.44,0.41,0.39,0.36,0.43,0.4,0.43],[2.2,2.1,1.9,2.5,2.6,2.6,2.4,2.2,1.9,2.5,2.3,2.5],[261,232,177,118,77,59,69,103,154,211,253,264]],
["Sydney","Australia",-33.95,151.18,6,"Sydney Intl",[23.8,23.5,22.4,19.6,16.4,14.0,13.5,14.3,16.9,19.1,20.8,22.4],[2053,2008,1883,1582,1188,1102,932,926,1089,1344,1590,1791],[9.0,8.3,8.3,8.9,10.1,8.8,10.5,10.6,11.0,10.6,9.7,9.5],[2.4,2.4,2.1,2.4,2.3,1.8,2.1,2.1,2.7,2.9,2.7,2.5],0.54,[6.2,5.9,5.7,5.0,5.0,5.3,5.1,5.6,5.7,5.8,6.0,6.0],[0.26,0.3,0.35,0.31,0.17,0.33,0.21,0.18,0.21,0.24,0.27,0.23],[2.7,4.8,3.3,2.4,1.7,2.9,1.4,1.5,1.5,2.1,2.8,2.3],[270,236,201,159,124,98,116,154,202,237,259,273]],
["Melbourne","Australia",-37.67,144.84,132,"Melbourne Intl",[20.5,20.2,18.6,15.4,12.4,9.9,9.6,10.0,11.9,14.5,16.5,18.6],[1362,1390,1290,1148,1026,950,896,868,922,1003,1146,1247],[13.6,13.2,12.3,11.0,9.0,8.1,8.0,8.7,10.6,12.7,12.6,13.4],[4.5,4.0,3.9,3.2,2.6,1.9,1.9,2.2,2.9,4.0,4.4,4.3],0.47,[5.4,5.2,5.1,4.9,5.5,5.1,6.1,5.9,5.8,5.6,5.2,5.2],[0.1,0.11,0.11,0.12,0.15,0.14,0.14,0.15,0.17,0.16,0.12,0.1],[1.4,1.7,1.4,1.8,1.7,2.0,1.9,2.0,1.9,1.8,2.3,1.9],[301,261,210,145,99,77,85,120,171,226,265,297]],
["Brisbane","Australia",-27.38,153.12,6,"Brisbane Airport",[25.3,24.9,24.0,21.2,18.1,16.0,15.3,16.2,18.8,20.6,23.0,24.1],[2311,2284,2256,1858,1481,1299,1195,1177,1442,1701,1945,2128],[8.2,8.4,8.4,9.7,11.3,10.9,12.1,13.1,12.0,10.2,9.2,8.7],[1.4,1.5,1.5,1.6,1.9,1.8,1.9,1.8,1.9,1.9,1.7,1.6],0.64,[4.5,4.5,3.9,3.7,3.5,3.8,3.6,3.9,4.3,4.5,5.0,4.6],[0.25,0.34,0.41,0.27,0.21,0.22,0.15,0.13,0.18,0.25,0.21,0.31],[4.6,5.5,4.4,2.7,2.3,2.9,1.2,1.5,1.3,2.6,3.1,4.2],[276,253,217,184,150,124,145,182,225,256,284,279]],
["Hobart","Australia",-42.84,147.51,4,"Hobart",[17.8,17.2,16.3,13.8,11.1,9.2,8.8,9.2,11.1,12.9,14.4,16.2],[1166,1213,1169,1011,898,834,786,786,817,884,1007,1096],[12.0,11.4,11.2,10.8,9.6,9.4,9.6,9.9,10.5,11.4,11.1,11.2],[3.1,3.0,3.0,2.6,2.6,2.4,2.2,2.3,2.7,3.0,3.1,2.8],0.45,[5.2,4.7,4.5,4.4,4.4,4.2,4.5,4.6,4.9,5.1,5.0,5.2],[0.17,0.18,0.2,0.19,0.28,0.21,0.25,0.31,0.24,0.25,0.28,0.23],[1.8,1.5,1.8,1.8,1.8,2.2,1.9,2.4,2.3,2.0,2.1,2.0],[279,236,179,121,77,61,70,104,157,212,250,278]],
["Tokyo","Japan",35.55,139.78,11,"Tokyo Intl",[6.4,6.8,10.1,14.7,19.6,22.3,26.4,27.9,24.3,19.2,14.0,9.0],[482,569,763,1125,1584,2095,2730,2886,2371,1633,1055,648],[6.6,6.1,6.5,6.6,6.4,5.2,5.4,5.8,5.3,5.1,5.7,6.3],[2.1,2.8,3.3,3.3,2.4,2.2,2.5,2.3,2.9,2.9,2.7,2.6],0.66,[5.0,5.3,5.6,5.8,5.5,4.9,5.3,5.5,5.1,5.2,4.5,4.8],[0.44,0.46,0.58,0.65,0.68,0.7,0.69,0.63,0.7,0.7,0.58,0.44],[2.6,2.8,3.9,4.5,4.8,6.2,4.9,4.4,7.1,7.9,3.9,2.6],[117,140,172,202,214,190,199,208,161,128,109,103]],
["Sapporo","Japan",42.77,141.69,25,"New Chitose",[-6.3,-5.2,-0.3,5.8,11.4,15.2,19.7,21.2,17.7,10.3,3.7,-2.9],[295,320,444,632,993,1444,1981,2138,1671,988,619,399],[11.0,10.5,8.4,9.4,9.5,7.5,6.6,6.9,9.0,10.5,9.4,9.4],[3.8,4.1,3.4,3.1,2.8,2.5,2.4,2.2,3.4,3.7,4.3,4.2],0.61,[3.2,3.6,4.2,5.0,5.0,4.5,4.3,3.8,3.6,3.7,3.6,3.4],[0.45,0.43,0.38,0.38,0.43,0.47,0.6,0.7,0.66,0.55,0.56,0.54],[2.7,2.5,2.1,2.1,2.5,2.9,4.1,5.3,4.6,3.6,3.7,3.5],[68,102,152,193,213,205,185,176,157,116,72,55]],
["Beijing","China",40.08,116.58,35,"Beijing - Capital International Airport",[-3.6,-0.5,7.4,15.0,21.7,25.2,27.3,26.1,20.7,12.9,4.6,-1.8],[195,242,379,670,1100,1797,2504,2314,1576,928,459,246],[12.1,12.6,13.8,14.1,14.6,12.1,9.7,10.6,11.9,12.5,12.0,11.8],[3.3,3.3,4.7,4.2,3.5,2.9,2.4,2.3,3.1,3.5,4.0,3.2],0.68,[3.3,3.1,3.3,3.6,3.5,2.6,2.4,2.4,2.4,2.4,2.9,3.3],[0.02,0.09,0.07,0.13,0.17,0.28,0.34,0.32,0.24,0.16,0.07,0.03],[0.1,0.2,0.3,0.8,1.3,2.9,5.0,3.9,2.1,0.9,0.5,0.1],[109,143,197,233,256,231,209,208,183,147,110,96]],
["Shanghai","China",31.14,121.81,4,"Pudong",[5.3,6.3,10.2,15.4,20.4,23.5,28.5,28.5,24.6,19.7,14.4,7.7],[652,723,918,1294,1790,2416,3077,3079,2407,1673,1236,754],[6.4,6.1,7.0,7.6,7.0,5.3,6.5,5.9,5.4,6.1,6.6,7.1],[3.4,3.3,3.5,3.4,2.6,2.3,2.5,2.0,2.2,2.5,3.5,3.6],0.68,[4.8,4.9,4.9,4.8,4.7,4.2,4.7,5.0,4.9,5.0,4.5,4.7],[0.39,0.46,0.47,0.5,0.54,0.7,0.66,0.7,0.65,0.43,0.43,0.35],[2.2,2.8,2.9,3.2,3.5,6.8,4.6,5.7,4.5,2.5,2.5,1.8],[94,113,160,189,201,177,214,208,170,144,106,93]],
["Singapore","Singapore",1.35,103.99,7,"Singapore Changi Intl",[27.1,27.5,28.1,28.4,28.8,28.7,28.4,28.3,28.2,28.1,27.5,27.1],[2929,2912,3000,3123,3204,3115,3070,3026,3002,3015,3040,2979],[6.4,7.0,7.4,7.4,6.8,6.3,6.1,6.0,6.5,7.0,6.9,6.4],[1.1,1.0,1.1,1.0,1.0,1.1,1.1,1.0,1.0,1.1,0.9,1.0],0.45,[2.8,3.2,2.7,2.1,2.0,2.3,2.7,2.9,2.5,2.0,1.8,2.2],[0.36,0.22,0.26,0.41,0.42,0.39,0.33,0.36,0.35,0.42,0.58,0.5],[7.5,3.6,5.4,6.5,6.4,5.4,5.6,5.6,5.6,6.8,9.4,9.7],[188,215,214,207,192,184,184,188,186,188,179,173]],
["Dubai","UAE",25.25,55.36,10,"Dubai Intl",[20.9,21.8,24.5,28.8,32.8,35.0,37.1,36.9,34.6,31.4,26.6,22.7],[1454,1429,1569,1646,1906,2469,2655,2619,2660,2440,1795,1566],[8.2,8.6,9.2,9.9,10.6,10.3,9.5,9.6,9.5,9.0,8.3,8.4],[1.6,2.5,2.7,2.8,2.1,2.0,1.7,1.5,1.5,1.3,2.0,1.6],0.75,[3.3,3.8,3.8,3.6,3.8,3.8,3.9,3.8,3.6,3.4,3.4,3.3],[0.07,0.06,0.08,0.06,0.03,0.02,0.02,0.02,0.02,0.02,0.03,0.05],[0.5,0.4,0.6,0.4,0.2,0.1,0.1,0.1,0.1,0.1,0.2,0.3],[163,197,234,268,302,306,285,272,254,220,179,155]],
["Santiago","Chile",-33.39,-70.79,474,"Arturo Merino Benitez Intl",[22.1,21.5,19.6,15.4,12.1,8.7,8.3,10.1,12.8,15.1,18.6,20.5],[1219,1191,1078,983,913,800,791,838,902,935,980,1089],[17.2,17.5,18.4,17.1,15.1,14.4,14.2,15.0,15.4,15.8,17.6,17.6],[2.0,2.0,2.0,2.3,2.2,2.1,2.1,2.4,2.4,2.6,2.8,2.5],0.67,[4.1,3.8,3.3,2.5,2.0,1.8,1.8,2.2,2.7,3.3,3.8,4.2],[0.01,0.0,0.01,0.02,0.1,0.13,0.1,0.09,0.06,0.04,0.01,0.01],[0.2,0.3,0.3,0.4,1.4,2.1,1.5,1.3,0.5,0.4,0.3,0.2],[366,330,269,186,120,89,98,131,187,249,322,367]]
].map(([name, country, latitude, longitude, altitude, station, temperature, vapourPressure, dailyRange, spread, persistence, wind, wetShare, rain, sun]) =>
  ({ name, country, latitude, longitude, altitude, station, temperature, vapourPressure, dailyRange, spread, persistence, wind, wetShare, rain, sun }));
