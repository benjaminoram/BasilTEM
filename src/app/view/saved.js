// ---------- saved analyses page ----------
function savedRow({ id, name, saved, result: r }) {
  const status = STATUSES.includes(r?.over) ? r.over : 'info',
    number = (value, digits) => `<td class="n">${value == null ? '' : formatNumber(+value, digits)}</td>`,
    remove =
      state.askedToDelete === id
        ? button('Delete for good', 'confirmDelete', { value: id })
        : button('Delete', 'askDelete', { value: id });
  return `<tr>
    <td><button class="lnk" style="text-align:left" data-action="openSaved" data-value="${escapeHtml(id)}">${escapeHtml(name)}</button></td>
    <td><span class="row" style="flex-wrap:nowrap">${icon(status)}<span>${escapeHtml(r?.head)}</span></span></td>
    ${number(r?.mould, 1)}${number(r?.U, 2)}<td class="n">${r?.wood == null ? '' : formatNumber(+r.wood) + '%'}</td>
    <td>${escapeHtml(new Date(saved).toLocaleDateString('en-GB'))}</td>
    <td>${remove}</td>
  </tr>`;
}
function savedPage() {
  const list = savedAnalyses(),
    table = `<div class="scroll" style="margin-top:16px"><table>${tableHead(['Name', 'Result', '#Mould index', '#U-value', '#Timber', 'Saved', ''])}<tbody>${list.map(savedRow).join('')}</tbody></table></div>`,
    empty =
      '<p style="margin-top:16px">Nothing saved yet. Save two or three versions to compare them side by side here.</p>';
  return `<div class="wrap">
    <section>
      ${heading('Saved analyses', 'Kept in this browser on this device. Export them to move them elsewhere or to link them to a drawing.')}
      ${row(
        button('Save the current analysis', 'save', { primary: true }),
        button('Save as a new copy', 'saveCopy'),
        button('Export all', 'exportAll', { disabled: !list.length }),
      )}
      ${list.length ? table : empty}
    </section>
    <section>
      ${heading('Import', 'Paste an exported analysis, or choose a file.')}
      <textarea id="import-text" rows="4" aria-label="Exported analysis text"></textarea>
      <div class="row" style="margin-top:10px">${button('Import text', 'importText')}<input type="file" id="import-file" accept=".json" style="width:auto" aria-label="Import a file"></div>
      <p id="import-message" class="note"></p>
    </section>
  </div>`;
}
