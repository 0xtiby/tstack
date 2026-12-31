import { router } from "expo-router";
import { Text } from "react-native";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/en";

export function NotFoundScreen() {
  return (
    <Screen title={t.notFound.title}>
      <Text className="text-base leading-6 text-slate-600">
        {t.notFound.description}
      </Text>
      <Button label={t.backHome} onPress={() => router.replace("/")} />
    </Screen>
  );
}
