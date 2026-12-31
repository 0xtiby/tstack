import { Check } from "lucide-react-native";
import { use, useEffect, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { Screen } from "@/components/screen";
import { t } from "@/i18n/en";
import { auth } from "@/lib/auth";
import { CurrentAccount } from "../session-gate";

// The provider signs repeated query parameters. Keep the original browser query intact.
declare const location: { search: string; replace(url: string): void };
const rights = ["read", "write", "offline_access"] as const;

export function ConsentScreen() {
  const account = use(CurrentAccount);
  const query = Platform.OS === "web" ? location.search.slice(1) : "";
  return (
    <Consent
      key={`${account?.id}:${query}`}
      query={query}
      email={account!.email}
    />
  );
}

function Consent({ query, email }: { query: string; email: string }) {
  const params = new URLSearchParams(query);
  const clientId = params.get("client_id");
  const scopes = params.get("scope")?.split(" ") ?? [];
  const requested = rights.filter((right) => scopes.includes(right));
  const [selected, setSelected] = useState<string[]>(
    requested.filter((right) => right === "read"),
  );
  const [client, setClient] = useState<string>();
  const [status, setStatus] = useState<"loading" | "ready" | "busy" | "error">(
    clientId ? "loading" : "error",
  );
  useEffect(() => {
    if (!clientId) return;
    const controller = new AbortController();
    void auth!
      .$fetch<{ client_name?: string }>("/oauth2/public-client-prelogin", {
        method: "POST",
        body: { client_id: clientId, oauth_query: query },
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        if (!data) {
          setStatus("error");
          return;
        }
        setClient(data.client_name || clientId);
        setStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error");
      });
    return () => controller.abort();
  }, [clientId, query]);
  const empty = !selected.some((right) => right !== "offline_access");
  async function submit(accept: boolean) {
    if (status !== "ready" || (accept && empty)) return;
    setStatus("busy");
    try {
      const { data } = await auth!.$fetch<{ redirect: boolean; url: string }>(
        "/oauth2/consent",
        {
          method: "POST",
          body: {
            oauth_query: query,
            accept,
            ...(accept && { scope: selected.join(" ") }),
          },
        },
      );
      // Only the provider can resolve a registered callback from the signed request.
      if (data?.redirect && data.url) {
        location.replace(data.url);
        return;
      }
    } catch {
      /* Keep provider details out of the UI. */
    }
    setStatus("error");
  }
  if (status === "loading")
    return <Screen title={t.consent.loading}>{null}</Screen>;
  if (status === "error")
    return (
      <Screen title={t.consent.failed}>
        <Text role="alert">{t.consent.restart}</Text>
      </Screen>
    );
  const busy = status === "busy";
  return (
    <Screen title={t.consent.title}>
      <Text className="text-base text-slate-700">
        <Text className="font-semibold">{client}</Text> {t.consent.request}{" "}
        {email}.
      </Text>
      <Text className="mt-2 mb-4 text-sm text-slate-600" selectable>
        {t.consent.client} {clientId}
      </Text>
      {requested.map((right) => {
        const checked = selected.includes(right);
        return (
          <Pressable
            key={right}
            role="checkbox"
            accessibilityLabel={t.consent[right]}
            aria-checked={checked}
            disabled={busy}
            onPress={() =>
              setSelected(
                checked
                  ? selected.filter((value) => value !== right)
                  : [...selected, right],
              )
            }
            className="min-h-14 flex-row items-center gap-3 border-t border-slate-200 py-3"
          >
            <View
              className={
                checked
                  ? "size-6 items-center justify-center rounded-md bg-indigo-600"
                  : "size-6 rounded-md border-2 border-slate-400"
              }
            >
              {checked && <Check color="white" size={18} />}
            </View>
            <Text className="flex-1 text-base text-slate-900">
              {t.consent[right]}
            </Text>
          </Pressable>
        );
      })}
      {empty && (
        <Text role="alert" className="mt-2 text-sm text-slate-600">
          {t.consent.empty}
        </Text>
      )}
      <View className="mt-6 flex-row gap-3">
        <Pressable
          role="button"
          disabled={busy}
          onPress={() => void submit(false)}
          className="min-h-12 flex-1 items-center justify-center rounded-xl border border-slate-300"
        >
          <Text className="font-semibold text-slate-900">{t.consent.deny}</Text>
        </Pressable>
        <Pressable
          role="button"
          disabled={busy || empty}
          onPress={() => void submit(true)}
          className="min-h-12 flex-1 items-center justify-center rounded-xl bg-indigo-600 disabled:opacity-50"
        >
          <Text className="font-semibold text-white">
            {busy ? t.auth.busy : t.consent.allow}
          </Text>
        </Pressable>
      </View>
    </Screen>
  );
}
