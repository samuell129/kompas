// The sidebar shows how many things wait in the Inbox (17 Dec review, phase 0).
import { render, screen } from '@testing-library/react-native';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createNotesService } from '../../src/notes/notesService';
import { createMemoryStore } from '../../src/store';
import { Sidebar } from '../../src/ui/GlassTabBar';

const items = ['index', 'inbox', 'notes'].map((name) => ({
  key: name,
  name,
  label: name === 'index' ? 'Home' : name[0].toUpperCase() + name.slice(1),
  focused: false,
  onPress: () => undefined,
}));

test('more than 99 waiting shows 99+, and the full number to a screen reader', async () => {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  for (let i = 0; i < 120; i++) await service.createIdea(`Idea ${i}`);
  await render(
    <NotesProvider value={{ store, service }}>
      <Sidebar items={items} />
    </NotesProvider>,
  );
  expect(await screen.findByRole('link', { name: 'Inbox, 120 to go through' })).toBeTruthy();
  expect(screen.getByText('99+')).toBeTruthy();
});

test('Inbox in the sidebar carries its count; nothing when empty or without notes', async () => {
  const store = createMemoryStore();
  const service = createNotesService(store, 'pc');
  await service.createIdea('Call dentist');
  await service.createIdea('Buy milk');
  await render(
    <NotesProvider value={{ store, service }}>
      <Sidebar items={items} />
    </NotesProvider>,
  );
  expect(await screen.findByRole('link', { name: 'Inbox, 2 to go through' })).toBeTruthy();
  expect(screen.getByText('2')).toBeTruthy();
  await render(<Sidebar items={items} />);
  expect(screen.getByRole('link', { name: 'Inbox' })).toBeTruthy();
});
