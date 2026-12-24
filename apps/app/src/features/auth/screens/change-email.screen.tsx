import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { use, useState } from "react";
import { Pressable, Text, TextInput } from "react-native";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { en } from "@/i18n/en";
import { auth } from "@/lib/auth";
import { OtpInput } from "../components/otp-input";
import { otpFeedback } from "../otp-feedback";
import { CurrentAccount } from "../session-gate";

const copy = en.auth;
const titles = {
  address: copy.correct,
  current: copy.currentProof,
  new: copy.newProof,
};

export function ChangeEmailScreen() {
  const { email } = use(CurrentAccount)!;
  const client = useQueryClient();
  const [step, setStep] = useState<"address" | "current" | "new">("address");
  const [address, setAddress] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const newEmail = address.trim().toLowerCase();

  async function handleError(
    error: { status: number; code?: string },
    verifying: boolean,
  ) {
    if (error.status === 401)
      await client.invalidateQueries({ queryKey: ["session"] });
    else if (error.code === "INVALID_EMAIL") {
      setStep("address");
      setError(copy.invalidEmail);
    } else setError(otpFeedback(error, verifying));
  }

  async function submit(otp?: string) {
    if (busy) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      setError(copy.invalidEmail);
      return;
    }
    if (newEmail === email.toLowerCase()) {
      setError(copy.differentEmail);
      return;
    }
    setBusy(true);
    setError("");
    setCode("");
    try {
      const api = auth!.emailOtp;
      const result = !otp
        ? await api.sendVerificationOtp({ email, type: "email-verification" })
        : step === "current"
          ? await api.requestEmailChange({ newEmail, otp })
          : await api.changeEmail({ newEmail, otp });
      if (result.error) await handleError(result.error, !!otp);
      else if (!otp) setStep("current");
      else if (step === "current") setStep("new");
      else {
        router.dismissTo("/account");
        await client.invalidateQueries({ queryKey: ["session"] });
      }
    } catch {
      setError(copy.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title={titles[step]}>
      <Text className="mb-4 text-base leading-6 text-slate-600">
        {step === "address"
          ? copy.changeHint(email)
          : step === "current"
            ? `${copy.sent} ${email}`
            : copy.newHint(newEmail)}
      </Text>
      {step === "address" ? (
        <>
          <Text className="mb-2 font-medium text-slate-700">
            {copy.newEmail}
          </Text>
          <TextInput
            accessibilityLabel={copy.newEmail}
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect={false}
            inputMode="email"
            editable={!busy}
            value={address}
            onChangeText={setAddress}
            onSubmitEditing={() => void submit()}
            className="rounded-xl border border-slate-300 p-3 text-base text-slate-950"
          />
          <Button
            label={busy ? copy.busy : copy.startChange}
            onPress={() => void submit()}
          />
        </>
      ) : (
        <>
          <OtpInput
            key={step}
            busy={busy}
            code={code}
            setCode={setCode}
            submit={submit}
          />
          <Pressable
            role="button"
            disabled={busy}
            onPress={() => void submit()}
          >
            <Text className="mt-3 py-2 font-semibold text-indigo-700">
              {busy
                ? copy.busy
                : step === "current"
                  ? copy.resend
                  : copy.restart}
            </Text>
          </Pressable>
        </>
      )}
      {!!error && (
        <Text role="alert" className="mt-3 text-red-800">
          {error}
        </Text>
      )}
      <Pressable
        role="button"
        disabled={busy}
        onPress={() => router.dismissTo("/account")}
      >
        <Text className="mt-4 py-2 text-center font-semibold text-indigo-700">
          {copy.cancel}
        </Text>
      </Pressable>
    </Screen>
  );
}
