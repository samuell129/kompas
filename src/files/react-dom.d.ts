// Only createPortal and flushSync are used (FileViewer.web.tsx, printPaper.web.ts); react-dom ships with react-native-web without its types.
declare module 'react-dom' {
  export function flushSync(run: () => void): void;
  import type { ReactNode, ReactPortal } from 'react';
  export function createPortal(children: ReactNode, container: Element | DocumentFragment): ReactPortal;
}

// The viewer's browser test (tests/files/fileViewer.web.test.tsx) mounts it with react-dom/client.
declare module 'react-dom/client' {
  import type { ReactNode } from 'react';
  export interface Root {
    render(children: ReactNode): void;
    unmount(): void;
  }
  export function createRoot(container: Element): Root;
}
