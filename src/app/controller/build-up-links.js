// ---------- a plain part from the live panel, opened in the whole app ----------
// The design travels in the address of the tab that opens, after #, like the drawings in basilcad.js.
const BUILD_UP_START = '#build-up=';
const BUILD_UP_NAMES = { wall: 'Wall', roof: 'Roof', floor: 'Floor' };

// Links are made before they are tapped, because Safari opens a tab only at the very moment of a tap
async function linkBuildUps() {
  const parts = plainParts();
  await Promise.all(
    [...document.querySelectorAll('#panel a.open')].map(async link => {
      const { design, kind } = parts[link.dataset.part],
        packed = await packForLink({ ...design, name: `${BUILD_UP_NAMES[kind]} from basilcad` });
      link.href = location.href.split('#')[0] + BUILD_UP_START + packed;
      link.hidden = false;
    }),
  );
}
// Takes the build-up out of the address of this page and adds it to the open set, where Undo takes it back
function takeLinkedBuildUp() {
  const { hash } = location;
  if (!hash.startsWith(BUILD_UP_START)) return false;
  showPage('build');
  unpackFromLink(hash.slice(BUILD_UP_START.length))
    .then(data => {
      const design = { ...cleanDesign(data), id: newId() };
      if (isUntouched()) openSet(newSet(design));
      else addBuildUp(design);
      notify('The build-up from basilcad is open. Its layers follow your drawing', 5000);
    })
    .catch(() => notify('The build-up in this link is damaged. Open it from basilcad again', 6000));
  return true;
}
