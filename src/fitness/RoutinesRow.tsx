// The way to the routines, on the Fitness section's page (owner, 24 Dec 2026).
import type { Href } from 'expo-router';
import { NavRow, RowGroup } from '../ui/Rows';
import { useRoutines } from './RoutinesScreen';

export function RoutinesRow({ onOpen }: { onOpen: (href: Href) => void }) {
  const n = useRoutines().length;
  return (
    <RowGroup>
      <NavRow picture="ROUTINES.webp" title="Routines" value={n ? String(n) : 'None yet'} onPress={() => onOpen('/routines' as Href)} />
    </RowGroup>
  );
}
