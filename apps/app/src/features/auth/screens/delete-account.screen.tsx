import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { use, useState } from "react";
import { Pressable, Text } from "react-native";
import { Screen } from "@/components/screen";
import { t } from "@/i18n/en";
import { auth } from "@/lib/auth";
import { CurrentAccount } from "../session-gate";

export function DeleteAccountScreen({ token }: { token?: string }) {
  const account = use(CurrentAccount)!;
  const client = useQueryClient();
  const [status, setStatus] = useState<"ready" | "busy" | "sent" | "error">(
    "ready",
  );
  const busy = status === "busy";
  const sent = status === "sent";
  async function submit() {
    if (busy) return;
    setStatus("busy");
    try {
      const { data } = await auth!.deleteUser(token ? { token } : {});
      if (!data?.success) throw new Error();
      if (data.message === "Verification email sent") {
        setStatus("sent");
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
    <Screen title={sent ? t.auth.verify : t.deletion.title}>
      <Text className="text-base leading-6 text-slate-700">
        {sent
          ? t.deletion.sent(account.email)
          : t.deletion.warning(account.email)}
      </Text>
      {status === "error" && (
        <Text role="alert" className="mt-4 text-base text-red-700">
          {token ? t.deletion.invalid : t.deletion.failed}
        </Text>
      )}
      {!sent && (
        <Pressable
          role="button"
          disabled={busy}
          onPress={submit}
          className="mt-6 min-h-12 items-center justify-center rounded-xl bg-red-700 px-4 py-3"
        >
          <Text className="text-center text-base font-semibold text-white">
            {busy
              ? t.auth.busy
              : token
                ? t.deletion.confirm
                : t.deletion.request}
          </Text>
        </Pressable>
      )}
      <Pressable
        role="button"
        disabled={busy}
        onPress={() => router.dismissTo("/account")}
        className="mt-2 min-h-12 items-center justify-center"
      >
        <Text className="text-base font-semibold text-indigo-700">
          {sent ? t.sessions.back : t.auth.cancel}
        </Text>
      </Pressable>
    </Screen>
  );
}
