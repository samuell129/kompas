// Travel (spec 8.17; Apple redesign, 24 Dec 2026): want to go, visited and the regions; beside them the open place, or the
// drawn map with the best rated and the recently visited. With `region` it is that region's page, the map zoomed to it.
import type { Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useRecords } from '../records/useRecords';
import { Halves, ListPage } from '../ui/ListPage';
import { NavRow, RowGroup } from '../ui/Rows';
import { useFind } from '../ui/useFind';
import { useTheme } from '../ui/useTheme';
import { Count, Empty, FilterChips, NewSheet } from '../god/godUi';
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
import { Stars, itemHref, useCollection, type CollectionPageProps } from './collectionsUi';
import { ItemScreen } from './ItemScreen';
import { TravelMap } from './TravelMap';

export function TravelScreen({ region, onOpen, open: openId, onClose }: CollectionPageProps & { region?: string }) {
  const t = useTheme();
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
    [region ? undefined : p.region && regionName(p.region), p.type && valueLabel(p.type).toLowerCase()].filter(Boolean).join(', ');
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

  const row = (p: Place, value?: ReactNode) => (
    <NavRow key={p.id} id={p.id} title={p.name} sub={sub(p) || undefined} value={value} onPress={() => open(p.id)} />
  );
  const find = useFind({
    filters: types.length ? (
      <FilterChips
        inCard
        options={[{ value: 'all', label: 'All' }, ...types.map((x) => ({ value: x, label: capital(valueLabel(x)) }))]}
        value={type}
        onChange={setType}
      />
    ) : undefined,
    chosen: type === 'all' ? '' : type,
  });

  return (
    <ListPage
      picture="TRAVEL.webp"
      title={region ? regionName(region) : 'Travel'}
      sub={`${plural(here.length, 'place')}, ${visited ? `${visited} visited` : 'none visited yet'}`}
      action={{ label: 'New place', onPress: () => setAdding(true), phone: { in: 'new', name: 'Place', icon: ['location_on', 'mappin'] } }}
      links={find.links}
      empty={
        here.length
          ? undefined
          : {
              text: 'Places you want to see and the ones you have been to, on a map.',
              action: { label: 'Add a place', onPress: () => setAdding(true) },
            }
      }
      open={openId}
      detail={openId ? <ItemScreen key={openId} id={openId} onBack={() => onClose?.()} /> : undefined}
      first={
        <View>
          <TravelMap places={places} zoom={!!region} onOpen={open} />
          <Text style={[t.type.small, { color: t.onWall2, marginTop: 6 }]}>
            <Text style={{ color: t.success }}>●</Text> visited, <Text style={{ color: t.warning }}>●</Text> want to go
            {noGps ? ', ' : ''}
            {noGps ? <Text>{`${noGps} without GPS`}</Text> : null}
          </Text>
          {!places.some((p) => p.gps) && (
            <Text style={[t.type.small, { color: t.onWall2 }]}>
              Add GPS (for example 49.0281, 13.7766) to places and they appear on the map.
            </Text>
          )}
        </View>
      }
      list={
        <>
          {find.bar}
          <RowGroup title="Want to go" right={<Count n={want.length} />} testID="want-to-go">
            {want.map((p) => row(p))}
            {!want.length && <Empty text="Everything here is visited." />}
          </RowGroup>
          <RowGroup title="Visited" right={<Count n={recent.length} />} testID="visited">
            {recent.map((p) => row(p))}
            {!recent.length && <Empty text="No visited places yet." />}
          </RowGroup>
          {!region && (
            <RowGroup title="Regions" testID="regions">
              {regions.map((r) => (
                <NavRow
                  key={r.name}
                  title={regionName(r.name)}
                  sub={r.visited ? `${r.visited} visited` : undefined}
                  value={plural(r.places, 'place')}
                  onPress={() => onOpen({ pathname: '/travel', params: { region: r.name } } as unknown as Href)}
                />
              ))}
              {!regions.length && <Empty text="Regions come from the places: give a place a region (ŠUMAVA, JESENÍKY…)." />}
            </RowGroup>
          )}
        </>
      }
      overview={
        <Halves>
          <RowGroup title="Best rated" right={<Count n={best.length} />} testID="best-rated">
            {best.slice(0, 6).map((p) => row(p, <Stars value={p.rating} />))}
            {!best.length && <Empty text="Rate a visited place 4★ or more and it shows here." />}
          </RowGroup>
          <RowGroup title="Recently visited">
            {recent.slice(0, 6).map((p) => row(p, shortDate(p.visitedOn)))}
            {!recent.length && <Empty text="Nothing yet." />}
          </RowGroup>
        </Halves>
      }
      sheet={
        adding && (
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
        )
      }
    />
  );
}
