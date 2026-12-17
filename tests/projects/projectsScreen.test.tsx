import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { ProjectsScreen } from '../../src/projects/ProjectsScreen';
import { addTask, fieldsOf, withRecords } from '../tasks/fixtures';

const opened: string[] = [];
const ui = <ProjectsScreen onOpenProject={(id) => opened.push(id)} onOpenTask={() => undefined} />;

test('the list shows active projects by default; Done shows only done ones', async () => {
  await withRecords(async (r) => {
    const kitchen = await r.create('projects', 'project', 'Kitchen', { name: 'Kitchen', status: 'active', area: 'personal' });
    await r.create('projects', 'project', 'Old site', { name: 'Old site', status: 'done', area: 'work' });
    await addTask(r, 'Buy tiles', { project: kitchen, due: '2026-12-01' });
    await addTask(r, 'Paint', { project: kitchen, status: 'done' });
  }, ui);
  expect(await screen.findByText('Kitchen')).toBeTruthy();
  expect(screen.queryByText('Old site')).toBeNull();
  expect(screen.getByText('1 active · 1 open task · 1 overdue')).toBeTruthy();
  expect(screen.getByLabelText('50 % done')).toBeTruthy();
  expect(screen.getByText('Buy tiles')).toBeTruthy(); // Next up

  await fireEvent.press(screen.getByRole('radio', { name: 'Done' }));
  expect(screen.getByText('Old site')).toBeTruthy();
  expect(screen.queryByText('Kitchen')).toBeNull();
});

test('New project "Kitchen" with area Personal creates projects/kitchen.md, status active, start today', async () => {
  const { store } = await withRecords(async () => undefined, ui);
  await fireEvent.press(screen.getByRole('button', { name: 'New project' }));
  await fireEvent.changeText(screen.getByLabelText('Project name'), 'Kitchen');
  await fireEvent.press(screen.getByRole('button', { name: 'Personal area' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Create project' }));
  await screen.findByText('Kitchen');
  const file = (await store.getAll()).find((x) => x.path === 'projects/kitchen.md');
  expect(file).toBeTruthy();
  const id = opened[opened.length - 1];
  const f = await fieldsOf(store, id);
  expect(f).toMatchObject({ type: 'project', name: 'Kitchen', status: 'active', area: 'personal' });
  expect(typeof f.start).toBe('string');
});

test('a conflict copy of a project is not listed as a second project (final review I-7)', async () => {
  await withRecords(async (r) => {
    const id = await r.create('projects', 'project', 'Kitchen', { name: 'Kitchen', status: 'active' });
    await r.create('projects', 'project', 'Kitchen copy', { name: 'Kitchen', status: 'active', conflictOf: id });
  }, ui);
  await waitFor(() => expect(screen.getAllByText('Kitchen')).toHaveLength(1));
  expect(screen.getByText('1 active · 0 open tasks · 0 overdue')).toBeTruthy();
});

test('opens with the Work chip selected when initialArea is work', async () => {
  await withRecords(
    async (r) => {
      await r.create('projects', 'project', 'Kitchen', { name: 'Kitchen', status: 'active', area: 'personal' });
      await r.create('projects', 'project', 'Website', { name: 'Website', status: 'active', area: 'work' });
    },
    <ProjectsScreen onOpenProject={() => undefined} onOpenTask={() => undefined} initialArea="work" />,
  );
  expect(await screen.findByText('Website')).toBeTruthy();
  expect(screen.queryByText('Kitchen')).toBeNull();
});

test('an unknown initialArea on Projects shows All', async () => {
  await withRecords(
    async (r) => {
      await r.create('projects', 'project', 'Kitchen', { name: 'Kitchen', status: 'active', area: 'personal' });
    },
    <ProjectsScreen onOpenProject={() => undefined} onOpenTask={() => undefined} initialArea="nope" />,
  );
  expect(await screen.findByText('Kitchen')).toBeTruthy();
});

test('with no projects, the empty page has its own Add a project button', async () => {
  await withRecords(async () => undefined, ui);
  expect(await screen.findByText('No projects yet')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Add a project' }));
  expect(screen.getByLabelText('Project name')).toBeTruthy();
});
