import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createMemoryStore } from '../../src/store';
import { createNotesService } from '../../src/notes/notesService';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { NameCard } from '../../src/settings/NameCard';

test('the name typed in Settings is saved to the shared settings on blur', async () => {
  const store = createMemoryStore();
  await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>
      <NameCard />
    </NotesProvider>,
  );
  const field = screen.getByLabelText('Your name');
  await fireEvent.changeText(field, '  Sam ');
  await fireEvent(field, 'blur');
  await waitFor(async () => expect((await createSettingsService(store).get()).name).toBe('Sam'));
});

test('when the settings file can not be written, the field says so', async () => {
  const store = createMemoryStore();
  const broken = '---\ntype: settings\nname: [Sam\n---\n';
  await store.put({
    localId: 'S', driveItemId: 'D', path: '.kompas/settings.md', content: broken, baseContent: broken,
    remoteETag: 'e', remoteCTag: 'c', dirty: false, pendingRename: null, deleted: false,
  });
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>
      <NameCard />
    </NotesProvider>,
  );
  const field = screen.getByLabelText('Your name');
  await fireEvent.changeText(field, 'Samuel');
  await fireEvent(field, 'blur');
  await waitFor(() => expect(screen.getByText(/Not saved: .*header can't be read/)).toBeTruthy());
});
