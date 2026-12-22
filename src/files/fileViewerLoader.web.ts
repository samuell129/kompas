// The web: the viewer and what it reads files with (Outlook e-mails, Excel) load when a file is opened,
// not at every start (about 250 KB).
import { lazy } from 'react';

export const FileViewer = lazy(() => import('./FileViewer').then((m) => ({ default: m.FileViewer })));
