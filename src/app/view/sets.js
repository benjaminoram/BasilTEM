// ---------- the open set, in the menu at the top and on its own page, and the saved sets ----------
const statusIcon = result =>
  STATUSES.includes(result?.over) ? icon(result.over) : '<span class="ic none" role="img" aria-label="No result yet">–</span>'; // prettier-ignore
const countText = count => (count === 1 ? '1 build-up' : `${count} build-ups`);
const dateText = date => escapeHtml(new Date(date).toLocaleDateString('en-GB'));
// Short name and location in the first line, what it is made of below
function titleLines(design) {
  const place = placeLabel(design);
  return place
    ? `<b>${escapeHtml(place)}</b><small>${escapeHtml(design.name)}</small>`
    : `<b>${escapeHtml(design.name)}</b>`;
}

// ---------- menu at the top ----------
function switcherEntry({ design, result }, index) {
  const isCurrentOne = index === state.set.current;
  return `<button class="entry" data-action="showBuildUp" data-value="${index}"${isCurrentOne ? ' aria-current="true"' : ''}>${statusIcon(result)}<span>${titleLines(design)}</span></button>`;
}
function drawSwitcher() {
  const { set } = state,
    others = savedSets()
      .filter(saved => saved.id !== set.id)
      .map(
        ({ id, name, buildUps }) =>
          `<button class="entry" data-action="openSet" data-value="${escapeHtml(id)}"><span><b>${escapeHtml(name)}</b><small>${countText(buildUps.length)}</small></span></button>`,
      );
  $('switcher').innerHTML = `${dialogTop(escapeHtml(set.name), button('Close', 'closeSwitcher'))}
  <div class="mid">
    ${set.buildUps.map(switcherEntry).join('')}
    <div class="row" style="margin-top:14px">${button('Add a build-up', 'addBuildUp', { primary: true })}${button('Duplicate this one', 'duplicateBuildUp', { value: set.current })}</div>
    ${others.length ? `<h3 class="grp">Open another set</h3>${others.join('')}` : ''}
    <p style="margin-top:14px">${button('Manage sets', 'showSets', { link: true })}</p>
  </div>`;
}

// ---------- question before a set with unsaved changes is left ----------
function drawLeaving() {
  $('leaving').innerHTML = `<div class="mid">
    <h2>Save the changes first?</h2>
    <p>“${escapeHtml(state.set.name)}” has changes that are not saved.</p>
  </div>
  <div class="bot">${button('Save and go on', 'leaveSaved', { primary: true })}${button('Go on without saving', 'leaveUnsaved')}${button('Cancel', 'cancelLeaving')}</div>`;
}

// ---------- page ----------
const BUILD_UP_COLUMNS = ['Build-up', 'Result', '#Mould index', '#U-value', '#Timber', ''];
function buildUpRow({ design, result: r }, title, buttons) {
  const number = (value, digits, unit = '') =>
    `<td class="n">${value == null ? '' : formatNumber(+value, digits) + unit}</td>`;
  return `<tr>
    <td>${title}</td>
    <td><span class="row" style="flex-wrap:nowrap">${statusIcon(r)}<span>${escapeHtml(r?.head ?? 'Open it to calculate')}</span></span></td>
    ${number(r?.mould, 1)}${number(r?.U, 2)}${number(r?.wood, 0, '%')}
    <td><div class="row" style="flex-wrap:nowrap;justify-content:flex-end" aria-label="${escapeHtml(fullTitle(design))}">${buttons}</div></td>
  </tr>`;
}
const buildUpTable = rows =>
  `<div class="scroll"><table class="set">${tableHead(BUILD_UP_COLUMNS)}<tbody>${rows.join('')}</tbody></table></div>`;
function openSetTable({ buildUps, current }) {
  const rows = buildUps.map((buildUp, index) => {
    const title = fullTitle(buildUp.design),
      open = `<button class="lnk entry-name" data-action="openBuildUp" data-value="${index}"${index === current ? ' aria-current="true"' : ''}>${titleLines(buildUp.design)}</button>`,
      buttons =
        button('Duplicate', 'duplicateBuildUp', { value: index, label: 'Duplicate ' + title }) +
        button('Remove', 'removeBuildUp', {
          value: index,
          label: 'Remove ' + title,
          disabled: buildUps.length === 1,
        });
    return buildUpRow(buildUp, open, buttons);
  });
  return buildUpTable(rows);
}
function savedSetEntry({ id, name, saved, buildUps }) {
  const isAsked = state.askedToDelete === id,
    rows = buildUps.map(({ id: buildUpId, input, result }) =>
      buildUpRow(
        { design: input, result },
        titleLines(input),
        button('Add to the open set', 'copyFromSaved', { value: `${id} ${buildUpId}` }),
      ),
    );
  return `<div class="saved-set">
    <div class="row">
      <p><b>${escapeHtml(name)}</b><small>${countText(buildUps.length)}, saved ${dateText(saved)}</small></p>
      ${button('Open', 'openSet', { value: id, label: 'Open ' + name })}
      ${isAsked ? button('Delete for good', 'confirmDelete', { value: id }) : button('Delete', 'askDelete', { value: id, label: 'Delete ' + name })}
    </div>
    <details><summary>Show the build-ups</summary>${buildUpTable(rows)}</details>
  </div>`;
}
function setsPage() {
  const { set } = state,
    saved = savedSets();
  let status = 'All changes are saved.';
  if (set.unsaved) status = 'It has changes that are not saved.';
  else if (!savedSet(set.id)) status = 'It is not saved yet.';
  return `<div class="wrap">
    <section>
      ${heading('Open set', `Keep the walls, roofs and floors of one building together. ${status}`)}
      <div class="form" style="margin-bottom:14px">${field('set-name', 'Name of the set', `<input id="set-name" maxlength="${MAX_SET_NAME}" value="${escapeHtml(set.name)}">`)}</div>
      ${openSetTable(set)}
      <div class="row" style="margin-top:16px">
        ${button('Save set', 'save', { primary: true })}${button('Add a build-up', 'addBuildUp')}${button('Save as a new copy', 'saveCopy')}${button('Export set', 'exportSet')}${button('Start a new set', 'newSet')}
      </div>
    </section>
    <section>
      ${heading('Saved sets', 'Kept in this browser on this device. Export them to move them elsewhere.')}
      ${saved.map(savedSetEntry).join('') || '<p>Nothing saved yet.</p>'}
      <div class="row" style="margin-top:16px">${button('Export all sets', 'exportAll', { disabled: !saved.length })}</div>
    </section>
    <section>
      ${heading('Import', 'Paste an exported set or analysis, or choose a file. It is saved here and opened.')}
      <textarea id="import-text" rows="4" aria-label="Exported text"></textarea>
      <div class="row" style="margin-top:10px">${button('Import text', 'importText')}<input type="file" id="import-file" accept=".json" style="width:auto" aria-label="Import a file"></div>
      <p id="import-message" class="note" role="status"></p>
    </section>
  </div>`;
}
