// Export to PDF prints a copy of the page's content alone (owner, 24 Dec 2026): no menu, no list beside it, no buttons.
import { act } from 'react';
import { Text } from 'react-native';
import { createRoot } from 'react-dom/client';
import { PageMenu } from '../../src/ui/PageMenu';
import { PageActionsScope } from '../../src/ui/pageActions';
import { usePaper } from '../../src/ui/paper';
import { closePaper, openPaper } from '../../src/ui/printPaper.web';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const paper = () => document.getElementById('kompas-paper');
const shown = () =>
  [...paper()!.querySelectorAll('*')].filter((e) => !e.closest('[style*="display: none"]') && !e.children.length).map((e) => e.textContent);

beforeEach(() => {
  document.body.innerHTML = `
    <div id="root">
      <nav>Menu strip</nav>
      <div>List beside it</div>
      <main role="main">
        <div data-paper="a" style="overflow-y: auto; height: 300px"><div style="padding: 52px">
          <h1>Goulash</h1><p>Beef</p>
          <div role="button" data-print="hide">Add photo</div>
          <div role="button">×</div>
          <div role="button">Open the project</div>
          <input type="text" value="" placeholder="Add a tag" />
        </div></div>
      </main>
    </div>`;
});
afterEach(() => closePaper());

test('the paper holds the content and nothing around it, without its buttons and empty fields', () => {
  openPaper([{ id: 'a', kind: 'content' }]);
  expect(shown()).toEqual(['Goulash', 'Beef', 'Open the project']);
  expect(paper()!.parentElement).toBe(document.body);
});

test('what scrolls on the screen is laid out in full, so a long page fills as many sheets as it needs', () => {
  openPaper([{ id: 'a', kind: 'content' }]);
  const box = paper()!.querySelector<HTMLElement>('[data-paper]')!;
  expect(box.style.overflow).toBe('visible');
  expect(box.style.height).toBe('auto');
  expect((box.firstElementChild as HTMLElement).style.padding).toBe('0px');
});

test('a section with nothing in it is left out with its heading; one with a picture stays', () => {
  document
    .querySelector('[data-paper="a"]')!
    .firstElementChild!.insertAdjacentHTML(
      'beforeend',
      '<section><h2>Steps</h2><textarea></textarea></section><section><h2>Photos</h2><img alt=""><div role="button">+</div></section>',
    );
  openPaper([{ id: 'a', kind: 'content' }]);
  expect(shown()).not.toContain('Steps');
  expect(shown()).toContain('Photos');
  expect(shown()).toContain('Goulash');
});

test('a heading with a button beside it stays with its lines; empty ones among others go', () => {
  document.querySelector('[data-paper="a"]')!.firstElementChild!.insertAdjacentHTML(
    'beforeend',
    `<section><div><h2>Ingredients</h2><div role="button" data-print="hide">Add</div></div><p>Flour</p></section>
     <h2>Why</h2><div><textarea></textarea></div><h2>Measure</h2><div><textarea></textarea></div><section><h2>Projects</h2><p>Garden</p></section>`,
  );
  openPaper([{ id: 'a', kind: 'content' }]);
  const lines = shown().filter(Boolean);
  expect(lines.slice(3)).toEqual(['Ingredients', 'Flour', 'Projects', 'Garden']);
});

test('a field with only an empty line in it is empty, and a heading keeps to its first lines', () => {
  document
    .querySelector('[data-paper="a"]')!
    .firstElementChild!.insertAdjacentHTML(
      'beforeend',
      '<section><h2>Notes</h2><textarea>\n\n </textarea></section><section><div id="head"><h2>Steps</h2></div><div>Peel</div></section>',
    );
  openPaper([{ id: 'a', kind: 'content' }]);
  expect(shown()).not.toContain('Notes');
  expect(paper()!.querySelector('#head')!.classList).toContain('kompas-with-next');
});

test('a coloured cell of a chart is not a button to leave out', () => {
  document.querySelector('[data-paper="a"]')!.insertAdjacentHTML('beforeend', '<div role="button" id="cell"></div>');
  openPaper([{ id: 'a', kind: 'content' }]);
  expect(paper()!.querySelector<HTMLElement>('#cell')!.style.display).toBe('');
});

test('typed text is printed as text, all of it', () => {
  const area = document.createElement('textarea');
  area.value = 'First line\nSecond line';
  document.querySelector('[data-paper="a"]')!.append(area);
  openPaper([{ id: 'a', kind: 'content' }]);
  expect(paper()!.querySelector('textarea')).toBeNull();
  expect(paper()!.textContent).toContain('First line\nSecond line');
});

test('a page open inside another one is printed alone', () => {
  document.querySelector('[data-paper="a"]')!.insertAdjacentHTML('beforeend', '<div data-paper="b"><p>Budget</p></div>');
  openPaper([
    { id: 'a', kind: 'whole' },
    { id: 'b', kind: 'whole' },
  ]);
  expect(shown()).toEqual(['Budget']);
});

test('closing takes the paper away; with nothing to print there is none', () => {
  openPaper([{ id: 'a', kind: 'content' }]);
  closePaper();
  expect(paper()).toBeNull();
  openPaper([{ id: 'gone', kind: 'content' }]);
  expect(paper()).toBeNull();
});

function Page({ on, label }: { on?: boolean; label?: string }) {
  return <Text {...usePaper('content', { on, label })}>Goulash</Text>;
}
const exports = async (page: React.ReactNode, under?: React.ReactNode) => {
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <>
        <PageActionsScope>{under}</PageActionsScope>
        <PageActionsScope>
          {page}
          <PageMenu />
        </PageActionsScope>
      </>,
    ),
  );
  await act(async () => document.querySelector<HTMLElement>('[aria-label="Page options"]')!.click());
  const names = [...document.querySelectorAll('[role=menuitem]')].map((e) => e.getAttribute('aria-label')!).filter((n) => /PDF/.test(n));
  await act(async () => root.unmount());
  return names;
};

test('Export to PDF is in the menu only where the open page can be printed', async () => {
  expect(await exports(<Page />)).toEqual(['Export to PDF…']);
  expect(await exports(<Page on={false} />, <Page />)).toEqual([]);
  expect(await exports(<Page label="Export To buy to PDF…" />)).toEqual(['Export To buy to PDF…']);
});
