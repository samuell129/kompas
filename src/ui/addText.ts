/**
 * What an add button shows: "New goal", "Add account" and "Add a recipe" read "+ Goal", "+ Account" and
 * "+ Recipe", as in the phone's "+" sheet (owner, 23 Dec 2026). A screen reader keeps the full name.
 * "Add 2 to To buy" adds things to a list, it makes nothing new: it stays.
 */
export function addText(label: string): string {
  const thing = /^(?:\+ )?(?:New|Add)(?: an?)? (.+)$/.exec(label)?.[1];
  if (!thing || /\bto /.test(thing)) return label;
  return `+ ${thing[0].toUpperCase()}${thing.slice(1)}`;
}
