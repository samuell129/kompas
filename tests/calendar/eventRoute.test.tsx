// /event/<cal>/<id> as the app builds it (encodeURIComponent, app/(tabs)/calendar.tsx and others): ids with '/', '%'
// or '#' (iCal UIDs) come back whole, and Google ids are unchanged.
import { Text } from 'react-native';
import { act, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';

function Probe() {
  const { cal, id } = useLocalSearchParams<{ cal: string; id: string }>();
  return <Text>{`${cal}|${id}`}</Text>;
}

test.each([
  ['ical:a', 'a/b@x~2026-12-07 10:00'],
  ['ical:a', '50%/off#1?x=y'],
  ['me@gmail.com', 'abc123_20261210T090000Z'],
])('the event page opens with calendar %s and id %s', async (cal, id) => {
  await renderRouter({ index: () => null, 'event/[cal]/[id]': Probe });
  await act(async () => router.push(`/event/${encodeURIComponent(cal)}/${encodeURIComponent(id)}` as Href));
  expect(await screen.findByText(`${cal}|${id}`)).toBeTruthy();
});
