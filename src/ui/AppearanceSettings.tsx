// Settings → Appearance: theme mode and "Choose backgrounds" (a light and a dark one, each a built-in
// wallpaper or the owner's own photo). Saved on this device only.
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppearance, useTheme } from './appearance';
import { CUSTOM_WALL, THEME_MODES, wallpapersFor, type BuiltInWallId, type Scheme, type WallId } from './theme';
import { WALL_IMAGES } from './wallImages';

const MODE_LABEL = { auto: 'Auto', light: 'Light', dark: 'Dark' } as const;

function Thumb({
  label,
  selected,
  onPress,
  color,
  source,
  children,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  color: string;
  source?: { uri: string } | number;
  children?: React.ReactNode;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.thumb,
        { backgroundColor: color, borderColor: selected ? t.fill : t.line, borderWidth: selected ? 3 : 1 },
        pressed && { transform: [{ scale: t.motion.pressScale }] },
      ]}
    >
      {source && <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />}
      {children}
    </Pressable>
  );
}

function BackgroundRow({ scheme }: { scheme: Scheme }) {
  const t = useTheme();
  const a = useAppearance();
  const [error, setError] = useState<string | null>(null);
  const chosen: WallId = scheme === 'dark' ? a.wallDark : a.wallLight;
  const photo = scheme === 'dark' ? a.photoDark : a.photoLight;
  const name = scheme === 'dark' ? 'dark' : 'light';

  const pick = async () => {
    setError(null);
    try {
      await a.pickPhoto(scheme);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <View style={styles.group}>
      <Text style={[styles.label, { color: t.text }]}>
        {scheme === 'dark' ? 'Dark background' : 'Light background'}
      </Text>
      <View style={styles.row}>
        {wallpapersFor(scheme).map((w) => {
          const pair = WALL_IMAGES[w.id as BuiltInWallId];
          const selected = chosen === w.id;
          return (
            <Thumb
              key={w.id}
              label={`${w.label}, ${name} background${selected ? ', selected' : ''}`}
              selected={selected}
              color={w.color}
              source={pair?.phone}
              onPress={() => a.setWall(scheme, w.id)}
            />
          );
        })}
        {photo && (
          <Thumb
            label={`Your photo, ${name} background${chosen === CUSTOM_WALL[scheme] ? ', selected' : ''}`}
            selected={chosen === CUSTOM_WALL[scheme]}
            color={t.wall.color}
            source={{ uri: photo }}
            onPress={() => a.setWall(scheme, CUSTOM_WALL[scheme])}
          />
        )}
        <Thumb
          label={
            photo ? `Choose another photo for the ${name} background` : `Choose a photo for the ${name} background`
          }
          selected={false}
          color={t.card}
          onPress={pick}
        >
          <Text style={[styles.plus, { color: t.fill }]}>+</Text>
          <Text style={[styles.small, { color: t.muted }]}>Photo</Text>
        </Thumb>
      </View>
      {photo && (
        <Pressable accessibilityRole="button" onPress={() => a.removePhoto(scheme)} hitSlop={8}>
          <Text style={{ color: t.danger }}>{`Remove your ${name} photo`}</Text>
        </Pressable>
      )}
      {error && <Text style={{ color: t.danger }}>{error}</Text>}
    </View>
  );
}

export function AppearanceSettings() {
  const t = useTheme();
  const a = useAppearance();
  return (
    <View style={styles.wrap}>
      <Text style={[styles.h, { color: t.text }]}>Appearance</Text>
      <View accessibilityRole="radiogroup" style={[styles.segment, { backgroundColor: t.card, borderColor: t.line }]}>
        {THEME_MODES.map((m) => {
          const on = a.mode === m;
          return (
            <Pressable
              key={m}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => a.setMode(m)}
              style={[styles.segItem, on && { backgroundColor: t.fill }]}
            >
              <Text style={[styles.segText, { color: on ? '#fff' : t.text }]}>{MODE_LABEL[m]}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.h2, { color: t.text }]}>Choose backgrounds</Text>
      <BackgroundRow scheme="light" />
      <BackgroundRow scheme="dark" />
      <Text style={{ color: t.muted }}>Saved on this device only. Your photos are not uploaded.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  h: { fontSize: 20, fontWeight: '700', marginTop: 8 },
  h2: { fontSize: 16, fontWeight: '600', marginTop: 4 },
  group: { gap: 8 },
  label: { fontSize: 15 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  thumb: {
    width: 64,
    height: 96,
    borderRadius: 14,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  plus: { fontSize: 28, fontWeight: '300', lineHeight: 32 },
  small: { fontSize: 12 },
  segment: { flexDirection: 'row', borderRadius: 999, borderWidth: 1, padding: 3, alignSelf: 'flex-start' },
  segItem: { paddingVertical: 8, paddingHorizontal: 18, borderRadius: 999, minHeight: 38, justifyContent: 'center' },
  segText: { fontSize: 15, fontWeight: '600' },
});
