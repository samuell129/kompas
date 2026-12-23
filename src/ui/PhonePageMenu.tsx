// A page for one thing on the phone (a task, a project) has no bar; its own actions stand at the top right, level with
// the back button: the ones marked `top` as buttons, the rest under "⋯" (Apple redesign, 24 Dec 2026).
import { StyleSheet, View } from 'react-native';
import { useState } from 'react';
import { useTheme } from './appearance';
import { usePageGroup } from './pageActions';
import { PhoneMenu, QuietButtons, RoundButton } from './phoneTop';

export function PhonePageMenu({ top }: { top: number }) {
  const t = useTheme();
  const group = usePageGroup();
  const [, setOpen] = useState(false);
  // A choice (Move to ▸ Notes / Running) is listed as its options.
  const plain =
    group?.actions.flatMap((a) =>
      a.options
        ? a.options.map((o) => ({
            ...a,
            options: undefined,
            label: `${a.label}: ${o.label}`,
            checked: o.value === a.value,
            onPress: () => a.onChoose?.(o.value),
          }))
        : a.onPress
          ? [a]
          : [],
    ) ?? [];
  if (!group || !plain.length) return null;
  const buttons = plain.filter((a) => a.top);
  const rest = plain.filter((a) => !a.top);
  return (
    <View testID="phone-page-menu" style={[styles.wrap, { top, backgroundColor: t.control, borderColor: t.edge }]}>
      <QuietButtons.Provider value="capsule">
        {buttons.map((a) => (
          <RoundButton key={a.label} label={a.label} icon={a.icon} onPress={a.onPress!} />
        ))}
        {rest.length > 0 && (
          <PhoneMenu
            page={group.title}
            items={rest.map((a) => ({ label: a.label, icon: a.icon, onPress: a.onPress!, danger: a.danger, checked: a.checked }))}
            onOpen={setOpen}
          />
        )}
      </QuietButtons.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', right: 16, zIndex: 70, flexDirection: 'row', borderRadius: 22, borderWidth: StyleSheet.hairlineWidth },
});
