// The file viewer (after obsidian_glass's file-system viewer.js): a sheet over the screen, so a file opens
// inside Kompas. Pictures (a click zooms), PDF in a frame, text / CSV table / JSON, Excel sheets, audio and video,
// e-mails (.msg/.eml) with their attachments, and an info card for the rest. ‹ › and the arrow keys
// step through the card's files; Esc or a click outside closes.
import DOMPurify from 'dompurify';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTheme } from '../ui/useTheme';
import { sizeLabel } from './attachments';
import type { FileViewerProps } from './FileViewer';
import { hasRemoteImages, mailDocument, readMail, type Mail } from './mail';
import { extOf, textView, typeLabel, viewKind } from './viewKind';
import { readWorkbook, type Sheet } from './xlsx';
import { PictureFilm } from './PictureFilm';
import { TOUCH } from '../ui/touch';
import { useCloseOnLeave } from '../ui/useCloseOnLeave';
import { useRealWindowSize } from '../ui/useWindowSize';

export type { FileViewerProps };

const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  heic: 'image/heic',
  heif: 'image/heif',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  aac: 'audio/aac',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
};

export function downloadBytes(data: Blob | Uint8Array, name: string) {
  const blob = data instanceof Blob ? data : new Blob([data as BlobPart]);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

type Loaded =
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'url'; url: string }
  | { state: 'text'; text: string; cut: boolean; rows?: string[][] }
  | { state: 'mail'; mail: Mail }
  | { state: 'sheets'; sheets: Sheet[] }
  | { state: 'card' };

export function FileViewer({ files, index, client, onIndex, onClose, onRemove, onOneDrive }: FileViewerProps) {
  const t = useTheme();
  const file = files[Math.min(index, files.length - 1)];
  const kind = file ? viewKind(file.name) : 'other';
  const ios = useMemo(() => isIOS(), []);
  // Each piece of state is tagged with the file it belongs to, so stepping to another file starts fresh.
  const [got, setGot] = useState<{ path: string; v: Loaded } | null>(null);
  const [zoomedOn, setZoomedOn] = useState('');
  const [remoteOn, setRemoteOn] = useState('');
  const [sheetOn, setSheetOn] = useState({ path: '', at: 0 });
  const path = file?.path ?? '';
  const loaded: Loaded = kind === 'other' ? { state: 'card' } : got?.path === path ? got.v : { state: 'loading' };
  const zoomed = zoomedOn === path;
  const remote = remoteOn === path;
  const sheetAt = sheetOn.path === path ? sheetOn.at : 0;
  const setZoomed = (fn: (z: boolean) => boolean) => setZoomedOn(fn(zoomed) ? path : '');
  const setRemote = (on: boolean) => setRemoteOn(on ? path : '');
  const blobRef = useRef<Blob | null>(null);

  const step = useCallback(
    (d: number) => files.length > 1 && onIndex((index + d + files.length) % files.length),
    [files.length, index, onIndex],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.matches?.('input, textarea')) return;
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, step]);

  // Load the file shown now; a file stepped away from before it arrives is dropped.
  useEffect(() => {
    if (!file) return;
    let live = true;
    let url: string | null = null;
    blobRef.current = null;
    const setLoaded = (v: Loaded) => setGot({ path: file.path, v });
    const heicHere = ['heic', 'heif'].includes(extOf(file.name)) && !ios;
    const fail = (e: unknown) =>
      live && setLoaded({ state: 'error', message: e instanceof Error ? e.message : 'The file could not be loaded.' });
    (async () => {
      if (kind === 'other') return;
      if (heicHere) {
        // Chrome and Edge can't show HEIC: OneDrive's JPEG picture of it instead.
        const p = await client.preview(file.path);
        if (!live) return;
        return setLoaded(p ? { state: 'url', url: p } : { state: 'card' });
      }
      const blob = await client.fetchBlob(file.path);
      if (!live) return;
      blobRef.current = blob;
      if (kind === 'text' || kind === 'json' || kind === 'csv') return setLoaded({ state: 'text', ...textView(await blob.text(), kind) });
      if (kind === 'mail') return setLoaded({ state: 'mail', mail: await readMail(file.name, await blob.arrayBuffer()) });
      if (kind === 'sheet') return setLoaded({ state: 'sheets', sheets: readWorkbook(await blob.arrayBuffer()) });
      url = URL.createObjectURL(new Blob([blob], { type: TYPES[extOf(file.name)] ?? blob.type }));
      if (live) setLoaded({ state: 'url', url });
    })().catch(fail);
    return () => {
      live = false;
      if (url) {
        const u = url;
        setTimeout(() => URL.revokeObjectURL(u), 60_000); // a tab opened from it may still be loading
      }
    };
  }, [client, file, kind, ios]);

  // On the phone, or for fingers, pictures are swiped; with a mouse a click still shows one in full size.
  const phone = useRealWindowSize().width < 600;
  const swiped = kind === 'image' && (loaded.state === 'url' || loaded.state === 'loading') && (phone || TOUCH);
  const [menu, setMenu] = useState(false);
  const menuBox = useRef<HTMLDivElement>(null);
  useCloseOnLeave(menu, menuBox, () => setMenu(false));

  const download = async () => {
    if (!file) return;
    try {
      downloadBytes(blobRef.current ?? (await client.fetchBlob(file.path)), file.name);
    } catch {
      setGot({ path: file.path, v: { state: 'error', message: `Could not download ${file.name}.` } });
    }
  };

  if (!file) return null;
  const c = {
    sheet: t.dark ? '#1c1c1e' : '#ffffff',
    soft: t.dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
  };
  const btn: CSSProperties = {
    minWidth: phone ? 44 : 40,
    height: phone ? 44 : 40,
    padding: '0 12px',
    borderRadius: 22,
    border: `1px solid ${t.line}`,
    background: c.soft,
    color: t.ink,
    font: '600 14px -apple-system, "Segoe UI", sans-serif',
    cursor: 'pointer',
  };
  const menuStyle: CSSProperties = {
    position: 'absolute',
    top: 50,
    right: 0,
    zIndex: 5,
    width: 200,
    padding: 4,
    borderRadius: 16,
    border: `1px solid ${t.line}`,
    background: t.menu,
    boxShadow: '0 6px 24px rgba(0,0,0,0.25)',
  };
  const menuItem = (text: string, run: () => void, color: string = t.ink) => (
    <button
      role="menuitem"
      onClick={() => {
        setMenu(false);
        run();
      }}
      style={{
        ...btn,
        display: 'block',
        width: '100%',
        height: 46,
        border: 'none',
        borderRadius: 12,
        background: 'none',
        textAlign: 'left',
        color,
        font: '16px -apple-system, "Segoe UI", sans-serif',
      }}
    >
      {text}
    </button>
  );
  const primary: CSSProperties = { ...btn, background: t.fill, color: '#fff', border: 'none' };
  const meta = [sizeLabel(file.size), phone && !swiped ? '' : file.added, files.length > 1 ? `${index + 1} of ${files.length}` : '']
    .filter(Boolean)
    .join(', ');

  const card = (line: string, children: ReactNode) => (
    <div style={{ margin: 'auto', textAlign: 'center', padding: 24, maxWidth: 420, display: 'grid', gap: 10, justifyItems: 'center' }}>
      <b style={{ color: t.ink, wordBreak: 'break-word' }}>{file.name}</b>
      <small style={{ color: t.mute }}>{line}</small>
      {children}
    </div>
  );

  const table = (rows: string[][]) => (
    <table style={{ borderCollapse: 'collapse', font: '13px -apple-system, "Segoe UI", sans-serif', color: t.ink }}>
      <thead>
        <tr>
          {(rows[0] ?? []).map((h, i) => (
            <th
              key={i}
              style={{
                textAlign: 'left',
                padding: '6px 10px',
                borderBottom: `1px solid ${t.line}`,
                position: 'sticky',
                top: 0,
                background: c.sheet,
              }}
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.slice(1).map((r, i) => (
          <tr key={i}>
            {r.map((v, j) => (
              <td key={j} style={{ padding: '4px 10px', borderBottom: `1px solid ${t.line}`, whiteSpace: 'nowrap' }}>
                {v}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );

  let body: ReactNode = <p style={{ margin: 'auto', color: t.mute }}>Loading…</p>;
  if (loaded.state === 'error')
    body = card(
      loaded.message,
      <button style={btn} onClick={() => onOneDrive(file)}>
        Open in OneDrive
      </button>,
    );
  else if (loaded.state === 'card')
    body = card(
      `${typeLabel(file.name)}, ${sizeLabel(file.size)}`,
      <>
        <p style={{ color: t.mute, margin: 0 }}>Kompas can&apos;t show this type of file here. Open it in OneDrive, or download it.</p>
        <div style={{ display: 'flex', gap: 8 }}>
          <button style={primary} onClick={() => onOneDrive(file)}>
            Open in OneDrive
          </button>
          <button style={btn} onClick={() => void download()}>
            Download
          </button>
        </div>
      </>,
    );
  else if (swiped)
    body = <PictureFilm files={files} index={index} url={loaded.state === 'url' ? loaded.url : null} client={client} onIndex={onIndex} />;
  else if (loaded.state === 'url' && kind === 'image')
    body = (
      <div
        style={{ flex: 1, overflow: 'auto', display: 'flex', cursor: zoomed ? 'zoom-out' : 'zoom-in' }}
        onClick={() => setZoomed((z) => !z)}
      >
        <img
          src={loaded.url}
          alt={file.name}
          draggable={false}
          style={
            zoomed ? { margin: 'auto', maxWidth: 'none' } : { margin: 'auto', maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }
          }
        />
      </div>
    );
  else if (loaded.state === 'url' && kind === 'pdf')
    body = ios ? (
      // The iPhone shows only a PDF's first page in a frame.
      card(
        `PDF, ${sizeLabel(file.size)}`,
        <button style={primary} onClick={() => window.open(loaded.url, '_blank')}>
          Open the PDF
        </button>,
      )
    ) : (
      <iframe title={file.name} src={loaded.url} style={{ flex: 1, border: 0, width: '100%', background: t.docPaper }} />
    );
  else if (loaded.state === 'url' && kind === 'audio')
    body = card(`${typeLabel(file.name)}, ${sizeLabel(file.size)}`, <audio controls src={loaded.url} style={{ width: '100%' }} />);
  else if (loaded.state === 'url' && kind === 'video')
    // "#t=0.1" makes the browser show the first frame as a still before play (Safari draws nothing otherwise).
    body = (
      <video
        controls
        playsInline
        preload="metadata"
        src={`${loaded.url}#t=0.1`}
        style={{ flex: 1, minHeight: 0, width: '100%', background: t.videoBack }}
      />
    );
  else if (loaded.state === 'sheets') {
    const sheet = loaded.sheets[Math.min(sheetAt, loaded.sheets.length - 1)];
    body = (
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {loaded.sheets.length > 1 && (
          <div role="tablist" style={{ display: 'flex', gap: 6, padding: '8px 16px 0', overflowX: 'auto', flexShrink: 0 }}>
            {loaded.sheets.map((x, i) => (
              <button
                key={i}
                role="tab"
                aria-selected={x === sheet}
                onClick={() => setSheetOn({ path, at: i })}
                style={{
                  ...btn,
                  whiteSpace: 'nowrap',
                  ...(x === sheet ? { background: t.fill, color: t.onFill, borderColor: t.fill } : null),
                }}
              >
                {x.name}
              </button>
            ))}
          </div>
        )}
        <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
          {!sheet ? (
            <p style={{ color: t.mute }}>This workbook has no sheets.</p>
          ) : sheet.rows.length ? (
            table(sheet.rows)
          ) : (
            <p style={{ color: t.mute }}>This sheet is empty.</p>
          )}
          {sheet?.cut && <p style={{ color: t.mute }}>Showing the first 2000 rows and 200 columns.</p>}
        </div>
      </div>
    );
  } else if (loaded.state === 'text')
    body = (
      <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
        {loaded.rows ? (
          table(loaded.rows)
        ) : (
          <pre
            style={{
              margin: 0,
              color: t.ink,
              font: '13px/1.5 ui-monospace, Consolas, monospace',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
            }}
          >
            {loaded.text}
          </pre>
        )}
        {loaded.cut && <p style={{ color: t.mute }}>Showing the beginning of the file.</p>}
      </div>
    );
  else if (loaded.state === 'mail') {
    const m = loaded.mail;
    const clean = m.html ? DOMPurify.sanitize(m.html, { FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select'] }) : '';
    const row = (k: string, v: string) =>
      v ? (
        <div style={{ display: 'flex', gap: 10 }}>
          <span style={{ color: t.mute, minWidth: 90 }}>{k}</span>
          <span style={{ color: t.ink, wordBreak: 'break-word' }}>{v}</span>
        </div>
      ) : null;
    body = (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div
          style={{
            padding: '12px 16px',
            display: 'grid',
            gap: 4,
            font: '14px -apple-system, "Segoe UI", sans-serif',
            borderBottom: `1px solid ${t.line}`,
          }}
        >
          <h2 style={{ margin: '0 0 6px', color: t.ink, fontSize: 18 }}>{m.subject || '(no subject)'}</h2>
          {row('From', m.from)}
          {row('To', m.to.join(', '))}
          {row('Cc', m.cc.join(', '))}
          {row('Date', m.date ? m.date.toLocaleString() : '')}
          {m.attachments.length > 0 && (
            <div style={{ display: 'flex', gap: 10 }}>
              <span style={{ color: t.mute, minWidth: 90 }}>Attachments</span>
              <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {m.attachments.map((a, i) => (
                  <button key={i} style={{ ...btn, height: 30 }} title="Download" onClick={() => downloadBytes(a.content, a.name)}>
                    {`${a.name}, ${sizeLabel(a.size)}`}
                  </button>
                ))}
              </span>
            </div>
          )}
          {hasRemoteImages(clean) && !remote && (
            <div>
              <button style={{ ...btn, whiteSpace: 'nowrap' }} onClick={() => setRemote(true)}>
                Show pictures from the internet
              </button>
            </div>
          )}
        </div>
        <iframe
          title="Message"
          sandbox="allow-popups allow-popups-to-escape-sandbox"
          srcDoc={mailDocument(clean, m.text, remote)}
          style={{ flex: 1, border: 0, width: '100%', background: t.docPaper }}
        />
      </div>
    );
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="File viewer"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(0,0,0,0.55)',
        display: 'flex',
        padding: 'max(16px, env(safe-area-inset-top)) 16px 16px',
      }}
    >
      <div
        style={{
          margin: 'auto',
          width: '100%',
          maxWidth: 1100,
          height: '100%',
          background: c.sheet,
          borderRadius: 16,
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 60px rgba(0,0,0,0.35)',
        }}
      >
        <header style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderBottom: `1px solid ${t.line}` }}>
          <button style={btn} aria-label="Close" onClick={onClose}>
            ×
          </button>
          <div style={{ flex: 1, minWidth: 0, display: 'grid', font: '14px -apple-system, "Segoe UI", sans-serif' }}>
            <b style={{ color: t.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={file.name}>
              {file.name}
            </b>
            <small style={{ color: t.mute }}>{meta}</small>
          </div>
          {files.length > 1 && !(phone && swiped) && (
            <>
              <button style={btn} aria-label="Previous file" onClick={() => step(-1)}>
                ‹
              </button>
              <button style={btn} aria-label="Next file" onClick={() => step(1)}>
                ›
              </button>
            </>
          )}
          {phone ? (
            <div ref={menuBox} style={{ position: 'relative' }}>
              <button style={btn} aria-label="More for this file" aria-expanded={menu} aria-haspopup="menu" onClick={() => setMenu(!menu)}>
                •••
              </button>
              {menu && (
                <div role="menu" style={menuStyle}>
                  {files.length > 1 && menuItem('Next file', () => step(1))}
                  {files.length > 1 && menuItem('Previous file', () => step(-1))}
                  {menuItem('Download', () => void download())}
                  {menuItem('Open in OneDrive', () => onOneDrive(file))}
                  {menuItem('Remove', () => onRemove(file), t.danger)}
                </div>
              )}
            </div>
          ) : (
            <>
              <button style={btn} onClick={() => void download()}>
                Download
              </button>
              <button style={btn} onClick={() => onOneDrive(file)}>
                OneDrive
              </button>
              <button style={{ ...btn, color: t.danger }} aria-label="Remove file" title="Remove file" onClick={() => onRemove(file)}>
                Remove
              </button>
            </>
          )}
        </header>
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>{body}</div>
      </div>
    </div>,
    document.body,
  );
}
