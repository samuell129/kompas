// An area's page (Personal, Work; Apple redesign, 24 Dec 2026): one large line on top, the area's parts as lines with
// their counts, its folders, and the Overview: beside them on a wide PC window, under them elsewhere.
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import type { Href } from 'expo-router';
import { FoldersCard } from '../personal/FoldersCard';
import type { FolderArea } from '../personal/folders';
import { useTheme } from '../ui/appearance';
import { PageHeader, type PageAction } from '../ui/PageHeader';
import { PageScroll } from '../ui/PageScroll';
import { PAGE_MAX } from '../ui/pageWidth';
import { Hero, NavRow, RowGroup } from '../ui/Rows';
import { Split, useSplit } from '../ui/Sheet';

export interface Part {
  label: string;
  picture: string;
  value: string;
  warn?: string;
  href: string;
}

function OverviewIcon() {
  const t = useTheme();
  return (
    <View style={styles.icon}>
      <SymbolView name={{ ios: 'square.grid.2x2', android: 'grid_view', web: 'grid_view' } as never} tintColor={t.ink} size={20} />
    </View>
  );
}

export function AreaPage({
  area,
  title,
  facts,
  hero,
  parts,
  overview,
  actions,
  foldersLast,
  onOpen,
}: {
  area: FolderArea;
  title: string;
  /** Under "Overview" on the PC, under the page's title elsewhere. */
  facts?: string;
  hero: { picture: string; kicker: string; title: string; sub?: string; href: string };
  parts: Part[];
  overview: ReactNode;
  actions: PageAction[];
  /** Without a second column: the folders stand under the overview. */
  foldersLast?: boolean;
  onOpen: (href: Href) => void;
}) {
  const t = useTheme();
  const split = useSplit();
  const folders = <FoldersCard area={area} onOpen={onOpen} />;
  const top = (
    <>
      <PageHeader title={title} facts={split ? undefined : facts} links={actions} />
      <Hero {...hero} onPress={() => onOpen(hero.href as Href)} />
      <RowGroup testID="area-parts">
        {split && <NavRow id="overview" left={<OverviewIcon />} title="Overview" onPress={() => undefined} />}
        {parts.map((p) => (
          <NavRow
            key={p.label}
            testID="part-row"
            picture={p.picture}
            title={p.label}
            warn={p.warn}
            value={p.value}
            onPress={() => onOpen(p.href as Href)}
          />
        ))}
      </RowGroup>
    </>
  );
  const page = [styles.content, { gap: t.space.md }];
  if (split)
    return (
      <Split
        selected="overview"
        list={
          <PageScroll contentContainerStyle={{ gap: 6 }}>
            {top}
            {folders}
          </PageScroll>
        }
        detail={
          <PageScroll contentContainerStyle={page} keyboardShouldPersistTaps="handled">
            <View>
              <Text accessibilityRole="header" style={[styles.overview, { color: t.ink }]}>
                Overview
              </Text>
              {!!facts && <Text style={[styles.facts, { color: t.mute }]}>{facts}</Text>}
            </View>
            {overview}
          </PageScroll>
        }
      />
    );
  return (
    <PageScroll contentContainerStyle={page} keyboardShouldPersistTaps="handled">
      {top}
      {!foldersLast && folders}
      {overview}
      {foldersLast && folders}
    </PageScroll>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
  icon: { width: 28, alignItems: 'center' },
  overview: { fontSize: 26, fontWeight: '700', letterSpacing: -0.4 },
  facts: { fontSize: 14 },
});
