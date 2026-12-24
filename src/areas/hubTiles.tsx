// The collections' page top, and the numbers with a label under them.
import { StyleSheet, Text, View } from 'react-native';
import { useWindowSize } from '../ui/useWindowSize';
import { useTheme } from '../ui/useTheme';
import { PageHeader, type Fact, type PageAction } from '../ui/PageHeader';

/** Below this window width the numbers go two to a row (the page header's phone width). */
const PHONE_MAX = 600;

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

/** A number over its label in a light box (the Journal card's stats). */
export function StatBox({ value, label, a11y }: { value: string; label: string; a11y?: string }) {
  const t = useTheme();
  const phone = useWindowSize().width < PHONE_MAX; // two in a row: four broke "month" in the middle
  return (
    <View
      style={[
        styles.statBox,
        phone && { flexGrow: 1, flexShrink: 0, flexBasis: '40%' },
        { backgroundColor: t.glass2, borderColor: t.edge },
      ]}
    >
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
      <Text style={[t.type.small, { color: t.mute }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  statBox: { flex: 1, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 12, minHeight: 72, justifyContent: 'center' },
});
