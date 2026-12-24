// Export to PDF: the browser's print dialog, with a copy of the page's content alone instead of the app. On the screen
// the content scrolls in a column; the copy is laid out in full, so a long note takes as many sheets as it needs.
import { flushSync } from 'react-dom';
import { allPapers, isPrinting, setPrinting, type Paper } from './paper';

const ID = 'kompas-paper';
// What is left of an A4 sheet between its 14 mm margins, in px.
const UPRIGHT = 688;
const SIDEWAYS = 1017;
/** The widest a text is laid out before it is made smaller to fit. */
const TEXT_MAX = 824;
/** What must fit under a heading before the sheet ends. */
const FIRST_LINES = 72;

const CSS = `
#${ID}, #${ID} * { -webkit-print-color-adjust: exact; print-color-adjust: exact; animation: none !important; transition: none !important; }
#${ID} [role=button], #${ID} [role=checkbox], #${ID} [role=link], #${ID} [dir=auto], #${ID} p, #${ID} img, #${ID} svg, #${ID} tr { break-inside: avoid; }
#${ID} [role=heading], #${ID} h1, #${ID} h2, #${ID} h3, #${ID} h4 { break-after: avoid; }
#${ID} .kompas-with-next { break-inside: avoid; }
@media screen { #${ID} { position: fixed; top: 0; left: -30000px; visibility: hidden; pointer-events: none; } }
@media print {
  html.kompas-printing { zoom: 1 !important; }
  html.kompas-printing, html.kompas-printing body { display: block !important; height: auto !important; overflow: visible !important; background: #fff !important; }
  html.kompas-printing body > *:not(#${ID}) { display: none !important; }
}`;

const HIDE = '[data-print=hide], [data-testid=page-tools], [data-testid=page-actions], [role=menu], [role=progressbar]';

const elementOf = (p: Paper) => document.querySelector<HTMLElement>(`[data-paper="${p.id}"]`);

/** A button that is only a sign (×, ⋯, an icon) says nothing on paper; one with words, a picture or a colour (a day of a
 *  chart) is a part of the page. */
const onlySign = (e: Element) =>
  e.getAttribute('role') === 'button' &&
  !/[\p{L}\p{N}]/u.test(e.textContent ?? '') &&
  !e.querySelector('img') &&
  (!!e.textContent?.trim() || !!e.querySelector('svg'));

const hide = (e: Element) => (e as HTMLElement).style.setProperty('display', 'none', 'important');

const hidden = (e: HTMLElement) => e.style.display === 'none';

/** The words of `e` that will be seen; a picture counts as one. */
function words(e: Node): string {
  if (e.nodeType === Node.TEXT_NODE) return e.textContent ?? '';
  if (!(e instanceof Element) || ('style' in e && hidden(e as HTMLElement))) return '';
  if (/^(img|svg)$/i.test(e.tagName)) return '[picture]';
  return [...e.childNodes].map(words).join('');
}

const PAGE_TITLE = '[data-testid=page-top], [data-testid=sheet-top], [data-testid=column-top], [data-testid=phone-top]';

const HEADING = '[role=heading], h1, h2, h3';

/** Holds an empty field or a hint that was left out, not only a button. */
const leftOut = (e: HTMLElement) =>
  [e, ...e.querySelectorAll<HTMLElement>('*')].some((x) => hidden(x) && x.getAttribute('role') !== 'button');

/** A section with only empty fields (Steps of a recipe without any) is left out with its heading. */
function dropEmpty(copy: HTMLElement) {
  for (const h of copy.querySelectorAll<HTMLElement>(HEADING)) {
    if (h.closest(PAGE_TITLE) || h.closest('.ProseMirror')) continue;
    const own = words(h).trim();
    let e = h;
    while (e.parentElement && e.parentElement !== copy && words(e.parentElement).trim() === own) e = e.parentElement;
    e.classList.add('kompas-with-next');
    if (leftOut(e)) {
      hide(e);
      continue;
    }
    // The fields may stand after the heading instead of in one box with it, up to the next heading.
    let next = e.nextElementSibling as HTMLElement | null;
    let empty = false;
    for (; next && !words(next).trim(); next = next.nextElementSibling as HTMLElement | null) empty ||= leftOut(next);
    if (!empty) continue;
    const head = next && (next.matches(HEADING) ? next : next.querySelector<HTMLElement>(HEADING));
    if (next && !(head && words(next).trim().startsWith(words(head).trim()))) continue;
    for (let x: Element | null = e; x && x !== next; x = x.nextElementSibling) hide(x);
  }
}

/** A copy to print of what is on the screen in `source`. */
function copyOf(source: HTMLElement): HTMLElement {
  const copy = source.cloneNode(true) as HTMLElement;
  const from = [source, ...source.querySelectorAll<HTMLElement>('*')];
  const to = [copy, ...copy.querySelectorAll<HTMLElement>('*')];
  from.forEach((a, i) => {
    const b = to[i];
    if (a.matches(HIDE) || onlySign(a)) return hide(b);
    if (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement) {
      if (a.type === 'checkbox' || a.type === 'radio') return;
      if (!a.value.trim()) return hide(b);
      if (a instanceof HTMLInputElement && a.type !== 'text' && a.type !== 'search' && a.type !== 'url') {
        (b as HTMLInputElement).value = a.value;
        return;
      }
      const words = document.createElement('div');
      words.className = a.className;
      words.style.cssText = a.style.cssText;
      words.style.height = 'auto';
      words.style.whiteSpace = 'pre-wrap';
      words.style.overflowWrap = 'anywhere';
      words.textContent = a.value;
      return b.replaceWith(words);
    }
    const s = getComputedStyle(a);
    const scrolls = (v: string) => v === 'auto' || v === 'scroll';
    // A strip that scrolls sideways (the habits' year) stays where it stands on the screen.
    if (scrolls(s.overflowX) && a.scrollWidth > a.clientWidth + 1 && !(a.scrollHeight > a.clientHeight + 1)) {
      b.style.overflow = 'hidden';
      const inside = b.firstElementChild as HTMLElement | null;
      if (inside && a.scrollLeft) inside.style.marginLeft = `${-a.scrollLeft}px`;
    } else if (scrolls(s.overflowY)) {
      b.style.overflow = 'visible';
      b.style.height = 'auto';
      b.style.maxHeight = 'none';
      b.style.transform = 'none';
    }
  });
  dropEmpty(copy);
  return copy;
}

export function closePaper() {
  document.getElementById(ID)?.remove();
  document.getElementById('kompas-sheet')?.remove();
  document.documentElement.classList.remove('kompas-printing');
  if (isPrinting()) flushSync(() => setPrinting(false));
}

/** Puts the innermost of these pages on the paper: beside Money's list it is the open Money page. */
export function openPaper(which: Paper[]) {
  closePaper();
  const here = which.flatMap((p) => {
    const el = elementOf(p);
    return el ? [{ p, el }] : [];
  });
  const one = here.find(({ el }) => !here.some((x) => x.el !== el && el.contains(x.el)));
  if (!one) return;
  flushSync(() => setPrinting(true));
  const { p, el } = one;
  if (!document.getElementById('kompas-print-css')) {
    const css = document.createElement('style');
    css.id = 'kompas-print-css';
    css.textContent = CSS;
    document.head.append(css);
  }
  const copy = copyOf(el);
  // The page's own room around its content is the sheet's margin now.
  const inner = el.firstElementChild;
  const pad = inner && copy.style.overflow === 'visible' ? getComputedStyle(inner) : null;
  const room = el.clientWidth - (pad ? (parseFloat(pad.paddingLeft) || 0) + (parseFloat(pad.paddingRight) || 0) : 0);
  if (pad) {
    const box = copy.firstElementChild as HTMLElement;
    box.style.padding = '0px';
    box.style.maxWidth = 'none';
  }
  Object.assign(copy.style, { flex: 'none', width: '100%', maxWidth: 'none', padding: '0px' });

  const width = Math.max(UPRIGHT, p.kind === 'content' ? Math.min(room, TEXT_MAX) : room);
  const sideways = p.kind === 'whole' && width > TEXT_MAX;
  const paper = document.createElement('div');
  paper.id = ID;
  paper.setAttribute('aria-hidden', 'true');
  paper.style.width = `${width}px`;
  paper.append(copy);
  const sheet = document.createElement('style');
  sheet.id = 'kompas-sheet';
  sheet.textContent = `@page { size: A4 ${sideways ? 'landscape' : 'portrait'}; margin: 14mm; }`;
  document.head.append(sheet);
  document.documentElement.classList.add('kompas-printing');
  document.body.append(paper);
  // Chrome does not keep a heading with what follows it in a flex column, so the heading's box reaches over the first
  // lines under it, and a sheet cannot end inside that box.
  for (const e of paper.querySelectorAll<HTMLElement>('.kompas-with-next')) {
    const high = e.offsetHeight;
    const { paddingBottom, marginBottom } = getComputedStyle(e);
    e.style.paddingBottom = `${(parseFloat(paddingBottom) || 0) + FIRST_LINES}px`;
    e.style.marginBottom = `${(parseFloat(marginBottom) || 0) - (e.offsetHeight - high)}px`;
  }
  // A few lines too many for one sheet: a little smaller rather than a second sheet with those lines alone.
  const [across, down] = sideways ? [SIDEWAYS, UPRIGHT] : [UPRIGHT, SIDEWAYS];
  const fill = across / width;
  const fit = (down * 0.98) / paper.offsetHeight;
  const zoom = fit < fill && fit > fill * (p.kind === 'whole' ? 0.75 : 0.88) ? fit : fill;
  paper.style.setProperty('zoom', String(zoom));
  paper.style.margin = '0 auto';
}

/** Ctrl+P: what the open page can print. The pages under it stay loaded, so ask what is really on the screen. */
function onTop(): Paper[] {
  return allPapers().filter((p) => {
    const el = !p.label && elementOf(p);
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const bottom = Math.min(r.bottom, window.innerHeight);
    const at = document.elementFromPoint(r.left + r.width / 2, (Math.max(r.top, 0) + bottom) / 2);
    return !!at && el.contains(at);
  });
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeprint', () => {
    if (!document.getElementById(ID)) openPaper(onTop());
  });
  window.addEventListener('afterprint', closePaper);
}

/** The page menu's Export to PDF. */
export function printPaper(which: Paper[]) {
  openPaper(which);
  const pictures = [...document.querySelectorAll<HTMLImageElement>(`#${ID} img`)];
  // The copy's pictures are ready a moment later than the copy; one that cannot be shown must not stop the rest.
  void Promise.all(pictures.map((i) => i.decode().catch(() => undefined))).then(() => window.print());
}
