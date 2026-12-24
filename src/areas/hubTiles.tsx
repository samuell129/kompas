// The collections' page top, and the numbers with a label under them.
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../ui/useTheme';
import { PageHeader, type Fact, type PageAction } from '../ui/PageHeader';

/** An area or collection page's top: the one page header (phase 2) with the page's picture. */
export function AreaHeader({
  picture,
  title,
  sub,
  action,
  action2,
  links,
}: {
  picture: string;
  title: string;
  sub: string | Fact[];
  action?: PageAction;
  action2?: PageAction;
  links?: PageAction[];
}) {
  return <PageHeader picture={picture} title={title} facts={sub} action={action} action2={action2} links={links} />;
}

/** A number over its label, a few in a row. */
export function StatBox({ value, label, a11y }: { value: string; label: string; a11y?: string }) {
  return (
    <View style={styles.statBox}>
      <Stat value={value} label={label} a11y={a11y} />
    </View>
  );
}

/** A big number over its label, as in the plugin's stats rows. */
export function Stat({ value, label, a11y }: { value: string; label: string; a11y?: string }) {
  const t = useTheme();
  return (
    <View accessible accessibilityLabel={a11y ?? `${label}: ${value}`} style={{ flex: 1, gap: 2 }}>
      <Text style={[t.type.section, { color: t.ink }]}>{value}</Text>
      <Text style={{ fontSize: 14, lineHeight: 18, color: t.mute }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  statBox: { flexGrow: 1, flexShrink: 1, flexBasis: 72 },
});
