// Bank holidays in Czechia and Slovakia (spec 8.0), computed in code, shown in red on every calendar.
// Only days off are listed. Slovakia (source: nbs.sk, December 2026): 1 Sep, 28 Oct and 17 Nov stay
// state holidays but are working days; 8 May and 15 Sep are working days in 2026 only.
import { addDays } from '../days/dates';

export interface Holiday {
  date: string;
  name: string;
}

const p2 = (n: number) => String(n).padStart(2, '0');

/** Easter Sunday (the anonymous Gregorian algorithm). */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${p2(month)}-${p2(day)}`;
}

const CZ: [string, string][] = [
  ['01-01', 'Den obnovy samostatného českého státu'],
  ['05-01', 'Svátek práce'],
  ['05-08', 'Den vítězství'],
  ['07-05', 'Cyril a Metoděj'],
  ['07-06', 'Jan Hus'],
  ['09-28', 'Den české státnosti'],
  ['10-28', 'Vznik samostatného československého státu'],
  ['11-17', 'Den boje za svobodu a demokracii'],
  ['12-24', 'Štědrý den'],
  ['12-25', '1. svátek vánoční'],
  ['12-26', '2. svátek vánoční'],
];

function slovak(year: number): [string, string][] {
  const out: [string, string][] = [
    ['01-01', 'Deň vzniku Slovenskej republiky'],
    ['01-06', 'Zjavenie Pána'],
    ['05-01', 'Sviatok práce'],
    ['07-05', 'Sviatok svätého Cyrila a Metoda'],
    ['08-29', 'Výročie SNP'],
    ['11-01', 'Sviatok všetkých svätých'],
    ['12-24', 'Štedrý deň'],
    ['12-25', 'Prvý sviatok vianočný'],
    ['12-26', 'Druhý sviatok vianočný'],
  ];
  if (year !== 2026) out.push(['05-08', 'Deň víťazstva nad fašizmom'], ['09-15', 'Sedembolestná Panna Mária']);
  return out;
}

const cache = new Map<number, Holiday[]>();

/** Both countries' days off in a year, one entry per date (the Czech name first; Slovak-only days end in "(SK)"). */
export function holidays(year: number): Holiday[] {
  const hit = cache.get(year);
  if (hit) return hit;
  const easter = easterSunday(year);
  const byDate = new Map<string, string>();
  for (const [md, name] of CZ) byDate.set(`${year}-${md}`, name);
  byDate.set(addDays(easter, -2), 'Velký pátek'); // also a Slovak day off
  byDate.set(addDays(easter, 1), 'Velikonoční pondělí');
  for (const [md, name] of slovak(year)) {
    const date = `${year}-${md}`;
    if (!byDate.has(date)) byDate.set(date, `${name} (SK)`);
  }
  const list = [...byDate].map(([date, name]) => ({ date, name })).sort((a, b) => a.date.localeCompare(b.date));
  cache.set(year, list);
  return list;
}

export function holidayOn(day: string): string | null {
  return holidays(Number(day.slice(0, 4))).find((h) => h.date === day)?.name ?? null;
}
