// The focus never gets lost. When the button or box you were on is drawn again, moved or taken away (a task finished, a row deleted), the focus stays on it, or goes to what took its place.
let at = null; let up = [];
const PRESS = 'button:not([disabled]):not([tabindex="-1"]),a[href],summary,[tabindex="0"]';
const seen = (x) => x.offsetParent !== null || x.getClientRects().length > 0;
/** What to press next inside a part of the page: the same kind of button first. */
const nextIn = (el, like) => { if (!el || el.nodeType !== 1) return null; const l = [...(el.matches(PRESS) ? [el] : []), ...el.querySelectorAll(PRESS)].filter(seen); return l.find((x) => x.tagName === like.tagName && x.className === like.className) ?? l[0] ?? null; };
/** Where to go when it is gone: the row that took its place, the one before, then the part it was in. main itself when there is nothing closer. */
export function besideIt(was, gone) {
  const i = gone.findIndex((x) => x.el.isConnected); const main = document.getElementById('main'); if (i < 1) return main; const sheet = gone[i].el.closest('.sheet'); if (sheet) return (was.matches('input,select,textarea') && sheet.querySelector('[data-first]')) || nextIn(gone[i].el, was) || sheet; const box = gone[i].el; if (box === main || !main?.contains(box)) return main && box.contains(main) ? main : nextIn(box, was) ?? main;
  const k = gone[i - 1].n; return nextIn(box.children[k], was) ?? nextIn(box.children[k - 1], was) ?? nextIn(box, was) ?? main;
}
export function keepFocus(root) {
  root.addEventListener('focusin', (e) => { at = e.target; up = []; for (let x = at; x && x !== root; x = x.parentElement) up.push({ el: x, n: x.parentElement ? [...x.parentElement.children].indexOf(x) : 0 }); });
  new MutationObserver((l) => {
    if (!at || (document.activeElement && document.activeElement !== document.body)) return; const moved = l.some((r) => [...r.removedNodes].some((x) => up.some((y) => y.el === x))); if (!moved) return;
    if (at.isConnected) { at.focus({ preventScroll: true }); return; } if (up.some((x) => x.el.matches('.scrim,.drawer')) && !up.find((x) => x.el.isConnected)?.el.closest('.scrim')) return; // a sheet that closed gives the focus back itself
    const was = at; const gone = up; at = null; besideIt(was, gone)?.focus({ preventScroll: true });
  }).observe(root, { childList: true, subtree: true });
}
