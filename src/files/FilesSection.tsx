// The Files section of a task or project (docs/superpowers/specs/2026-12-15-attachments-design.md):
// add files (web: picker or drop), list them, open one on tap in the viewer (FileViewer.web.tsx; the phone
// app uses OneDrive's viewer), and Download / Open in OneDrive / Remove file (with Undo) from its menu.
// The files live in OneDrive; the record keeps only their list.
import { SymbolView } from 'expo-symbols';
import { Suspense, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Image, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Unauthorized } from '../auth/types';
import { Offline } from '../graph/GraphClient';
import { newUlid } from '../model/note';
import type { RecordFields } from '../records/records';
import { Card } from '../ui/Card';
import { tellFailed } from '../ui/notice';
import { UndoToast } from '../ui/UndoToast';
import { Button } from '../ui/controls';
import { useTheme } from '../ui/useTheme';
import { fileKind, filesFolder, filesOf, openWay, sizeLabel, withFile, withoutFile, type Attachment } from './attachments';
import type { FilesClient, NamedBlob } from './filesClient';
import { FileViewer } from './fileViewerLoader';
import { refusedUpload, safeName, viewKind } from './viewKind';
import { NOT_PRINTED } from '../ui/paper';

type Change = (fn: (f: RecordFields) => RecordFields) => Promise<void>;

/** Uploads one file and only then adds it to the record, so a failed upload leaves nothing behind. */
export async function uploadOne(
  client: FilesClient,
  folder: string,
  file: NamedBlob,
  today: string,
  onChange: Change,
  onProgress: (fraction: number) => void,
): Promise<void> {
  if (refusedUpload(file.name)) throw new Error(`${file.name}: Kompas doesn't keep programs or scripts.`);
  const name = safeName(file.name);
  const named: NamedBlob = name === file.name ? file : Object.assign(file.slice(0, file.size, file.type), { name });
  const up = await client.upload(folder, named, onProgress);
  const a: Attachment = { key: newUlid().toLowerCase(), name: up.name, path: up.path, size: up.size, added: today };
  await onChange((f) => withFile(f, a));
}

/** Why an upload failed, in plain words for the failed row. */
export function uploadReason(e: unknown): string {
  if (e instanceof Offline) return 'no internet connection';
  if (e instanceof Unauthorized) return 'signed out, sign in again in Settings';
  if (!(e instanceof Error)) return 'something went wrong';
  const code = Number(/^OneDrive said (\d{3})/.exec(e.message)?.[1]);
  if (!code) return e.message || 'something went wrong';
  if (code === 507) return 'your OneDrive is full';
  if (code === 429 || code === 503) return 'OneDrive is busy, try again in a minute';
  if (code < 500) return `OneDrive refused it (${code})`;
  return `OneDrive had a problem (${code})`;
}

const isIOS = () =>
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

const TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
};
const typeOf = (name: string) => TYPES[name.toLowerCase().split('.').pop() ?? ''] ?? 'application/octet-stream';

const ICONS = {
  pdf: { ios: 'doc.richtext', web: 'picture_as_pdf' },
  image: { ios: 'photo', web: 'image' },
  email: { ios: 'envelope', web: 'mail' },
  other: { ios: 'doc', web: 'description' },
} as const;

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

interface Row {
  id: string;
  file: NamedBlob;
  fraction: number;
  failed?: boolean;
  reason?: string;
}

export function FilesSection({
  owner,
  id,
  fields,
  client,
  onChange,
}: {
  owner: 'tasks' | 'projects';
  id: string;
  fields: RecordFields;
  client: FilesClient;
  onChange: Change;
}) {
  const t = useTheme();
  const files = useMemo(() => filesOf(fields), [fields]);
  const folder = filesFolder(owner, id);
  const [rows, setRows] = useState<Row[]>([]);
  const [menu, setMenu] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [viewing, setViewing] = useState<number | null>(null);
  const [removing, setRemoving] = useState<Attachment | null>(null);
  const web = Platform.OS === 'web';
  const shown = useMemo(() => files.filter((a) => a.key !== removing?.key), [files, removing]);

  const patch = (rowId: string, p: Partial<Row> | null) =>
    setRows((rs) => (p === null ? rs.filter((r) => r.id !== rowId) : rs.map((r) => (r.id === rowId ? { ...r, ...p } : r))));

  // An upload goes on after its page is left; one that fails then has no row to say so.
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const send = async (row: Row) => {
    patch(row.id, { failed: false, fraction: 0 });
    try {
      await uploadOne(client, folder, row.file, today(), onChange, (fraction) => patch(row.id, { fraction }));
      patch(row.id, null);
    } catch (e) {
      if (!here.current) return tellFailed(`${row.file.name} not uploaded: ${uploadReason(e)}`, e, `upload:${row.id}`);
      patch(row.id, { failed: true, reason: uploadReason(e) });
      if (e instanceof Error && /250 MB|programs or scripts/.test(e.message)) {
        patch(row.id, null);
        setError(e.message);
      }
    }
  };

  const add = async (list: NamedBlob[]) => {
    setError('');
    const fresh = list.map((file) => ({ id: newUlid(), file, fraction: 0 }));
    setRows((rs) => [...rs, ...fresh]);
    for (const row of fresh) await send(row); // one at a time: a phone on mobile data copes better
  };

  const pick = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.onchange = () => void add(Array.from(input.files ?? []));
    input.click();
  };

  // PC: files dropped anywhere on the section are added.
  const dropRef = useRef<ComponentRef<typeof View>>(null);
  const addRef = useRef(add);
  useEffect(() => {
    addRef.current = add;
  });
  const [over, setOver] = useState(false);
  useEffect(() => {
    const el = dropRef.current as unknown as HTMLElement | null;
    if (!web || !el?.addEventListener) return;
    const onOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      setOver(true);
    };
    const onLeave = () => setOver(false);
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      setOver(false);
      const list = Array.from(e.dataTransfer?.files ?? []);
      if (list.length) void addRef.current(list);
    };
    el.addEventListener('dragover', onOver);
    el.addEventListener('dragleave', onLeave);
    el.addEventListener('drop', onDrop);
    return () => {
      el.removeEventListener('dragover', onOver);
      el.removeEventListener('dragleave', onLeave);
      el.removeEventListener('drop', onDrop);
    };
  }, [web]);

  // Web: the viewer, except a PDF on the iPhone, which shows only its first page in a frame.
  const tap = (a: Attachment) => {
    if (web && !(isIOS() && viewKind(a.name) === 'pdf')) {
      setError('');
      setMenu(null);
      setViewing(shown.findIndex((x) => x.key === a.key));
    } else void open(a);
  };

  // A tab is opened at the tap itself (browsers block one opened after a wait), then pointed at the file.
  const open = async (a: Attachment, how = openWay(a.name, { web, ios: isIOS() })) => {
    setError('');
    setMenu(null);
    const tab = web && how !== 'download' ? window.open('', '_blank') : null;
    try {
      if (how === 'onedrive') {
        const url = await client.webUrl(a.path);
        if (tab) tab.location.href = url;
        else if (web) window.open(url, '_blank');
        else await Linking.openURL(url);
        return;
      }
      const blob = await client.fetchBlob(a.path);
      if (how === 'download') return download(blob, a.name);
      const url = URL.createObjectURL(new Blob([blob], { type: typeOf(a.name) }));
      if (tab) tab.location.href = url;
      else window.open(url, '_blank');
    } catch {
      tab?.close();
      setError(`Could not open ${a.name}. Check the connection and try again.`);
    }
  };

  // Removing hides the file at once; OneDrive deletes it when the Undo toast ends (or the screen closes).
  const finish = (a: Attachment) =>
    void (async () => {
      try {
        await client.remove(a.path);
        await onChange((f) => withoutFile(f, a.key));
      } catch {
        setError(`Could not remove ${a.name}. Check the connection and try again.`);
      }
    })();
  const removingRef = useRef<Attachment | null>(null);
  const finishRef = useRef(finish);
  useEffect(() => {
    removingRef.current = removing;
    finishRef.current = finish;
  });
  useEffect(
    () => () => {
      if (removingRef.current) finishRef.current(removingRef.current);
    },
    [],
  );
  const remove = (a: Attachment) => {
    setMenu(null);
    setError('');
    if (removing) finish(removing); // one Undo at a time: the earlier removal goes through now
    setRemoving(a);
    if (viewing !== null) {
      const left = shown.length - 1;
      setViewing(left === 0 ? null : Math.min(viewing, left - 1));
    }
  };

  return (
    <View ref={dropRef} style={over ? { opacity: 0.6 } : undefined}>
      <Card
        title="Files"
        right={web ? <Button label="+ File" variant="secondary" onPress={pick} accessibilityLabel="Add a file" /> : undefined}
      >
        <View style={{ gap: 8 }}>
          {shown.length === 0 && rows.length === 0 && (
            <Text {...NOT_PRINTED} style={[t.type.small, { color: t.mute }]}>
              {web ? 'No files yet. Add one, or drop it here.' : 'No files yet.'}
            </Text>
          )}
          {shown.map((a) => (
            <View key={a.key}>
              <View style={styles.row}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Open ${a.name}`} onPress={() => tap(a)} style={styles.main}>
                  <Thumb client={client} file={a} />
                  <View style={{ flex: 1 }}>
                    <Text style={[t.type.body, { color: t.ink }]} numberOfLines={1}>
                      {a.name}
                    </Text>
                    <Text style={[t.type.small, { color: t.mute }]}>{`${sizeLabel(a.size)}${a.added ? `, ${a.added}` : ''}`}</Text>
                  </View>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`More for ${a.name}`}
                  onPress={() => setMenu(menu === a.key ? null : a.key)}
                  style={styles.more}
                >
                  <Text style={[t.type.body, { color: t.mute }]}>•••</Text>
                </Pressable>
              </View>
              {menu === a.key && (
                <View style={styles.menu}>
                  {web && <Button label="Download" variant="secondary" onPress={() => void open(a, 'download')} />}
                  <Button label="Open in OneDrive" variant="secondary" onPress={() => void open(a, 'onedrive')} />
                  <Button label="Remove file" variant="danger" onPress={() => remove(a)} />
                </View>
              )}
            </View>
          ))}
          {rows.map((r) => (
            <View key={r.id} style={styles.row}>
              <Text style={[t.type.body, { color: t.ink, flex: 1 }]} numberOfLines={1}>
                {r.file.name}
              </Text>
              {r.failed ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Try ${r.file.name} again`} onPress={() => void send(r)}>
                  <Text
                    style={[t.type.small, { color: t.danger }]}
                  >{`Not uploaded: ${r.reason ?? 'something went wrong'}, Try again`}</Text>
                </Pressable>
              ) : (
                <Text style={[t.type.small, { color: t.mute }]}>{`Uploading ${Math.round(r.fraction * 100)}%`}</Text>
              )}
            </View>
          ))}
          {error !== '' && <Text style={[t.type.small, { color: t.danger }]}>{error}</Text>}
        </View>
      </Card>
      {viewing !== null && shown[viewing] && (
        <Suspense fallback={null}>
          <FileViewer
            files={shown}
            index={viewing}
            client={client}
            onIndex={setViewing}
            onClose={() => setViewing(null)}
            onRemove={remove}
            onOneDrive={(a) => void open(a, 'onedrive')}
          />
        </Suspense>
      )}
      {removing && (
        <View pointerEvents="box-none" style={[styles.toastLayer, { position: (web ? 'fixed' : 'absolute') as 'absolute' }]}>
          <UndoToast
            key={removing.key}
            message={`${removing.name} removed`}
            onUndo={() => setRemoving(null)}
            onDone={() => {
              const a = removing;
              setRemoving(null);
              finish(a);
            }}
          />
        </View>
      )}
    </View>
  );
}

/** A picture's small preview from OneDrive (HEIC included); an icon for everything else. */
function Thumb({ client, file }: { client: FilesClient; file: Attachment }) {
  const t = useTheme();
  const kind = fileKind(file.name);
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    if (kind !== 'image') return;
    let live = true;
    client
      .thumbnail(file.path)
      .then((u) => live && setUri(u))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [client, file.path, kind]);
  if (uri) return <Image source={{ uri }} style={styles.thumb} accessibilityIgnoresInvertColors />;
  const i = ICONS[kind];
  return (
    <View style={[styles.thumb, { backgroundColor: t.glass2, alignItems: 'center', justifyContent: 'center' }]}>
      <SymbolView name={{ ios: i.ios, android: i.web, web: i.web } as never} tintColor={t.mute} size={22} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  more: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  menu: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingLeft: 50, paddingBottom: 6 },
  thumb: { width: 40, height: 40, borderRadius: 8 },
  toastLayer: { left: 0, right: 0, top: 0, bottom: 0, zIndex: 1001 },
});
