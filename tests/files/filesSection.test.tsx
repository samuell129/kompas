import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, Linking } from 'react-native';
import { FilesSection, uploadOne } from '../../src/files/FilesSection';
import type { FilesClient } from '../../src/files/filesClient';
import { withFile, type Attachment } from '../../src/files/attachments';
import type { RecordFields } from '../../src/records/records';

const fakeClient = (over: Partial<FilesClient> = {}): FilesClient => ({
  upload: jest.fn(async (folder, f) => ({ name: f.name, path: `${folder}/${f.name}`, size: f.size })),
  fetchBlob: jest.fn(),
  webUrl: jest.fn(async () => 'https://onedrive.live.com/view'),
  thumbnail: jest.fn(async () => null),
  remove: jest.fn(async () => undefined),
  ...over,
});

const pdf: Attachment = { key: 'a', name: 'invoice.pdf', path: 'files/tasks/T1/invoice.pdf', size: 482113, added: '2026-12-15' };

function Harness({ client, start }: { client: FilesClient; start: RecordFields }) {
  const React = require('react');
  const [fields, setFields] = React.useState(start);
  return (
    <FilesSection
      owner="tasks"
      id="T1"
      fields={fields}
      client={client}
      onChange={async (fn: (f: RecordFields) => RecordFields) => setFields(fn)}
    />
  );
}

test('lists each file with its size and date, and opens it in OneDrive on the phone app', async () => {
  const client = fakeClient();
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await render(<Harness client={client} start={withFile({}, pdf)} />);
  expect(screen.getByText('invoice.pdf')).toBeTruthy();
  expect(screen.getByText('471 KB · 2026-12-15')).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Open invoice.pdf' })));
  expect(client.webUrl).toHaveBeenCalledWith('files/tasks/T1/invoice.pdf');
  expect(open).toHaveBeenCalledWith('https://onedrive.live.com/view');
});

test('removing a file asks first, deletes it in OneDrive, then takes it off the list', async () => {
  const client = fakeClient();
  const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.[1]?.onPress?.());
  await render(<Harness client={client} start={withFile({}, pdf)} />);
  await fireEvent.press(screen.getByRole('button', { name: 'More for invoice.pdf' }));
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Remove file' })));
  expect(alert).toHaveBeenCalled();
  expect(client.remove).toHaveBeenCalledWith('files/tasks/T1/invoice.pdf');
  expect(screen.queryByText('invoice.pdf')).toBeNull();
});

test('a failed removal keeps the file on the list and says why', async () => {
  const client = fakeClient({ remove: jest.fn(async () => Promise.reject(new Error('Offline'))) });
  jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.[1]?.onPress?.());
  await render(<Harness client={client} start={withFile({}, pdf)} />);
  await fireEvent.press(screen.getByRole('button', { name: 'More for invoice.pdf' }));
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Remove file' })));
  expect(screen.getByText('invoice.pdf')).toBeTruthy();
  expect(screen.getByText(/Could not remove invoice.pdf/)).toBeTruthy();
});

test('an uploaded file is added to the record only after OneDrive has it', async () => {
  const client = fakeClient();
  let fields: RecordFields = {};
  const file = Object.assign(new Blob(['x']), { name: 'photo.heic' });
  await uploadOne(
    client,
    'files/tasks/T1',
    file,
    '2026-12-15',
    async (fn) => void (fields = fn(fields)),
    () => undefined,
  );
  const saved = Object.values(fields)[0];
  expect(saved).toEqual({ name: 'photo.heic', path: 'files/tasks/T1/photo.heic', size: 1, added: '2026-12-15' });

  const failing = fakeClient({ upload: jest.fn(async () => Promise.reject(new Error('Offline'))) });
  fields = {};
  await expect(
    uploadOne(
      failing,
      'files/tasks/T1',
      file,
      '2026-12-15',
      async (fn) => void (fields = fn(fields)),
      () => undefined,
    ),
  ).rejects.toThrow();
  expect(fields).toEqual({});
});

test('deleting a task or project deletes its files folder, but only when it had files', async () => {
  const { forgetFiles } = require('../../src/files/FilesSection');
  const client = fakeClient();
  await forgetFiles(client, 'projects', 'P1', {});
  expect(client.remove).not.toHaveBeenCalled();
  await forgetFiles(client, 'projects', 'P1', withFile({}, pdf));
  expect(client.remove).toHaveBeenCalledWith('files/projects/P1');
  const failing = fakeClient({ remove: jest.fn(async () => Promise.reject(new Error('Offline'))) });
  await expect(forgetFiles(failing, 'tasks', 'T1', withFile({}, pdf))).resolves.toBeUndefined();
});
