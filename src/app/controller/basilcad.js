// ---------- to and from an open basilcad ----------
// basilcad is another site, so a junction travels in the address of the tab that opens (after #, which no server sees):
// the drawing as JSON, deflated, in base64 for addresses. It comes back as a message from that tab, as a link of the same
// kind, or through the clipboard, which is the one way between two apps on an iPhone's home screen.
const BASILCAD = 'https://basilcad.com/',
  BASILCAD_TAB = 'basilcad',
  LINK_START = '#drawing=', // a drawing for this page
  LONGEST_LINK = 60000, // characters. Safari takes about 80 000
  MOST_LINK_BYTES = 3e6;

const throughStream = (bytes, stream) => new Blob([bytes]).stream().pipeThrough(stream);
async function packForLink(data) {
  const packed = await new Response(
    throughStream(JSON.stringify(data), new CompressionStream('deflate-raw')),
  ).arrayBuffer();
  return btoa(Array.from(new Uint8Array(packed), byte => String.fromCharCode(byte)).join(''))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}
async function unpackFromLink(text) {
  try {
    const packed = Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0)),
      reader = throughStream(packed, new DecompressionStream('deflate-raw')).getReader(),
      parts = [];
    let size = 0;
    for (let step = await reader.read(); !step.done; step = await reader.read()) {
      parts.push(step.value);
      size += step.value.length;
      if (size > MOST_LINK_BYTES) throw new Error('too large');
    }
    return JSON.parse(await new Blob(parts).text());
  } catch {
    throw new Error('The drawing in this link is damaged. In basilcad, choose Send to BasilTEM again.');
  }
}

// ---------- there ----------
function drawingColour(m) {
  const [shade] = partShades(m);
  return shade.length === 7 ? shade : '#ffffff';
}
function currentDrawing() {
  const context = junctionContext(currentJunction());
  return drawingOf(context, {
    title: `${junctionName(context.junction)}, ${fullTitle(context.wallDesign)}`,
    colourOf: drawingColour,
    app: APP_NAME,
    address: location.origin + location.pathname,
  });
}
// The link is made before it is asked for, because Safari opens a tab only at the very moment of a tap
let basilcadLink = null; // { json, url }, without url until it is made
async function prepareLink() {
  if (!fitsDrawing(junctionContext(currentJunction()))) return void (basilcadLink = null);
  const drawing = currentDrawing(),
    json = JSON.stringify(drawing);
  if (basilcadLink?.json === json) return;
  const link = (basilcadLink = { json }); // a newer one takes its place if the junction changes meanwhile
  link.url = `${BASILCAD}#junction=${await packForLink(drawing)}`;
}
async function editDrawing() {
  const url = basilcadLink?.url ?? `${BASILCAD}#junction=${await packForLink(currentDrawing())}`;
  if (url.length > LONGEST_LINK)
    return notify('This drawing is too large for a link. Copy it for basilcad instead', 6000);
  window.open(url, BASILCAD_TAB);
  notify('If basilcad did not open, choose Copy for basilcad', 6000);
}
async function copyDrawing() {
  const text = JSON.stringify(currentDrawing());
  try {
    await navigator.clipboard.writeText(text);
    notify('Copied. In basilcad choose File ▸ BasilTEM ▸ Paste junction', 7000);
  } catch {
    notify('Copying is not allowed here. Save it as a file instead', 5000);
  }
}

// ---------- and back ----------
// Reads the clipboard, or shows a box to paste into where that is not allowed
async function pasteDrawing() {
  let text = '';
  try {
    text = await navigator.clipboard.readText();
  } catch {
    // no permission: the box below
  }
  if (text.trim().startsWith('{')) return takeDrawing(Promise.resolve(text).then(parseDrawing));
  state.drawingImport = { junction: currentJunction().id, pasted: '' };
  showDrawingPart();
  $('pasted-drawing').focus();
}
// Takes the drawing out of the address of this page. The page name takes its place there
function takeLinkedDrawing() {
  const { hash } = location;
  if (!hash.startsWith(LINK_START)) return false;
  showPage('junctions');
  takeDrawing(unpackFromLink(hash.slice(LINK_START.length)), { sent: true });
  return true;
}
addEventListener('message', async ({ origin, source, data }) => {
  const former = data?.kind === 'basilwet-drawing'; // from basilcad before its build 578
  if (origin !== new URL(BASILCAD).origin || !(former || data?.kind === 'basiltem-drawing')) return;
  const answer = await takeDrawing(data.drawing, { sent: true });
  source.postMessage({ kind: former ? 'basilwet-answer' : 'basiltem-answer', id: data.id, ...answer }, origin);
});
