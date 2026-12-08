// /project/<id>: one project, opened by its frontmatter id.
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProjectScreen } from '@/src/projects/ProjectScreen';
import { recordHref } from '@/src/records/recordHref';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function ProjectRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: 'Project' }} />
      <ProjectScreen
        id={String(id ?? '')}
        onBack={() => (router.canGoBack() ? router.back() : router.navigate('/projects' as Href))}
        onOpenTask={(taskId) => router.push(`/task/${taskId}` as Href)}
        onOpenRecord={(e) => router.push(recordHref(e))}
      />
    </SafeAreaView>
  );
}
