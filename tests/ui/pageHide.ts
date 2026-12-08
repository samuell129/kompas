import { act } from '@testing-library/react-native';
import { AppState } from 'react-native';

/** Catches the app-state listeners; the returned function hides the page (the app goes to the background). */
export function watchPageHide(): () => Promise<void> {
  const handlers: ((s: string) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((type: any, h: any) => {
    if (type === 'change') handlers.push(h);
    return { remove: () => undefined } as any;
  });
  return () => act(async () => handlers.forEach((h) => h('background')));
}
