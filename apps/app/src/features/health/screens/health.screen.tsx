import { useHealthGetHealth } from "@tstack/sdk/react-query";
import { router } from "expo-router";
import { CircleCheck } from "lucide-react-native";
import { ActivityIndicator, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { en } from "@/i18n/en";
import { configurationError } from "@/lib/sdk";

export function HealthScreen() {
  return (
    <Screen title={en.health.title}>
      {configurationError ? (
        <HealthError message={configurationError} />
      ) : (
        <HealthStatus />
      )}
      <Button label={en.backHome} onPress={() => router.dismissTo("/")} />
    </Screen>
  );
}

function HealthError({ message }: { message: string }) {
  return (
    <Text
      accessibilityRole="alert"
      className="text-base leading-6 text-red-800"
    >
      {message}
    </Text>
  );
}

function HealthStatus() {
  const health = useHealthGetHealth({ query: { retry: false } });

  if (health.isPending) {
    return (
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={en.health.pending}
        accessibilityState={{ busy: true }}
        className="flex-row items-center gap-2"
      >
        <ActivityIndicator color="#4f46e5" />
        <Text className="shrink text-base text-slate-600">
          {en.health.pending}
        </Text>
      </View>
    );
  }

  if (health.isError) return <HealthError message={en.health.failure} />;

  return (
    <Animated.View entering={FadeIn.duration(180)}>
      <View className="flex-row items-center gap-2">
        <CircleCheck size={20} color="#047857" />
        <Text
          accessibilityLiveRegion="polite"
          className="shrink text-base font-medium text-emerald-800"
        >
          {en.health.statusLabel} {health.data.data.status}
        </Text>
      </View>
    </Animated.View>
  );
}
