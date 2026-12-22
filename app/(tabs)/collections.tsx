// The Collections tab: the same pictures as Home's Collections shelf, larger (A3 Gallery, step 6).
import { useRouter, type Href } from 'expo-router';
import { CollectionsGallery } from '@/src/home/HomeCards';
import { TabScreen } from '@/src/ui/TabScreen';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '@/src/ui/PageScroll';

export default function CollectionsScreen() {
  const router = useRouter();
  return (
    <TabScreen title="Collections">
      <PageScroll contentContainerStyle={{ padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' }}>
        <CollectionsGallery onOpen={(href: Href) => router.push(href)} />
      </PageScroll>
    </TabScreen>
  );
}
