// ---------- files for the user ----------
const APP_VERSION = $('version-number').textContent;
const fileName = (design, ending) => {
  const name = [design.shortName, design.name]
    .join(' ')
    .replace(/[^\w]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase()
    .slice(0, 60);
  return (name || 'analysis') + ending;
};
const asJson = data => JSON.stringify(data, null, 1);
const APP_NAME = 'BasilTEM v' + APP_VERSION;
const currentRecord = () => recordOf(currentBuildUp(), APP_NAME);

function linkDownload(name, blob) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
}
// Inside a Claude preview, downloads go through the host, or to the clipboard if the host has none.
async function hostDownload(host, name, text, blob) {
  const downloads = await host.use('downloads');
  if (downloads) return downloads.save({ filename: name, data: blob }).catch(() => {}); // the user may decline
  try {
    await navigator.clipboard.writeText(text);
    notify('Copied to the clipboard instead', 3000);
  } catch {
    notify('This view cannot save files', 3000);
  }
}
function download(name, text, type) {
  const blob = new Blob([text], { type });
  if (window.claude?.use) return hostDownload(window.claude, name, text, blob);
  linkDownload(name, blob);
}
const downloadJson = (name, data) => download(name, asJson(data), 'application/json');

// Daily results of the whole simulation
function dailyCsv({ design, result }) {
  const { room, outdoor, totalWater, positions, timber, startMonth } = result,
    placeColumns = positions.flatMap(p => {
      const name = placeName(p, design).replace(/,/g, '');
      return [`${name} T`, `${name} RH`, `${name} mould index`];
    }),
    timberColumns = timber.map(t => `${timberName(t, design)} moisture %`),
    head = ['day', 'date', 'outdoor_T', 'outdoor_RH', 'room_T', 'room_RH', 'water_kg_m2'];
  const rows = totalWater.map((water, day) => [
    day + 1,
    dateOfDay(startMonth, day),
    outdoor.T[day].toFixed(2),
    outdoor.RH[day].toFixed(1),
    room.T[day].toFixed(2),
    room.RH[day].toFixed(1),
    water.toFixed(3),
    ...positions.flatMap(p => [p.T[day].toFixed(2), p.RH[day].toFixed(1), p.M[day].toFixed(3)]),
    ...timber.map(t => t.moisture[day].toFixed(1)),
  ]);
  return [[...head, ...placeColumns, ...timberColumns], ...rows].map(cells => cells.join(',')).join('\n');
}
const REPORT_STYLE =
  'body{font:15px/1.5 Arial,sans-serif;max-width:900px;margin:24px auto;padding:0 16px;color:#12262b}table{border-collapse:collapse;width:100%;font-size:13px}td,th{border-bottom:1px solid #ccc;padding:6px 8px 6px 0;text-align:left;vertical-align:top}.n{text-align:right}h3{margin:24px 0 8px}.note{color:#56686c}';
const reportFile = analysis => `<!DOCTYPE html>
<html lang="en">
<meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${escapeHtml(fullTitle(analysis.design))}</title>
<style>${REPORT_STYLE}</style>
<h1>Hygrothermal calculation report</h1>
${reportBody(analysis, state.cases)}
<p class="note">Produced with BasilTEM version ${APP_VERSION}. Simulation following BS EN 15026:2023.</p>
</html>`;
