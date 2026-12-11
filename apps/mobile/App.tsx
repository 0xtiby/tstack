import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { configureSdk } from "@tstack/sdk";
import { StatusBar } from "expo-status-bar";
import { StyleSheet, Text, View } from "react-native";
import { HealthScreen } from "./src/features/health/components/screens/health-screen";
import { en } from "./src/i18n/en";

const queryClient = new QueryClient();
const configurationError = (() => {
  const apiUrl = process.env.EXPO_PUBLIC_API_URL;
  if (!apiUrl?.trim()) return en.health.missingApiUrl;

  try {
    configureSdk(apiUrl);
    return undefined;
  } catch {
    return en.health.invalidApiUrl;
  }
})();

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <View style={styles.container}>
        <Text accessibilityRole="header" style={styles.title}>
          {en.health.title}
        </Text>
        {configurationError ? (
          <Text accessibilityRole="alert" style={styles.message}>
            {configurationError}
          </Text>
        ) : (
          <HealthScreen />
        )}
        <StatusBar style="dark" />
      </View>
    </QueryClientProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 16,
  },
  title: {
    color: "#172033",
    fontSize: 28,
    fontWeight: "600",
  },
  message: {
    color: "#172033",
    fontSize: 16,
    textAlign: "center",
  },
});
