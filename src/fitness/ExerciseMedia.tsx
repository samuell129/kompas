// How to do an exercise, from its https link (spec 8.12): a picture or GIF. The phone app has no
// video player module, so a video link shows as a link to open (ExerciseMedia.web.tsx plays it).
import { Image, Linking, Pressable, StyleSheet, Text } from 'react-native';
import { useTheme } from '../ui/useTheme';
import { mediaKind } from './routine';

export function ExerciseMedia({ url }: { url: string }) {
  const t = useTheme();
  const kind = mediaKind(url);
  if (kind === 'image')
    return <Image accessibilityLabel="How to do it" source={{ uri: url.trim() }} resizeMode="contain" style={styles.media} />;
  if (kind === 'video')
    return (
      <Pressable accessibilityRole="link" accessibilityLabel="How to do it" onPress={() => Linking.openURL(url.trim())}>
        <Text style={[t.type.body, { color: t.fill }]}>How to do it ↗</Text>
      </Pressable>
    );
  return null;
}

const styles = StyleSheet.create({ media: { width: '100%', aspectRatio: 16 / 9, borderRadius: 14 } });
