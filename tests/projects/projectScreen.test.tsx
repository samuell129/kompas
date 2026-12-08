import { fireEvent, screen } from '@testing-library/react-native';
import { ProjectScreen } from '../../src/projects/ProjectScreen';
import { addTask, fieldsOf, withRecords } from '../tasks/fixtures';

const nav = { onBack: () => undefined, onOpenTask: () => undefined };

async function openProject(fields: Record<string, unknown> = {}) {
  let id = '';
  let screenId = '';
  const ui = () => <ProjectScreen id={screenId} {...nav} />;
  // The id is known only after the seed, so the screen reads it through a closure.
  const res = await withRecords(async (r) => {
    id = await r.create('projects', 'project', 'Kitchen', { name: 'Kitchen', status: 'active', ...fields });
    screenId = id;
    await addTask(r, 'Buy tiles', { project: id, due: '2026-12-01' });
  }, <Wrapper get={ui} />);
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
  expect((await fieldsOf(store, id)).milestones).toEqual([{ name: 'Order kitchen', date: '2026-12-20', done: false }]);

  await fireEvent.press(screen.getByRole('checkbox', { name: 'Order kitchen' }));
  await screen.findByRole('checkbox', { name: 'Order kitchen', checked: true });
  expect((await fieldsOf(store, id)).milestones).toEqual([{ name: 'Order kitchen', date: '2026-12-20', done: true }]);

  await fireEvent.press(screen.getByRole('button', { name: 'Remove Order kitchen' }));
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
  expect((await fieldsOf(store, id)).budget).toEqual([{ item: 'Oven', price: 900, status: 'Planned' }]);
});

test('switching status to Done saves status done', async () => {
  const { store, id } = await openProject();
  await fireEvent.press(await screen.findByRole('radio', { name: 'Done' }));
  await screen.findByRole('radio', { name: 'Done', checked: true });
  expect((await fieldsOf(store, id)).status).toBe('done');
});

test('the project task shows under Overdue', async () => {
  await openProject();
  expect(await screen.findByTestId('project-group-overdue')).toBeTruthy();
  expect(screen.getByText('Buy tiles')).toBeTruthy();
});

test('an unknown id shows "This project is gone"', async () => {
  await withRecords(async () => undefined, <ProjectScreen id="nope" {...nav} />);
  expect(screen.getByText('This project is gone')).toBeTruthy();
});
