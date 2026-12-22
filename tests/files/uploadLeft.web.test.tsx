// An upload goes on after its page is left. One that fails then has no row to say so: the app's notice does.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { FilesSection } from '../../src/files/FilesSection';
import type { FilesClient } from '../../src/files/filesClient';
import { dismissFailed, useNotices } from '../../src/ui/notice';

// react-native-svg asks for it on the web; no picture is drawn here.
jest.mock('@react-native/assets-registry/registry', () => ({ getAssetByID: () => undefined }), { virtual: true });

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Said() {
  return <p>{JSON.stringify(useNotices())}</p>;
}

test.each([true, false])('an upload that fails is told, page left: %s', async (left) => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  let fail: (e: Error) => void = () => undefined;
  const client = { upload: jest.fn(() => new Promise<never>((_r, no) => (fail = no))) } as unknown as FilesClient;
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const files = <FilesSection owner="tasks" id="T1" fields={{}} client={client} onChange={async () => undefined} />;
  await act(async () => root.render([<Said key="s" />, <div key="f">{files}</div>]));
  const drop = new Event('drop', { bubbles: true, cancelable: true });
  Object.assign(drop, { dataTransfer: { types: ['Files'], files: [new File(['x'], 'offer.pdf')] } });
  await act(async () => void host.querySelector('[aria-label="Add a file"]')!.dispatchEvent(drop));
  expect(client.upload).toHaveBeenCalledTimes(1);
  if (left) await act(async () => root.render([<Said key="s" />]));
  await act(async () => fail(new Error('Offline')));
  const said = host.querySelector('p')!.textContent!;
  if (left) expect(said).toContain('offer.pdf not uploaded');
  else expect(said).not.toContain('offer.pdf');
  await act(async () => {
    dismissFailed();
    root.unmount();
  });
});
