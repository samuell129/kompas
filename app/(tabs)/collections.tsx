// The Collections tab: the same tiles as Home's Collections card (God and Health & Fitness have
// their pages; the others say which stage brings them).
import { useRouter, type Href } from 'expo-router';
import { ScrollView, useWindowDimensions } from 'react-native';
import { CollectionsCard } from '@/src/home/HomeCards';
import { TabScreen } from '@/src/ui/TabScreen';

export default function CollectionsScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  return (
    <TabScreen title="Collections">
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120, maxWidth: 1000, width: '100%', alignSelf: 'center' }}>
        <CollectionsCard wide={width >= 768} onOpen={(href: Href) => router.push(href)} />
      </ScrollView>
    </TabScreen>
  );
}
