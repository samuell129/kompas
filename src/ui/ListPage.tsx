// A collection's page (Apple redesign, 24 Dec 2026): its list, and on a wide PC window beside it the open thing, or the
// page's overview while nothing is open. Elsewhere the overview stands under the list and a thing opens as a page.
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AreaHeader } from '../areas/hubTiles';
import { homeLink, type Fact, type PageAction } from './PageHeader';
import { Columns } from './Columns';
import { NothingYet } from './NothingYet';
import { PageScroll } from './PageScroll';
import { PAGE_MAX } from './pageWidth';
import { Split, useSplit } from './Sheet';
import { useTheme } from './useTheme';

export function ListPage({
  picture,
  title,
  sub,
  action,
  action2,
  links,
  first,
  list,
  overview,
  open,
  detail,
  empty,
  home = true,
  sheet,
  paper,
}: {
  picture: string;
  title: string;
  sub: string | Fact[];
  action?: PageAction;
  action2?: PageAction;
  links?: PageAction[];
  /** Without the second column: above the list, not under it (a map). */
  first?: ReactNode;
  list: ReactNode;
  /** The second column while nothing is open. */
  overview?: ReactNode;
  /** The open thing: its id, and its page. */
  open?: string;
  detail?: ReactNode;
  /** Nothing in the whole collection: what it is for and the way to begin, instead of the lists. */
  empty?: { text: string; action: { label: string; onPress: () => void } };
  /** A Home button where no bar has one; a page inside a collection (Worship) has a way back instead. */
  home?: boolean;
  /** Dialogs. */
  sheet?: ReactNode;
  /** From usePaper: the whole page can be printed. */
  paper?: object;
}) {
  const t = useTheme();
  const split = useSplit();
  const head = (
    <AreaHeader
      picture={picture}
      title={title}
      sub={empty ? '' : sub}
      action={action}
      action2={action2}
      links={home ? [homeLink(() => router.navigate('/')), ...(links ?? [])] : links}
    />
  );
  const page = [styles.content, { gap: t.space.md }];
  const nothing = empty && <NothingYet picture={picture} {...empty} />;
  if (split)
    return (
      <View {...paper} style={styles.fill}>
        <Split
          selected={open}
          list={
            <PageScroll contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
              {head}
              {!empty && list}
            </PageScroll>
          }
          detail={
            detail ?? (
              <PageScroll contentContainerStyle={[page, !!empty && styles.grow]} keyboardShouldPersistTaps="handled">
                {nothing ?? (
                  <>
                    {first}
                    {overview}
                  </>
                )}
              </PageScroll>
            )
          }
        />
        {sheet}
      </View>
    );
  return (
    <PageScroll {...paper} contentContainerStyle={page} keyboardShouldPersistTaps="handled">
      {head}
      {nothing ?? (
        <>
          {first}
          {list}
          {overview}
        </>
      )}
      {sheet}
    </PageScroll>
  );
}

/** Two cards of an overview beside each other in the second column, under each other elsewhere. */
export function Halves({ children }: { children: [ReactNode, ReactNode] }) {
  return useSplit() ? <Columns sizes={[1, 1]}>{children}</Columns> : <>{children}</>;
}

const styles = StyleSheet.create({
  grow: { flexGrow: 1 },
  fill: { flex: 1 },
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
});
