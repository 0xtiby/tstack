import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { use } from "react";
import { Pressable, Text, View } from "react-native";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { en } from "@/i18n/en";
import { auth } from "@/lib/auth";
import { CurrentAccount } from "../session-gate";

const copy = en.sessions;

function browser(agent: string | null | undefined) {
  if (!agent) return copy.unknown;
  if (/^tstack\/\S+ CFNetwork\//i.test(agent)) return copy.ios;
  if (/Edg(A|iOS)?\//.test(agent)) return "Edge";
  if (/OPR\//.test(agent)) return "Opera";
  if (/Firefox\/|FxiOS\//.test(agent)) return "Firefox";
  if (/Chrome\/|CriOS\//.test(agent)) return "Chrome";
  if (agent.includes("Safari/")) return "Safari";
  return agent;
}

export function SessionsScreen() {
  const account = use(CurrentAccount)!;
  const client = useQueryClient();
  const sessions = useQuery({
    queryKey: ["devices", account.sessionId],
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const { data, error } = await auth!.listSessions({
        fetchOptions: { signal },
      });
      if (error?.status === 403) return null;
      if (
        error?.status === 401 ||
        (data && !data.some((s) => s.id === account.sessionId))
      ) {
        void client.invalidateQueries({ queryKey: ["session"] });
        throw new Error();
      }
      if (!data) throw new Error();
      return [...data].sort(
        (a, b) =>
          Number(b.id === account.sessionId) -
          Number(a.id === account.sessionId),
      );
    },
  });
  const revoke = useMutation({
    gcTime: 0,
    mutationFn: async (id: string | null) => {
      const result =
        id === null
          ? await auth!.revokeOtherSessions()
          : await auth!.revokeSession({
              token: sessions.data!.find((s) => s.id === id)!.token,
            });
      if (!result.data?.status) throw new Error();
    },
    onSettled: () => sessions.refetch(),
  });
  return (
    <Screen title={copy.title}>
      {sessions.isPending ? (
        <Text role="progressbar">{copy.loading}</Text>
      ) : sessions.isError ? (
        <>
          <Text role="alert">{copy.failed}</Text>
          <Button
            label={en.auth.retry}
            onPress={() => void sessions.refetch()}
          />
        </>
      ) : !sessions.data ? (
        <Text role="alert">{copy.stale}</Text>
      ) : (
        <>
          {sessions.data.map((device) => {
            const current = device.id === account.sessionId;
            const name = browser(device.userAgent);
            const date = new Date(device.createdAt).toLocaleString();
            return (
              <View
                key={device.id}
                className="gap-1 border-b border-slate-200 py-4"
              >
                <View className="flex-row items-center justify-between gap-2">
                  <Text className="shrink text-lg font-semibold text-slate-950">
                    {name}
                  </Text>
                  {current && (
                    <Text className="rounded-full bg-emerald-50 px-3 py-1 font-medium text-emerald-800">
                      {copy.current}
                    </Text>
                  )}
                </View>
                {device.ipAddress && (
                  <Text className="text-slate-600">{device.ipAddress}</Text>
                )}
                <Text className="text-slate-600">{copy.signedIn(date)}</Text>
                {!current && (
                  <Pressable
                    role="button"
                    accessibilityLabel={copy.endDevice(
                      name,
                      device.ipAddress ?? "",
                      date,
                    )}
                    disabled={revoke.isPending}
                    onPress={() => revoke.mutate(device.id)}
                    className="min-h-11 justify-center"
                  >
                    <Text className="font-semibold text-indigo-700">
                      {copy.end}
                    </Text>
                  </Pressable>
                )}
              </View>
            );
          })}
          {revoke.isError && <Text role="alert">{copy.revokeFailed}</Text>}
          {revoke.isPending ? (
            <Text role="progressbar">{en.auth.busy}</Text>
          ) : sessions.data.length > 1 ? (
            <Button label={copy.others} onPress={() => revoke.mutate(null)} />
          ) : (
            <Text className="mt-4 text-slate-600">{copy.empty}</Text>
          )}
        </>
      )}
      <Pressable
        role="button"
        className="mt-3 min-h-11 items-center justify-center"
        onPress={() => router.dismissTo("/account")}
      >
        <Text className="font-semibold text-indigo-700">{copy.back}</Text>
      </Pressable>
    </Screen>
  );
}
