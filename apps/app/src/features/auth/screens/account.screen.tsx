import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { use, useState } from "react";
import { Text } from "react-native";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { en } from "@/i18n/en";
import { auth } from "@/lib/auth";
import { CurrentAccount } from "../session-gate";

export function AccountScreen() {
  const account = use(CurrentAccount);
  const client = useQueryClient();
  const [status, setStatus] = useState<"ready" | "busy" | "error">("ready");
  async function signOut() {
    if (status === "busy") return;
    setStatus("busy");
    try {
      const result = await auth!.signOut();
      if (result.error) {
        setStatus("error");
        return;
      }
      await client.cancelQueries();
      router.dismissTo("/");
      client.setQueryData(["session"], null);
    } catch {
      setStatus("error");
    }
  }
  return (
    <Screen title={en.auth.account}>
      <Text className="text-base text-slate-600">{account?.email}</Text>
      {status === "error" && <Text role="alert">{en.auth.logoutError}</Text>}
      <Button
        label={status === "busy" ? en.auth.busy : en.auth.logout}
        onPress={signOut}
      />
    </Screen>
  );
}
