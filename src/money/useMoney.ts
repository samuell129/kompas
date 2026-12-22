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
  categorize,
  mergeTxs,
  monthOf,
  newestFirst,
  toAccounts,
  toBudget,
  toPlanned,
  toRules,
  toTrades,
  toTxs,
  type DataKind,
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

  /** Replaces one data file's list (rows keep their ids, so two devices merge row by row). */
  const saveList = useCallback(
    async (kind: DataKind, rows: object[]) => {
      const { name, list } = DATA_FILES[kind];
      const id = await records.ensure(MONEY_FOLDER, 'money', name, { kind });
      await records.update(id, (f) => withValue({ ...f, kind }, list, rows.length ? rows : undefined));
    },
    [records],
  );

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

  /** A transaction's category, changed in its month's file. */
  const setCategory = useCallback(
    async (tx: Tx, category: string) => {
      const month = months.find((m) => toTxs(m.fields.items).some((t) => t.id === tx.id));
      const id = month ? String(month.fields.id) : undefined;
      if (!id) return;
      await records.update(id, (f) => ({
        ...f,
        items: (Array.isArray(f.items) ? (f.items as RecordFields[]) : []).map((r) => (r.id === tx.id ? { ...r, category } : r)),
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

  /** Saves the rules and sorts every transaction again with them (Příjem stays Příjem). */
  const saveRules = useCallback(
    async (rows: { id: string; match: string; category: string }[], recategorize: boolean) => {
      await saveList('rules', rows);
      if (!recategorize) return;
      const rules = rows.length ? rows : DEFAULT_RULES;
      for (const m of months) {
        await records.update(String(m.fields.id), (f) => ({
          ...f,
          items: toTxs(f.items).map((t) => ({ ...t, category: categorize(t.payee, t.note, t.amount, rules) })),
        }));
      }
    },
    [months, records, saveList],
  );

  /** A new empty money note; returns its local id for the note editor. */
  const newNote = useCallback(async () => (await notesService.createNote({ collection: 'money' })).localId, [notesService]);

  return { ...data, saveList, editRow, putRow, removeRow, importTxs, setCategory, setPayeeCategory, saveRules, newNote };
}
export type Money = ReturnType<typeof useMoney>;
