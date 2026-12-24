// Text on the page that is typed in where it stands: no box until it is being changed, as tall as its words.
import { StyleSheet, type TextInputProps } from 'react-native';
import { TextField } from './controls';
import { PLAIN_FIELD } from './TitleField';
import type { Guard } from './useTyped';
import { useGrowingField } from './useGrowingField';

export function PlainArea({
  label,
  placeholder,
  value,
  onChangeText,
  guard,
  minHeight = 44,
}: Pick<TextInputProps, 'placeholder' | 'onChangeText'> & { label: string; value: string; guard: Guard; minHeight?: number }) {
  const grow = useGrowingField(value);
  return (
    <TextField
      accessibilityLabel={label}
      placeholder={placeholder}
      multiline
      value={value}
      onChangeText={onChangeText}
      {...guard}
      {...grow}
      style={[styles.area, { minHeight }, PLAIN_FIELD]}
    />
  );
}

const styles = StyleSheet.create({ area: { textAlignVertical: 'top', fontSize: 16, lineHeight: 24 } });
