import { use, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Screen } from "@/components/screen";
import { t } from "@/i18n/en";
import { auth } from "@/lib/auth";
import { CurrentAccount } from "../session-gate";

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
          data?.client_id !== "cli" ||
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
      <Screen title={t.device[step]}>
        <Text className="text-base text-slate-700">{t.device.finish}</Text>
      </Screen>
    );
  const review = step === "review";
  return (
    <Screen title={review ? t.consent.title : t.device.title}>
      <Text className="text-base text-slate-700">
        {review ? t.device.request(email) : t.device.hint}
      </Text>
      {review ? (
        <Text className="mt-5 text-center text-2xl font-semibold tracking-widest text-slate-950">
          {code}
        </Text>
      ) : (
        <>
          <Text className="mt-5 mb-2 font-semibold text-slate-900">
            {t.device.label}
          </Text>
          <TextInput
            accessibilityLabel={t.device.label}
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
              {t.device.invalid}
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
              {t.consent.deny}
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
            {busy ? t.auth.busy : review ? t.consent.allow : t.device.review}
          </Text>
        </Pressable>
      </View>
    </Screen>
  );
}
