// Food (spec 8.17, inventory 1, owner's draft stage7-books-food-ent.png): category chips, the recipe
// photo grid, Ready in 30 minutes, tips and tricks, difficulty bars and recently added. Random recipe
// opens one from the category being looked at.
import type { Href } from 'expo-router';
import { useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useWindowSize } from '../ui/useWindowSize';
import { useRecords } from '../records/useRecords';
import { Card } from '../ui/Card';
import { CardGrid, Span } from '../ui/CardGrid';
import { homePicture } from '../settings/sharedSettings';
import { useTheme } from '../ui/useTheme';
import { Count, Empty, FilterChips, GodRow, NewSheet } from '../god/godUi';
import {
  COLLECTION_FOLDERS,
  DIFFICULTIES,
  valueLabel,
  DIFFICULTY_COLOR,
  byName,
  capital,
  plural,
  recipeLine,
  shortDate,
  sortCategories,
  toRecipe,
  toTip,
} from './collectionsModel';
import { FoodCategoriesSheet, useFoodCategories } from './FoodCategories';
import { Bars, Cover, Hub, itemHref, newestFirst, useCollection } from './collectionsUi';
import { shrink } from '../ui/press';
import type { Glyph } from '../ui/phoneTop';

/** One recipe at random from the list (outside the component: Math.random is not pure). */
function pick<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

export function FoodScreen({ onOpen }: { onOpen: (href: Href) => void }) {
  const t = useTheme();
  const phone = useWindowSize().width < 600; // a card alone in its row is as wide as the row
  const records = useRecords();
  const recipes = useCollection(COLLECTION_FOLDERS.recipes, toRecipe);
  const tips = useCollection(COLLECTION_FOLDERS.tips, toTip);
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

  return (
    <Hub
      picture="FOOD.webp"
      title="Food"
      sub={`${plural(recipes.length, 'recipe')}, ${plural(tips.length, 'tip')}, ${quick.length} ready in 30 minutes`}
      action={{
        label: 'New recipe',
        onPress: () => setAdding('recipe'),
        phone: { in: 'new', name: 'Recipe', icon: ['restaurant', 'fork.knife'] },
      }}
      links={[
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
    >
      {cats.length > 0 && (
        <FilterChips
          options={[{ value: 'all', label: 'All' }, ...cats.map((c) => ({ value: c, label: capital(c) }))]}
          value={cat}
          onChange={setCat}
        />
      )}
      <CardGrid>
        <Span s={12}>
          <Card title="Recipes" right={<Count n={shown.length} />}>
            <View testID="recipes" style={[styles.grid, { gap: 12 }]}>
              {shown.map((r) => (
                <Pressable
                  key={r.id}
                  accessibilityRole="link"
                  accessibilityLabel={r.name}
                  onPress={() => open(r.id)}
                  style={({ pressed }) => [
                    styles.recipe,
                    phone && { maxWidth: '100%' },
                    { backgroundColor: t.glass2, borderColor: t.line },
                    shrink(pressed),
                  ]}
                >
                  {r.cover ? (
                    <View>
                      <Cover title="" url={r.cover} ratio={16 / 10} radius={0} />
                      <Categories names={r.categories} style={styles.onPhoto} />
                    </View>
                  ) : (
                    // Quiet, and low on the phone, where each recipe has the whole width.
                    <View testID="no-photo" style={[styles.noPhoto, !phone && { aspectRatio: 16 / 10 }]}>
                      <Image accessibilityLabel="" source={homePicture('FOOD.webp')} style={styles.noPhotoIcon} contentFit="cover" />
                      <Categories names={r.categories} />
                    </View>
                  )}
                  <View style={{ padding: 9 }}>
                    <Text numberOfLines={1} style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>
                      {r.name}
                    </Text>
                    <Text numberOfLines={1} style={[t.type.small, { color: t.mute }]}>
                      {recipeLine(r)}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
            {!shown.length && (
              <Empty
                text={recipes.length ? 'No recipes in this category.' : 'No recipes yet.'}
                action={recipes.length ? undefined : { label: 'Add a recipe', onPress: () => setAdding('recipe') }}
              />
            )}
          </Card>
        </Span>
        <Span s={6}>
          <Card title="Ready in 30 minutes" right={<Count n={quickShown.length} />} style={{ flex: 1 }}>
            <View testID="quick">
              {quickShown.slice(0, 8).map((r) => (
                <GodRow
                  key={r.id}
                  title={r.name}
                  line={r.categories.map(capital).join(', ')}
                  right={<Text style={[t.type.small, { color: t.mute }]}>{`${r.minutes} min`}</Text>}
                  onPress={() => open(r.id)}
                />
              ))}
              {!quickShown.length && <Empty text="Recipes with a time of 30 minutes or less show up here." />}
            </View>
          </Card>
        </Span>
        <Span s={6}>
          <Card title="Tips and tricks" right={<Count n={tips.length} />} style={{ flex: 1 }}>
            {[...tips]
              .sort(newestFirst)
              .slice(0, 8)
              .map((x) => (
                <GodRow
                  key={x.id}
                  title={x.name}
                  right={<Text style={[t.type.small, { color: t.mute }]}>{shortDate(x.created)}</Text>}
                  onPress={() => open(x.id)}
                />
              ))}
            {!tips.length && <Empty text="No tips yet." action={{ label: 'Add a tip', onPress: () => setAdding('tip') }} />}
          </Card>
        </Span>
        <Span s={6}>
          <Card title="Difficulty" style={{ flex: 1 }}>
            <Bars
              rows={DIFFICULTIES.map((d) => ({
                label: valueLabel(d),
                n: shown.filter((r) => r.difficulty === d).length,
                color: DIFFICULTY_COLOR[d],
              }))}
            />
          </Card>
        </Span>
        <Span s={6}>
          <Card title="Recently added" style={{ flex: 1 }}>
            {[...shown]
              .sort(newestFirst)
              .slice(0, 5)
              .map((r) => (
                <GodRow
                  key={r.id}
                  title={r.name}
                  right={<Text style={[t.type.small, { color: t.mute }]}>{shortDate(r.created)}</Text>}
                  onPress={() => open(r.id)}
                />
              ))}
            {!shown.length && <Empty text="New recipes show up here." />}
          </Card>
        </Span>
      </CardGrid>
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
    </Hub>
  );
}

/** A recipe's first three categories as labels. */
function Categories({ names, style }: { names: string[]; style?: ViewStyle }) {
  return (
    <View style={[styles.pills, style]}>
      {names.slice(0, 3).map((c) => (
        <Text key={c} numberOfLines={1} style={styles.pill}>
          {c}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  recipe: { width: 190, flexGrow: 1, maxWidth: 260, borderRadius: 14, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  noPhoto: { padding: 8, paddingBottom: 0, gap: 8, justifyContent: 'space-between' },
  noPhotoIcon: { width: 44, height: 44, borderRadius: 11 },
  onPhoto: { position: 'absolute', left: 8, right: 8, bottom: 8 },
  pills: { flexDirection: 'row', gap: 4, flexWrap: 'wrap' },
  pill: {
    maxWidth: '100%',
    backgroundColor: '#ffffff',
    color: '#1d1d1f',
    fontSize: 11,
    fontWeight: '700',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
    overflow: 'hidden',
  },
});
