import * as yaml from 'yaml';
import { forgetHeaders, parseNote, splitFrontmatter } from '../../src/model/note';

jest.mock('yaml', () => {
  const real = jest.requireActual('yaml');
  return { ...real, parse: jest.fn(real.parse) };
});
const parse = yaml.parse as unknown as jest.Mock;

beforeEach(() => {
  forgetHeaders();
  parse.mockClear();
});

const note = (body: string) => `---\nid: A\ntype: task\nsteps:\n  - text: one\n    done: false\n---\n${body}`;

it('the same header is parsed once, whatever the text below it', () => {
  parseNote(note('a'));
  splitFrontmatter(note('b'));
  expect(parseNote(note('c'))).toMatchObject({ id: 'A', body: 'c' });
  expect(parse).toHaveBeenCalledTimes(1);
});

it('changing what one caller got does not change what the next one gets', () => {
  const first = parseNote(note('a'));
  (first.extra.steps as { done: boolean }[])[0].done = true;
  (splitFrontmatter(note('a'))!.fields.steps as unknown[]).push('x');
  expect(parseNote(note('a')).extra).toEqual({ steps: [{ text: 'one', done: false }] });
});

it('a header that is not readable stays unreadable', () => {
  const bad = '---\na: [1\n---\nbody';
  expect(splitFrontmatter(bad)).toBeNull();
  expect(splitFrontmatter(bad)).toBeNull();
  expect(parseNote(bad).body).toBe(bad);
  expect(parse).toHaveBeenCalledTimes(1);
});

it('forgetHeaders drops everything kept (closing Private)', () => {
  parseNote(note('a'));
  forgetHeaders();
  parseNote(note('a'));
  expect(parse).toHaveBeenCalledTimes(2);
});
