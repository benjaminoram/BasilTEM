// ---------- caution notice ----------
// Opens by itself until it is accepted. From then on the warning icon in the header opens it.
const cautionAccepted = () => !$('show-caution').hidden;
function openCaution() {
  $('accept-caution').textContent = cautionAccepted() ? 'Close' : 'I understand';
  $('caution').showModal();
  $('caution').querySelector('.mid').scrollTop = 0;
}
// Shrinks the notice into its icon, to show where it went
function flyToIcon(from) {
  const icon = $('show-caution'),
    to = icon.getBoundingClientRect(),
    notice = document.createElement('div');
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  notice.className = 'flying-notice';
  for (const side of ['left', 'top', 'width', 'height']) notice.style[side] = from[side] + 'px';
  document.body.append(notice);
  const move = `translate(${to.left - from.left}px,${to.top - from.top}px)`,
    shrink = `scale(${to.width / from.width},${to.height / from.height})`,
    flight = [
      { transform: 'none', opacity: 1 },
      { transform: `${move} ${shrink}`, opacity: 0.2 },
    ];
  notice.animate(flight, { duration: 450, easing: 'cubic-bezier(.5,0,.2,1)' }).onfinish = () => {
    notice.remove();
    icon.animate([{ transform: 'none' }, { transform: 'scale(1.35)' }, { transform: 'none' }], 350);
  };
}
