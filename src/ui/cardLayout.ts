// Which cards a page shows and in what order (Edit Home, Rearrange in Money), saved in the shared
// settings so both devices agree.

export interface CardLayout<Id extends string> {
  order: Id[];
  hidden: Id[];
}

/** A saved layout: unknown cards dropped, cards it does not name added at the end. */
export function readCardLayout<Id extends string>(all: readonly Id[], v: unknown): CardLayout<Id> {
  const raw = (typeof v === 'object' && v !== null && !Array.isArray(v) ? v : { order: all }) as { order?: unknown; hidden?: unknown };
  const known = (list: unknown): Id[] =>
    Array.isArray(list) ? [...new Set(list.filter((x): x is Id => (all as readonly unknown[]).includes(x)))] : [];
  const order = known(raw.order);
  for (const id of all) if (!order.includes(id)) order.push(id);
  return { order, hidden: known(raw.hidden) };
}

/** The card swapped with its nearest shown neighbour (by -1: earlier, 1: later), passing over hidden
 *  cards (and those `beside` says are in another column) so every press moves it on screen; the same layout
 *  when there is none. */
export function moveCard<Id extends string>(layout: CardLayout<Id>, id: Id, by: -1 | 1, beside: (other: Id) => boolean = () => false): CardLayout<Id> {
  const i = layout.order.indexOf(id);
  let j = i + by;
  while (j >= 0 && j < layout.order.length && (layout.hidden.includes(layout.order[j]) || beside(layout.order[j]))) j += by;
  if (i < 0 || j < 0 || j >= layout.order.length) return layout;
  const order = [...layout.order];
  [order[i], order[j]] = [order[j], order[i]];
  return { ...layout, order };
}

export function toggleHidden<Id extends string>(layout: CardLayout<Id>, id: Id): CardLayout<Id> {
  const hidden = layout.hidden.includes(id) ? layout.hidden.filter((h) => h !== id) : [...layout.hidden, id];
  return { ...layout, hidden };
}
