import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Button } from "@/components/ui/button";
import { en } from "@/i18n/en";
import { auth } from "@/lib/auth";

const copy = en.auth;

function initials(name: string, email: string) {
  const words = name ? name.split(/\s+/) : [email];
  const first = Array.from(words[0]!)[0]!;
  const last = words.length > 1 ? Array.from(words.at(-1)!)[0] : "";
  return (first + last).toUpperCase();
}

export function Profile({
  account,
}: {
  account: { id: string; name: string; email: string };
}) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string>();
  const [status, setStatus] = useState<"ready" | "busy" | "error" | "saved">(
    "ready",
  );
  const busy = status === "busy";
  const Chevron = open ? ChevronUp : ChevronDown;

  async function save() {
    if (busy || draft === undefined) return;
    setStatus("busy");
    try {
      const session = await auth!.getSession();
      if (session.data?.user.id !== account.id) {
        setStatus("error");
        await client.invalidateQueries({ queryKey: ["session"] });
        return;
      }
      const result = await auth!.updateUser({ name: draft.trim() });
      if (!result.data?.status) {
        setStatus("error");
        return;
      }
      await client.invalidateQueries(
        { queryKey: ["session"] },
        { throwOnError: true },
      );
      setDraft(undefined);
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }

  return (
    <View>
      <View className="my-3 flex-row items-center gap-4">
        <View className="size-14 items-center justify-center rounded-full bg-indigo-100">
          <Text className="text-xl font-bold text-indigo-800">
            {initials(account.name, account.email)}
          </Text>
        </View>
        <View className="flex-1">
          {!!account.name && (
            <Text className="text-lg font-semibold text-slate-950">
              {account.name}
            </Text>
          )}
          <Text className="text-base text-slate-600">{account.email}</Text>
        </View>
      </View>
      <Pressable
        role="button"
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        className="mt-3 min-h-12 flex-row items-center justify-between border-t border-slate-200 py-3"
      >
        <Text className="text-base font-semibold text-slate-950">
          {copy.profile}
        </Text>
        <Chevron size={20} color="#475569" />
      </Pressable>
      {open && (
        <View>
          <Text className="mb-2 text-sm font-medium text-slate-600">
            {copy.name}
          </Text>
          <TextInput
            accessibilityLabel={copy.name}
            autoCapitalize="words"
            editable={!busy}
            value={draft ?? account.name}
            onChangeText={(value) => {
              setDraft(value);
              setStatus("ready");
            }}
            onSubmitEditing={() => void save()}
            className="min-h-12 rounded-xl border border-slate-300 px-4 text-base text-slate-950"
          />
          {status === "error" && (
            <Text role="alert" className="mt-2 text-red-700">
              {copy.saveError}
            </Text>
          )}
          {status === "saved" && (
            <Text
              accessibilityLiveRegion="polite"
              className="mt-2 text-emerald-700"
            >
              {copy.saved}
            </Text>
          )}
          {draft !== undefined && (
            <Button label={busy ? copy.busy : copy.save} onPress={save} />
          )}
        </View>
      )}
    </View>
  );
}
