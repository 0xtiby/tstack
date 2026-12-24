import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text } from "react-native";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { en } from "@/i18n/en";
import { auth } from "@/lib/auth";
import { OtpInput } from "../components/otp-input";
import { PasswordInput, passwordError } from "../components/password-input";
import { otpFeedback } from "../otp-feedback";

const copy = en.auth;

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
  const [currentPassword, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [changed, setChanged] = useState(false);
  const hint = {
    reset: copy.resetHint(email),
    code: copy.resetSent(email),
    change: copy.changePasswordHint,
  }[step];

  async function sendCode() {
    const result = await auth!.emailOtp.requestPasswordReset({ email });
    if (result.error) return setError(otpFeedback(result.error, false));
    setOtp("");
    setStep("code");
  }

  function validationError() {
    if (step === "code" && otp.length !== 6) return copy.invalid;
    if (step === "change" && !currentPassword) return copy.wrongPassword;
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
        return setError(copy.noPassword);
      return setError(
        result.error.status === 400
          ? copy.wrongPassword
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
      setError(copy.failed);
    } finally {
      setBusy(false);
    }
  }

  if (changed)
    return (
      <Screen title={copy.changePassword}>
        <Text accessibilityLiveRegion="polite">{copy.passwordChanged}</Text>
        <Button label={en.sessions.back} onPress={onBack} />
      </Screen>
    );
  const request = step === "reset";
  return (
    <Screen title={mode === "reset" ? copy.resetPassword : copy.changePassword}>
      <Text className="mb-3 text-base leading-6 text-slate-600">{hint}</Text>
      {step === "code" && <OtpInput busy={busy} code={otp} setCode={setOtp} />}
      {step === "change" && (
        <PasswordInput
          label={copy.currentPassword}
          kind="current"
          busy={busy}
          value={currentPassword}
          onChange={setCurrent}
        />
      )}
      {!request && (
        <>
          <PasswordInput
            label={copy.newPassword}
            kind="new"
            busy={busy}
            value={password}
            onChange={setPassword}
          />
          <PasswordInput
            label={copy.confirm}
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
        label={busy ? copy.busy : request ? copy.sendReset : copy.savePassword}
        onPress={() => void submit(request ? sendCode : save)}
      />
      {step === "code" && (
        <Pressable
          role="button"
          disabled={busy}
          onPress={() => void submit(sendCode)}
        >
          <Text className="mt-3 py-2 text-center font-semibold text-indigo-700">
            {copy.resend}
          </Text>
        </Pressable>
      )}
      <Pressable role="button" disabled={busy} onPress={onBack}>
        <Text className="mt-3 py-2 text-center font-semibold text-indigo-700">
          {copy.cancel}
        </Text>
      </Pressable>
    </Screen>
  );
}
