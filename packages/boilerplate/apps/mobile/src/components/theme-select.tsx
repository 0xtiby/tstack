import { Pressable, View } from 'react-native';
import { useTheme, type ThemePreference } from '../lib/theme';
import { Text } from './themed-controls';
import { messages } from '../i18n';

export function ThemeSelect() {
  const { colors, preference, setPreference } = useTheme();
  return (
    <View style={{ gap: 8, paddingHorizontal: 28, paddingVertical: 12 }}>
      <Text>{messages.theme.label}</Text>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={messages.theme.label}
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
      >
        {(['system', 'light', 'dark'] as const).map(
          (value: ThemePreference) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityLabel={messages.theme[value]}
              accessibilityState={{ checked: preference === value }}
              onPress={() => setPreference?.(value)}
              style={({ pressed }) => ({
                minHeight: 44,
                justifyContent: 'center',
                paddingHorizontal: 16,
                borderWidth: 1,
                borderRadius: 8,
                borderColor: colors.border,
                backgroundColor:
                  preference === value || pressed
                    ? colors.selected
                    : colors.surface,
              })}
            >
              <Text>{messages.theme[value]}</Text>
            </Pressable>
          ),
        )}
      </View>
    </View>
  );
}
