import { router } from "expo-router";
import { Text } from "react-native";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { en } from "@/i18n/en";

export function HomeScreen() {
  return (
    <Screen title={en.home.title}>
      <Text className="text-base leading-6 text-slate-600">
        {en.home.description}
      </Text>
      <Button label={en.auth.account} onPress={() => router.push("/account")} />
      <Button label={en.home.check} onPress={() => router.push("/health")} />
    </Screen>
  );
}
