import { StatusBar } from 'expo-status-bar';
import { Text } from './src/components/themed-controls';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { AuthScreen } from './src/features/authentication';
import { getApiUrl } from './src/lib/api-config';
import { ThemeProvider, useTheme } from './src/lib/theme';
import { ThemeSelect } from './src/components/theme-select';
import { messages } from './src/i18n';

export default function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}

function AppContent() {
  const { colors, mode } = useTheme();
  let configurationError: string | undefined;
  try {
    getApiUrl();
  } catch (cause) {
    configurationError =
      cause instanceof Error ? cause.message : messages.configuration.invalid;
  }
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
        <ThemeSelect />
        {configurationError ? (
          <Text accessibilityRole="alert" style={{ padding: 28 }}>
            {configurationError}
          </Text>
        ) : (
          <AuthScreen />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
