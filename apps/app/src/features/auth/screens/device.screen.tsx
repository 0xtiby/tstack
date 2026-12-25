import { use, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Screen } from "@/components/screen";
import { en } from "@/i18n/en";
import { auth } from "@/lib/auth";
import { CurrentAccount } from "../session-gate";

const copy = en.device;

export function DeviceScreen() {
  const account = use(CurrentAccount)!;
  return <DeviceApproval key={account.id} email={account.email} />;
}

function DeviceApproval({ email }: { email: string }) {
  const [code, setCode] = useState("");
  const [step, setStep] = useState<
    "enter" | "review" | "approved" | "denied" | "error"
  >("enter");
  const [busy, setBusy] = useState(false);
  async function submit(action: "review" | "approve" | "deny") {
    if (busy) return;
    setBusy(true);
    try {
      if (action === "review") {
        const { data } = await auth!.$fetch<{
          client_id: string;
          status: string;
          scope: string;
        }>("/device", { method: "GET", query: { user_code: code } });
        if (
          data?.client_id !== "tstack-cli" ||
          data.status !== "pending" ||
          data.scope !== "read offline_access"
        )
          throw new Error();
        setStep("review");
      } else {
        const { data } = await auth!.$fetch<{ success: boolean }>(
          `/device/${action}`,
          { method: "POST", body: { userCode: code } },
        );
        if (!data?.success) throw new Error();
        setStep(action === "approve" ? "approved" : "denied");
      }
    } catch {
      setStep("error");
    } finally {
      setBusy(false);
    }
  }
  if (step === "approved" || step === "denied")
    return (
      <Screen title={copy[step]}>
        <Text className="text-base text-slate-700">{copy.finish}</Text>
      </Screen>
    );
  const review = step === "review";
  return (
    <Screen title={review ? en.consent.title : copy.title}>
      <Text className="text-base text-slate-700">
        {review ? copy.request(email) : copy.hint}
      </Text>
      {review ? (
        <Text className="mt-5 text-center text-2xl font-semibold tracking-widest text-slate-950">
          {code}
        </Text>
      ) : (
        <>
          <Text className="mt-5 mb-2 font-semibold text-slate-900">
            {copy.label}
          </Text>
          <TextInput
            accessibilityLabel={copy.label}
            autoCapitalize="characters"
            autoCorrect={false}
            editable={!busy}
            value={code}
            onChangeText={(value) => {
              setCode(
                value
                  .toUpperCase()
                  .replace(/[^A-Z2-9]/g, "")
                  .slice(0, 8),
              );
              setStep("enter");
            }}
            className="min-h-12 rounded-xl border border-slate-300 px-4 text-xl tracking-widest text-slate-950"
          />
          {step === "error" && (
            <Text role="alert" className="mt-2 text-red-700">
              {copy.invalid}
            </Text>
          )}
        </>
      )}
      <View className="mt-6 flex-row gap-3">
        {review && (
          <Pressable
            role="button"
            disabled={busy}
            onPress={() => void submit("deny")}
            className="min-h-12 flex-1 items-center justify-center rounded-xl border border-slate-300"
          >
            <Text className="font-semibold text-slate-900">
              {en.consent.deny}
            </Text>
          </Pressable>
        )}
        <Pressable
          role="button"
          disabled={busy || code.length !== 8}
          onPress={() => void submit(review ? "approve" : "review")}
          className="min-h-12 flex-1 items-center justify-center rounded-xl bg-indigo-600 disabled:opacity-50"
        >
          <Text className="font-semibold text-white">
            {busy ? en.auth.busy : review ? en.consent.allow : copy.review}
          </Text>
        </Pressable>
      </View>
    </Screen>
  );
}
