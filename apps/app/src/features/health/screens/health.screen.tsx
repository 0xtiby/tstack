import { useHealthGetHealth } from "@tstack/sdk/react-query";
import { StyleSheet, Text, View } from "react-native";
import { en } from "@/i18n/en";
import { configurationError } from "@/lib/sdk";

export function HealthScreen() {
  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        {en.health.title}
      </Text>
      {configurationError ? (
        <Text accessibilityRole="alert" style={styles.message}>
          {configurationError}
        </Text>
      ) : (
        <HealthStatus />
      )}
    </View>
  );
}

function HealthStatus() {
  const health = useHealthGetHealth({ query: { retry: false } });

  if (health.isPending) return <HealthSkeleton />;

  if (health.isError) {
    return (
      <Text accessibilityRole="alert" style={styles.message}>
        {en.health.failure}
      </Text>
    );
  }

  return (
    <Text accessibilityLiveRegion="polite" style={styles.message}>
      {en.health.statusLabel} {health.data.data.status}
    </Text>
  );
}

function HealthSkeleton() {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={en.health.pending}
      accessibilityState={{ busy: true }}
      style={styles.skeleton}
    >
      <Text style={styles.message}>{en.health.pending}</Text>
      <View style={styles.placeholder} />
    </View>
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
  skeleton: {
    alignItems: "center",
    gap: 12,
  },
  placeholder: {
    width: 160,
    height: 20,
    borderRadius: 4,
    backgroundColor: "#e5e7eb",
  },
});
