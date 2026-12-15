import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Attachment } from '../../src/files/attachments';
import type { FilesClient } from '../../src/files/filesClient';
import { strToU8, zipSync } from 'fflate';

jest.mock('../../src/ui/useTheme', () => ({
  useTheme: () => ({ dark: false, ink: '#111', mute: '#666', line: '#ddd', fill: '#06c', danger: '#d00' }),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports -- jsdom has no TextEncoder; Node's is used
const { TextEncoder, TextDecoder } = require('util');
Object.assign(globalThis, { TextEncoder, TextDecoder });
// eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded after TextEncoder exists (postal-mime needs it)
const { FileViewer } = require('../../src/files/FileViewer.web') as typeof import('../../src/files/FileViewer.web');
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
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
