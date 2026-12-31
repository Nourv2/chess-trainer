// Every dialog behaves the same: focus moves in and stays in, Escape and the Back button close it.

// Dialogs: the one that is open, closing it the way its own button does, and what happens when one opens.
export const openDialog = () => [...document.querySelectorAll('.modal')].find((d) => !d.hidden) || null;
export function closeDialog(d) { const b = d.querySelector('#pick-cancel, #import-cancel, #rival-cancel'); if (b) b.click(); else d.hidden = true; }
export function watchDialogs() {
  for (const d of document.querySelectorAll('.modal')) {
    const sheet = d.querySelector('.sheet'); if (sheet) sheet.tabIndex = -1;
    let from = null;
    new MutationObserver(() => {
      if (d.hidden) { if (from && from.isConnected && !document.activeElement.closest('.modal') && document.activeElement === document.body) from.focus({ preventScroll: true }); from = null; return; }
      d.dataset.at = location.hash; from = from || document.activeElement;
      if (sheet && !d.contains(document.activeElement)) sheet.focus({ preventScroll: true });
    }).observe(d, { attributes: true, attributeFilter: ['hidden'] });
  }
}
export function keepTab(e, d) {
  const all = [...d.querySelectorAll('button, input, select, textarea, a[href]')].filter((x) => !x.disabled && x.offsetParent); if (!all.length) return;
  const i = all.indexOf(document.activeElement); const to = e.shiftKey ? (i <= 0 ? all.length - 1 : -1) : i === all.length - 1 || i < 0 ? 0 : -1;
  if (to >= 0) { e.preventDefault(); all[to].focus(); }
}
