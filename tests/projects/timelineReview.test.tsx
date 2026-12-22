// The timeline after the HIG review (owner, 2026-12-14): readable titles, a label per bar and
// milestone, bars that open their task, today in view, month names that never collide.
process.env.TZ = 'Europe/Prague';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { barLabel, dayColumns, firstScroll, labelSide, monthLabelColumns, Timeline } from '../../src/projects/Timeline';
import type { TimelineData } from '../../src/projects/timelineData';

test('a title that fits its bar sits inside it; one that does not goes after the bar', () => {
  expect(labelSide(0, 300, 'Launch', 13, 1000)).toBe('inside');
  expect(labelSide(0, 22, 'Launch checklist', 13, 1000)).toBe('after');
});

test('a short bar near the right end puts its title before the bar', () => {
  expect(labelSide(960, 22, 'Launch checklist', 13, 1000)).toBe('before');
});

test('the first column names its month only when no 1st follows within three days', () => {
  expect(monthLabelColumns(dayColumns('2026-12-10', 30))).toEqual([0, 22]); // 1 Jan is column 22
  expect(monthLabelColumns(dayColumns('2026-12-29', 10))).toEqual([3]); // 1 Jan is column 3: no Dec label
});

test('the timeline opens with today a third of the way in, inside the content', () => {
  expect(firstScroll(1000, 600, 2000)).toBe(800);
  expect(firstScroll(50, 600, 2000)).toBe(0);
  expect(firstScroll(1950, 600, 2000)).toBe(1400);
  expect(firstScroll(500, 600, 400)).toBe(0); // all of it fits
});

test('a bar reads its title, days, state and what it waits on', () => {
  expect(barLabel({ taskId: 'a', title: 'Launch', from: '2027-01-08', to: '2027-01-09', done: true }, ['Review'])).toBe(
    'Launch, 8 January to 9 January, done, waits on Review',
  );
  expect(barLabel({ taskId: 'b', title: 'Review', from: '2026-12-16', to: '2026-12-16', done: false }, [])).toBe('Review, 16 December');
});

const data: TimelineData = {
  range: { from: '2026-12-10', to: '2027-01-20' },
  rows: [
    { taskId: 'r', title: 'Review mockups', from: '2026-12-16', to: '2026-12-16', done: false },
    { taskId: 'l', title: 'Launch checklist', from: '2027-01-08', to: '2027-01-09', done: false },
  ],
  milestones: [{ name: 'Beta', date: '2027-01-02', done: false }],
  arrows: [{ from: 'r', to: 'l' }],
  dueDay: '2027-01-15',
};

test('every bar is a button that opens its task, and milestones and lines are named', async () => {
  const onOpen = jest.fn();
  await render(<Timeline data={data} now={new Date(2026, 11, 14, 9)} onOpenTask={onOpen} />);
  fireEvent.press(screen.getByLabelText('Launch checklist, 8 January to 9 January, waits on Review mockups'));
  expect(onOpen).toHaveBeenCalledWith('l');
  expect(screen.getByLabelText('Milestone Beta, 2 January')).toBeTruthy();
  expect(screen.getByText('Beta')).toBeTruthy();
  expect(screen.getByText('Today')).toBeTruthy();
  expect(screen.getByText('Due')).toBeTruthy();
});

const flat = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as object) as Record<string, number | string>;
// A project of a few days (owner's phone, 22 Dec): its timeline is narrower than the titles.
const short: TimelineData = {
  range: { from: '2026-12-20', to: '2026-12-24' },
  rows: [{ taskId: 'p', title: 'Paint the garden fence', from: '2026-12-22', to: '2026-12-22', done: false }],
  milestones: [],
  arrows: [],
  dueDay: '2026-12-22',
};

test('a title that fits neither side goes after its bar, never cut at its start', () => {
  expect(labelSide(54, 22, 'Paint the garden fence', 13, 130)).toBe('after');
});

test('a short timeline fills the card, so its titles have room', async () => {
  await render(<Timeline data={short} now={new Date(2026, 11, 22, 9)} />);
  await fireEvent(screen.getByTestId('timeline-scroll'), 'layout', { nativeEvent: { layout: { width: 320, height: 200, x: 0, y: 0 } } });
  const title = flat(screen.getByText('Paint the garden fence'));
  expect(title.left).toBeDefined();
  expect(title.width as number).toBeGreaterThan(150);
});

test('Today and Due stand on the outer sides of their lines when these are close', async () => {
  await render(<Timeline data={short} now={new Date(2026, 11, 22, 9)} />);
  const span = (name: string) => {
    const s = flat(screen.getByTestId(`tag-${name}`));
    return { left: s.left as number, right: (s.left as number) + (s.width as number), align: s.alignItems };
  };
  expect(span('Today').align).toBe('flex-end');
  expect(span('Due').align).toBe('flex-start');
  expect(span('Today').right).toBeLessThanOrEqual(span('Due').left);
});
