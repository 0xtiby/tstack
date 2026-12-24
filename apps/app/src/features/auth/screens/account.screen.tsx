import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { use, useState } from "react";
import { Pressable, Text } from "react-native";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { en } from "@/i18n/en";
import { auth } from "@/lib/auth";
import { Profile } from "../components/profile";
import { CurrentAccount } from "../session-gate";
import { PasswordScreen } from "./password.screen";

export function AccountScreen() {
  const account = use(CurrentAccount);
  const client = useQueryClient();
  const [mode, setMode] = useState<"change" | "reset" | null>(null);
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
  if (account && mode)
    return (
      <PasswordScreen
        key={account.id}
        email={account.email}
        mode={mode}
        onBack={() => setMode(null)}
      />
    );
  return (
    <Screen title={en.auth.account}>
      {account && <Profile key={account.id} account={account} />}
      <Button
        label={en.sessions.title}
        onPress={() => router.push("/sessions")}
      />
      <Button
        label={en.auth.correct}
        onPress={() => router.push("/change-email")}
      />
      <Button
        label={en.auth.changePassword}
        onPress={() => setMode("change")}
      />
      <Button label={en.auth.resetPassword} onPress={() => setMode("reset")} />
      {status === "error" && <Text role="alert">{en.auth.logoutError}</Text>}
      <Pressable
        role="button"
        disabled={status === "busy"}
        onPress={signOut}
        className="mt-5 min-h-12 justify-center border-t border-slate-200 pt-3"
      >
        <Text className="text-base font-semibold text-indigo-700">
          {status === "busy" ? en.auth.busy : en.auth.logout}
        </Text>
      </Pressable>
    </Screen>
  );
}
