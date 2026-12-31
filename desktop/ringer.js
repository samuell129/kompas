// The clock for reminders. Kompas gives the whole list (src/reminders/usePcReminders.ts); this rings what is due while
// the app runs. It looks at the time every few seconds instead of setting timers: that also holds after the PC slept.
const HOUR = 3_600_000;
const MOST = 300;
/** A task that was due while the PC slept still rings an hour late; the morning message until later that day. */
const late = (tag) => (tag === 'morning' ? 12 * HOUR : HOUR);

const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : null);

/** A reminder as the page gave it, or null when it is not one. `path`: a page of Kompas, never a web address. */
function readReminder(r) {
  const title = text(r?.title, 200);
  if (!title || !Number.isFinite(r.at) || !/^\/(?!\/)/.test(text(r.path, 1000) ?? '')) return null;
  return { at: r.at, title, body: text(r.body, 400) ?? '', path: r.path, tag: text(r.tag, 100) ?? '' };
}

function createRinger({ now = Date.now, ring }) {
  let list = [];

  function tick() {
    const t = now();
    const due = list.filter((r) => r.at <= t);
    if (!due.length) return;
    list = list.filter((r) => r.at > t);
    for (const r of due) if (t - r.at <= late(r.tag)) ring(r);
  }

  return {
    tick,
    /** Takes the place of the list before; what is due this moment rings first. */
    set(items) {
      tick();
      const t = now();
      list = (Array.isArray(items) ? items : [])
        .slice(0, MOST)
        .map(readReminder)
        .filter((r) => r && r.at > t);
    },
  };
}

module.exports = { createRinger, readReminder };
