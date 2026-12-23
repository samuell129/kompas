// Travel (spec 8.17, inventory 2, owner's draft stage7-travel-tools.png): type chips, region tiles with
// a visited bar, the drawn map, want to go, best rated and recently visited. With `region` it is that
// region's page: only its places, the map zoomed to them.
import type { Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useWindowSize } from '../ui/useWindowSize';
import { useRecords } from '../records/useRecords';
import { Card } from '../ui/Card';
import { CardGrid, Span } from '../ui/CardGrid';
import { useTheme } from '../ui/useTheme';
import { Count, Empty, FilterChips, GodRow, NewSheet } from '../god/godUi';
import {
  COLLECTION_FOLDERS,
  PLACE_TYPES,
  byName,
  capital,
  plural,
  regionName,
  regionsOf,
  shortDate,
  sortTypes,
  toPlace,
  valueLabel,
  type Place,
} from './collectionsModel';
import { Hub, Stars, itemHref, useCollection } from './collectionsUi';
import { TravelMap } from './TravelMap';
import { shrink } from '../ui/press';

export function TravelScreen({ region, onOpen }: { region?: string; onOpen: (href: Href) => void }) {
  const t = useTheme();
  const phone = useWindowSize().width < 600; // one region per row, as wide as the card
  const records = useRecords();
  const all = useCollection(COLLECTION_FOLDERS.places, toPlace);
  const here = region ? all.filter((p) => p.region === region.toUpperCase()) : all;
  const [type, setType] = useState('all');
  const [adding, setAdding] = useState(false);
  const regions = regionsOf(all);
  const types = sortTypes(here.flatMap((p) => (p.type ? [p.type] : [])));
  const places = here.filter((p) => type === 'all' || p.type === type);
  const visited = here.filter((p) => p.visited).length;
  const sub = (p: Place) =>
    [region ? undefined : p.region && regionName(p.region), p.type && valueLabel(p.type)].filter(Boolean).join(', ');
  const want = places.filter((p) => !p.visited).sort((a, b) => (a.region ?? '~').localeCompare(b.region ?? '~', 'cs') || byName(a, b));
  const best = places.filter((p) => p.rating >= 4).sort((a, b) => b.rating - a.rating);
  const recent = places.filter((p) => p.visited).sort((a, b) => (b.visitedOn ?? '').localeCompare(a.visitedOn ?? ''));
  const noGps = places.filter((p) => !p.gps).length;
  const open = (id: string) => onOpen(itemHref(id));

  const create = async (v: Record<string, string>) => {
    setAdding(false);
    const r = (v.newRegion || v.region || region || '').trim().toUpperCase() || undefined;
    const id = await records.create(
      COLLECTION_FOLDERS.places,
      'place',
      v.name,
      { name: v.name, region: r, kind: v.type || undefined, gps: v.gps },
      '',
    );
    onOpen(itemHref(id));
  };

  return (
    <Hub
      picture="TRAVEL.webp"
      title={region ? regionName(region) : 'Travel'}
      sub={
        region
          ? `${plural(here.length, 'place')}, ${visited} visited`
          : `${plural(regions.length, 'region')}, ${plural(all.length, 'place')}, ${visited} visited`
      }
      action={{ label: 'New place', onPress: () => setAdding(true), phone: { in: 'new', name: 'Place', icon: ['location_on', 'mappin'] } }}
    >
      {types.length > 0 && (
        <FilterChips
          options={[{ value: 'all', label: 'All' }, ...types.map((x) => ({ value: x, label: capital(valueLabel(x)) }))]}
          value={type}
          onChange={setType}
        />
      )}
      <CardGrid>
        {!region && (
          <Span s={12}>
            <Card title="Regions" right={<Count n={regions.length} />}>
              <View style={[styles.regions, { gap: 10 }]}>
                {regions.map((r) => (
                  <Pressable
                    key={r.name}
                    accessibilityRole="link"
                    accessibilityLabel={`${regionName(r.name)}, ${plural(r.places, 'place')}, ${r.visited} visited`}
                    onPress={() => onOpen({ pathname: '/travel', params: { region: r.name } } as unknown as Href)}
                    style={({ pressed }) => [
                      styles.region,
                      phone && { maxWidth: '100%' },
                      { backgroundColor: t.glass2, borderColor: t.line },
                      shrink(pressed),
                    ]}
                  >
                    <Text numberOfLines={1} style={[t.type.body, { color: t.ink, fontWeight: '600' }]}>
                      {regionName(r.name)}
                    </Text>
                    <Text style={[t.type.small, { color: t.mute }]}>{`${plural(r.places, 'place')}, ${r.visited} visited`}</Text>
                    <View style={[styles.track, { backgroundColor: t.line }]}>
                      <View style={[styles.fill, { width: `${(r.visited / r.places) * 100}%` }]} />
                    </View>
                  </Pressable>
                ))}
              </View>
              {!regions.length && <Empty text="Regions come from the places: give a place a region (ŠUMAVA, JESENÍKY…)." />}
            </Card>
          </Span>
        )}
        <Span s={7}>
          <Card title="Map" style={{ flex: 1 }}>
            <TravelMap places={places} zoom={!!region} onOpen={open} />
            <Text style={[t.type.small, { color: t.mute, marginTop: 6 }]}>
              <Text style={{ color: t.success }}>●</Text> visited, <Text style={{ color: t.warning }}>●</Text> want to go
              {noGps ? ', ' : ''}
              {noGps ? <Text>{`${noGps} without GPS`}</Text> : null}
            </Text>
            {!places.some((p) => p.gps) && <Empty text="Add GPS (for example 49.0281, 13.7766) to places and they appear on the map." />}
          </Card>
        </Span>
        <Span s={5}>
          <Card title="Want to go" right={<Count n={want.length} />} style={{ flex: 1 }}>
            <View testID="want-to-go">
              {want.slice(0, 8).map((p) => (
                <GodRow key={p.id} title={p.name} line={sub(p)} onPress={() => open(p.id)} />
              ))}
              {!want.length && (
                <Empty
                  text={places.length ? 'Everything here is visited.' : 'No places yet.'}
                  action={places.length ? undefined : { label: 'Add a place', onPress: () => setAdding(true) }}
                />
              )}
            </View>
          </Card>
        </Span>
        <Span s={6}>
          <Card title="Best rated" right={<Count n={best.length} />} style={{ flex: 1 }}>
            {best.slice(0, 6).map((p) => (
              <GodRow key={p.id} title={p.name} line={sub(p)} right={<Stars value={p.rating} />} onPress={() => open(p.id)} />
            ))}
            {!best.length && <Empty text="Places rated 4★ or more show up here." />}
          </Card>
        </Span>
        <Span s={6}>
          <Card title="Recently visited" right={<Count n={recent.length} />} style={{ flex: 1 }}>
            {recent.slice(0, 6).map((p) => (
              <GodRow
                key={p.id}
                title={p.name}
                line={region ? p.type && valueLabel(p.type) : p.region && regionName(p.region)}
                right={<Text style={[t.type.small, { color: t.mute }]}>{shortDate(p.visitedOn)}</Text>}
                onPress={() => open(p.id)}
              />
            ))}
            {!recent.length && <Empty text="Places you visit show up here." />}
          </Card>
        </Span>
      </CardGrid>
      {adding && (
        <NewSheet
          title="New place"
          fields={[
            { key: 'name', label: 'Place', required: true },
            ...(regions.length
              ? [
                  {
                    key: 'region',
                    label: 'Region',
                    initial: region?.toUpperCase(),
                    options: regions.map((r) => ({ value: r.name, label: regionName(r.name) })),
                  },
                ]
              : []),
            { key: 'newRegion', label: 'or a new region', placeholder: 'ŠUMAVA' },
            { key: 'type', label: 'Type', options: PLACE_TYPES.map((x) => ({ value: x, label: valueLabel(x) })) },
            { key: 'gps', label: 'GPS', placeholder: '49.0281, 13.7766' },
          ]}
          onCreate={(v) => void create(v)}
          onClose={() => setAdding(false)}
        />
      )}
    </Hub>
  );
}

const styles = StyleSheet.create({
  regions: { flexDirection: 'row', flexWrap: 'wrap' },
  region: { width: 160, flexGrow: 1, maxWidth: 240, borderRadius: 12, padding: 10, borderWidth: StyleSheet.hairlineWidth, gap: 2 },
  track: { height: 6, borderRadius: 3, marginTop: 6, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: '#34c759' },
});
