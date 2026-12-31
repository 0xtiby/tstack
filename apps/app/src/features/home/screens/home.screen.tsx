import { router } from "expo-router";
import { Text } from "react-native";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/en";

export function HomeScreen() {
  return (
    <Screen title={t.home.title}>
      <Text className="text-base leading-6 text-slate-600">
        {t.home.description}
      </Text>
      <Button label={t.auth.account} onPress={() => router.push("/account")} />
      <Button label={t.home.check} onPress={() => router.push("/health")} />
    </Screen>
  );
}
