// A Health & Fitness section's page (plan 2026-12-16-health-sections, Tasks 3-5).
import type { Href } from 'expo-router';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Alert, StyleSheet } from 'react-native';
import { parseNote, serializeNote } from '../../src/model/note';
import { SectionPage } from '../../src/notes/SectionPage';
import { SectionPicker } from '../../src/notes/SectionPicker';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { createMemoryStore } from '../../src/store';
import { NotesProvider } from '../../src/notes/NotesContext';
import { createNotesService } from '../../src/notes/notesService';
import { withRecords, type MemoryStore } from '../tasks/fixtures';

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({ localId: 'none' }),
  useRouter: () => ({ setParams: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 0 }));

const note = (title: string, text: string, extra: Record<string, unknown>, updated: string) =>
  serializeNote({
    id: null,
    type: 'note',
    created: updated,
    updated,
    tags: [],
    extra,
    body: `# ${title}\n\n${text}\n`,
    hadFrontmatter: true,
  });

async function put(store: MemoryStore, localId: string, content: string) {
  await store.put({
    localId,
    driveItemId: null,
    path: `notes/${localId}.md`,
    content,
    baseContent: null,
    remoteETag: null,
    remoteCTag: null,
    dirty: true,
    pendingRename: null,
    deleted: false,
  });
}

const H = { collection: 'health', section: 'health' };

async function open(onOpen: (href: Href) => void = () => undefined) {
  return withRecords(
    async (_r, store) => {
      await createSettingsService(store).update({
        noteGroups: {
          'health/health': [
            { id: 'bt', name: 'Blood tests' },
            { id: 'te', name: 'Teeth' },
            { id: 'ey', name: 'Eyes' },
          ],
        },
      });
      await put(store, 'n1', note('Blood test Nov', 'Vitamin D low, iron fine', { ...H, group: 'bt' }, '2026-12-03T10:00:00Z'));
      await put(store, 'n2', note('Blood test May', 'All values in range', { ...H, group: 'bt' }, '2026-05-12T10:00:00Z'));
      await put(store, 'n3', note('Markers', 'Ferritin = iron stores; vitamin D aim 30', { ...H, group: 'bt' }, '2026-04-02T10:00:00Z'));
      await put(store, 'n4', note('Old test', 'Nothing much', { ...H, group: 'bt' }, '2025-01-02T10:00:00Z'));
      await put(store, 'n5', note('Dental plan', 'Brushes size 3', { ...H, group: 'te' }, '2026-11-20T10:00:00Z'));
      await put(store, 'n6', note('Allergy list', 'Penicillin', { ...H }, '2026-01-06T10:00:00Z'));
      await put(store, 'n7', note('Lost group', 'Ask about vitamin D', { ...H, group: 'gone' }, '2026-12-02T10:00:00Z'));
      await put(store, 'x1', note('Squat cues', 'Vitamin D', { collection: 'health', section: 'fitness' }, '2026-12-01T10:00:00Z'));
      await put(store, 'x2', note('Shopping', 'vitamin D', {}, '2026-12-01T10:00:00Z'));
    },
    <SectionPage section="health" onOpen={onOpen} />,
  );
}

const cardNames = () => screen.getAllByTestId('section-card').map((c) => within(c).getAllByRole('header')[0].props.children);

// Owner, 24 Dec 2026: "move routines to fitness section".
test('Fitness has the routines with their count, out of the way while searching; Health has none', async () => {
  const opened: string[] = [];
  await withRecords(
    async (r) => {
      await r.create('routines', 'routine', 'Legs', { name: 'Legs' });
      await r.create('routines', 'routine', 'Back', { name: 'Back' });
    },
    <SectionPage section="fitness" onOpen={(h) => opened.push(String(h))} />,
  );
  await fireEvent.press(await screen.findByRole('button', { name: 'Routines, 2' }));
  expect(opened).toEqual(['/routines']);
  await fireEvent.changeText(screen.getByLabelText('Search all of Fitness'), 'squat');
  expect(screen.queryByText('Routines')).toBeNull();
  await screen.unmount();
  await open();
  await screen.findByText('Blood test Nov');
  expect(screen.queryByText('Routines')).toBeNull();
});

test('the head names the section and counts its notes and sections', async () => {
  await open();
  expect(await screen.findByText('7 notes, 3 sections')).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Health' })).toBeTruthy();
});

test('cards follow your order, "Not in a section" last, and an empty section still shows', async () => {
  await open();
  await screen.findByText('Blood test Nov');
  expect(cardNames()).toEqual(['Blood tests', 'Teeth', 'Eyes', 'Not in a section']);
  // An unknown group counts as not in a section.
  expect(within(screen.getAllByTestId('section-card')[3]).getByText('Lost group')).toBeTruthy();
  expect(within(screen.getAllByTestId('section-card')[2]).getByText('No notes yet. Tap + to write one.')).toBeTruthy();
});

test('a card shows its 3 newest notes and "1 more", which opens the whole section', async () => {
  await open();
  const blood = () => screen.getAllByTestId('section-card')[0];
  await screen.findByText('Blood test Nov');
  expect(within(blood()).queryByText('Old test')).toBeNull();
  expect(within(blood()).getByText('3 Dec')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('1 more in Blood tests'));
  expect(cardNames()).toEqual(['Blood tests']);
  expect(within(blood()).getByText('Old test')).toBeTruthy();
  await fireEvent.press(screen.getByText('‹ All sections'));
  expect(cardNames()).toHaveLength(4);
});

test('the search looks through titles and text of this section only, grouped by section', async () => {
  await open();
  await screen.findByText('Blood test Nov');
  await fireEvent.changeText(screen.getByLabelText('Search all of Health'), 'vitamin d');
  expect(await screen.findByText('3 notes match')).toBeTruthy();
  expect(cardNames()).toEqual(['Blood tests', 'Not in a section']);
  expect(screen.queryByText('Squat cues')).toBeNull();
  expect(screen.queryByText('Shopping')).toBeNull();
  expect(screen.getByText('Markers')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Search all of Health'), 'zzz');
  expect(await screen.findByText('No notes in Health match.')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Clear search'));
  expect(await screen.findByText('7 notes, 3 sections')).toBeTruthy();
});

test('+ on a card makes a note in that section and opens it', async () => {
  const onOpen = jest.fn();
  const { store } = await open(onOpen);
  await screen.findByText('Dental plan');
  await fireEvent.press(screen.getByLabelText('New note in Teeth'));
  await waitFor(() => expect(onOpen).toHaveBeenCalled());
  const id = String(onOpen.mock.calls[0][0]).replace('/note/', '');
  expect(parseNote((await store.get(id))!.content).extra).toEqual({ collection: 'health', section: 'health', group: 'te' });
});

test('Add section names a new, empty card at the end', async () => {
  await open();
  await screen.findByText('Blood test Nov');
  await fireEvent.press(screen.getByRole('button', { name: 'Add section' }));
  await fireEvent.changeText(screen.getByLabelText('Section name'), 'Vaccinations');
  await fireEvent.press(screen.getByLabelText('Add'));
  await waitFor(() => expect(cardNames()).toEqual(['Blood tests', 'Teeth', 'Eyes', 'Vaccinations', 'Not in a section']));
});

test('⋯ renames and moves a section', async () => {
  await open();
  await screen.findByText('Blood test Nov');
  await fireEvent.press(screen.getByLabelText('Options for Eyes'));
  await fireEvent.press(screen.getByLabelText('Move up'));
  await waitFor(() => expect(cardNames()).toEqual(['Blood tests', 'Eyes', 'Teeth', 'Not in a section']));
  await fireEvent.press(screen.getByLabelText('Options for Teeth'));
  expect(screen.getByLabelText('Move down').props.accessibilityState.disabled).toBe(true);
  await fireEvent.press(screen.getByLabelText('Rename'));
  await fireEvent.changeText(screen.getByLabelText('New name for Teeth'), 'Dentist');
  await fireEvent(screen.getByLabelText('New name for Teeth'), 'submitEditing');
  await waitFor(() => expect(cardNames()).toEqual(['Blood tests', 'Eyes', 'Dentist', 'Not in a section']));
});

test('deleting a section asks first, and its notes move to "Not in a section"', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.[1]?.onPress?.());
  const { store } = await open();
  await screen.findByText('Dental plan');
  await fireEvent.press(screen.getByLabelText('Options for Teeth'));
  await fireEvent.press(screen.getByLabelText('Delete section…'));
  expect(alert.mock.calls[0][1]).toBe('Its 1 note stay, in "Not in a section".');
  await waitFor(() => expect(cardNames()).toEqual(['Blood tests', 'Eyes', 'Not in a section']));
  await waitFor(async () => expect(parseNote((await store.get('n5'))!.content).extra.group).toBeUndefined());
  expect(within(screen.getAllByTestId('section-card')[2]).getByText('Dental plan')).toBeTruthy();
  alert.mockRestore();
});

test('inside a note, Section moves it to another section', async () => {
  const store = createMemoryStore();
  await createSettingsService(store).update({
    noteGroups: {
      'health/jidelnicek': [
        { id: 'sn', name: 'Snídaně' },
        { id: 'ob', name: 'Obědy' },
      ],
    },
  });
  const content = note('Kaše', 'Vločky', { collection: 'health', section: 'jidelnicek' }, '2026-12-10T10:00:00Z');
  await put(store, 'k', content);
  await render(
    <NotesProvider value={{ store, service: createNotesService(store, 'pc') }}>
      <SectionPicker localId="k" content={content} />
    </NotesProvider>,
  );
  await fireEvent.press(await screen.findByLabelText('Section: Not in a section'));
  await fireEvent.press(screen.getByLabelText('Obědy'));
  await waitFor(async () => expect(parseNote((await store.get('k'))!.content).extra.group).toBe('ob'));
});

test('a note outside Health & Fitness gets no Section picker', async () => {
  await withRecords(async () => undefined, <SectionPicker localId="z" content={note('Plain', 'x', {}, '2026-12-10T10:00:00Z')} />);
  expect(screen.queryByText('Section')).toBeNull();
});

test('a note opened from a section uses the shared page width, not the whole window', async () => {
  const NoteScreen = require('../../app/note/[localId]').default;
  const { PAGE_MAX } = require('../../src/ui/pageWidth');
  await withRecords(async () => undefined, <NoteScreen />);
  const box = screen.getByTestId('note-page');
  expect(StyleSheet.flatten(box.props.style)).toEqual(expect.objectContaining({ maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' }));
});

test('#tag in the search picks notes by tag (owner, 17 Dec: tags on notes)', async () => {
  const { store } = await open();
  await screen.findByText('Dental plan');
  await createNotesService(store, 'pc').setTags('n5', ['checkup']);
  await createNotesService(store, 'pc').setTags('n2', ['checkup']);
  await fireEvent.changeText(screen.getByLabelText('Search all of Health'), '#checkup');
  expect(await screen.findByText('2 notes match')).toBeTruthy();
  expect(screen.getByText('Dental plan')).toBeTruthy();
  expect(screen.queryByText('Blood test Nov')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Search all of Health'), '#checkup range');
  expect(await screen.findByText('1 note matches')).toBeTruthy();
  expect(screen.getByText('Blood test May')).toBeTruthy();
});

test('each section has a handle, whose tap opens the same menu as its dots; none while searching or alone', async () => {
  await open();
  await screen.findByText('Blood test Nov');
  expect(screen.getAllByRole('button', { name: /^Move / }).map((x) => x.props.accessibilityLabel)).toEqual([
    'Move Blood tests',
    'Move Teeth',
    'Move Eyes',
  ]);
  await fireEvent.press(screen.getByRole('button', { name: 'Move Teeth' }));
  await fireEvent.press(screen.getByRole('menuitem', { name: 'Move up' }));
  await waitFor(() => expect(cardNames().slice(0, 2)).toEqual(['Teeth', 'Blood tests']));
  await fireEvent.changeText(screen.getByLabelText('Search all of Health'), 'vitamin');
  expect(screen.queryByRole('button', { name: /^Move / })).toBeNull();
});
