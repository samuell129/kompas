// Food (spec 8.17; Apple redesign, 24 Dec 2026): the recipes (search, categories) and the tips; beside them the open one,
// or what is ready in 30 minutes, recently added and how hard. Random recipe opens one from the category being looked at.
import { useState } from 'react';
import { useRecords } from '../records/useRecords';
import { Card } from '../ui/Card';
import { Halves, ListPage } from '../ui/ListPage';
import { NavRow, RowGroup } from '../ui/Rows';
import { TextButton } from '../ui/SectionTitle';
import { useFind } from '../ui/useFind';
import { fold } from '../notes/noteSearch';
import { Count, Empty, FilterChips, NewSheet } from '../god/godUi';
import {
  COLLECTION_FOLDERS,
  DIFFICULTIES,
  valueLabel,
  DIFFICULTY_COLOR,
  byName,
  capital,
  plural,
  shortDate,
  sortCategories,
  timeText,
  toRecipe,
  toTip,
  type Recipe,
} from './collectionsModel';
import { FoodCategoriesSheet, useFoodCategories } from './FoodCategories';
import { Bars, Thumb, itemHref, newestFirst, useCollection, type CollectionPageProps } from './collectionsUi';
import { ItemScreen } from './ItemScreen';
import type { Glyph } from '../ui/phoneTop';

/** One recipe at random from the list (outside the component: Math.random is not pure). */
function pick<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

export function FoodScreen({ onOpen, open: openId, onClose }: CollectionPageProps) {
  const records = useRecords();
  const recipes = useCollection(COLLECTION_FOLDERS.recipes, toRecipe);
  const tips = useCollection(COLLECTION_FOLDERS.tips, toTip);
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('all');
  const [adding, setAdding] = useState<'recipe' | 'tip' | null>(null);
  const [editingCats, setEditingCats] = useState(false);
  const foodCats = useFoodCategories();

  const cats = sortCategories(
    recipes.flatMap((r) => r.categories),
    foodCats,
  );
  const shown = recipes.filter((r) => cat === 'all' || r.categories.includes(cat)).sort(byName);
  const quick = recipes.filter((r) => r.minutes > 0 && r.minutes <= 30).sort((a, b) => a.minutes - b.minutes);
  const quickShown = shown.filter((r) => r.minutes > 0 && r.minutes <= 30).sort((a, b) => a.minutes - b.minutes);
  const open = (id: string) => onOpen(itemHref(id));

  const create = async (v: Record<string, string>) => {
    const kind = adding;
    setAdding(null);
    const id =
      kind === 'recipe'
        ? await records.create(
            COLLECTION_FOLDERS.recipes,
            'recipe',
            v.name,
            { name: v.name, time: v.time, categories: v.categories ? v.categories.split(',') : undefined },
            '',
          )
        : await records.create(COLLECTION_FOLDERS.tips, 'tip', v.name, { name: v.name }, v.how);
    if (kind === 'recipe') onOpen(itemHref(id));
  };

  const line = (r: Recipe) =>
    [r.minutes ? timeText(r.minutes) : '', r.difficulty && valueLabel(r.difficulty).toLowerCase(), ...r.categories]
      .filter(Boolean)
      .join(', ');
  const hits = shown.filter((r) => !query.trim() || fold([r.name, ...r.categories].join(' ')).includes(fold(query.trim())));
  const find = useFind({
    search: { label: 'Search recipes', placeholder: 'Search recipes…', value: query, onChange: setQuery },
    filters: cats.length ? (
      <FilterChips
        inCard
        options={[{ value: 'all', label: 'All' }, ...cats.map((c) => ({ value: c, label: capital(c) }))]}
        value={cat}
        onChange={setCat}
      />
    ) : undefined,
    chosen: cat === 'all' ? '' : cat,
  });

  return (
    <ListPage
      picture="FOOD.webp"
      title="Food"
      sub={`${plural(recipes.length, 'recipe')}, ${quick.length} ready in 30 minutes`}
      action={{
        label: 'New recipe',
        onPress: () => setAdding('recipe'),
        phone: { in: 'new', name: 'Recipe', icon: ['restaurant', 'fork.knife'] },
      }}
      links={[
        ...(recipes.length ? find.links : []),
        ...(recipes.length
          ? [
              {
                label: 'Random recipe',
                onPress: () => open(pick(shown.length ? shown : recipes).id),
                phone: { in: 'menu' as const, icon: ['shuffle', 'shuffle'] as Glyph },
              },
            ]
          : []),
        { label: 'New tip', onPress: () => setAdding('tip'), phone: { in: 'new', name: 'Tip', icon: ['lightbulb', 'lightbulb'] } },
        { label: 'Categories', onPress: () => setEditingCats(true), phone: { in: 'menu', icon: ['sell', 'tag'] } },
      ]}
      empty={
        recipes.length || tips.length
          ? undefined
          : {
              text: 'Recipes to cook from, and tips worth remembering in the kitchen.',
              action: { label: 'Add a recipe', onPress: () => setAdding('recipe') },
            }
      }
      open={openId}
      detail={openId ? <ItemScreen key={openId} id={openId} onBack={() => onClose?.()} /> : undefined}
      list={
        <>
          {find.bar}
          <RowGroup testID="recipes">
            {hits.map((r) => (
              <NavRow
                key={r.id}
                id={r.id}
                title={r.name}
                sub={line(r) || undefined}
                left={<Thumb title={r.name} url={r.cover} icon="FOOD.webp" />}
                onPress={() => open(r.id)}
              />
            ))}
            {!hits.length && (
              <Empty
                text={query ? 'No recipe matches.' : recipes.length ? 'No recipes in this category.' : 'No recipes yet.'}
                action={recipes.length ? undefined : { label: 'Add a recipe', onPress: () => setAdding('recipe') }}
              />
            )}
          </RowGroup>
          <RowGroup
            title="Tips and tricks"
            right={<TextButton label="New tip" accessibilityLabel="Add a tip" onPress={() => setAdding('tip')} />}
            testID="tips"
          >
            {[...tips].sort(newestFirst).map((x) => (
              <NavRow key={x.id} id={x.id} title={x.name} value={shortDate(x.created)} onPress={() => open(x.id)} />
            ))}
            {!tips.length && <Empty text="No tips yet." />}
          </RowGroup>
        </>
      }
      overview={
        shown.length > 0 && (
          <>
            <Halves>
              <RowGroup title="Ready in 30 minutes" right={<Count n={quickShown.length} />} testID="quick">
                {quickShown.slice(0, 8).map((r) => (
                  <NavRow key={r.id} title={r.name} value={`${r.minutes} min`} onPress={() => open(r.id)} />
                ))}
                {!quickShown.length && <Empty text="Recipes with a time of 30 minutes or less show up here." />}
              </RowGroup>
              <RowGroup title="Recently added">
                {[...shown]
                  .sort(newestFirst)
                  .slice(0, 5)
                  .map((r) => (
                    <NavRow key={r.id} title={r.name} value={shortDate(r.created)} onPress={() => open(r.id)} />
                  ))}
              </RowGroup>
            </Halves>
            <Card title="Difficulty">
              <Bars
                rows={DIFFICULTIES.map((d) => ({
                  label: valueLabel(d),
                  n: shown.filter((r) => r.difficulty === d).length,
                  color: DIFFICULTY_COLOR[d],
                }))}
              />
            </Card>
          </>
        )
      }
      sheet={
        <>
          {editingCats && <FoodCategoriesSheet onClose={() => setEditingCats(false)} />}
          {adding && (
            <NewSheet
              title={adding === 'recipe' ? 'New recipe' : 'New tip'}
              fields={
                adding === 'recipe'
                  ? [
                      { key: 'name', label: 'Name', required: true },
                      { key: 'time', label: 'Time', placeholder: 'e.g. 30 min' },
                      { key: 'categories', label: 'Category', multi: true, options: foodCats.map((c) => ({ value: c, label: c })) },
                    ]
                  : [
                      { key: 'name', label: 'Tip', placeholder: 'e.g. Onions without tears', required: true },
                      { key: 'how', label: 'How it works' },
                    ]
              }
              onCreate={(v) => void create(v)}
              onClose={() => setAdding(null)}
            />
          )}
        </>
      }
    />
  );
}
