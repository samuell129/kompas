// Ongoing (phone tab; spec 9): Tasks, Projects and Goals, the same rows as Home's Ongoing card.
import { useRouter, type Href } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { OngoingCard } from '@/src/home/HomeCards';
import { TabScreen } from '@/src/ui/TabScreen';
import { useNow } from '@/src/ui/useNow';
import { PAGE_MAX } from '@/src/ui/pageWidth';

export default function OngoingScreen() {
  const router = useRouter();
  const now = useNow(60_000);
  return (
    <TabScreen title="Ongoing">
      <ScrollView contentContainerStyle={styles.content}>
        <OngoingCard year={now.getFullYear()} onOpen={(href: Href) => router.push(href)} />
      </ScrollView>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, maxWidth: PAGE_MAX, width: '100%', alignSelf: 'center' },
});
