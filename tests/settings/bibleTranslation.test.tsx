// Settings: the Bible translation the verse of the day comes in.
import { act, fireEvent, screen } from '@testing-library/react-native';
import { BibleEditor } from '../../src/settings/ListEditor';
import { createSettingsService } from '../../src/settings/sharedSettings';
import { BIBLE_TRANSLATIONS, translationName } from '../../src/settings/bibleTranslations';
import { withRecords } from '../tasks/fixtures';

test('Czech, Slovak and English translations are offered; picking one saves its bible.com number', async () => {
  const { store } = await withRecords(async () => undefined, <BibleEditor />);
  expect(screen.getByRole('radio', { name: 'Český studijní překlad (CSP)', checked: true })).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Slovenský ekumenický preklad (SEB)' })).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'New International Version (NIV)' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Bible, překlad 21. století (Bible21)' }));
  await act(async () => undefined);
  expect((await createSettingsService(store).get()).verseTranslation).toBe('15');
  expect(screen.getByRole('radio', { name: 'Bible, překlad 21. století (Bible21)', checked: true })).toBeTruthy();
});

test('every translation has a number, and an unknown number still gets a name', () => {
  expect(BIBLE_TRANSLATIONS.every((x) => /^\d+$/.test(x.id))).toBe(true);
  expect(translationName('509')).toBe('CSP');
  expect(translationName('9999')).toBe('bible.com 9999');
});
