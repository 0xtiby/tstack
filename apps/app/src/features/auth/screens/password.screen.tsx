import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text } from "react-native";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/en";
import { auth } from "@/lib/auth";
import { OtpInput, Resend } from "../components/otp-input";
import { PasswordInput, passwordError } from "../components/password-input";
import { otpFeedback } from "../otp-feedback";

export function PasswordScreen({
  email,
  mode,
  onBack,
}: {
  email: string;
  mode: "reset" | "change";
  onBack: () => void;
}) {
  const client = useQueryClient();
  const [step, setStep] = useState<"reset" | "code" | "change">(mode);
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(0);
  const [currentPassword, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [changed, setChanged] = useState(false);
  const hint = {
    reset: t.auth.resetHint(email),
    code: t.auth.resetSent(email),
    change: t.auth.changePasswordHint,
  }[step];

  async function sendCode() {
    const result = await auth!.emailOtp.requestPasswordReset({ email });
    if (result.error) return setError(otpFeedback(result.error, false));
    setOtp("");
    setSent(sent + 1);
    setStep("code");
  }

  function validationError() {
    if (step === "code" && otp.length !== 6) return t.auth.invalid;
    if (step === "change" && !currentPassword) return t.auth.wrongPassword;
    return passwordError(password, confirmation);
  }

  async function save() {
    const invalid = validationError();
    if (invalid) return setError(invalid);
    if (step === "code") {
      const result = await auth!.emailOtp.resetPassword({
        email,
        otp,
        password,
      });
      if (result.error) return setError(otpFeedback(result.error, true));
      await client.cancelQueries();
      client.setQueryData(["session"], null);
      onBack();
      return;
    }
    const result = await auth!.changePassword({
      currentPassword,
      newPassword: password,
    });
    if (result.error) {
      if (result.error.status === 401)
        await client.invalidateQueries({ queryKey: ["session"] });
      if (result.error.code === "CREDENTIAL_ACCOUNT_NOT_FOUND")
        return setError(t.auth.noPassword);
      return setError(
        result.error.status === 400
          ? t.auth.wrongPassword
          : otpFeedback(result.error, false),
      );
    }
    setCurrent("");
    setPassword("");
    setConfirmation("");
    setChanged(true);
    await client.invalidateQueries({ queryKey: ["session"] });
  }

  async function submit(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch {
      setError(t.auth.failed);
    } finally {
      setBusy(false);
    }
  }

  if (changed)
    return (
      <Screen title={t.auth.changePassword}>
        <Text accessibilityLiveRegion="polite">{t.auth.passwordChanged}</Text>
        <Button label={t.sessions.back} onPress={onBack} />
      </Screen>
    );
  const request = step === "reset";
  return (
    <Screen
      title={mode === "reset" ? t.auth.resetPassword : t.auth.changePassword}
    >
      <Text className="mb-3 text-base leading-6 text-slate-600">{hint}</Text>
      {step === "code" && <OtpInput busy={busy} code={otp} setCode={setOtp} />}
      {step === "change" && (
        <PasswordInput
          label={t.auth.currentPassword}
          kind="current"
          busy={busy}
          value={currentPassword}
          onChange={setCurrent}
        />
      )}
      {!request && (
        <>
          <PasswordInput
            label={t.auth.newPassword}
            kind="new"
            busy={busy}
            value={password}
            onChange={setPassword}
          />
          <PasswordInput
            label={t.auth.confirm}
            kind="confirm"
            busy={busy}
            value={confirmation}
            onChange={setConfirmation}
            onSubmit={() => void submit(save)}
          />
        </>
      )}
      {!!error && (
        <Text role="alert" className="mt-3 text-red-800">
          {error}
        </Text>
      )}
      <Button
        label={
          busy ? t.auth.busy : request ? t.auth.sendReset : t.auth.savePassword
        }
        onPress={() => void submit(request ? sendCode : save)}
      />
      {step === "code" && (
        <Resend key={sent} busy={busy} onPress={() => void submit(sendCode)} />
      )}
      <Pressable role="button" disabled={busy} onPress={onBack}>
        <Text className="mt-3 py-2 text-center font-semibold text-indigo-700">
          {t.auth.cancel}
        </Text>
      </Pressable>
    </Screen>
  );
}
