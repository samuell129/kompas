// /projects: every project with its progress and next tasks.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProjectsPage } from '@/src/projects/ProjectsPage';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function ProjectsRoute() {
  const { area, open } = useLocalSearchParams<{ area?: string; open?: string }>();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      {/* The page draws its own large title (owner's mockup); the bar keeps only Back. */}
      <Stack.Screen options={{ title: 'Projects', headerTitle: '' }} />
      <ProjectsPage area={area} open={open || undefined} />
    </SafeAreaView>
  );
}
