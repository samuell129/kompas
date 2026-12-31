// The PC app's clock for reminders: Kompas gives the whole list, the app rings while it runs.
const { createRinger } = require('../../desktop/ringer');

const MIN = 60_000;
const H = 60 * MIN;
function make() {
  let now = 1_000_000_000_000;
  const rung = [];
  const ringer = createRinger({ now: () => now, ring: (r) => rung.push(r.title) });
  return {
    ringer,
    rung,
    at: (ms) => (now += ms),
    item: (title, inMs, tag = title) => ({ at: now + inMs, title, body: 'b', path: '/task/1', tag }),
  };
}

test('rings each one once, at its time', () => {
  const { ringer, rung, at, item } = make();
  ringer.set([item('A', MIN), item('B', 2 * MIN)]);
  ringer.tick();
  expect(rung).toEqual([]);
  at(MIN);
  ringer.tick();
  ringer.tick();
  expect(rung).toEqual(['A']);
  at(MIN);
  ringer.tick();
  expect(rung).toEqual(['A', 'B']);
});

test('a new list takes the place of the old one, but what is due this moment still rings', () => {
  const { ringer, rung, at, item } = make();
  ringer.set([item('due', MIN), item('gone', 2 * MIN)]);
  const past = item('past', 0);
  at(MIN);
  ringer.set([past, item('new', MIN)]);
  expect(rung).toEqual(['due']);
  at(5 * MIN);
  ringer.tick();
  expect(rung).toEqual(['due', 'new']);
});

test('after sleep: a task up to an hour late, the morning message until later that day, nothing older', () => {
  const { ringer, rung, at, item } = make();
  ringer.set([
    item('last night', MIN),
    item('morning 1', 2 * MIN, 'morning'),
    item('morning 2', 20 * H, 'morning'),
    item('just now', 22 * H),
  ]);
  at(22.5 * H);
  ringer.tick();
  expect(rung).toEqual(['morning 2', 'just now']);
});

test('takes only what is a reminder, and not without end', () => {
  const { ringer, rung, at, item } = make();
  for (const bad of [null, 'x', {}, undefined]) ringer.set(bad);
  ringer.set([
    null,
    5,
    { ...item('no time', 1), at: '5' },
    { ...item('t', 1), title: 7 },
    { ...item('web', 1), path: 'https://evil.example/' },
    { ...item('two', 1), path: '//evil.example' },
    item('good', 1),
    item('x'.repeat(900), 1),
  ]);
  at(MIN);
  ringer.tick();
  expect(rung).toEqual(['good', 'x'.repeat(200)]);
  ringer.set(Array.from({ length: 900 }, (_, i) => item(`n${i}`, 1)));
  at(MIN);
  ringer.tick();
  expect(rung).toHaveLength(302);
});
