import { useQuery, useQueryClient } from "@tanstack/react-query";
import { accountGetCurrent, type AccountGetCurrent200 } from "@tstack/sdk";
import { createContext, useEffect, type ReactNode } from "react";
import { AppState, Platform, Text } from "react-native";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/en";
import { auth } from "@/lib/auth";
import { configurationError } from "@/lib/sdk";
import { SignInScreen } from "./screens/sign-in.screen";

export const CurrentAccount = createContext<
  | (AccountGetCurrent200 & {
      name: string;
      image?: string | null;
      sessionId: string;
    })
  | null
>(null);

function useSession() {
  const client = useQueryClient();
  const session = useQuery({
    queryKey: ["session"],
    retry: false,
    networkMode: "always",
    gcTime: 0,
    enabled: !!auth,
    queryFn: async ({ signal }) => {
      const result = await auth!.getSession({ fetchOptions: { signal } });
      if (result.error && result.error.status !== 401) throw new Error();
      if (!result.data) return null;
      const credentials: RequestInit =
        Platform.OS === "web"
          ? { credentials: "include" }
          : {
              credentials: "omit",
              headers: { cookie: await auth!.getCookie() },
            };
      try {
        const { data } = await accountGetCurrent({ ...credentials, signal });
        if (data.id !== result.data.user.id) throw new Error();
        return {
          account: {
            ...data,
            name: result.data.user.name.trim(),
            image: result.data.user.image,
            sessionId: result.data.session.id,
          },
          expiresAt: new Date(result.data.session.expiresAt).getTime(),
        };
      } catch (error) {
        if (error instanceof Error && "status" in error && error.status === 401)
          return null;
        throw error;
      }
    },
  });
  const { refetch, data } = session;
  useEffect(() => {
    if (!auth) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refetch();
    });
    return () => subscription.remove();
  }, [refetch]);
  useEffect(() => {
    if (data === null) {
      client.removeQueries({
        predicate: (query) => query.queryKey[0] !== "session",
      });
      client.getMutationCache().clear();
    }
  }, [client, data]);
  useEffect(() => {
    if (!data) return;
    const timer = setTimeout(
      () => void refetch(),
      Math.max(1000, data.expiresAt - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [data, refetch]);
  return session;
}

export function SessionGate({ children }: { children: ReactNode }) {
  const session = useSession();
  const { data, refetch } = session;
  if (configurationError)
    return (
      <Screen title={t.brand}>
        <Text role="alert">{configurationError}</Text>
      </Screen>
    );
  if (session.isPending) return <Screen title={t.auth.loading}>{null}</Screen>;
  if (session.isError)
    return (
      <Screen title={t.auth.offline}>
        <Button label={t.auth.retry} onPress={() => void refetch()} />
      </Screen>
    );
  if (!data)
    return (
      <SignInScreen refreshSession={async () => !!(await refetch()).data} />
    );
  return <CurrentAccount value={data.account}>{children}</CurrentAccount>;
}
