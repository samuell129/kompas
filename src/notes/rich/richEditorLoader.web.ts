// The web: the rich editor's code loads only when a note opens (the rest of the app stays as light).
import { lazy } from 'react';

export const RichEditor = lazy(() => import('./RichEditor'));
