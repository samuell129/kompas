// How to do an exercise, from its https link (spec 8.12): a muted looping video, or a picture/GIF.
import { createElement } from 'react';
import { Image, StyleSheet } from 'react-native';
import { mediaKind } from './routine';

export function ExerciseMedia({ url }: { url: string }) {
  const kind = mediaKind(url);
  if (kind === 'video')
    return createElement('video', {
      src: url.trim(),
      autoPlay: true,
      muted: true,
      loop: true,
      playsInline: true,
      'aria-label': 'How to do it',
      style: { width: '100%', aspectRatio: '16 / 9', borderRadius: 14, objectFit: 'contain', background: 'transparent' },
    });
  if (kind === 'image')
    return <Image accessibilityLabel="How to do it" source={{ uri: url.trim() }} resizeMode="contain" style={styles.media} />;
  return null;
}

const styles = StyleSheet.create({ media: { width: '100%', aspectRatio: 16 / 9, borderRadius: 14 } });
