// Money's files read through the index and written through the record service: one data file per
// list (money/stocks.md, …) made the first time something is saved, and one file per month of
// transactions (money/transactions/2026-12.md).
import { useCallback, useMemo } from 'react';
import type { IndexEntry } from '../data/fileIndex';
import { withValue, type RecordFields } from '../records/records';
import { extractTitle } from '../model/note';
import { useNotesService } from '../notes/NotesContext';
import { useRecordList, useRecords } from '../records/useRecords';
import { toBankAccounts } from './accounts';
import {
  DATA_FILES,
  DEFAULT_RULES,
  MONEY_FOLDER,
  TX_FOLDER,
  mergeTxs,
  monthOf,
  newestFirst,
  payPlanned,
  toAccounts,
  toBudget,
  toPlanned,
  toRules,
  toTrades,
  toTxs,
  type CategoryChange,
  type DataKind,
  type Rule,
  type Tx,
} from './moneyModel';

const kindOf = (e: IndexEntry, kind: DataKind) =>
  e.fields.kind === kind || e.path.toLowerCase() === `${MONEY_FOLDER}/${DATA_FILES[kind].name}.md`;

export function useMoney() {
  const entries = useRecordList(MONEY_FOLDER);
  const months = useRecordList(TX_FOLDER);
  const allNotes = useRecordList('notes');
  const records = useRecords();
  const notesService = useNotesService();

  const data = useMemo(() => {
    const list = (kind: DataKind) => entries.find((e) => kindOf(e, kind))?.fields[DATA_FILES[kind].list];
    const savedRules = toRules(list('rules'));
    return {
      stocks: toTrades(list('stocks')),
      crypto: toTrades(list('crypto'), true),
      accounts: toBankAccounts(list('accounts')),
      kids: toAccounts(list('kids')),
      budget: toBudget(list('budget')),
      planned: toPlanned(list('planned')),
      rules: savedRules.length ? savedRules : DEFAULT_RULES,
      customRules: savedRules.length > 0,
      txs: months.flatMap((m) => toTxs(m.fields.items)).sort(newestFirst),
      // Money notes are ordinary notes marked collection: money (like a Health section's notes).
      notes: allNotes
        .filter((e) => e.fields.collection === 'money' && !e.fields.archived)
        .map((e) => ({
          localId: e.localId,
          title: extractTitle(e.body) || 'Untitled',
          updated: String(e.fields.updated ?? e.fields.created ?? ''),
        }))
        .sort((a, b) => b.updated.localeCompare(a.updated)),
    };
  }, [entries, months, allNotes]);

  /** Changes one row of a data file's list. */
  const editRow = useCallback(
    async (kind: DataKind, rowId: string, change: (row: RecordFields) => RecordFields) => {
      const { name, list } = DATA_FILES[kind];
      const id = await records.ensure(MONEY_FOLDER, 'money', name, { kind });
      await records.update(id, (f) => {
        const rows = Array.isArray(f[list]) ? (f[list] as RecordFields[]) : [];
        return { ...f, [list]: rows.map((r) => (r.id === rowId ? change(r) : r)) };
      });
    },
    [records],
  );

  /** Changes the rows of a data file's list as they are in the file now, so a save tried again later
   *  can't undo what came meanwhile. */
  const editRows = useCallback(
    async (kind: DataKind, change: (rows: RecordFields[]) => object[]) => {
      const { name, list } = DATA_FILES[kind];
      const id = await records.ensure(MONEY_FOLDER, 'money', name, { kind });
      await records.update(id, (f) => {
        const rows = change(Array.isArray(f[list]) ? (f[list] as RecordFields[]) : []);
        return withValue({ ...f, kind }, list, rows.length ? rows : undefined);
      });
    },
    [records],
  );
  /** Adds the row, or puts it in the place of the one with its id. */
  const putRow = useCallback(
    (kind: DataKind, row: { id: string }) =>
      editRows(kind, (rows) =>
        rows.some((r) => r.id === row.id) ? rows.map((r) => (r.id === row.id ? { ...r, ...row } : r)) : [...rows, row],
      ),
    [editRows],
  );
  /** Ticks a planned expense paid or not; returns the date of the next one it made. */
  const payRow = useCallback(
    async (id: string, paid: boolean) => {
      let next: string | undefined;
      await editRows('planned', (rows) => {
        const done = payPlanned(rows, id, paid);
        next = done.next;
        return done.rows;
      });
      return next;
    },
    [editRows],
  );
  const removeRow = useCallback((kind: DataKind, id: string) => editRows(kind, (rows) => rows.filter((r) => r.id !== id)), [editRows]);

  /** Adds transactions to their months; ones already there are skipped. Returns how many were new. */
  const importTxs = useCallback(
    async (txs: Tx[]) => {
      const byMonth = new Map<string, Tx[]>();
      for (const t of txs) byMonth.set(monthOf(t.date), [...(byMonth.get(monthOf(t.date)) ?? []), t]);
      let added = 0;
      for (const [month, rows] of byMonth) {
        const id = await records.ensure(TX_FOLDER, 'money', month, { kind: 'transactions', month });
        await records.update(id, (f) => {
          const merged = mergeTxs(toTxs(f.items), rows);
          added += merged.added;
          return { ...f, kind: 'transactions', month, items: merged.items };
        });
      }
      return added;
    },
    [records],
  );

  /** A transaction's category, picked by hand, changed in its month's file. */
  const setCategory = useCallback(
    async (tx: Tx, category: string) => {
      const month = months.find((m) => toTxs(m.fields.items).some((t) => t.id === tx.id));
      const id = month ? String(month.fields.id) : undefined;
      if (!id) return;
      await records.update(id, (f) => ({
        ...f,
        items: (Array.isArray(f.items) ? (f.items as RecordFields[]) : []).map((r) =>
          r.id === tx.id ? { ...r, category, hand: true } : r,
        ),
      }));
    },
    [months, records],
  );

  /** Every payment to this payee (any month, spending only) gets the category. */
  const setPayeeCategory = useCallback(
    async (payee: string, category: string) => {
      const key = payee.trim().toLowerCase();
      for (const m of months) {
        if (!toTxs(m.fields.items).some((t) => t.amount < 0 && t.payee.toLowerCase() === key)) continue;
        await records.update(String(m.fields.id), (f) => ({
          ...f,
          items: toTxs(f.items).map((t) => (t.amount < 0 && t.payee.toLowerCase() === key ? { ...t, category } : t)),
        }));
      }
    },
    [months, records],
  );

  /** Adds a rule (`first`: before the others) or changes the one with its id. The starting rules are
   *  written down with the first change. */
  const putRule = useCallback(
    (rule: Rule, first = false) =>
      editRows('rules', (rows) => {
        const now: object[] = rows.length ? rows : DEFAULT_RULES;
        if (now.some((r) => (r as Rule).id === rule.id)) return now.map((r) => ((r as Rule).id === rule.id ? { ...r, ...rule } : r));
        return first ? [rule, ...now] : [...now, rule];
      }),
    [editRows],
  );
  const removeRule = useCallback(
    (id: string) =>
      editRows('rules', (rows) => (rows.length ? rows : (DEFAULT_RULES as unknown as RecordFields[])).filter((r) => r.id !== id)),
    [editRows],
  );

  /** Gives payments another category, each only if it still has the one it had before. */
  const changeCategories = useCallback(
    async (changes: Map<string, CategoryChange>) => {
      for (const m of months) {
        if (!toTxs(m.fields.items).some((t) => changes.has(t.id))) continue;
        await records.update(String(m.fields.id), (f) => ({
          ...f,
          items: (Array.isArray(f.items) ? (f.items as RecordFields[]) : []).map((r) => {
            const c = changes.get(String(r.id));
            return c && (r.category || 'Ostatní') === c.from ? { ...r, category: c.to } : r;
          }),
        }));
      }
    },
    [months, records],
  );

  /** A new empty money note; returns its local id for the note editor. */
  const newNote = useCallback(async () => (await notesService.createNote({ collection: 'money' })).localId, [notesService]);

  return {
    ...data,
    editRow,
    putRow,
    removeRow,
    payRow,
    importTxs,
    setCategory,
    setPayeeCategory,
    putRule,
    removeRule,
    changeCategories,
    newNote,
  };
}
export type Money = ReturnType<typeof useMoney>;
