// The rules for every window of the PC app (main.js applies them to each one as it is made, also to
// those from "Open in new window"): which links open inside, and what a page may ask Windows for.
const WEB = /^(https?|mailto):/i;
// Everything else is refused: Kompas never uses the camera, the microphone or the location.
const FOR_KOMPAS = new Set(['clipboard-sanitized-write', 'fullscreen', 'persistent-storage']);

function createRules(startUrl) {
  const start = new URL(startUrl);

  /** A page of Kompas itself (same site and under /kompas/), as opposed to a link out. */
  function isKompas(url) {
    try {
      const u = new URL(url);
      return u.origin === start.origin && u.pathname.startsWith(start.pathname);
    } catch {
      return false;
    }
  }

  /** 'inside' (Kompas and files it opened), 'browser' (links out) or 'no'. */
  function open(url) {
    if (isKompas(url) || String(url).startsWith(`blob:${start.origin}/`)) return 'inside';
    return WEB.test(url) ? 'browser' : 'no';
  }

  /** `from`: the page that asks. A video inside Kompas (YouTube) may only fill the screen. */
  const permits = (permission, from) => permission === 'fullscreen' || (FOR_KOMPAS.has(permission) && isKompas(from));

  return { isKompas, open, permits };
}

module.exports = { createRules };
