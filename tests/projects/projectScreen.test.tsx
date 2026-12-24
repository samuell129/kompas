import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { FromMenu } from '../ui/fromMenu';
import { ProjectScreen } from '../../src/projects/ProjectScreen';
import { addTask, fieldsOf, withRecords } from '../tasks/fixtures';
import { watchPageHide } from '../ui/pageHide';

const nav = { onBack: jest.fn(), onOpenTask: () => undefined, onOpenRecord: jest.fn() };

async function openProject(fields: Record<string, unknown> = {}) {
  let id = '';
  let screenId = '';
  const ui = () => (
    <>
      <FromMenu label="Delete project" />
      <ProjectScreen id={screenId} {...nav} />
    </>
  );
  // The id is known only after the seed, so the screen reads it through a closure.
  const res = await withRecords(
    async (r) => {
      id = await r.create('projects', 'project', 'Kitchen', { name: 'Kitchen', status: 'active', ...fields });
      screenId = id;
      await addTask(r, 'Buy tiles', { project: id, due: '2026-12-01' });
    },
    <Wrapper get={ui} />,
  );
  return { ...res, id };
}

function Wrapper({ get }: { get: () => React.ReactElement }) {
  return get();
}

test('milestone add, tick and delete save the milestones list', async () => {
  const { store, id } = await openProject();
  await fireEvent.changeText(await screen.findByLabelText('Milestone name'), 'Order kitchen');
  await fireEvent.changeText(screen.getByLabelText('Milestone date'), '2026-12-20');
  await fireEvent.press(screen.getByRole('button', { name: 'Add milestone' }));
  expect(await screen.findByRole('checkbox', { name: 'Order kitchen' })).toBeTruthy();
  expect((await fieldsOf(store, id)).milestones).toMatchObject([{ name: 'Order kitchen', date: '2026-12-20', done: false }]);

  await fireEvent.press(screen.getByRole('checkbox', { name: 'Order kitchen' }));
  await screen.findByRole('checkbox', { name: 'Order kitchen', checked: true });
  expect((await fieldsOf(store, id)).milestones).toMatchObject([{ name: 'Order kitchen', date: '2026-12-20', done: true }]);

  await fireEvent.press(screen.getByRole('button', { name: 'Remove Order kitchen' }));
  expect(screen.getByText('Order kitchen removed')).toBeTruthy(); // 5 s to Undo
  expect((await fieldsOf(store, id)).milestones).toHaveLength(1);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 5200));
  });
  await screen.findByText('No milestones yet');
  expect((await fieldsOf(store, id)).milestones ?? []).toEqual([]);
});

test('budget rows show Total, Paid and Left', async () => {
  await openProject({
    budget: [
      { item: 'Oven', price: 1000, status: 'Paid' },
      { item: 'Tap', price: 500, status: 'Ordered' },
      { item: 'Paint', price: 250, status: 'Planned' },
    ],
  });
  expect(await screen.findByText('Total 1 750 Kč')).toBeTruthy();
  expect(screen.getByText('Paid 1 000 Kč')).toBeTruthy();
  expect(screen.getByText('Left 750 Kč')).toBeTruthy();
});

test('adding a budget item saves it as Planned', async () => {
  const { store, id } = await openProject();
  await fireEvent.changeText(await screen.findByLabelText('Budget item'), 'Oven');
  await fireEvent.changeText(screen.getByLabelText('Price'), '900');
  await fireEvent.press(screen.getByRole('button', { name: 'Add to budget' }));
  await screen.findByText('Total 900 Kč');
  expect((await fieldsOf(store, id)).budget).toMatchObject([{ item: 'Oven', price: 900, status: 'Planned' }]);
});

test('switching status to Done saves status done', async () => {
  const { store, id } = await openProject();
  await fireEvent.press(await screen.findByRole('button', { name: 'Status: Active' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Done' }));
  await screen.findByRole('radio', { name: 'Done', checked: true });
  expect((await fieldsOf(store, id)).status).toBe('done');
});

test('the project task shows under Overdue', async () => {
  await openProject();
  const overdue = await screen.findByTestId('project-group-overdue');
  expect(within(overdue).getByText('Buy tiles')).toBeTruthy(); // the timeline names it too
});

test('an unknown id shows "Opening…" first, then "This project is gone"', async () => {
  await withRecords(async () => undefined, <ProjectScreen id="nope" {...nav} />);
  expect(screen.getByText('Opening…')).toBeTruthy();
  expect(screen.queryByText('This project is gone')).toBeNull();
  expect(await screen.findByText('This project is gone', {}, { timeout: 2000 })).toBeTruthy();
});

test('removing a budget row can be undone', async () => {
  const { store, id } = await openProject({ budget: [{ item: 'Oven', price: 1000, status: 'Paid' }] });
  await fireEvent.press(await screen.findByRole('button', { name: 'Remove Oven' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Undo removing Oven' }));
  await act(async () => {
    await new Promise((r) => setTimeout(r, 5200));
  });
  expect((await fieldsOf(store, id)).budget).toMatchObject([{ item: 'Oven', price: 1000, status: 'Paid' }]);
  expect(screen.getByText('Total 1 000 Kč')).toBeTruthy();
});

test('Delete project waits 5 s for Undo, then removes the file and goes back', async () => {
  const { store, id } = await openProject();
  nav.onBack.mockClear();
  await fireEvent.press(await screen.findByRole('button', { name: 'Delete project' }));
  expect(screen.getByText('Project deleted')).toBeTruthy();
  expect(await fieldsOf(store, id)).toMatchObject({ name: 'Kitchen' });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 5200));
  });
  expect(await fieldsOf(store, id)).toEqual({});
  expect(nav.onBack).toHaveBeenCalled();
});

test('Undo keeps the project', async () => {
  const { store, id } = await openProject();
  await fireEvent.press(await screen.findByRole('button', { name: 'Delete project' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  await act(async () => {
    await new Promise((r) => setTimeout(r, 5200));
  });
  expect(await fieldsOf(store, id)).toMatchObject({ name: 'Kitchen' });
});

test('a note moved to the project shows under Notes and opens', async () => {
  const { service, id } = await openProject();
  const idea = await service.createIdea('tiles from Ikea');
  await service.moveTo(idea.localId, { project: id });
  nav.onOpenRecord.mockClear();
  await fireEvent.press(await screen.findByRole('button', { name: 'Open tiles from Ikea' }));
  expect(nav.onOpenRecord).toHaveBeenCalledWith(expect.objectContaining({ path: 'notes/tiles-from-ikea.md' }));
});

describe('boxes that save on leaving also save when the page is hidden', () => {
  afterEach(() => jest.restoreAllMocks());

  test('a price', async () => {
    const hide = watchPageHide();
    const { store, id } = await openProject({ budget: [{ item: 'Oven', price: 1000, status: 'Paid' }] });
    await fireEvent.changeText(await screen.findByLabelText('Price of Oven'), '1200');
    await hide();
    await waitFor(async () => expect((await fieldsOf(store, id)).budget).toMatchObject([{ item: 'Oven', price: 1200, status: 'Paid' }]));
  });

  test('the Due date', async () => {
    const hide = watchPageHide();
    const { store, id } = await openProject();
    await fireEvent.press(await screen.findByRole('button', { name: 'Due: None' }));
    await fireEvent.changeText(screen.getByLabelText('Due'), '2026-12-31');
    await hide();
    await waitFor(async () => expect((await fieldsOf(store, id)).due).toBe('2026-12-31'));
  });

  test('the Started date and time', async () => {
    const hide = watchPageHide();
    const { store, id } = await openProject();
    await fireEvent.press(await screen.findByRole('button', { name: 'Started: None' }));
    await fireEvent.changeText(screen.getByLabelText('Started date'), '2026-12-01');
    await hide();
    await waitFor(async () => expect((await fieldsOf(store, id)).start).toBe('2026-12-01'));
  });

  test('a budget item name', async () => {
    const hide = watchPageHide();
    const { store, id } = await openProject({ budget: [{ item: 'Oven', price: 1000, status: 'Paid' }] });
    await fireEvent.changeText(await screen.findByLabelText('Edit Oven'), 'Big oven');
    await hide();
    await waitFor(async () =>
      expect((await fieldsOf(store, id)).budget).toMatchObject([{ item: 'Big oven', price: 1000, status: 'Paid' }]),
    );
  });
});

test('a price written "1.234,50" saves 1234.5; "abc" says Not a number and saves nothing', async () => {
  const { store, id } = await openProject({ budget: [{ item: 'Oven', price: 1000, status: 'Paid' }] });
  const box = await screen.findByLabelText('Price of Oven');
  await fireEvent.changeText(box, '1.234,50');
  await fireEvent(box, 'blur');
  await waitFor(async () => expect((await fieldsOf(store, id)).budget).toMatchObject([{ item: 'Oven', price: 1234.5, status: 'Paid' }]));
  await fireEvent.changeText(screen.getByLabelText('Price of Oven'), 'abc');
  await fireEvent(screen.getByLabelText('Price of Oven'), 'blur');
  expect(await screen.findByText('Not a number')).toBeTruthy();
  expect((await fieldsOf(store, id)).budget).toMatchObject([{ item: 'Oven', price: 1234.5, status: 'Paid' }]);
});

describe('rows are changed by id, so a row added on another device meanwhile does not take the change', () => {
  // Another device's milestone lands in the file just before this change is written.
  const othersAddFirst = (records: Awaited<ReturnType<typeof openProject>>['records'], field: string, row: object) => {
    const original = records.update.bind(records);
    return jest
      .spyOn(records, 'update')
      .mockImplementationOnce((id, fn) => original(id, (f) => fn({ ...f, [field]: [row, ...((f[field] as object[] | undefined) ?? [])] })));
  };

  test('ticking a milestone from an older file (no ids) ticks that milestone, and the file still loads', async () => {
    const { store, id, records } = await openProject({
      milestones: [
        { name: 'Order kitchen', date: '2026-12-20', done: false },
        { name: 'Fit kitchen', done: false },
      ],
    });
    othersAddFirst(records, 'milestones', { name: 'Measure', done: false });
    await fireEvent.press(await screen.findByRole('checkbox', { name: 'Order kitchen' }));
    await screen.findByRole('checkbox', { name: 'Order kitchen', checked: true });
    expect((await fieldsOf(store, id)).milestones).toMatchObject([
      { name: 'Measure', done: false },
      { name: 'Order kitchen', date: '2026-12-20', done: true },
      { name: 'Fit kitchen', done: false },
    ]);
    // Written once, every row has an id from then on.
    for (const m of (await fieldsOf(store, id)).milestones as { id?: unknown }[]) expect(typeof m.id).toBe('string');
  });

  test('a budget row keeps its id; changing its status changes that row', async () => {
    const { store, id, records } = await openProject({
      budget: [
        { id: 'B1', item: 'Oven', price: 1000, status: 'Planned' },
        { id: 'B2', item: 'Tap', price: 500, status: 'Planned' },
      ],
    });
    othersAddFirst(records, 'budget', { id: 'B0', item: 'Paint', price: 250, status: 'Planned' });
    await fireEvent.press((await screen.findAllByRole('radio', { name: 'Paid' }))[1]); // Tap
    await waitFor(async () =>
      expect((await fieldsOf(store, id)).budget).toEqual([
        { id: 'B0', item: 'Paint', price: 250, status: 'Planned' },
        { id: 'B1', item: 'Oven', price: 1000, status: 'Planned' },
        { id: 'B2', item: 'Tap', price: 500, status: 'Paid' },
      ]),
    );
  });
});
