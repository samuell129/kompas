// Stage 7: the pure rules of the collections (inventory 0–6).
import {
  bookState,
  cleanUrl,
  difficultyOf,
  entKind,
  entState,
  entStatus,
  genreCounts,
  gpsOf,
  gradientOf,
  minutesOf,
  ratingOf,
  recipeLine,
  valueLabel,
  regionName,
  regionsOf,
  sortCategories,
  tagsOf,
  toolCategory,
  withBookState,
  withEntKind,
  type EntItem,
  type Place,
  type Recipe,
} from '../../src/collections/collectionsModel';

test('ratings read numbers, "4/5" and stars, kept between 0 and 5', () => {
  expect(ratingOf(4)).toBe(4);
  expect(ratingOf('4/5')).toBe(4);
  expect(ratingOf('★★★')).toBe(3);
  expect(ratingOf(9)).toBe(5);
  expect(ratingOf(undefined)).toBe(0);
});

test('minutes read "30", "30 min", "1 h 30 min", "1,5 h" and "2 hod"', () => {
  expect(minutesOf('30')).toBe(30);
  expect(minutesOf('30 min')).toBe(30);
  expect(minutesOf('1 h 30 min')).toBe(90);
  expect(minutesOf('1,5 h')).toBe(90);
  expect(minutesOf('2 hod')).toBe(120);
  expect(minutesOf('')).toBe(0);
});

test('GPS reads text or a list and refuses impossible values', () => {
  expect(gpsOf('49.0281, 13.7766')).toEqual({ lat: 49.0281, lon: 13.7766 });
  expect(gpsOf([50, 14])).toEqual({ lat: 50, lon: 14 });
  expect(gpsOf('120, 14')).toBeUndefined();
  expect(gpsOf('abc')).toBeUndefined();
});

test('the same title always gets the same gradient', () => {
  expect(gradientOf('Sapiens')).toEqual(gradientOf('Sapiens'));
});

test('a book is read with přečteno or a finished date, reading with čtu or a started date', () => {
  expect(bookState({ status: 'přečteno' })).toBe('read');
  expect(bookState({ finished: '2026-12-01' })).toBe('read');
  expect(bookState({ status: 'čtu' })).toBe('reading');
  expect(bookState({ started: '2026-12-01' })).toBe('reading');
  expect(bookState({ status: 'chci číst' })).toBe('want');
});

test('choosing a book status fills and clears the dates', () => {
  const reading = withBookState({}, 'reading', '2026-12-17');
  expect(reading).toEqual({ status: 'čtu', started: '2026-12-17' });
  const read = withBookState(reading, 'read', '2026-12-20');
  expect(read).toEqual({ status: 'přečteno', started: '2026-12-17', finished: '2026-12-20' });
  expect(withBookState(read, 'reading', '2026-12-21')).toEqual({ status: 'čtu', started: '2026-12-17' });
  expect(withBookState(read, 'want', '2026-12-21')).toEqual({ status: 'chci číst' });
});

test('difficulty reads the Czech words, numbers and English', () => {
  expect(difficultyOf('Snadné')).toBe('Snadné');
  expect(difficultyOf(2)).toBe('Střední');
  expect(difficultyOf('hard')).toBe('Náročné');
  expect(difficultyOf('')).toBeUndefined();
});

test('food categories keep their order; a recipe line says time, difficulty and servings', () => {
  expect(sortCategories(['Kristina', 'zzz', 'breakfast', 'dessert'])).toEqual(['breakfast', 'dessert', 'Kristina', 'zzz']);
  const r = { minutes: 25, difficulty: 'Snadné', servings: '4' } as Recipe;
  expect(recipeLine(r)).toBe('25 min · Easy · 4 servings');
  expect(recipeLine({ ...r, servings: '6' })).toBe('25 min · Easy · 6 servings');
  expect(recipeLine({ ...r, servings: '1' })).toBe('25 min · Easy · 1 serving');
  expect(recipeLine({} as Recipe)).toBe('Add time and difficulty');
});

test('entertainment kind and status, and switching kind keeps what the status means', () => {
  expect(entKind({ kind: 'seriál' })).toBe('series');
  expect(entKind({ artist: 'Radiohead' })).toBe('album');
  expect(entKind({})).toBe('film');
  expect(entState({ status: 'viděno' })).toBe('done');
  expect(entState({ status: 'sleduji' })).toBe('watching');
  expect(entStatus('album', 'done')).toBe('poslechnuto');
  expect(withEntKind({ kind: 'seriál', status: 'viděno' }, 'album')).toEqual({ kind: 'album', status: 'poslechnuto' });
  expect(withEntKind({ kind: 'seriál', status: 'sleduji' }, 'film')).toEqual({ kind: 'film', status: 'chci vidět' });
});

test('genres count across items, most first', () => {
  const items = [{ genres: ['drama', 'komedie'] }, { genres: ['drama'] }] as EntItem[];
  expect(genreCounts(items)).toEqual([
    { genre: 'drama', n: 2 },
    { genre: 'komedie', n: 1 },
  ]);
});

test('regions count places and visits; names read nicely', () => {
  const places = [
    { region: 'ŠUMAVA', visited: true },
    { region: 'ŠUMAVA', visited: false },
    { region: 'JESENÍKY', visited: false },
    { visited: true },
  ] as Place[];
  expect(regionsOf(places)).toEqual([
    { name: 'JESENÍKY', places: 1, visited: 0 },
    { name: 'ŠUMAVA', places: 2, visited: 1 },
  ]);
  expect(regionName('ČESKÉ ŠVÝCARSKO')).toBe('České švýcarsko');
});

test('tool addresses lose tracking parameters; Claude clips become Claude skills', () => {
  expect(cleanUrl('https://x.com/a?utm_source=y&id=3&fbclid=z')).toBe('https://x.com/a?id=3');
  expect(toolCategory({}, 'Claude plugin for docs')).toBe('Claude skills');
  expect(toolCategory({ category: 'AI' }, 'Claude skill')).toBe('AI');
  expect(toolCategory({}, 'Figma')).toBeUndefined();
});

test('tags read a list or text, without # and in lower case', () => {
  expect(tagsOf(['#Věda', 'spánek'])).toEqual(['věda', 'spánek']);
  expect(tagsOf('#věda, #Vesmír')).toEqual(['věda', 'vesmír']);
});

test('Czech values are shown in English; the files keep the Czech word', () => {
  expect(valueLabel('Náročné')).toBe('Hard');
  expect(valueLabel('chci číst')).toBe('Want to read');
  expect(valueLabel('viděno')).toBe('Watched');
  expect(valueLabel('pro děti')).toBe('For kids');
  expect(valueLabel('Kristina')).toBe('Kristina');
});
