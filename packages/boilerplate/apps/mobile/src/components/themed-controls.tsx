import {
  Button as NativeButton,
  Text as NativeText,
  TextInput as NativeTextInput,
  Platform,
  type ButtonProps,
  type TextProps,
  type TextInputProps,
} from 'react-native';
import { useTheme } from '../lib/theme';

// React Native does not inherit text colors from a surrounding View.
export function Text({ style, ...props }: TextProps) {
  const { colors } = useTheme();
  return <NativeText {...props} style={[{ color: colors.text }, style]} />;
}

export function TextInput({ style, ...props }: TextInputProps) {
  const { colors, mode } = useTheme();
  return (
    <NativeTextInput
      keyboardAppearance={mode}
      placeholderTextColor={colors.muted}
      selectionColor={colors.accent}
      {...props}
      style={[
        {
          color: colors.text,
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
        style,
      ]}
    />
  );
}

export function Button(props: ButtonProps) {
  const { colors } = useTheme();
  return (
    <NativeButton
      color={Platform.OS === 'ios' ? colors.accent : colors.button}
      {...props}
    />
  );
}
