// What an empty page or card says, with the button that fills it ("No projects yet" + Add a project),
// so an empty screen always offers its next step.
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from './appearance';
import { Button } from './controls';

export function EmptyState({
  text,
  action,
  onWall,
}: {
  text: string;
  action?: { label: string; onPress: () => void };
  /** On the wallpaper (not in a card): the wallpaper's text colour. */
  onWall?: boolean;
}) {
  const t = useTheme();
  return (
    <View style={styles.box}>
      <Text style={[onWall ? t.type.body : t.type.small, { color: onWall ? t.onWall2 : t.mute }]}>{text}</Text>
      {action && <Button label={action.label} variant="secondary" onPress={action.onPress} />}
    </View>
  );
}

const styles = StyleSheet.create({ box: { gap: 8, alignItems: 'flex-start', paddingVertical: 4 } });
