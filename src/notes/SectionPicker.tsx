// Inside a Health & Fitness note: which of your sections it sits in (plan 2026-12-16-health-sections).
// Only for notes of a section that has a page; picking writes the note's `group` field.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { healthSection } from '../fitness/healthSections';
import { parseNote } from '../model/note';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useTheme } from '../ui/useTheme';
import { useNotesService } from './NotesContext';
import { groupKey, groupsOf } from './noteGroups';
import { rowPress, shrink } from '../ui/press';

export function SectionPicker({ localId, content }: { localId: string; content: string }) {
  const t = useTheme();
  const service = useNotesService();
  const settings = useSharedSettings();
  const [open, setOpen] = useState(false);
  const extra = parseNote(content).extra;
  const section = typeof extra.section === 'string' ? extra.section : undefined;
  if (extra.collection !== 'health' || !healthSection(section)) return null;
  const groups = groupsOf(settings, groupKey('health', section!));
  const current = groups.find((g) => g.id === extra.group);
  const choices = [...groups.map((g) => ({ id: g.id as string | null, name: g.name })), { id: null, name: 'Not in a section' }];

  return (
    <View style={[styles.wrap, { borderColor: t.line }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Section: ${current?.name ?? 'Not in a section'}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.row, rowPress(pressed)]}
      >
        <Text style={[t.type.small, { color: t.mute, flex: 1 }]}>Section</Text>
        <Text style={[t.type.small, { color: t.ink, fontWeight: '600' }]}>{`${current?.name ?? 'Not in a section'} ▾`}</Text>
      </Pressable>
      {open && (
        <View accessibilityRole="menu" style={{ paddingBottom: 6 }}>
          {choices.map((c) => {
            const on = (c.id ?? undefined) === (current?.id ?? undefined);
            return (
              <Pressable
                key={c.id ?? 'none'}
                accessibilityRole="menuitem"
                accessibilityLabel={c.name}
                accessibilityState={{ checked: on }}
                onPress={async () => {
                  setOpen(false);
                  if (!on) await service.setFields(localId, { group: c.id });
                }}
                style={({ pressed }) => [styles.choice, on && { backgroundColor: t.fill }, shrink(pressed)]}
              >
                <Text style={[t.type.body, { color: on ? t.onFill : c.id ? t.ink : t.mute }]}>{on ? `${c.name} ✓` : c.name}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 40, gap: 8 },
  choice: { paddingVertical: 8, paddingHorizontal: 10, borderRadius: 8 },
});
