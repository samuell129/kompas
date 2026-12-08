import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createSettingsService } from '../../src/settings/sharedSettings';
import HomeScreen from '../../app/(tabs)/index';

jest.mock('expo-router', () => ({ useFocusEffect: () => undefined, useRouter: () => ({ push: () => undefined }) }));

describe('home', () => {
  beforeEach(() => {
    jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 8, 26) });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  async function setup(name?: string) {
    const store = createMemoryStore();
    const service = createNotesService(store, 'pc');
    if (name) await createSettingsService(store).update({ name });
    await render(
      <NotesProvider value={{ store, service }}>
        <HomeScreen />
      </NotesProvider>,
    );
    return { store, service };
  }

  test('greets with the shared name and shows the week', async () => {
    await setup('Sam');
    await waitFor(() => expect(screen.getByText('Good morning, Sam.')).toBeTruthy());
    expect(screen.getByText('Tuesday 8 December · Week 50')).toBeTruthy();
  });

  test('without a name the greeting has no comma', async () => {
    await setup();
    await waitFor(() => expect(screen.getByText('Good morning.')).toBeTruthy());
  });

  test('Enter in the capture box saves an idea to the Inbox and clears the box', async () => {
    const { service } = await setup();
    const input = screen.getByPlaceholderText('Capture a thought, task or event…');
    await fireEvent.changeText(input, 'call mum');
    await fireEvent(input, 'submitEditing');
    await waitFor(async () => {
      const ideas = (await service.list('inbox')).map((r) => r.content);
      expect(ideas.some((c) => c.includes('call mum'))).toBe(true);
    });
    await waitFor(() =>
      expect(screen.getByPlaceholderText('Capture a thought, task or event…').props.value).toBe(''),
    );
  });

  test('whitespace-only text is ignored', async () => {
    const { store } = await setup();
    const input = screen.getByPlaceholderText('Capture a thought, task or event…');
    await fireEvent.changeText(input, '   ');
    await fireEvent(input, 'submitEditing');
    await new Promise((r) => setTimeout(r, 20));
    expect(await store.getAll()).toHaveLength(0);
  });
});
