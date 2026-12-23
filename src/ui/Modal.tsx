// React Native's dialog, off the PC's sheet: it stands over the page, so its cards keep their box and its
// width is the window's, not the column's it was opened from.
import { Modal as RNModal, type ModalProps } from 'react-native';
import { OffSheet } from './Sheet';

export function Modal({ children, ...rest }: ModalProps) {
  return (
    <RNModal {...rest}>
      <OffSheet>{children}</OffSheet>
    </RNModal>
  );
}
