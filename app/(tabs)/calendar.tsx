// The Calendar tab: Google events beside dated tasks, by month or week (spec 8.10).
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { CalendarScreen } from '@/src/calendar/CalendarScreen';
import { View } from 'react-native';
import { TabScreen } from '@/src/ui/TabScreen';

export default function CalendarRoute() {
  const router = useRouter();
  const { area } = useLocalSearchParams<{ area?: string }>();
  return (
    // The month or week name is the page's title (CalendarScreen), so no "Calendar" above it.
    <TabScreen header={<View />}>
      <CalendarScreen
        initialArea={area}
        onOpenTask={(id) => router.push(`/task/${id}` as Href)}
        onOpenEvent={(cal, id) => router.push(`/event/${encodeURIComponent(cal)}/${encodeURIComponent(id)}` as Href)}
        onNewEvent={(day) => router.push(`/event/new?date=${day}` as Href)}
      />
    </TabScreen>
  );
}
