// /folder/<id>: a folder of Personal, plain or private (Stage 10, docs/mockups/folders.png).
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FolderPage } from '@/src/personal/FolderPage';
import { useWebAppInsets } from '@/src/ui/webAppInsets';

export default function FolderRoute() {
  const router = useRouter();
  const headerHeight = useHeaderHeight();
  const extra = useWebAppInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? headerHeight : 0, paddingBottom: extra.bottom }}
    >
      <Stack.Screen options={{ title: 'Folder', headerTitle: '' }} />
      <FolderPage
        id={typeof id === 'string' ? id : ''}
        onOpen={(href: Href) => router.push(href)}
        onPersonal={() => router.navigate('/personal' as Href)}
        onGone={() => (router.canGoBack() ? router.back() : router.replace('/personal' as Href))}
      />
    </SafeAreaView>
  );
}
