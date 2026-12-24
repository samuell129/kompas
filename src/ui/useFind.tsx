// Search and filters of a list page (Apple redesign, 24 Dec 2026). In a narrow list (the phone, the PC's left column)
// they open from two quiet buttons by the title, and stay while they hold something; on a page with room they show.
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { TextField } from './controls';
import { FilterStrip } from './FilterStrip';
import type { PageAction } from './PageHeader';
import { usePhoneTop } from './phoneTop';
import { usePane } from './useWindowSize';

export function useFind({
  search,
  filters,
  chosen = '',
}: {
  search?: { label: string; placeholder: string; value: string; onChange: (v: string) => void };
  /** The chips; nothing to choose from: no button. */
  filters?: ReactNode;
  /** The filter that is on, '' for none. */
  chosen?: string;
}): { links: PageAction[]; bar: ReactNode } {
  const phone = usePhoneTop() !== null;
  const column = usePane()?.kind === 'list';
  const compact = phone || column;
  const [searching, setSearching] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const field = search && (!compact || searching || !!search.value) && (
    <TextField
      accessibilityLabel={search.label}
      placeholder={search.placeholder}
      value={search.value}
      onChangeText={search.onChange}
      autoFocus={compact && searching}
      containerStyle={compact ? undefined : styles.field}
    />
  );
  const chips =
    filters && (!compact || filtering || !!chosen) ? (
      compact ? (
        <FilterStrip chosen={chosen}>{filters}</FilterStrip>
      ) : (
        <View style={styles.chips}>{filters}</View>
      )
    ) : null;
  return {
    links: [
      ...(search
        ? [
            {
              label: 'Search',
              onPress: () => {
                if (searching) search.onChange('');
                setSearching(!searching);
              },
              phone: { in: 'top', icon: ['search', 'magnifyingglass'] },
              phoneOnly: true,
            } satisfies PageAction,
          ]
        : []),
      ...(filters
        ? [
            {
              label: 'Filter',
              onPress: () => setFiltering(!filtering),
              phone: { in: 'top', icon: ['filter_list', 'line.3.horizontal.decrease'] },
              phoneOnly: true,
            } satisfies PageAction,
          ]
        : []),
    ],
    bar:
      field || chips ? (
        <View style={styles.bar}>
          {field || null}
          {chips}
        </View>
      ) : null,
  };
}

const styles = StyleSheet.create({
  bar: { gap: 10 },
  field: { maxWidth: 480 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
});
