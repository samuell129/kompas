// Pictures under the fingers: a swipe goes to the next file, a pinch or two taps zoom, and a zoomed picture moves with
// the finger. The neighbours stand beside the open one as OneDrive's smaller copies, so they are there at once.
// Everything here has a button or a key too (the viewer's menu, ‹ ›, the arrow keys).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from '../ui/appearance';
import { OUT } from '../ui/motion';
import { useTheme } from '../ui/useTheme';
import { pageZoom } from '../ui/useWindowSize';
import type { Attachment } from './attachments';
import type { FilesClient } from './filesClient';
import { keepIn, swipeTo, WHOLE, zoomAt, type View } from './picture';
import { viewKind } from './viewKind';

const GAP = 16;
const STEP_MS = 260;
const TAP_MS = 320;

export function PictureFilm({
  files,
  index,
  url,
  client,
  onIndex,
}: {
  files: Attachment[];
  index: number;
  /** The open picture in full, once it is here. */
  url: string | null;
  client: FilesClient;
  onIndex: (i: number) => void;
}) {
  const t = useTheme();
  const still = useReducedMotion();
  const frame = useRef<HTMLDivElement>(null);
  const film = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLImageElement>(null);
  const [small, setSmall] = useState<Record<string, string | null>>({});
  const asked = useRef(new Set<string>());
  const path = files[index].path;

  useEffect(() => {
    for (const f of [files[index], files[index + 1], files[index - 1]]) {
      if (!f || viewKind(f.name) !== 'image' || asked.current.has(f.path)) continue;
      asked.current.add(f.path);
      client.preview(f.path).then(
        (got) => setSmall((now) => ({ ...now, [f.path]: got })),
        () => asked.current.delete(f.path), // offline: asked again next time
      );
    }
  }, [client, files, index]);

  const latest = useRef({ files, index, onIndex, still });
  useEffect(() => {
    latest.current = { files, index, onIndex, still };
  });

  const view = useRef<View>(WHOLE);
  // The new file stands in the middle: the film is back at its start in the same moment.
  useLayoutEffect(() => {
    view.current = WHOLE;
    if (film.current) Object.assign(film.current.style, { transition: '', transform: '' });
    if (picture.current) Object.assign(picture.current.style, { transition: '', transform: '' });
  }, [path]);

  useEffect(() => {
    const el = frame.current!;
    const fingers = new Map<number, { x: number; y: number }>();
    let mode: 'wait' | 'swipe' | 'move' | 'pinch' | 'over' = 'over';
    let from = { x: 0, y: 0, at: 0, view: WHOLE, apart: 1 };
    let dx = 0;
    let tap = { x: 0, y: 0, at: 0 };
    let leaving: ReturnType<typeof setTimeout> | null = null;

    const ease = (what: HTMLElement | null, transform: string, moving: boolean) => {
      if (!what) return;
      what.style.transition = moving && !latest.current.still ? `transform ${STEP_MS}ms ${OUT}` : 'none';
      what.style.transform = transform;
    };
    const slide = (x: number, moving = false) => ease(film.current, x ? `translateX(${x}px)` : '', moving);
    const zoomTo = (v: View, moving = false) => {
      view.current = v;
      ease(picture.current, v.scale === 1 ? '' : `translate(${v.x}px, ${v.y}px) scale(${v.scale})`, moving);
    };
    const size = () => {
      const zoom = pageZoom();
      const r = el.getBoundingClientRect();
      const width = r.width / zoom;
      const height = r.height / zoom;
      const [w, h] = [picture.current?.naturalWidth || width, picture.current?.naturalHeight || height];
      const fit = Math.min(1, width / w, height / h);
      return { left: r.left / zoom, top: r.top / zoom, width, height, imageWidth: w * fit, imageHeight: h * fit };
    };
    const middle = () => {
      const p = [...fingers.values()];
      return { x: (p[0].x + p[p.length - 1].x) / 2, y: (p[0].y + p[p.length - 1].y) / 2 };
    };
    const apart = () => {
      const [a, b] = [...fingers.values()];
      return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
    };
    const fromMiddle = (p: { x: number; y: number }) => {
      const s = size();
      return { x: p.x - s.left - s.width / 2, y: p.y - s.top - s.height / 2 };
    };
    const point = (e: PointerEvent) => ({ x: e.clientX / pageZoom(), y: e.clientY / pageZoom() });

    const down = (e: PointerEvent) => {
      if (leaving || fingers.size === 2 || e.button > 0) return;
      fingers.set(e.pointerId, point(e));
      el.setPointerCapture?.(e.pointerId);
      from = { ...middle(), at: e.timeStamp, view: view.current, apart: fingers.size === 2 ? apart() : 1 };
      if (fingers.size === 2) {
        if (mode === 'swipe') slide(0, true);
        mode = 'pinch';
      } else mode = 'wait';
      dx = 0;
    };
    const move = (e: PointerEvent) => {
      if (!fingers.has(e.pointerId)) return;
      fingers.set(e.pointerId, point(e));
      const p = middle();
      const [x, y] = [p.x - from.x, p.y - from.y];
      if (mode === 'wait') {
        if (Math.hypot(x, y) < 8) return;
        // Up and down does nothing on a whole picture.
        mode = view.current.scale > 1 ? 'move' : Math.abs(x) > Math.abs(y) ? 'swipe' : 'over';
      }
      if (mode === 'pinch') {
        const v = zoomAt(from.view, (from.view.scale * apart()) / from.apart, fromMiddle(from));
        zoomTo(keepIn({ ...v, x: v.x + x, y: v.y + y }, size()));
      } else if (mode === 'move') zoomTo(keepIn({ ...from.view, x: from.view.x + x, y: from.view.y + y }, size()));
      else if (mode === 'swipe') {
        const { index: i, files: all } = latest.current;
        const end = (x > 0 && i === 0) || (x < 0 && i === all.length - 1);
        dx = x;
        slide(end ? x * 0.3 : x);
      }
    };
    const up = (e: PointerEvent) => {
      if (!fingers.delete(e.pointerId)) return;
      if (fingers.size) {
        // One finger is left of two: it goes on moving the picture.
        from = { ...middle(), at: e.timeStamp, view: view.current, apart: 1 };
        mode = view.current.scale > 1 ? 'move' : 'over';
        return;
      }
      if (mode === 'swipe') {
        const { index: i, files: all, still: less } = latest.current;
        const width = size().width;
        const to = e.type === 'pointercancel' ? i : swipeTo({ dx, ms: e.timeStamp - from.at, width, index: i, count: all.length });
        slide((i - to) * (width + GAP), true);
        if (to !== i)
          leaving = setTimeout(
            () => {
              leaving = null;
              latest.current.onIndex(to);
            },
            less ? 0 : STEP_MS,
          );
      } else if (mode === 'wait' && e.type === 'pointerup') {
        const twice = e.timeStamp - tap.at < TAP_MS && Math.hypot(from.x - tap.x, from.y - tap.y) < 40;
        tap = { x: from.x, y: from.y, at: twice ? -TAP_MS : e.timeStamp };
        if (twice) zoomTo(view.current.scale > 1 ? WHOLE : keepIn(zoomAt(WHOLE, 2.5, fromMiddle(from)), size()), true);
      }
      mode = 'over';
    };
    tap.at = -TAP_MS;
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return () => {
      if (leaving) clearTimeout(leaving);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
  }, []);

  return (
    <div
      ref={frame}
      data-testid="film"
      style={{
        flex: 1,
        minHeight: 0,
        position: 'relative',
        overflow: 'hidden',
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
      }}
    >
      <div ref={film} style={{ position: 'absolute', inset: 0 }}>
        {[-1, 0, 1].map((by) => {
          const f = files[index + by];
          if (!f) return null;
          const src = (by === 0 && url) || small[f.path];
          return (
            <div
              key={f.path}
              aria-hidden={by !== 0 || undefined}
              style={{
                position: 'absolute',
                top: 0,
                bottom: 0,
                width: '100%',
                left: by ? `calc(${by * 100}% + ${by * GAP}px)` : 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {src ? (
                <img
                  ref={by === 0 ? picture : undefined}
                  data-testid={by === 0 ? 'picture' : undefined}
                  src={src}
                  alt={by === 0 ? f.name : ''}
                  draggable={false}
                  style={{ width: '100%', height: '100%', objectFit: 'scale-down', pointerEvents: 'none' }}
                />
              ) : (
                <span
                  style={{
                    color: t.mute,
                    padding: 24,
                    textAlign: 'center',
                    wordBreak: 'break-word',
                    font: '14px -apple-system, "Segoe UI", sans-serif',
                  }}
                >
                  {by === 0 ? 'Loading…' : f.name}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
