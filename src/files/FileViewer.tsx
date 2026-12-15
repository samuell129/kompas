// The phone app opens files in OneDrive's viewer instead (FilesSection); the sheet is the web's (FileViewer.web.tsx).
import type { Attachment } from './attachments';
import type { FilesClient } from './filesClient';

export interface FileViewerProps {
  files: Attachment[];
  index: number;
  client: FilesClient;
  onIndex: (i: number) => void;
  onClose: () => void;
  onRemove: (a: Attachment) => void;
  onOneDrive: (a: Attachment) => void;
}

export function FileViewer(_props: FileViewerProps) {
  return null;
}
