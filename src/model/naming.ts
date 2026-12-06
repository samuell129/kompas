export function slugify(title: string): string {
  const s = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
  const out = s || 'untitled';
  return /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/.test(out) ? `${out}-note` : out;
}

export function uniqueName(folder: string, base: string, taken: Set<string>): string {
  const lower = new Set(Array.from(taken, (t) => t.toLowerCase()));
  let name = `${folder}/${base}.md`;
  for (let i = 2; lower.has(name.toLowerCase()); i++) name = `${folder}/${base}-${i}.md`;
  return name;
}

export function inboxFileName(date: Date, deviceTag: string): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const d = `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
  const t = `${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`;
  return `inbox/${d}-${t}-${deviceTag}.md`;
}
