// Money (spec 8.17, inventory 7): the data files under money/, the 11 categories and their rules, the
// bank CSV reader (any Czech bank), positions from trades, budget, planned bills and savings goals.
// Pure functions only; the screens read the files through useMoney.

import { addDays, isRealDate } from '../days/dates';
import { afterDate, monthlyShare, parseRepeat, repeatLabel } from '../days/repeat';

// ------------------------------------------------------------------ files
/** money/<name>.md holds one list each; transactions live one month per file in money/transactions/. */
export const MONEY_FOLDER = 'money';
export const TX_FOLDER = 'money/transactions';
export type MoneyFolder = typeof MONEY_FOLDER | typeof TX_FOLDER;
export const DATA_FILES = {
  stocks: { name: 'stocks', list: 'trades' },
  crypto: { name: 'crypto', list: 'trades' },
  accounts: { name: 'accounts', list: 'accounts' },
  kids: { name: 'kids', list: 'accounts' },
  budget: { name: 'budget', list: 'lines' },
  planned: { name: 'planned', list: 'items' },
  rules: { name: 'rules', list: 'rules' },
} as const;
export type DataKind = keyof typeof DATA_FILES;

/** A short id for a row, so two devices editing one list merge row by row (src/sync/merge.ts). */
export const rowId = () => Math.random().toString(36).slice(2, 10);

// ------------------------------------------------------------------ small readers
export const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
/**
 * A number as people write it: spaces, dots or commas between thousands, a comma or a dot before the
 * decimals, "Kč" and ",-" allowed. NaN when it is not a number. One separator with three digits after it
 * is unclear ("12.400"): `thousands` says which of them then stands between thousands.
 */
export function parseNumber(text: string, thousands: 'none' | 'dot' | 'both' = 'none'): number {
  const t = text
    .replace(/\s|k[čc]|czk/gi, '')
    .replace(/[−–—]/g, '-')
    .replace(/[.,]-+$/, '');
  if (/^[-+]?\d+(\.\d+)?e[-+]?\d+$/i.test(t)) return Number(t);
  if (!/^[-+]?[\d.,]*\d$/.test(t)) return NaN;
  const dot = t.lastIndexOf('.');
  const comma = t.lastIndexOf(',');
  const last = Math.max(dot, comma);
  if (last < 0) return Number(t);
  const sep = t[last];
  const groups = t.split(sep).length - 1;
  let whole = t.slice(0, last);
  if (dot >= 0 && comma >= 0) {
    if (groups > 1) return NaN;
    whole = whole.replace(sep === '.' ? /,/g : /\./g, '');
  } else {
    const grouped = new RegExp(`^[-+]?[1-9]\\d{0,2}(\\${sep}\\d{3})+$`).test(t);
    if (grouped && (groups > 1 || thousands === 'both' || (thousands === 'dot' && sep === '.'))) return Number(t.split(sep).join(''));
    if (groups > 1) return NaN;
  }
  return Number(`${whole}.${t.slice(last + 1)}`);
}
const finite = (n: number) => (Number.isFinite(n) ? n : 0);
/** A number from a file, or typed pieces and coins ("1.234" is one and a bit). 0 when it is not one. */
export const num = (v: unknown): number => {
  if (typeof v === 'number') return finite(v);
  const n = parseNumber(str(v));
  return Number.isFinite(n) ? n : finite(parseFloat(str(v).replace(/\s/g, '').replace(',', '.')));
};
/** A typed amount in Kč: "12.400" is twelve thousand. 0 when it is not a number. */
export const amount = (v: string | undefined): number => finite(parseNumber(v ?? '', 'dot'));
/** A number as a field shows it, with the decimal comma, so typing it back gives the same number. */
export const typed = (n: number): string => String(n).replace('.', ',');
export const rowsOf = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)) : [];
export const dateOf = (v: unknown): string => {
  const s = typeof v === 'string' ? v : v instanceof Date ? v.toISOString() : '';
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
};

// ------------------------------------------------------------------ amounts
const fmt = (dec: number) => new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: dec, maximumFractionDigits: dec });
/** 1284650 → "1 284 650 Kč"; negative with a real minus sign. */
/** "+1 200 Kč": what was saved, with its sign. */
export const signedKc = (n: number) => `${n > 0 ? '+' : ''}${kc(n)}`;
export function kc(n: number, dec = 0): string {
  const s = fmt(dec).format(Math.abs(n)).replace(/ /g, ' ');
  return `${n < 0 ? '−' : ''}${s} Kč`;
}
/** +x,x % or −x,x %. */
export function pct(n: number, dec = 1): string {
  if (!Number.isFinite(n)) return '–';
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(dec).format(Math.abs(n))} %`;
}
/** 12 400 → "12k" (the budget's short form). */
export const short = (n: number) => `${fmt(n >= 10000 ? 0 : 1).format(n / 1000)}k`;

// ------------------------------------------------------------------ categories
export const CATEGORIES = [
  'Bydlení',
  'Jídlo',
  'Doprava',
  'Děti',
  'Zdraví',
  'Zábava',
  'Nákupy',
  'Předplatné',
  'Dovolená',
  'Ostatní',
  'Příjem',
] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_COLOR: Record<string, string> = {
  Bydlení: '#0A84FF',
  Jídlo: '#30D158',
  Doprava: '#FF9F0A',
  Děti: '#FF375F',
  Zdraví: '#64D2FF',
  Zábava: '#BF5AF2',
  Nákupy: '#FFD60A',
  Předplatné: '#5E5CE6',
  Dovolená: '#AC8E68',
  Ostatní: '#8E8E93',
  Příjem: '#34C759',
};
/** The Czech names stay in the files (transactions, rules, budget); the screens show these (owner, 22 Dec). */
const CATEGORY_LABEL: Record<string, string> = {
  Bydlení: 'Housing',
  Jídlo: 'Food',
  Doprava: 'Transport',
  Děti: 'Kids',
  Zdraví: 'Health',
  Zábava: 'Entertainment',
  Nákupy: 'Shopping',
  Předplatné: 'Subscriptions',
  Dovolená: 'Holiday',
  Ostatní: 'Other',
  Příjem: 'Income',
};
export const categoryLabel = (c: string): string => CATEGORY_LABEL[c] ?? c;
export const colorOf = (c: string) => CATEGORY_COLOR[c] ?? '#8E8E93';
export const EXPENSE_CATEGORIES = CATEGORIES.filter((c) => c !== 'Příjem');

export interface Rule {
  id: string;
  match: string;
  category: string;
}
/** Used while money/rules.md has no rules (inventory 7.3). */
export const DEFAULT_RULES: Rule[] = [
  ['Jídlo', 'albert, lidl, kaufland, tesco, billa, penny, globus, rohlik, košík, makro'],
  ['Doprava', 'shell, omv, benzina, mol, orlen, čd, regiojet, dpp, dpmb, parkování'],
  ['Předplatné', 'netflix, spotify, apple.com, google, disney, hbo, youtube, microsoft'],
  ['Zdraví', 'lékárna, dr.max, benu, nemocnice, zubař'],
  ['Bydlení', 'čez, innogy, pre , e.on, vodárny, nájem, sipo, plyn, internet, o2, t-mobile, vodafone'],
  ['Nákupy', 'alza, mall, ikea, decathlon, hornbach, obi, datart'],
  ['Děti', 'školka, škola, kroužek'],
].map(([category, match], i) => ({ id: `d${i}`, category, match }));

export const toRules = (v: unknown): Rule[] =>
  rowsOf(v)
    .map((r) => ({ id: str(r.id) || rowId(), match: str(r.match), category: str(r.category) }))
    .filter((r) => r.match && r.category);

// A word counts from its start: "mol" is not in "Smolík". A longer word may have an ending (nájem,
// nájemné), a short one may not (mol, Molnár).
const SHORT_WORD = 3;
const wordTests = new Map<string, { whole: RegExp; start: RegExp }>();
function testsOf(word: string) {
  let t = wordTests.get(word);
  if (!t) {
    const w = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const whole = new RegExp(`(?<![\\p{L}\\d])${w}(?!${/\d$/.test(word) ? '[\\p{L}\\d]' : '\\p{L}'})`, 'u');
    t = { whole, start: word.length > SHORT_WORD ? new RegExp(`(?<![\\p{L}\\d])${w}`, 'u') : whole };
    wordTests.set(word, t);
  }
  return t;
}

/**
 * Income is Příjem. Otherwise the first rule with a word in the payee wins, then one with a word in the
 * message; a whole word goes before the start of one ("na internetu ALZA.CZ" is Alza). Else Ostatní.
 */
export function categorize(payee: string, note: string, amount: number, rules: Rule[]): string {
  if (amount > 0) return 'Příjem';
  const words = rules.map((r) =>
    r.match
      .split(',')
      .map((w) => w.trim().toLowerCase())
      .filter(Boolean)
      .map(testsOf),
  );
  for (const text of [payee.toLowerCase(), note.toLowerCase()]) {
    if (!text) continue;
    for (const how of ['whole', 'start'] as const) {
      const i = words.findIndex((ws) => ws.some((w) => w[how].test(text)));
      if (i >= 0) return rules[i].category;
    }
  }
  return 'Ostatní';
}

// ------------------------------------------------------------------ transactions
export interface Tx {
  id: string;
  date: string;
  amount: number;
  payee: string;
  note: string;
  category: string;
  /** The category was picked for this payment: Sort all payments again leaves it. */
  hand?: true;
}
export const toTxs = (v: unknown): Tx[] =>
  rowsOf(v)
    .map((r) => ({
      id: str(r.id),
      date: dateOf(r.date),
      amount: num(r.amount),
      payee: str(r.payee),
      note: str(r.note),
      category: str(r.category) || 'Ostatní',
      ...(r.hand === true ? { hand: true as const } : {}),
    }))
    .filter((t) => t.id && t.amount !== 0);
export const newestFirst = (a: Tx, b: Tx) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id);
export const monthOf = (date: string) => date.slice(0, 7);

/** Adds the new rows to a month's list; a row already there (same id) is skipped. Newest first. */
export function mergeTxs(existing: Tx[], incoming: Tx[]): { items: Tx[]; added: number } {
  const ids = new Set(existing.map((t) => t.id));
  const fresh = incoming.filter((t) => !ids.has(t.id) && (ids.add(t.id), true));
  return { items: [...existing, ...fresh].sort(newestFirst), added: fresh.length };
}

export interface CategoryChange {
  from: string;
  to: string;
}
/** What the rules would change now: payment id → its category before and after. */
export function sortChanges(txs: Tx[], rules: Rule[]): Map<string, CategoryChange> {
  const out = new Map<string, CategoryChange>();
  for (const t of txs) {
    if (t.hand) continue;
    const to = categorize(t.payee, t.note, t.amount, rules);
    if (to !== t.category) out.set(t.id, { from: t.category, to });
  }
  return out;
}

/** 32-bit FNV-1a, as hex. */
export function fnv(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

// ------------------------------------------------------------------ bank CSV (inventory 7.4)
/** UTF-8, or Windows-1250 when UTF-8 gives replacement characters (ČSOB, KB). BOM removed. */
export function decodeCsv(bytes: Uint8Array): string {
  let text = new TextDecoder('utf-8').decode(bytes);
  if (text.includes('�')) {
    try {
      text = new TextDecoder('windows-1250').decode(bytes);
    } catch {
      // no Windows-1250 decoder here: keep the UTF-8 text
    }
  }
  return text.replace(/^﻿/, '');
}

const DELIMITERS = [';', '\t', ','];
/** The delimiter that gives a heading with a date and an amount; else the one that splits the most. A
 *  title line above the heading may hold any of them. */
function delimiterOf(text: string): string {
  const top = text
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .slice(0, 40)
    .join('\n');
  const cells = (d: string) => {
    const rows = splitCsv(top, d);
    const g = guessColumns(rows);
    return { d, header: g.date >= 0 ? rows[g.headerRow].length : 0, all: rows.reduce((n, r) => n + r.length, 0) };
  };
  return DELIMITERS.map(cells).reduce((best, x) => (x.header > best.header || (x.header === best.header && x.all > best.all) ? x : best)).d;
}

/** Rows of cells; the delimiter is ; tab or , */
export const parseCsv = (text: string): string[][] => splitCsv(text, delimiterOf(text));

function splitCsv(text: string, delim: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === delim) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((x) => x.trim())) rows.push(row.map((x) => x.trim()));
      row = [];
      cell = '';
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row.map((x) => x.trim()));
  return rows;
}

const pick = (header: string[], tests: RegExp[], not?: RegExp): number => {
  for (const t of tests) {
    const i = header.findIndex((h) => t.test(h) && !(not && not.test(h)));
    if (i >= 0) return i;
  }
  return -1;
};
export interface ColumnGuess {
  headerRow: number;
  date: number;
  amount: number;
  payee: number;
  note: number;
  currency: number;
}
const DATE_COL = [/datum (zaúčtování|provedení|transakce)/i, /datum/i, /date|zaúčtov/i];
const AMOUNT_COL = [/^částka$/i, /částka|castka/i, /amount|objem|suma/i];
const PAYEE_NOT = /číslo|cislo|number|kód|kod|iban|bic|banky/i;
const PAYEE_COL = [
  /název (protiúčtu|protistrany|účtu)/i,
  /protistrana|obchodník|merchant|counterparty name/i,
  /protistran|protiúčt|příjemce|plátce|counterparty/i,
];
// The account's currency, never the one the shop charged in.
const CURRENCY_NOT = /origin|původní|puvodni|orig\b/i;
const CURRENCY_COL = [/^(měna|mena|currency)$/i, /(měna|mena|currency)/i];
const NOTE_COL = [/zpráva|zprava/i, /poznámka|popis|message|účel|detail/i];

/** The header row is the first where both a date and an amount column can be found (else row 0). */
export function guessColumns(rows: string[][]): ColumnGuess {
  for (let r = 0; r < Math.min(rows.length, 30); r++) {
    const h = rows[r].map((x) => x.toLowerCase());
    const date = pick(h, DATE_COL);
    const amount = pick(h, AMOUNT_COL);
    if (date >= 0 && amount >= 0)
      return {
        headerRow: r,
        date,
        amount,
        payee: pick(h, PAYEE_COL, PAYEE_NOT),
        note: pick(h, NOTE_COL),
        currency: pick(h, CURRENCY_COL, CURRENCY_NOT),
      };
  }
  return { headerRow: 0, date: -1, amount: -1, payee: -1, note: -1, currency: -1 };
}

/** "−1 284,50 Kč" → -1284.5; "1,234.50" → 1234.5. NaN when it is not a number. */
export function parseAmount(s: string): number {
  const t = s.replace(/[\s\p{L}€$£]/gu, '');
  const after = /^([\d.,]+)-$/.exec(t); // some banks write the minus behind
  return parseNumber(after && !/[.,]$/.test(after[1]) ? `-${after[1]}` : t, 'both');
}

const SIGNS: Record<string, string> = { '€': 'EUR', $: 'USD', '£': 'GBP', KČ: 'CZK' };
const currencyIn = (text: string): string => {
  const m = /[€$£]|kč|(?<!\p{L})[a-z]{3}(?!\p{L})/iu.exec(text)?.[0].toUpperCase() ?? '';
  return SIGNS[m] ?? m;
};
/** The currency of one row: its own column, else what stands in the amount or in the amount's heading. */
function currencyOf(row: string[], cols: ColumnGuess, header: string[]): string {
  if (cols.currency >= 0 && row[cols.currency]) return currencyIn(row[cols.currency]) || row[cols.currency].toUpperCase();
  const inCell = currencyIn(row[cols.amount] ?? '');
  if (inCell) return inCell;
  const inHeader = /\b(CZK|EUR|USD|GBP|PLN|HUF|CHF)\b|[€$£]/i.exec(header[cols.amount] ?? '')?.[0] ?? '';
  return currencyIn(inHeader) || 'CZK';
}
/** Payments not in Kč, counted by currency: Kompas adds up in Kč, so they are left out and told. */
export function foreignPayments(rows: string[][], cols: ColumnGuess): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of rows.slice(cols.headerRow + 1)) {
    if (!parseDate(row[cols.date] ?? '') || !parseAmount(row[cols.amount] ?? '')) continue;
    const c = currencyOf(row, cols, rows[cols.headerRow]);
    if (c !== 'CZK') out[c] = (out[c] ?? 0) + 1;
  }
  return out;
}

/** "16.12.2026", "16. 12. 2026" or "2026-12-16" → "2026-12-16"; "" otherwise. */
export function parseDate(s: string): string {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s.trim());
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const cz = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/.exec(s.trim());
  return cz ? `${cz[3]}-${cz[2].padStart(2, '0')}-${cz[1].padStart(2, '0')}` : '';
}

/** The rows under the header as transactions; rows without a date or a non-zero amount, or
 *  in another currency, are dropped. */
export function rowsToTxs(rows: string[][], cols: ColumnGuess, rules: Rule[]): Tx[] {
  const seen = new Map<string, number>();
  const out: Tx[] = [];
  for (const row of rows.slice(cols.headerRow + 1)) {
    const date = parseDate(row[cols.date] ?? '');
    const amount = parseAmount(row[cols.amount] ?? '');
    if (!date || !amount || currencyOf(row, cols, rows[cols.headerRow]) !== 'CZK') continue;
    const payee = cols.payee >= 0 ? (row[cols.payee] ?? '') : '';
    const note = cols.note >= 0 ? (row[cols.note] ?? '') : '';
    const key = `${date}|${amount}|${payee}|${note}`;
    const n = (seen.get(key) ?? 0) + 1; // the same line twice on one day: two payments, two ids
    seen.set(key, n);
    out.push({ id: fnv(`${key}|${n}`), date, amount, payee, note, category: categorize(payee, note, amount, rules) });
  }
  return out;
}

/** Transactions grouped by month ("2026-12" → rows). */
export function byMonth(txs: Tx[]): Map<string, Tx[]> {
  const m = new Map<string, Tx[]>();
  for (const t of txs) m.set(monthOf(t.date), [...(m.get(monthOf(t.date)) ?? []), t]);
  return m;
}

// ------------------------------------------------------------------ cashflow and spending
export interface Flow {
  month: string;
  income: number;
  expenses: number;
  saved: number;
}
export function flowOf(month: string, txs: Tx[]): Flow {
  let income = 0;
  let expenses = 0;
  for (const t of txs) {
    if (monthOf(t.date) !== month) continue;
    if (t.amount > 0) income += t.amount;
    else expenses -= t.amount;
  }
  return { month, income, expenses, saved: income - expenses };
}
/** "2026-12" and the 11 months before it, oldest first. */
export function lastMonths(month: string, n = 12): string[] {
  const [y, m] = month.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(y, m - 1 - (n - 1 - i), 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
}
/** "2026-12" moved by `by` months. */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
export const monthName = (month: string) => MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? month;
export const monthLabel = (month: string) => `${monthName(month)} ${month.slice(0, 4)}`;
export const monthInitial = (month: string) => 'JFMAMJJASOND'[Number(month.slice(5, 7)) - 1] ?? '';

/** Expenses per category (positive numbers), biggest first; Příjem left out. */
export function spendingByCategory(txs: Tx[]): { category: string; spent: number }[] {
  const m = new Map<string, number>();
  for (const t of txs) if (t.amount < 0 && t.category !== 'Příjem') m.set(t.category, (m.get(t.category) ?? 0) - t.amount);
  return [...m.entries()].map(([category, spent]) => ({ category, spent })).sort((a, b) => b.spent - a.spent);
}
/** The payees the money went to most: payee, payments, spent. */
export function topPayees(txs: Tx[], n = 8): { payee: string; count: number; spent: number }[] {
  const m = new Map<string, { count: number; spent: number }>();
  for (const t of txs) {
    if (t.amount >= 0) continue;
    const k = t.payee || t.note || '–';
    const v = m.get(k) ?? { count: 0, spent: 0 };
    m.set(k, { count: v.count + 1, spent: v.spent - t.amount });
  }
  return [...m.entries()]
    .map(([payee, v]) => ({ payee, ...v }))
    .sort((a, b) => b.spent - a.spent)
    .slice(0, n);
}

// ------------------------------------------------------------------ budget
export interface BudgetLine {
  id: string;
  category: string;
  monthly: number;
  yearly: number;
}
export const toBudget = (v: unknown): BudgetLine[] =>
  rowsOf(v)
    .map((r) => ({
      id: str(r.id) || rowId(),
      category: str(r.category),
      monthly: num(r.monthly),
      yearly: num(r.yearly) || 12 * num(r.monthly),
    }))
    .filter((l) => l.category);
export const budgetTotal = (lines: BudgetLine[], year = false) => lines.reduce((s, l) => s + (year ? l.yearly : l.monthly), 0);

// ------------------------------------------------------------------ planned expenses
export interface Planned {
  id: string;
  item: string;
  date: string;
  amount: number;
  category: string;
  paid: boolean;
  /** A regular payment's rule (src/days/repeat.ts); the next one is made when this one is paid. */
  repeat?: string;
}
export const toPlanned = (v: unknown): Planned[] =>
  rowsOf(v)
    .map((r) => ({
      id: str(r.id) || rowId(),
      item: str(r.item),
      date: dateOf(r.date),
      amount: num(r.amount),
      category: str(r.category),
      paid: r.paid === true || r.paid === 'true',
      ...(parseRepeat(r.repeat) ? { repeat: str(r.repeat) } : {}),
    }))
    .filter((p) => p.item);
export const openPlanned = (items: Planned[]) =>
  items.filter((p) => !p.paid).sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || a.item.localeCompare(b.item, 'cs'));
export type PlannedGroup = 'Overdue' | 'This month' | 'Later' | 'No date' | 'Paid';
export function plannedGroup(p: Planned, today: string): PlannedGroup {
  if (p.paid) return 'Paid';
  if (!p.date) return 'No date';
  if (p.date < today) return 'Overdue';
  return monthOf(p.date) === monthOf(today) ? 'This month' : 'Later';
}

/** The one after this. A missed payment is still owed, so unlike a task it goes on one date at a time. */
const paymentAfter = (repeat: unknown, date: string) => {
  const r = parseRepeat(repeat);
  return r && isRealDate(date) ? afterDate(r, date, '') : undefined;
};

type Row = Record<string, unknown>;
/**
 * Ticks a planned expense paid or not. A regular one that gets paid makes its next one (`next`: its date),
 * with an id made from the first one's and the date, so two devices make the same row. Not paid after
 * all takes the next one back; if that was changed meanwhile it stays, and carries the repeat alone.
 */
export function payPlanned(rows: Row[], id: string, paid: boolean): { rows: Row[]; next?: string } {
  const row = rows.find((r) => r.id === id);
  const date = row && paymentAfter(row.repeat, str(row.date));
  const set = (change: Row) => rows.map((r) => (r.id === id ? { ...r, ...change, paid } : r));
  if (!row || !date) return { rows: set({}), next: undefined };
  const nextId = `${id.replace(/-\d{8}$/, '')}-${date.replace(/-/g, '')}`;
  const there = rows.find((r) => r.id === nextId);
  if (paid) return there ? { rows: set({}) } : { rows: [...set({}), { ...row, id: nextId, date, paid: false }], next: date };
  const untouched =
    there && ['item', 'amount', 'category', 'date', 'repeat'].every((k) => (k === 'date' ? there[k] === date : there[k] === row[k]));
  if (untouched && !there.paid) return { rows: set({}).filter((r) => r.id !== nextId) };
  return { rows: there ? set({ repeat: '' }) : set({}) };
}

/** Everything unpaid that falls in the month: a regular payment counts each time it comes round. */
export function dueIn(items: Planned[], month: string): number {
  let sum = 0;
  for (const p of items) {
    if (p.paid) continue;
    for (let d: string | undefined = p.date; d && monthOf(d) <= month; d = paymentAfter(p.repeat, d))
      if (monthOf(d) === month) sum += p.amount;
  }
  return sum;
}

/** What the regular payments come to in a month, a yearly one as a twelfth. */
export const regularMonthly = (items: Planned[]): number =>
  Math.round(
    items.reduce((s, p) => {
      const r = p.paid ? undefined : parseRepeat(p.repeat);
      return r ? s + monthlyShare(r, p.amount) : s;
    }, 0),
  );

/** "every month" beside a regular payment that is still to pay. */
export function regularLabel(p: Planned): string {
  const r = p.paid ? undefined : parseRepeat(p.repeat);
  return r
    ? `↻ ${repeatLabel({ every: r.every, unit: r.unit }).replace('Monthly', 'every month').replace('Yearly', 'every year').replace('Every', 'every')}`
    : '';
}

/** The month after this one, "2027-01". */
export const nextMonth = (month: string) => monthOf(addDays(`${month}-28`, 7));

/** Budget for the month minus this month's expenses minus open bills dated from today to month end. */
export function leftToSpend(lines: BudgetLine[], txs: Tx[], planned: Planned[], today: string): number | null {
  if (!lines.length) return null;
  const month = monthOf(today);
  const spent = flowOf(month, txs).expenses;
  const bills = planned.filter((p) => !p.paid && p.date >= today && monthOf(p.date) === month).reduce((s, p) => s + p.amount, 0);
  return budgetTotal(lines) - spent - bills;
}

// ------------------------------------------------------------------ trades and positions
export interface Trade {
  id: string;
  date: string; // "" = opening balance
  side: 'buy' | 'sell';
  symbol: string; // Yahoo symbol (stocks) or CoinGecko id (crypto)
  name: string;
  qty: number;
  total: number; // Kč paid or received, fees included
  note: string;
}
export function toTrades(v: unknown, crypto = false): Trade[] {
  return rowsOf(v)
    .map((r) => {
      const sym = str(r.symbol ?? r.coin);
      return {
        id: str(r.id) || rowId(),
        date: dateOf(r.date),
        side: (str(r.side).toLowerCase() === 'sell' ? 'sell' : 'buy') as Trade['side'],
        symbol: crypto ? sym.toLowerCase() : sym.toUpperCase(),
        name: str(r.name),
        qty: Math.abs(num(r.qty)),
        total: Math.abs(num(r.total)),
        note: str(r.note),
      };
    })
    .filter((t) => t.symbol && t.qty > 0);
}
/** Undated (opening) first, then by date. */
export const tradeOrder = (a: Trade, b: Trade) => (a.date || '').localeCompare(b.date || '');

export interface Position {
  symbol: string;
  name: string;
  qty: number;
  cost: number; // average cost of what is still held
  realised: number; // gain on sales
  bought: number;
  sold: number;
  trades: number;
  first: string;
  last: string;
}
/** Buys add pieces and cost; a sale takes the average cost of what it sells (never more than is held). */
export function positions(trades: Trade[]): Position[] {
  const m = new Map<string, Position>();
  for (const t of [...trades].sort(tradeOrder)) {
    const p = m.get(t.symbol) ?? {
      symbol: t.symbol,
      name: '',
      qty: 0,
      cost: 0,
      realised: 0,
      bought: 0,
      sold: 0,
      trades: 0,
      first: '',
      last: '',
    };
    p.name = t.name || p.name;
    p.trades++;
    if (t.date) {
      p.first = p.first || t.date;
      p.last = t.date;
    }
    if (t.side === 'buy') {
      p.qty += t.qty;
      p.cost += t.total;
      p.bought += t.total;
    } else {
      const q = Math.min(t.qty, p.qty);
      if (q > 0) {
        const share = (p.cost * q) / p.qty;
        const proceeds = (t.total * q) / t.qty;
        p.realised += proceeds - share;
        p.cost -= share;
        p.qty -= q;
        p.sold += proceeds;
      }
    }
    if (p.qty < 1e-9) {
      p.qty = 0;
      p.cost = 0;
    }
    m.set(t.symbol, p);
  }
  return [...m.values()];
}
/** Pieces held of one symbol, for the "selling more than you hold" check. */
export const held = (trades: Trade[], symbol: string) => positions(trades).find((p) => p.symbol === symbol)?.qty ?? 0;

export interface Quote {
  price: number; // in its currency
  currency: string;
  priceKc: number;
  change: number; // % today (stocks) or 24 h (crypto)
  name?: string;
}
export interface Valued extends Position {
  quote?: Quote;
  value: number; // Kč; without a price the cost stands in
  gain: number;
  gainPct: number;
}
export function valued(ps: Position[], quotes: Record<string, Quote>): Valued[] {
  return ps
    .filter((p) => p.qty > 0)
    .map((p) => {
      const quote = quotes[p.symbol];
      const value = quote ? quote.priceKc * p.qty : p.cost;
      const gain = quote ? value - p.cost : 0;
      return { ...p, name: p.name || quote?.name || p.symbol, quote, value, gain, gainPct: p.cost ? (gain / p.cost) * 100 : 0 };
    })
    .sort((a, b) => b.value - a.value);
}
export function totals(vs: Valued[], ps: Position[]) {
  const value = vs.reduce((s, v) => s + v.value, 0);
  const cost = vs.reduce((s, v) => s + v.cost, 0);
  const priced = vs.filter((v) => v.quote);
  const gain = priced.reduce((s, v) => s + v.gain, 0);
  const pricedCost = priced.reduce((s, v) => s + v.cost, 0);
  return { value, cost, gain, gainPct: pricedCost ? (gain / pricedCost) * 100 : 0, realised: ps.reduce((s, p) => s + p.realised, 0) };
}
/** "VWCE.DE" → "VWCE"; "bitcoin" → "BTC" for the well-known coins, else the first 3 letters. */
const COIN_TICKERS: Record<string, string> = {
  bitcoin: 'BTC',
  ethereum: 'ETH',
  solana: 'SOL',
  cardano: 'ADA',
  ripple: 'XRP',
  dogecoin: 'DOGE',
  polkadot: 'DOT',
  litecoin: 'LTC',
};
export const ticker = (symbol: string, crypto = false) =>
  crypto ? (COIN_TICKERS[symbol] ?? symbol.slice(0, 3).toUpperCase()) : symbol.split('.')[0].slice(0, 4);

// ------------------------------------------------------------------ children's savings
export interface Account {
  id: string;
  child: string;
  account: string;
  balance: number;
  monthly: number;
  goal: number;
}
export const toAccounts = (v: unknown): Account[] =>
  rowsOf(v)
    .map((r) => ({
      id: str(r.id) || rowId(),
      child: str(r.child),
      account: str(r.account),
      balance: num(r.balance),
      monthly: num(r.monthly),
      goal: num(r.goal),
    }))
    .filter((a) => a.child);
/** Months until the goal at the monthly deposit; 0 when reached, null when it never is. */
export function monthsToGoal(a: Pick<Account, 'balance' | 'monthly' | 'goal'>): number | null {
  if (!a.goal || a.balance >= a.goal) return 0;
  if (a.monthly <= 0) return null;
  return Math.ceil((a.goal - a.balance) / a.monthly);
}
export function goalIn(months: number | null): string {
  if (months === null) return 'no monthly deposit';
  if (months === 0) return 'goal reached';
  if (months < 24) return `goal in about ${months} month${months === 1 ? '' : 's'}`;
  return `goal in about ${Math.round(months / 12)} years`;
}
/** The month the goal is reached ("Feb 2035"), counted from today. */
export function goalMonth(months: number | null, today: string): string {
  if (!months) return '';
  const [y, m] = today.split('-').map(Number);
  const d = new Date(y, m - 1 + months, 1);
  return `${MONTH_NAMES[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
}
/** Balance after `years` of deposits (no interest). */
export const projection = (a: Account, years: number) => a.balance + a.monthly * 12 * years;
