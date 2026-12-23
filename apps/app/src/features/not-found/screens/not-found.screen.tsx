import { router } from "expo-router";
import { Text } from "react-native";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { en } from "@/i18n/en";

export function NotFoundScreen() {
  return (
    <Screen title={en.notFound.title}>
      <Text className="text-base leading-6 text-slate-600">
        {en.notFound.description}
      </Text>
      <Button label={en.backHome} onPress={() => router.replace("/")} />
    </Screen>
  );
}
