// Page actions are in the ⋯ menu, outside the page itself: this draws one of them as a button.
import { Text } from 'react-native';
import { usePageGroup } from '../../src/ui/pageActions';

export function FromMenu({ label }: { label: string }) {
  const action = usePageGroup()?.actions.find((a) => a.label === label);
  return action ? (
    <Text accessibilityRole="button" onPress={action.onPress}>
      {label}
    </Text>
  ) : null;
}
