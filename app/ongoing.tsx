// /ongoing: the Ongoing page is gone (owner, 2026-12-17); old links and bookmarks open Tasks.
import { Redirect } from 'expo-router';

export default function OngoingRoute() {
  return <Redirect href="/tasks" />;
}
