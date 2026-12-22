// The Private password's locked key lives in the shared settings (`vault`). Two devices may each have set
// a password before they first synced, and each one's private notes open only with its own: so a second
// one is kept beside the first (`vaultOther`) and no merge or conflict choice ever drops one.
type Fields = Record<string, unknown>;

const isVault = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const others = (f: Fields): unknown[] => (Array.isArray(f.vaultOther) ? f.vaultOther.filter(isVault) : []);
const vaultsOf = (f: Fields): unknown[] => [...(isVault(f.vault) ? [f.vault] : []), ...others(f)];

export const VAULT_FIELDS = ['vault', 'vaultOther'];

/** `fields` with its own vaults first and every other one of `from` after them. */
export function keepVaults(fields: Fields, ...from: Fields[]): Fields {
  const all: unknown[] = [];
  for (const v of [fields, ...from].flatMap(vaultsOf)) if (!all.some((x) => same(x, v))) all.push(v);
  if (!all.length) return fields;
  const next: Fields = { ...fields, vault: all[0] };
  if (all.length > 1) next.vaultOther = all.slice(1);
  else delete next.vaultOther;
  return next;
}

/** A new password re-locks the same vault: its recovery part stays, so that names it. */
const nameOf = (v: unknown) => (v as { rkSalt?: unknown }).rkSalt ?? JSON.stringify(v);

/** The vaults of two versions: every one stays, each as the side that changed its password has it. */
export function mergeVaults(base: Fields, local: Fields, remote: Fields): Fields {
  const [b, l, r] = [base, local, remote].map(vaultsOf);
  const find = (list: unknown[], v: unknown) => list.find((x) => nameOf(x) === nameOf(v));
  const left: unknown[] = [];
  for (const v of [...r, ...l]) {
    if (find(left, v)) continue;
    const [was, mine, theirs] = [find(b, v), find(l, v), find(r, v)];
    if (!mine || !theirs || same(mine, theirs)) left.push(theirs ?? mine);
    else if (same(mine, was)) left.push(theirs);
    else if (same(theirs, was)) left.push(mine);
    else left.push(theirs, mine); // a new password on each: both open it
  }
  return keepVaults({}, { vaultOther: left });
}
