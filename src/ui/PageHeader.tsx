// One header for every page (phase 2, layout A, owner's pick 17 Dec; docs/mockups/page-kit.png):
// picture, large title, one line of facts, ONE blue main action, then a second row for the page's
// own links and switches. On the phone the main action spans the width under the title.
// The ⋮ page menu keeps its own corner (PcFrame/TabScreen leave a gutter for it).
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useWindowSize } from './useWindowSize';
import { homePicture } from '../settings/sharedSettings';
import { useTheme } from './appearance';
import { Button } from './controls';
import { useBarName } from './PageScroll';
import { TitleRow } from './TitleRow';

export interface PageAction {
  label: string;
  onPress: () => void;
  icon?: ReactNode;
}

/** One part of the facts line; `warn` parts (overdue…) are red. */
export interface Fact {
  text: string;
  warn?: boolean;
}

/**
 * The facts line from counts: parts that are 0 are left out; with nothing left it says `empty`.
 * A label is one word for any count, or a [singular, plural] pair; one starting with "-" joins its number (5-day).
 */
export function facts(parts: [count: number, label: string | [string, string], warn?: boolean][], empty: string): Fact[] {
  const shown = parts
    .filter(([n]) => n > 0)
    .map(([n, label, warn]): Fact => {
      const word = typeof label === 'string' ? label : label[n === 1 ? 0 : 1];
      const text = word.startsWith('-') ? `${n}${word}` : `${n} ${word}`;
      return warn ? { text, warn } : { text };
    });
  return shown.length ? shown : [{ text: empty }];
}

/** Below this width the page is the phone's: the main action goes full width under the title. */
const PHONE_MAX = 600;

/** The page's picture beside its title. */
export function TitlePicture({ picture }: { picture: string }) {
  const phone = useWindowSize().width < PHONE_MAX;
  return <Image accessibilityLabel="" source={homePicture(picture)} style={phone ? styles.picPhone : styles.pic} contentFit="cover" />;
}

export function PageHeader({
  title,
  picture,
  facts: line,
  action,
  action2,
  links,
  children,
}: {
  title: string;
  /** A home picture's file name (PERSONAL.webp…). */
  picture?: string;
  facts?: string | Fact[];
  action?: PageAction;
  /** A second main action, blue, right beside the first (Worship, Sbor: owner 20 Dec). */
  action2?: PageAction;
  /** Secondary buttons, first on the second row. */
  links?: PageAction[];
  /** The rest of the second row: view switches and the like. */
  children?: ReactNode;
}) {
  const t = useTheme();
  const { width } = useWindowSize();
  const phone = width < PHONE_MAX;
  useBarName(title);
  const parts = typeof line === 'string' ? [{ text: line }] : (line ?? []);
  const first = action && (
    <Button
      testID="page-action"
      label={action.label}
      icon={action.icon}
      onPress={action.onPress}
      style={action2 && phone ? { flex: 1 } : undefined}
    />
  );
  const main = action2 ? (
    <View testID="page-actions" style={[styles.actions, { gap: t.space.sm }]}>
      {first}
      <Button label={action2.label} icon={action2.icon} onPress={action2.onPress} style={phone ? { flex: 1 } : undefined} />
    </View>
  ) : (
    first
  );
  return (
    <View style={{ gap: t.space.sm }}>
      <View testID="page-top" style={[styles.top, { gap: t.space.md }]}>
        <TitleRow>
          <View style={[styles.title, { gap: t.space.md }]}>
            {picture && <TitlePicture picture={picture} />}
            <View style={{ flexShrink: 1 }}>
              <Text accessibilityRole="header" style={[t.type.largeTitle, { color: t.onWall }]}>
                {title}
              </Text>
              {parts.length > 0 && (
                <Text style={[styles.facts, { color: t.onWall2 }]}>
                  {parts.map((p, i) => (
                    <Text key={i}>
                      {i > 0 ? ', ' : ''}
                      <Text style={p.warn ? { color: t.onWallDanger } : undefined}>{p.text}</Text>
                    </Text>
                  ))}
                </Text>
              )}
            </View>
          </View>
        </TitleRow>
        {!phone && main}
      </View>
      {phone && main}
      {(links?.length || children) && (
        <View style={[styles.second, { gap: t.space.sm }]}>
          {links?.map((l) => (
            <Button key={l.label} label={l.label} icon={l.icon} variant="secondary" onPress={l.onPress} />
          ))}
          {children}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  pic: { width: 60, height: 60, borderRadius: 15 },
  picPhone: { width: 48, height: 48, borderRadius: 12 },
  facts: { fontSize: 15, fontWeight: '600' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  second: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
});
