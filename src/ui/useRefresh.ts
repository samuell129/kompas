import { useCallback, useState } from 'react';
import { useSyncStatus } from '../sync/syncStatus';

// Pull-to-refresh props for a FlatList: triggers a sync and shows the spinner until it finishes.
export function useRefresh() {
  const { syncNow } = useSyncStatus();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await syncNow();
    } finally {
      setRefreshing(false);
    }
  }, [syncNow]);
  return { refreshing, onRefresh };
}
