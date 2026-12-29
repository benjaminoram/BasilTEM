// ---------- the picture and the tables of a detail, for a sheet in basilcad ----------
// basilcad asks with wants: { key, moisture } beside a drawing, usually in a frame that is not shown. The answer is one message, or two if the
// moisture check is wanted, which takes longer:
//   { kind: 'basiltem-panel', id, report: { key, version, problem, picture, tables, graphs, busy } }
//   key       as asked, so that basilcad knows which drawing it belongs to
//   problem   { title, text } if there is no result, else null
//   tables    see heatTables() and moistureTables()
//   graphs    see moistureGraphs(), once the moisture check is done
//   busy      true while the moisture check still runs
let wanted = null; // of the latest drawing
function wantReport(wants) {
  return (wanted = wants && typeof wants === 'object' ? { key: String(wants.key).slice(0, 200), moisture: !!wants.moisture } : null); // prettier-ignore
}
async function tellReport(asked) {
  if (!asked || asked !== wanted) return;
  wanted = null;
  const { id, message, result, junction } = panel,
    tell = report => tellBasilcad({ report: { key: asked.key, version: +$('version-number').textContent, problem: null, busy: false, ...report } }); // prettier-ignore
  if (junction) return tell({ problem: { title: 'This is a junction from BasilTEM', text: 'Its results are in BasilTEM.' } }); // prettier-ignore
  if (message || !result) return tell({ problem: { title: message?.title ?? 'No result', text: withoutTags(message?.text) } }); // prettier-ignore
  const heat = { picture: reportPicture(result), tables: heatTables(result) },
    withMoisture = asked.moisture && plainParts().length > 0;
  tell({ ...heat, busy: withMoisture });
  if (!withMoisture) return;
  const done = panel.moisture; // kept from before when this detail comes back
  if (!done || done.running || done.error || done.key !== moistureKey(plainParts())) await checkMoisture();
  if (panel.id !== id || panel.result !== result || panel.moisture?.running) return; // another drawing came
  const { checked } = moistureOf(plainParts()),
    problem = panel.moisture?.error;
  if (problem) return tell(heat);
  tell({ ...heat, tables: { ...heat.tables, ...moistureTables(checked) }, graphs: moistureGraphs(checked) });
}
