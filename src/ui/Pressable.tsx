// On the phone app this is React Native's own Pressable; on the web, Pressable.web.tsx makes hitSlop work.
// Files that use hitSlop import Pressable from here (tests/ui/hitSlop.test.ts checks).
export { Pressable } from 'react-native';
