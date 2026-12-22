// Draws on top of the whole page: a blurred glass parent would otherwise hold a `fixed` child inside itself.
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

export const BodyPortal = ({ children }: { children: ReactNode }) => createPortal(children, document.body);
