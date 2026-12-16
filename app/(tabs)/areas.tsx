// The Areas tab (spec 9): Personal, Work and God, the same cards as Home's Areas.
import { useRouter, type Href } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { AreasSection } from '@/src/home/HomeCards';
import { TabScreen } from '@/src/ui/TabScreen';
import { PAGE_MAX } from '@/src/ui/pageWidth';

export default function AreasScreen() {
  const router = useRouter();
  return (
    <TabScreen title="Areas">
      <ScrollView contentContainerStyle={styles.content}>
        <AreasSection wide={false} heading={false} onOpen={(href: Href) => router.push(href)} />
      </ScrollView>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
});
