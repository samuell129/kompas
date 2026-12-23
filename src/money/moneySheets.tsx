// The Money sheets (Stage 8): one form sheet for adding or changing a row (a trade, a bill, a budget
// line, a child's account, a rule, a payment), and the bank CSV import.
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Modal } from '../ui/Modal';
import { Button, Chip, TextField } from '../ui/controls';
import { GlassCard } from '../ui/glass';
import { useTheme } from '../ui/useTheme';
import {
  decodeCsv,
  foreignPayments,
  guessColumns,
  kc,
  parseCsv,
  parseNumber,
  rowsToTxs,
  type ColumnGuess,
  type Rule,
  type Tx,
} from './moneyModel';
import { CategoryPill } from './moneyUi';
import { useGrowIn } from '../ui/motion';
import { SECTION_HEADING } from '../ui/heading';

export type FormField = {
  key: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  /** A number (comma or dot); checked before Save. */
  number?: boolean;
  /** Pieces and coins: "1.234" is one and a bit, not a thousand. */
  exact?: boolean;
  /** A date YYYY-MM-DD; may be left empty unless required. */
  date?: boolean;
  options?: readonly { value: string; label: string }[];
  /** Two of these in a row share a line. */
  half?: boolean;
};

/** A few fields (they may follow the values), Save, `more` and with onDelete a Delete button. `note` is a line under the fields. `check` may refuse the values with a message. */
export function FormSheet({
  title,
  fields: given,
  note,
  more,
  initial = {},
  saveLabel = 'Save',
  onSave,
  onDelete,
  onClose,
  check,
}: {
  title: string;
  fields: FormField[] | ((values: Record<string, string>) => FormField[]);
  note?: (values: Record<string, string>) => string | null;
  more?: { label: string; onPress: () => void };
  initial?: Record<string, string>;
  saveLabel?: string;
  onSave: (values: Record<string, string>) => void;
  onDelete?: () => void;
  onClose: () => void;
  check?: (values: Record<string, string>) => string | null;
}) {
  const t = useTheme();
  const grow = useGrowIn();
  const [values, setValues] = useState<Record<string, string>>(initial);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const fields = typeof given === 'function' ? given(values) : given;
  const said = note?.(values);
  const set = (k: string, v: string) => {
    setValues((x) => ({ ...x, [k]: v }));
    setError('');
  };
  const save = () => {
    const v = Object.fromEntries(fields.map((f) => [f.key, (values[f.key] ?? '').trim()]));
    for (const f of fields) {
      if (f.required && !v[f.key]) return setError(`${f.label} is missing.`);
      if (f.number && v[f.key] && !Number.isFinite(parseNumber(v[f.key], f.exact ? 'none' : 'dot')))
        return setError(`${f.label} is not a number.`);
      if (f.date && v[f.key] && !/^\d{4}-\d{2}-\d{2}$/.test(v[f.key])) return setError(`${f.label}: write the date as 2026-12-17.`);
    }
    const refused = check?.(v);
    if (refused) return setError(refused);
    onSave(v);
  };
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: 'rgba(0,0,0,0.35)' }]}>
        <GlassCard testID="money-sheet" style={[styles.sheet, grow]}>
          <ScrollView style={styles.scroll} contentContainerStyle={{ gap: t.space.md, padding: RING }} keyboardShouldPersistTaps="handled">
            <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
              {title}
            </Text>
            <View style={[styles.fields, { gap: t.space.md }]}>
              {fields.map((f) => (
                <View key={f.key} style={[styles.formField, f.half && styles.half]}>
                  <Text style={[t.type.small, { color: t.mute }]}>{f.label}</Text>
                  {f.options ? (
                    <View style={styles.chips}>
                      {f.options.map((o) => (
                        <Chip
                          key={o.value}
                          label={o.label}
                          accessibilityLabel={`${f.label} ${o.label}`}
                          selected={values[f.key] === o.value}
                          onPress={() => set(f.key, values[f.key] === o.value && !f.required ? '' : o.value)}
                        />
                      ))}
                    </View>
                  ) : (
                    <TextField
                      accessibilityLabel={f.label}
                      placeholder={f.placeholder}
                      value={values[f.key] ?? ''}
                      onChangeText={(v) => set(f.key, v)}
                      inputMode={f.number ? 'decimal' : undefined}
                      autoCapitalize={f.date || f.number ? 'none' : 'sentences'}
                      onSubmitEditing={save}
                    />
                  )}
                </View>
              ))}
            </View>
            {!!said && <Text style={[t.type.small, { color: t.mute }]}>{said}</Text>}
            {more && <Button label={more.label} variant="secondary" onPress={more.onPress} style={{ alignSelf: 'flex-start' }} />}
            {!!error && (
              <Text accessibilityRole="alert" style={[t.type.small, { color: t.danger }]}>
                {error}
              </Text>
            )}
            <View style={styles.buttons}>
              {onDelete &&
                (confirm ? (
                  <Button label="Delete for good" variant="danger" onPress={onDelete} />
                ) : (
                  <Button label="Delete" variant="danger" onPress={() => setConfirm(true)} />
                ))}
              <View style={{ flex: 1 }} />
              <Button label="Cancel" variant="secondary" onPress={onClose} />
              <Button label={saveLabel} onPress={save} />
            </View>
          </ScrollView>
        </GlassCard>
      </View>
    </Modal>
  );
}

const ROLES = [
  { key: 'date', label: 'Date' },
  { key: 'amount', label: 'Amount' },
  { key: 'payee', label: 'Payee' },
  { key: 'note', label: 'Message' },
  { key: 'currency', label: 'Currency' },
] as const;

/** Read a file the person picks (web: the browser's file dialog). */
function pickFile(): Promise<Uint8Array | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,.txt,text/csv';
    input.onchange = async () => {
      const f = input.files?.[0];
      resolve(f ? new Uint8Array(await f.arrayBuffer()) : null);
    };
    input.click();
  });
}

/**
 * Import bank CSV (inventory 7.4): pick the statement, check the columns Kompas guessed (change any),
 * see the first payments with their categories, Import. Payments already imported are skipped.
 */
export function CsvImportSheet({
  rules,
  onImport,
  onClose,
  read = pickFile,
}: {
  rules: Rule[];
  onImport: (txs: Tx[]) => Promise<number>;
  onClose: () => void;
  read?: () => Promise<Uint8Array | null>;
}) {
  const t = useTheme();
  const grow = useGrowIn();
  const [rows, setRows] = useState<string[][] | null>(null);
  const [cols, setCols] = useState<ColumnGuess | null>(null);
  const [done, setDone] = useState<{ added: number; total: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const choose = async () => {
    setError('');
    const bytes = await read();
    if (!bytes) return;
    const r = parseCsv(decodeCsv(bytes));
    if (!r.length) return setError('That file has no rows.');
    setRows(r);
    setCols(guessColumns(r));
    setDone(null);
  };

  const header = rows && cols ? rows[cols.headerRow] : [];
  const txs = rows && cols && cols.date >= 0 && cols.amount >= 0 ? rowsToTxs(rows, cols, rules) : [];
  const foreign = rows && cols && cols.date >= 0 && cols.amount >= 0 ? Object.entries(foreignPayments(rows, cols)) : [];
  const run = async () => {
    setBusy(true);
    try {
      setDone({ added: await onImport(txs), total: txs.length });
    } catch {
      setError('Saving failed; nothing was lost. Try again.');
    }
    setBusy(false);
  };

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: 'rgba(0,0,0,0.35)' }]}>
        <GlassCard testID="csv-import" style={[styles.sheet, grow, { maxWidth: 620 }]}>
          <ScrollView style={styles.scroll} contentContainerStyle={{ gap: t.space.md, padding: RING }} keyboardShouldPersistTaps="handled">
            <Text {...SECTION_HEADING} style={[t.type.section, { color: t.ink }]}>
              Import bank CSV
            </Text>
            {Platform.OS !== 'web' && read === pickFile ? (
              <Text style={[t.type.body, { color: t.mute }]}>The import works in the web app, on the PC or the iPhone.</Text>
            ) : done ? (
              <Text accessibilityRole="alert" style={[t.type.body, { color: t.ink }]}>
                {done.added ? `Added ${done.added} payment${done.added === 1 ? '' : 's'}.` : 'Nothing new.'}
                {done.total > done.added
                  ? ` ${done.total - done.added} ${done.total - done.added === 1 ? 'was' : 'were'} already there.`
                  : ''}
              </Text>
            ) : !rows || !cols ? (
              <>
                <Text style={[t.type.body, { color: t.mute }]}>
                  Export a statement from your bank’s internet banking as CSV, then choose the file. Any Czech bank works; importing the
                  same statement twice adds nothing.
                </Text>
                <Button label="Choose a CSV file" onPress={() => void choose()} />
              </>
            ) : (
              <>
                <Text style={[t.type.small, { color: t.mute }]}>Kompas guessed the columns; tap another to change one.</Text>
                {ROLES.map((role) => (
                  <View key={role.key} style={{ gap: 4 }}>
                    <Text style={[t.type.small, { color: t.ink, fontWeight: '600' }]}>{role.label}</Text>
                    <View style={styles.chips}>
                      {role.key !== 'date' && role.key !== 'amount' && (
                        <Chip
                          label="None"
                          accessibilityLabel={`${role.label} none`}
                          selected={cols[role.key] < 0}
                          onPress={() => setCols({ ...cols, [role.key]: -1 })}
                        />
                      )}
                      {header.map((h, i) =>
                        h ? (
                          <Chip
                            key={i}
                            label={h}
                            accessibilityLabel={`${role.label} ${h}`}
                            selected={cols[role.key] === i}
                            onPress={() => setCols({ ...cols, [role.key]: i })}
                          />
                        ) : null,
                      )}
                    </View>
                  </View>
                ))}
                <Text style={[t.type.small, { color: t.mute }]}>
                  {txs.length
                    ? `${txs.length} payment${txs.length === 1 ? '' : 's'} found. The first ones:`
                    : 'No payments found with these columns.'}
                </Text>
                {foreign.length > 0 && (
                  <Text accessibilityRole="alert" style={[t.type.small, { color: t.danger }]}>
                    {`Left out, because Kompas counts in Kč: ${foreign.map(([c, n]) => `${n} payment${n === 1 ? '' : 's'} in ${c}`).join(', ')}.`}
                  </Text>
                )}
                {txs.slice(0, 5).map((x) => (
                  <View key={x.id} style={[styles.preview, { borderTopColor: t.line }]}>
                    <Text style={[t.type.small, { color: t.mute, width: 78 }]}>{x.date}</Text>
                    <Text numberOfLines={1} style={[t.type.small, { color: t.ink, flex: 1 }]}>
                      {x.payee || x.note || '–'}
                    </Text>
                    <CategoryPill category={x.category} />
                    <Text style={[t.type.small, { color: t.ink, minWidth: 90, textAlign: 'right' }]}>{kc(x.amount, 2)}</Text>
                  </View>
                ))}
              </>
            )}
            {!!error && (
              <Text accessibilityRole="alert" style={[t.type.small, { color: t.danger }]}>
                {error}
              </Text>
            )}
            <View style={styles.buttons}>
              {!!rows && <Button label="Another file" variant="secondary" onPress={() => void choose()} />}
              <View style={{ flex: 1 }} />
              <Button label={done ? 'Done' : 'Cancel'} variant="secondary" onPress={onClose} />
              {!!rows && !done && (
                <Button label={busy ? 'Importing…' : `Import ${txs.length}`} disabled={!txs.length || busy} onPress={() => void run()} />
              )}
            </View>
          </ScrollView>
        </GlassCard>
      </View>
    </Modal>
  );
}

/** Room for the frame of keyboard focus, which the scroll area would cut off at its edge. */
const RING = 4;

const styles = StyleSheet.create({
  scroll: { margin: -RING },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  sheet: { width: '100%', maxWidth: 460, maxHeight: '90%', padding: 18 },
  fields: { flexDirection: 'row', flexWrap: 'wrap' },
  formField: { flexBasis: '100%', gap: 4, minWidth: 0 },
  half: { flexBasis: 130, flexGrow: 1, justifyContent: 'flex-end' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth },
});
