import { useColorScheme } from '@/components/useColorScheme';

export function useTheme() {
  const dark = useColorScheme() === 'dark';
  return dark
    ? { dark, bg: '#000', text: '#fff', muted: '#9a9a9a', border: '#333', card: '#1c1c1e', tint: '#4da3ff', danger: '#ff6b6b' }
    : { dark, bg: '#fff', text: '#000', muted: '#6b6b6b', border: '#ddd', card: '#f2f2f7', tint: '#2f95dc', danger: '#d11' };
}
