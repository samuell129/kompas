// /later?title=<t>&stage=<n>: where a link to a later stage lands, with a back button.
import { Stack, useLocalSearchParams } from 'expo-router';
import { ComingLater } from '@/src/ui/ComingLater';

export default function LaterRoute() {
  const { title, stage } = useLocalSearchParams<{ title?: string; stage?: string }>();
  const name = title || 'Coming later';
  return (
    <>
      <Stack.Screen options={{ title: name }} />
      <ComingLater title={name} stage={stage || 'a later'} />
    </>
  );
}
