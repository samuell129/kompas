// A field for a time (the phone app): typed, and written as HH:mm when it is left. On the web it is picked: TimeField.web.
import { TextField } from './controls';
import { readTime } from './time';

export interface TimeFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** The field is left, or a time is picked: the moment to save it. */
  onCommit?: (value: string) => void;
  onFocus?: () => void;
  editable?: boolean;
}

export function TimeField({ label, value, onChange, onCommit, onFocus, editable = true }: TimeFieldProps) {
  const leave = () => {
    const time = readTime(value) ?? value;
    if (time !== value) onChange(time);
    onCommit?.(time);
  };
  return (
    <TextField
      accessibilityLabel={label}
      placeholder="HH:mm"
      value={value}
      editable={editable}
      onChangeText={onChange}
      onFocus={onFocus}
      onBlur={leave}
      onSubmitEditing={leave}
    />
  );
}
