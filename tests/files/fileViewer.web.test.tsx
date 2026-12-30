import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Attachment } from '../../src/files/attachments';
import type { FilesClient } from '../../src/files/filesClient';
import { strToU8, zipSync } from 'fflate';

const mockSize = { width: 1400 };
jest.mock('../../src/ui/useTheme', () => ({
  useTheme: () => ({ dark: false, ink: '#111', mute: '#666', line: '#ddd', fill: '#06c', danger: '#d00' }),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports -- jsdom has no TextEncoder; Node's is used
const { TextEncoder, TextDecoder } = require('util');
Object.assign(globalThis, { TextEncoder, TextDecoder });
// eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded after TextEncoder exists (postal-mime needs it)
const { FileViewer } = require('../../src/files/FileViewer.web') as typeof import('../../src/files/FileViewer.web');
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
jest.mock('../../src/ui/useWindowSize', () => ({ pageZoom: () => 1, useRealWindowSize: () => ({ width: mockSize.width, height: 800 }) }));
URL.createObjectURL = jest.fn(() => 'blob:x');
URL.revokeObjectURL = jest.fn();

const file = (name: string): Attachment => ({ key: name, name, path: `files/tasks/T1/${name}`, size: 1234, added: '2026-12-15' });
const eml =
  'From: Jana <jana@example.com>\r\nTo: sam@example.com\r\nSubject: Offer\r\nContent-Type: text/html\r\n\r\n<p>Hi<script>alert(1)</script></p>';
const content: Record<string, string> = { 'a.csv': 'name;qty\nbolt;4\n', 'b.json': '{"a":1}', 'c.eml': eml };

const client = (): FilesClient => ({
  upload: jest.fn(),
  fetchBlob: jest.fn(async (p: string) => {
    const name = p.split('/').pop()!;
    if (name.endsWith('.xlsx')) return { size: 9, type: '', arrayBuffer: async () => workbook().buffer } as unknown as Blob;
    const text = content[name] ?? 'x';
    return {
      size: text.length,
      type: '',
      text: async () => text,
      arrayBuffer: async () => new TextEncoder().encode(text).buffer,
    } as unknown as Blob;
  }),
  webUrl: jest.fn(),
  thumbnail: jest.fn(),
  preview: jest.fn(async () => 'https://onedrive/preview.jpg'),
  remove: jest.fn(),
});

const workbook = () =>
  zipSync({
    'xl/workbook.xml': strToU8(
      '<workbook xmlns:r="r"><sheets><sheet name="Offer" r:id="a"/><sheet name="Prices" r:id="b"/></sheets></workbook>',
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<Relationships><Relationship Id="a" Target="worksheets/sheet1.xml"/><Relationship Id="b" Target="worksheets/sheet2.xml"/></Relationships>',
    ),
    'xl/worksheets/sheet1.xml': strToU8(
      '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Item</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Pump</t></is></c></row></sheetData></worksheet>',
    ),
    'xl/worksheets/sheet2.xml': strToU8(
      '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Price</t></is></c></row><row r="2"><c r="A2"><v>120</v></c></row></sheetData></worksheet>',
    ),
  });

let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
});

const flush = () => act(async () => new Promise((r) => setTimeout(r, 0)));
const key = (k: string) => act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: k })));

test('a CSV shows as a table, the arrow keys step to the next file, Esc closes', async () => {
  const files = [file('a.csv'), file('b.json'), file('d.docx')];
  let index = 0;
  const onClose = jest.fn();
  const draw = () =>
    root.render(
      <FileViewer
        files={files}
        index={index}
        client={client()}
        onIndex={(i) => ((index = i), draw())}
        onClose={onClose}
        onRemove={jest.fn()}
        onOneDrive={jest.fn()}
      />,
    );
  act(draw);
  await flush();
  expect(document.querySelector('[role=dialog]')!.textContent).toContain('1 of 3');
  expect([...document.querySelectorAll('th')].map((x) => x.textContent)).toEqual(['name', 'qty']);
  expect([...document.querySelectorAll('td')].map((x) => x.textContent)).toEqual(['bolt', '4']);
  key('ArrowRight');
  await flush();
  expect(document.querySelector('pre')!.textContent).toBe('{\n  "a": 1\n}');
  key('ArrowRight');
  await flush();
  expect(document.body.textContent).toContain('Word document');
  expect(document.body.textContent).toContain('Open in OneDrive');
  key('Escape');
  expect(onClose).toHaveBeenCalled();
});

test('an e-mail shows its header and its body in a sandboxed frame without scripts', async () => {
  act(() =>
    root.render(
      <FileViewer
        files={[file('c.eml')]}
        index={0}
        client={client()}
        onIndex={jest.fn()}
        onClose={jest.fn()}
        onRemove={jest.fn()}
        onOneDrive={jest.fn()}
      />,
    ),
  );
  await flush();
  await flush();
  expect(document.body.textContent).toContain('Offer');
  expect(document.body.textContent).toContain('Jana <jana@example.com>');
  const frame = document.querySelector('iframe[title=Message]') as HTMLIFrameElement;
  expect(frame.getAttribute('sandbox')).toBe('allow-popups allow-popups-to-escape-sandbox');
  expect(frame.getAttribute('srcdoc')).toContain('<p>Hi</p>');
  expect(frame.getAttribute('srcdoc')).not.toContain('<script');
});

test("HEIC on the PC shows OneDrive's JPEG picture of it; the bin asks to remove the file", async () => {
  const onRemove = jest.fn();
  const c = client();
  act(() =>
    root.render(
      <FileViewer
        files={[file('p.heic')]}
        index={0}
        client={c}
        onIndex={jest.fn()}
        onClose={jest.fn()}
        onRemove={onRemove}
        onOneDrive={jest.fn()}
      />,
    ),
  );
  await flush();
  expect(c.fetchBlob).not.toHaveBeenCalled();
  expect(document.querySelector('img')!.getAttribute('src')).toBe('https://onedrive/preview.jpg');
  act(() => (document.querySelector('[aria-label="Remove file"]') as HTMLButtonElement).click());
  expect(onRemove).toHaveBeenCalledWith(file('p.heic'));
});

test('an Excel workbook shows its first sheet as a table, and a tab switches sheets', async () => {
  act(() =>
    root.render(
      <FileViewer
        files={[file('q.xlsx')]}
        index={0}
        client={client()}
        onIndex={jest.fn()}
        onClose={jest.fn()}
        onRemove={jest.fn()}
        onOneDrive={jest.fn()}
      />,
    ),
  );
  await flush();
  const cells = () => [...document.querySelectorAll('th, td')].map((x) => x.textContent);
  expect(cells()).toEqual(['Item', 'Pump']);
  const tab = [...document.querySelectorAll('[role=tab]')].find((x) => x.textContent === 'Prices') as HTMLButtonElement;
  expect(tab.getAttribute('aria-selected')).toBe('false');
  act(() => tab.click());
  expect(cells()).toEqual(['Price', '120']);
  expect(tab.getAttribute('aria-selected')).toBe('true');
});

// ---------- pictures on the phone: swipe, zoom, and a top row that fits (owner, 31 Dec 2026) ----------
const pointer = (el: EventTarget, type: string, x: number, id = 1, y = 100) =>
  act(async () => {
    const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
    for (const [k, value] of Object.entries({ pointerId: id, pointerType: 'touch', isPrimary: id === 1 }))
      Object.defineProperty(e, k, { value });
    el.dispatchEvent(e);
  });
const film = () => document.querySelector('[data-testid=film]') as HTMLElement;
const label = (l: string) => document.querySelector(`[aria-label="${l}"]`) as HTMLButtonElement | null;
const head = () => document.querySelector('[role=dialog] header')!.textContent!;
async function open(names: string[], width = 390) {
  mockSize.width = width;
  jest
    .spyOn(Element.prototype, 'getBoundingClientRect')
    .mockReturnValue({ left: 0, top: 0, width: 400, height: 600, right: 400, bottom: 600 } as DOMRect);
  const files = names.map(file);
  const c = { ...client(), preview: jest.fn(async (p: string) => `https://onedrive/small-${p.split('/').pop()}`) };
  const onRemove = jest.fn();
  let index = 0;
  const draw = () =>
    root.render(
      <FileViewer
        files={files}
        index={index}
        client={c}
        onIndex={(i) => ((index = i), draw())}
        onClose={jest.fn()}
        onRemove={onRemove}
        onOneDrive={jest.fn()}
      />,
    );
  act(draw);
  await flush();
  await flush();
  return { c, onRemove };
}
const swipe = async (from: number, to: number) => {
  await pointer(film(), 'pointerdown', from);
  await pointer(film(), 'pointermove', (from + to) / 2);
  await pointer(film(), 'pointermove', to);
  await pointer(film(), 'pointerup', to);
  await act(async () => new Promise((r) => setTimeout(r, 350)));
};
afterEach(() => {
  jest.restoreAllMocks();
  mockSize.width = 1400;
});

test('a swipe goes to the next picture, which is there before the finger lifts; the last one springs back', async () => {
  await open(['a.jpg', 'b.jpg']);
  expect(film().querySelector('img[src="https://onedrive/small-b.jpg"]')).not.toBeNull();
  await swipe(350, 100);
  expect(head()).toContain('2 of 2');
  await swipe(350, 100);
  expect(head()).toContain('2 of 2');
  await swipe(100, 350);
  expect(head()).toContain('1 of 2');
});

test('two taps zoom in, and then a finger moves the picture instead of changing it; one tap does nothing', async () => {
  await open(['a.jpg', 'b.jpg']);
  const pic = () => document.querySelector('[data-testid=picture]') as HTMLElement;
  Object.defineProperties(pic(), { naturalWidth: { value: 800 }, naturalHeight: { value: 600 } });
  const tap = async () => {
    await pointer(film(), 'pointerdown', 200);
    await pointer(film(), 'pointerup', 200);
    await act(async () => film().click());
  };
  await tap();
  expect(pic().style.transform).not.toContain('scale(2.5)');
  await tap();
  expect(pic().style.transform).toContain('scale(2.5)');
  await swipe(350, 100);
  expect(head()).toContain('1 of 2');
  expect(pic().style.transform).toContain('scale(2.5)');
});

test('phone: the name is there and the rest is in one menu; a file that can’t be swiped keeps ‹ and ›', async () => {
  const { onRemove } = await open(['a.jpg', 'b.csv']);
  expect(label('Next file')).toBeNull();
  expect(document.body.textContent).not.toContain('Download');
  await act(async () => label('More for this file')!.click());
  const items = () => [...document.querySelectorAll('[role=menuitem]')].map((x) => x.textContent);
  expect(items()).toEqual(['Next file', 'Previous file', 'Download', 'Open in OneDrive', 'Remove']);
  act(() => void document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  expect(items()).toEqual([]);
  await act(async () => label('More for this file')!.click());
  await act(async () => ([...document.querySelectorAll('[role=menuitem]')][4] as HTMLElement).click());
  expect(onRemove).toHaveBeenCalledWith(file('a.jpg'));
  await swipe(350, 100);
  await flush();
  expect(head()).toContain('2 of 2');
  expect(head()).not.toContain('2026-12-15'); // no room for the date beside ‹ and ›
  expect(label('Next file')).not.toBeNull();
});

test('PC: the buttons stay where they were', async () => {
  await open(['a.jpg', 'b.jpg'], 1400);
  expect(label('Next file')).not.toBeNull();
  expect(label('Remove file')).not.toBeNull();
  expect(label('More for this file')).toBeNull();
});
