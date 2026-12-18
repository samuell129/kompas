// Today's date in a filled circle (Home's mini calendar, the Calendar month): digits sit low in a web
// text line (its box keeps room for descenders), and a leading "1" leans right because its stem is
// right of centre; this nudge makes the number look centred in its circle.
import { Platform } from 'react-native';

export const opticalCentre = (n: number) => ({
  transform: [{ translateY: Platform.OS === 'web' ? -0.5 : 0 }, { translateX: String(n).startsWith('1') ? -0.6 : 0 }],
});
