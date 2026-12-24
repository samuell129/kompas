// /project/<id>: one project, opened by its frontmatter id.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProjectPage } from '@/src/projects/ProjectsPage';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function ProjectRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: 'Project' }} />
      <ProjectPage id={String(id ?? '')} />
    </SafeAreaView>
  );
}
