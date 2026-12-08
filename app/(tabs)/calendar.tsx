// The Calendar tab: Google events beside dated tasks, by month or week (spec 8.10).
import { useRouter, type Href } from 'expo-router';
import { CalendarScreen } from '@/src/calendar/CalendarScreen';
import { TabScreen } from '@/src/ui/TabScreen';

export default function CalendarRoute() {
  const router = useRouter();
  return (
    <TabScreen title="Calendar">
      <CalendarScreen
        onOpenTask={(id) => router.push(`/task/${id}` as Href)}
        onOpenEvent={(cal, id) => router.push(`/event/${encodeURIComponent(cal)}/${encodeURIComponent(id)}` as Href)}
        onNewEvent={(day) => router.push(`/event/new?date=${day}` as Href)}
      />
    </TabScreen>
  );
}
