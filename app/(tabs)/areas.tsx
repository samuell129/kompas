// The Areas tab (spec 9): Personal, Work and God, the same cards as Home's Areas.
import { useRouter, type Href } from 'expo-router';
import { StyleSheet } from 'react-native';
import { AreasSection } from '@/src/home/HomeCards';
import { TabScreen } from '@/src/ui/TabScreen';
import { PAGE_MAX } from '@/src/ui/pageWidth';
import { PageScroll } from '@/src/ui/PageScroll';

export default function AreasScreen() {
  const router = useRouter();
  return (
    <TabScreen title="Areas">
      <PageScroll contentContainerStyle={styles.content}>
        <AreasSection wide={false} heading={false} onOpen={(href: Href) => router.push(href)} />
      </PageScroll>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
});
