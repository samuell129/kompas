// Settings → Appearance: theme mode and "Choose backgrounds" (a light and a dark one, each a built-in
// wallpaper or one of the owner's photos). The photos sync to every device; the choice is per device.
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { useAppearance, useTheme } from './appearance';
import { CUSTOM_WALL, THEME_MODES, wallpapersFor, type BuiltInWallId, type Scheme, type WallId } from './theme';
import { WALL_IMAGES } from './wallImages';
import { Segmented } from './controls';
import { shrink } from './press';
import { SECTION_HEADING } from './heading';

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
        shrink(pressed),
      ]}
    >
      {source && <Image accessibilityLabel="" source={source} style={StyleSheet.absoluteFill} contentFit="cover" />}
      {children}
    </Pressable>
  );
}

function BackgroundRow({ scheme }: { scheme: Scheme }) {
  const t = useTheme();
  const a = useAppearance();
  const [error, setError] = useState<string | null>(null);
  const chosen: WallId = scheme === 'dark' ? a.wallDark : a.wallLight;
  const usingPhoto = chosen === CUSTOM_WALL[scheme];
  const photoId = usingPhoto ? (scheme === 'dark' ? a.photoDark : a.photoLight) : null;
  const name = scheme === 'dark' ? 'dark' : 'light';

  const pick = async () => {
    setError(null);
    try {
      await a.addPhoto(scheme);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <View style={styles.group}>
      <Text style={[styles.label, { color: t.text }]}>{scheme === 'dark' ? 'Dark background' : 'Light background'}</Text>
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
        {a.photos.map((p, i) => {
          const selected = p.id === photoId;
          return (
            <Thumb
              key={p.id}
              label={`Your photo ${i + 1}, ${name} background${selected ? ', selected' : ''}`}
              selected={selected}
              color={t.wall.color}
              source={{ uri: p.uri }}
              onPress={() => a.choosePhoto(scheme, p.id)}
            />
          );
        })}
        <Thumb label={`Add a photo for the ${name} background`} selected={false} color={t.card} onPress={pick}>
          <Text style={[styles.plus, { color: t.fill }]}>+</Text>
          <Text style={[styles.small, { color: t.muted }]}>Photo</Text>
        </Thumb>
      </View>
      {photoId && (
        <Pressable accessibilityRole="button" onPress={() => a.removePhoto(photoId)} hitSlop={8}>
          <Text style={{ color: t.danger }}>Remove this photo from all devices</Text>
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
      <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
        Appearance
      </Text>
      <Segmented
        accessibilityLabel="Theme"
        options={THEME_MODES.map((m) => ({ value: m, label: MODE_LABEL[m] }))}
        value={a.mode}
        onChange={a.setMode}
      />
      <Text style={[styles.h2, { color: t.ink }]}>Choose backgrounds</Text>
      <BackgroundRow scheme="light" />
      <BackgroundRow scheme="dark" />
      <Text style={{ color: t.mute }}>
        Your photos sync to your other devices through OneDrive. Which background you use is saved on this device.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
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
});
