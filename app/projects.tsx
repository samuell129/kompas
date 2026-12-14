// /projects: every project with its progress and next tasks.
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProjectsScreen } from '@/src/projects/ProjectsScreen';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function ProjectsRoute() {
  const router = useRouter();
  const { area } = useLocalSearchParams<{ area?: string }>();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      {/* The page draws its own large title (owner's mockup); the bar keeps only Back. */}
      <Stack.Screen options={{ title: 'Projects', headerTitle: '' }} />
      <ProjectsScreen
        initialArea={area}
        onOpenProject={(id) => router.push(`/project/${id}` as Href)}
        onOpenTask={(id) => router.push(`/task/${id}` as Href)}
      />
    </SafeAreaView>
  );
}
