import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { use, useState } from "react";
import { Pressable, Text } from "react-native";
import { Screen } from "@/components/screen";
import { t } from "@/i18n/en";
import { auth } from "@/lib/auth";
import { Profile } from "../components/profile";
import { CurrentAccount } from "../session-gate";
import { PasswordScreen } from "./password.screen";

function Setting({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      role="button"
      onPress={onPress}
      className="min-h-12 flex-row items-center justify-between gap-2 py-3 hover:bg-slate-50"
    >
      <Text className="shrink text-base text-slate-800">{label}</Text>
      <ChevronRight size={18} color="#475569" />
    </Pressable>
  );
}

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
    <Screen title={t.auth.account}>
      {account && <Profile key={account.id} account={account} />}
      <Text
        role="heading"
        className="mt-3 border-t border-slate-200 pt-4 pb-1 text-base font-semibold text-slate-950"
      >
        {t.auth.security}
      </Text>
      <Setting
        label={t.methods.title}
        onPress={() => router.push("/sign-in-methods")}
      />
      <Setting
        label={t.sessions.title}
        onPress={() => router.push("/sessions")}
      />
      <Setting
        label={t.auth.changePassword}
        onPress={() => setMode("change")}
      />
      <Setting label={t.auth.resetPassword} onPress={() => setMode("reset")} />
      <Text
        role="heading"
        className="mt-3 border-t border-slate-200 pt-4 pb-1 text-base font-semibold text-slate-950"
      >
        {t.auth.accountSettings}
      </Text>
      <Setting
        label={t.auth.correct}
        onPress={() => router.push("/change-email")}
      />
      <Setting
        label={t.deletion.title}
        onPress={() => router.push("/delete-account")}
      />
      {status === "error" && <Text role="alert">{t.auth.logoutError}</Text>}
      <Pressable
        role="button"
        disabled={status === "busy"}
        onPress={signOut}
        className="mt-5 min-h-12 justify-center border-t border-slate-200 pt-3"
      >
        <Text className="text-base font-semibold text-indigo-700">
          {status === "busy" ? t.auth.busy : t.auth.logout}
        </Text>
      </Pressable>
    </Screen>
  );
}
