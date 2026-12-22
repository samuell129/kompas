import { StyleSheet, Text, View } from 'react-native';
import { parseNote } from '@/src/model/note';
import { fieldDiff, fieldLine } from '@/src/sync/fieldDiff';
import { isFixedPath } from '@/src/model/paths';
import { useConflicts, useNotesService } from '@/src/notes/useNotes';
import { confirmAction } from '@/src/ui/confirm';
import { Button } from '@/src/ui/controls';
import { GlassCard, Surface } from '@/src/ui/glass';
import { noteTitle } from '@/src/ui/format';
import { PageScroll } from '@/src/ui/PageScroll';
import { useTheme } from '@/src/ui/useTheme';
import { SECTION_HEADING } from '@/src/ui/heading';

// 'name (conflict pc1abc 2026-12-06 1432).md' -> device tag and date from the file name.
function copyLabel(path: string): string {
  const m = /\(conflict (\S+) (\d{4}-\d{2}-\d{2}) (\d{2})(\d{2})\)/.exec(path);
  return m ? `Conflict copy (${m[1]}, ${m[2]} ${m[3]}:${m[4]})` : 'Conflict copy';
}

const excerpt = (body: string) => {
  const s = body.trim().replace(/\s+/g, ' ');
  return s.length > 80 ? `${s.slice(0, 80)}…` : s;
};

export default function ConflictsScreen() {
  const t = useTheme();
  const service = useNotesService();
  const items = useConflicts();

  const run = (fn: () => Promise<void>) => {
    fn().catch((e) => console.warn('Resolving conflict failed', e));
  };

  return (
    <View style={styles.screen}>
      <PageScroll contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.pad}>
        {items.length === 0 && <Text style={[t.type.body, { color: t.onWall2 }]}>No conflicts</Text>}
        {items.map((item) => {
          const { copy, original } = item;
          const id = copy.localId;
          const copyBody = parseNote(copy.content).body;
          const currentBody = original ? parseNote(original.content).body : '';
          const fields = original ? fieldDiff(original.content, copy.content) : [];
          const fieldList = (side: 'current' | 'copy') =>
            fields.length > 0 && (
              <View style={styles.fields}>
                {fields.map((f) => (
                  <Text key={f.key} style={[styles.field, { color: t.ink }]}>
                    {fieldLine(f.key, f[side])}
                  </Text>
                ))}
              </View>
            );
          // Both destructive choices discard one version: confirm and name it.
          const actions: { label: string; variant: 'primary' | 'danger'; press: () => void }[] = [
            {
              label: 'Keep conflict copy',
              variant: 'danger',
              press: () =>
                original
                  ? confirmAction(
                      'Replace current version?',
                      `The current version will be discarded: "${excerpt(currentBody)}"`,
                      'Replace',
                      () => run(() => service.resolveConflictKeepMine(id)),
                    )
                  : run(() => service.resolveConflictKeepMine(id)), // original gone: nothing is discarded
            },
            {
              label: 'Keep current',
              variant: 'danger',
              press: () =>
                confirmAction('Delete conflict copy?', `The conflict copy will be discarded: "${excerpt(copyBody)}"`, 'Delete copy', () =>
                  run(() => service.resolveConflictKeepTheirs(id)),
                ),
            },
          ];
          // One day, review or settings file each: a second one would never be read.
          if (!original || !isFixedPath(original.path))
            actions.push({ label: 'Keep both', variant: 'primary', press: () => run(() => service.resolveConflictKeepBoth(id)) });
          return (
            <GlassCard key={id} style={styles.card}>
              <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
                {noteTitle(original ?? copy)}
              </Text>
              <Text style={[styles.label, { color: t.mute }]}>{original ? 'Current version' : 'Original is gone'}</Text>
              {original && (
                <Surface style={styles.body}>
                  {fieldList('current')}
                  {currentBody.trim() ? <Text style={[t.type.body, { color: t.ink }]}>{currentBody}</Text> : null}
                </Surface>
              )}
              <Text style={[styles.label, { color: t.mute }]}>{copyLabel(copy.path)}</Text>
              <Surface style={styles.body}>
                {fieldList('copy')}
                {copyBody.trim() || !fields.length ? <Text style={[t.type.body, { color: t.ink }]}>{copyBody}</Text> : null}
              </Surface>
              <View style={styles.actions}>
                {actions.map((a) => (
                  <Button key={a.label} label={a.label} variant={a.variant} onPress={a.press} />
                ))}
              </View>
            </GlassCard>
          );
        })}
      </PageScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  pad: { padding: 16, gap: 16 },
  card: { padding: 16, gap: 8 },
  label: { fontSize: 13, fontWeight: '600', marginTop: 4 },
  body: { padding: 12, borderRadius: 12, gap: 8 },
  fields: { gap: 2 },
  field: { fontSize: 14, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' },
});
