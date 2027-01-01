import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { use, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/en";
import { auth } from "@/lib/auth";
import { CurrentAccount } from "../session-gate";
import { authenticateSocial, useSocialProviders } from "../social";
import { PasswordScreen } from "./password.screen";

export function SignInMethodsScreen() {
  const account = use(CurrentAccount)!;
  const providers = useSocialProviders();
  const client = useQueryClient();
  const [reset, setReset] = useState(false);
  const { error } = useLocalSearchParams();
  const methods = useQuery({
    queryKey: ["methods", account.sessionId],
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const { data, error } = await auth!.listAccounts({
        fetchOptions: { signal },
      });
      if (error?.status === 401)
        void client.invalidateQueries({ queryKey: ["session"] });
      if (!Array.isArray(data)) throw new Error();
      return data;
    },
  });
  const change = useMutation({
    gcTime: 0,
    mutationFn: async ({
      provider,
      id,
    }: {
      provider: "apple" | "google";
      id?: string;
    }) => {
      if (error) router.replace("/sign-in-methods");
      if (id) {
        const result = await auth!.unlinkAccount({ accountId: id });
        if (!result.data?.status) throw new Error();
      } else if (
        !(await authenticateSocial(provider, "link", "/sign-in-methods"))
      )
        return;
      const [updated] = await Promise.all([
        methods.refetch(),
        client.invalidateQueries({ queryKey: ["session"] }),
      ]);
      if (!id && !updated.data?.some((a) => a.providerId === provider))
        throw new Error();
    },
    onError: (_, { id }) => {
      if (id) return methods.refetch();
    },
  });
  if (reset)
    return (
      <PasswordScreen
        key={account.id}
        email={account.email}
        mode="reset"
        onBack={() => setReset(false)}
      />
    );
  const accounts = methods.data ?? [];
  const password = accounts.some((a) => a.providerId === "credential");
  return (
    <Screen title={t.methods.title}>
      {methods.isPending ? (
        <Text role="progressbar">{t.methods.loading}</Text>
      ) : methods.isError ? (
        <>
          <Text role="alert">{t.methods.failed}</Text>
          <Button label={t.auth.retry} onPress={() => void methods.refetch()} />
        </>
      ) : (
        <>
          <Text className="mb-3 text-base text-slate-600">{account.email}</Text>
          {[t.methods.code, ...(password ? [t.auth.password] : [])].map(
            (name) => (
              <View
                key={name}
                className="min-h-14 flex-row items-center justify-between border-b border-slate-200"
              >
                <Text className="text-base font-semibold text-slate-950">
                  {name}
                </Text>
                <Text className="text-emerald-800">{t.methods.available}</Text>
              </View>
            ),
          )}
          {(["apple", "google"] as const).map((provider) => {
            const linked = accounts.filter((a) => a.providerId === provider);
            if (!linked.length && !providers[provider]) return null;
            const ids = [...new Set(linked.map(({ id }) => id))];
            let suffixLength = 4;
            while (
              new Set(ids.map((id) => id.slice(-suffixLength))).size <
              ids.length
            )
              suffixLength++;
            return (linked.length ? linked : [undefined]).map((method) => {
              const action = method ? t.methods.unlink : t.methods.link;
              const detail =
                method && linked.length > 1
                  ? t.methods.identity(
                      new Date(method.createdAt).toLocaleDateString(),
                      method.id.slice(-suffixLength),
                    )
                  : null;
              const label = [action, t.methods[provider], detail]
                .filter(Boolean)
                .join(" ");
              return (
                <View
                  key={method?.id ?? provider}
                  className="min-h-14 flex-row items-center justify-between gap-2 border-b border-slate-200 py-2"
                >
                  <View className="shrink">
                    <Text className="text-base font-semibold text-slate-950">
                      {t.methods[provider]}
                    </Text>
                    {detail && <Text className="text-slate-600">{detail}</Text>}
                  </View>
                  {method && (
                    <Text className="text-emerald-800">{t.methods.linked}</Text>
                  )}
                  {(!method || accounts.length > 1) && (
                    <Pressable
                      role="button"
                      accessibilityLabel={label}
                      disabled={change.isPending}
                      className="min-h-11 justify-center rounded-lg px-3 hover:bg-slate-50"
                      onPress={() =>
                        change.mutate({ provider, id: method?.id })
                      }
                    >
                      <Text className="font-semibold text-indigo-700">
                        {action}
                      </Text>
                    </Pressable>
                  )}
                </View>
              );
            });
          })}
          {change.isPending ? (
            <Text role="progressbar">{t.auth.busy}</Text>
          ) : (
            (change.isError || !!error) && (
              <Text role="alert" className="mt-3 text-red-800">
                {change.variables?.id
                  ? t.methods.unlinkFailed
                  : t.methods.linkFailed}
              </Text>
            )
          )}
          {!password && (
            <>
              {accounts.length === 1 && (
                <Text className="mt-4 leading-6 text-slate-600">
                  {t.methods.last}
                </Text>
              )}
              <Button
                label={t.auth.resetPassword}
                onPress={() => setReset(true)}
              />
            </>
          )}
        </>
      )}
      <Pressable
        role="button"
        className="mt-3 min-h-11 items-center justify-center"
        onPress={() => router.dismissTo("/account")}
      >
        <Text className="font-semibold text-indigo-700">{t.sessions.back}</Text>
      </Pressable>
    </Screen>
  );
}
