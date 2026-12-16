// /section/<id>: a Health & Fitness section's notes, in your own sections (plan 2026-12-16-health-sections).
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { healthSection } from '@/src/fitness/healthSections';
import { SectionPage } from '@/src/notes/SectionPage';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function SectionRoute() {
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const section = typeof id === 'string' ? id : '';
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      {/* The page draws its own large title; the bar keeps only Back. */}
      <Stack.Screen options={{ title: healthSection(section)?.label ?? 'Section', headerTitle: '' }} />
      <SectionPage section={section} onOpen={(href: Href) => router.push(href)} />
    </SafeAreaView>
  );
}
