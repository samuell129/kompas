// Settings → Calendar → People (owner only): who may use this Kompas helper, and inviting or removing them.
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useEventsActions } from '../calendar/EventsProvider';
import { HelperError, type HelperMember } from '../calendar/helperClient';
import { Button, TextField } from '../ui/controls';
import { confirmAction } from '../ui/confirm';
import { useTheme } from '../ui/useTheme';
import { SECTION_HEADING } from '../ui/heading';

const UNREACHABLE = "Couldn't reach the helper.";
const MAX_NAME = 60; // the helper's limit

/** What a refused Add says: the helper names the owner's own id and a bad id or name. */
function addProblem(e: unknown): string {
  if (e instanceof HelperError && e.kind === 'owner') return 'That is your own id.';
  if (e instanceof HelperError && e.kind === 'bad-member') return `Use a name of up to ${MAX_NAME} characters.`;
  return UNREACHABLE;
}

export function PeopleSection() {
  const t = useTheme();
  const { client } = useEventsActions();
  const [people, setPeople] = useState<HelperMember[]>([]);
  const [driveId, setDriveId] = useState('');
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const mounted = useRef(true); // no state is set after the screen is left
  const removing = useRef(false); // a second Remove press while one runs is ignored
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(
    () =>
      client!.members().then(
        (list) => {
          if (mounted.current) setPeople(list);
        },
        () => {
          if (mounted.current) setProblem(UNREACHABLE);
        },
      ),
    [client],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    setProblem(null);
    if (!driveId.trim() || !name.trim()) return setProblem('Fill in both the id and the name.');
    setBusy(true);
    try {
      await client!.addMember(driveId.trim(), name.trim());
      if (!mounted.current) return;
      setDriveId('');
      setName('');
      await load();
    } catch (e) {
      if (mounted.current) setProblem(addProblem(e));
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const remove = (m: HelperMember) => {
    if (removing.current) return;
    confirmAction(`Remove ${m.name}?`, 'They lose access to this Kompas and their Google approval is deleted.', 'Remove', () => {
      if (removing.current) return;
      removing.current = true;
      setProblem(null);
      client!
        .removeMember(m.driveId)
        .then(load, () => {
          if (mounted.current) setProblem(UNREACHABLE);
        })
        .finally(() => (removing.current = false));
    });
  };

  return (
    <View style={{ gap: t.space.md }}>
      <Text {...SECTION_HEADING} style={[t.type.small, { color: t.mute }]}>
        People
      </Text>
      {people.map((m) => (
        <View key={m.driveId} style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: t.ink }}>{m.owner ? 'You' : m.name}</Text>
            <Text style={[t.type.small, { color: t.mute }]}>{m.googleConnected ? 'Google connected' : 'Google not connected'}</Text>
          </View>
          {!m.owner && <Button label="Remove" accessibilityLabel={`Remove ${m.name}`} variant="secondary" onPress={() => remove(m)} />}
        </View>
      ))}
      <TextField
        accessibilityLabel="Kompas id"
        placeholder="Kompas id"
        value={driveId}
        onChangeText={setDriveId}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <View style={styles.row}>
        <TextField
          accessibilityLabel="Name"
          placeholder="Name"
          value={name}
          onChangeText={setName}
          maxLength={MAX_NAME}
          containerStyle={{ flex: 1 }}
        />
        <Button label="Add" accessibilityLabel="Add person" onPress={() => void add()} disabled={busy} />
      </View>
      {problem && <Text style={{ color: t.danger }}>{problem}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
