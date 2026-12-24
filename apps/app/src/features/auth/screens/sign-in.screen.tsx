import { useEffect, useState } from "react";
import { Platform, Pressable, Text, TextInput, View } from "react-native";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { en } from "@/i18n/en";
import { auth } from "@/lib/auth";

const copy = en.auth;

function feedback(
  { code, status }: { code?: string; status: number },
  verifying: boolean,
) {
  if (status === 429) return copy.limited;
  if (status === 401) return copy.credentials;
  if (code === "OTP_EXPIRED") return copy.expired;
  if (code === "TOO_MANY_ATTEMPTS") return copy.locked;
  if (status === 400 && verifying) return copy.invalid;
  return copy.failed;
}

function Resend({
  seconds,
  busy,
  onPress,
}: {
  seconds: number;
  busy: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable role="button" disabled={busy || seconds > 0} onPress={onPress}>
      <Text
        className={
          seconds ? "py-2 text-slate-600" : "py-2 font-semibold text-indigo-700"
        }
      >
        {busy ? copy.busy : seconds ? copy.countdown(seconds) : copy.resend}
      </Text>
    </Pressable>
  );
}

function passwordRules(password: string) {
  return [
    [copy.length, password.length >= 8 && password.length <= 128],
    [copy.uppercase, /\p{Lu}/u.test(password)],
    [copy.digit, /\d/.test(password)],
    [copy.special, /[\p{P}\p{S}]/u.test(password)],
  ] as const;
}

function PasswordInput({
  label,
  value,
  onChange,
  busy,
  register,
  onSubmit,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  busy: boolean;
  register: boolean;
  onSubmit?: () => void;
}) {
  return (
    <>
      <Text className="mb-2 mt-4 font-medium text-slate-700">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoComplete={register ? "new-password" : "current-password"}
        secureTextEntry
        editable={!busy}
        value={value}
        onChangeText={onChange}
        onSubmitEditing={onSubmit}
        className="rounded-xl border border-slate-300 p-3 text-base text-slate-950"
      />
    </>
  );
}

export function SignInScreen({ onSuccess }: { onSuccess: () => void }) {
  const [register, setRegister] = useState(false);
  const [withPassword, setWithPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  function clearPassword() {
    setPassword("");
    setConfirmation("");
    setError("");
  }

  function validationError(address: string) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return copy.invalidEmail;
    if (!withPassword) return;
    if (!register) return password ? undefined : copy.credentials;
    if (passwordRules(password).some(([, valid]) => !valid))
      return copy.requirements;
    if (password !== confirmation) return copy.mismatch;
  }

  async function authenticate(email: string, otp?: string) {
    const client = auth!;
    if (otp) {
      const result = withPassword
        ? await client.emailOtp.verifyEmail({ email, otp })
        : await client.signIn.emailOtp({ email, otp });
      return result.error ? feedback(result.error, true) : "signed-in";
    }
    if (withPassword && (!register || sent)) {
      const { error } = await client.signIn.email({ email, password });
      if (!error) return "signed-in";
      return error.code === "EMAIL_NOT_VERIFIED"
        ? "sent"
        : feedback(error, false);
    }
    const result = withPassword
      ? await client.signUp.email({ email, password, name: "" })
      : await client.emailOtp.sendVerificationOtp({ email, type: "sign-in" });
    return result.error ? feedback(result.error, false) : "sent";
  }

  async function submit(otp?: string) {
    if (busy) return;
    const address = email.trim();
    const invalid = !sent && validationError(address);
    if (invalid) return setError(invalid);
    setError("");
    setBusy(true);
    try {
      const result = await authenticate(address, otp);
      if (result === "signed-in") onSuccess();
      else if (result === "sent") {
        setEmail(address);
        setConfirmation("");
        setSent(true);
        setSeconds(30);
      } else setError(result);
    } catch {
      setError(copy.failed);
    } finally {
      setCode("");
      setBusy(false);
    }
  }
  return (
    <Screen title={sent ? copy.verify : register ? copy.register : copy.signIn}>
      {sent ? (
        <View className="gap-3">
          <Text className="text-base leading-6 text-slate-600">
            {withPassword && register ? copy.verificationSent : copy.sent}{" "}
            <Text className="font-semibold text-slate-950">{email}</Text>
          </Text>
          <TextInput
            key="otp"
            autoFocus
            accessibilityLabel={copy.code}
            autoComplete={
              Platform.OS === "android" ? "sms-otp" : "one-time-code"
            }
            textContentType="oneTimeCode"
            inputMode="numeric"
            editable={!busy}
            value={code}
            onChangeText={(value) => {
              const digits = value.replace(/\D/g, "").slice(0, 6);
              setCode(digits);
              if (digits.length === 6) void submit(digits);
            }}
            className="rounded-xl border border-slate-300 p-4 text-center text-2xl font-semibold tracking-[8px] text-slate-950"
          />
          <Resend seconds={seconds} busy={busy} onPress={() => void submit()} />
        </View>
      ) : (
        <View>
          <Text className="mb-2 mt-2 font-medium text-slate-700">
            {copy.email}
          </Text>
          <TextInput
            key="email"
            accessibilityLabel={copy.email}
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!busy}
            value={email}
            onChangeText={setEmail}
            onSubmitEditing={withPassword ? undefined : () => void submit()}
            className="rounded-xl border border-slate-300 p-3 text-base text-slate-950"
          />
          {withPassword && (
            <>
              <PasswordInput
                label={copy.password}
                register={register}
                busy={busy}
                value={password}
                onChange={(value) => {
                  setPassword(value);
                  setError("");
                }}
                onSubmit={register ? undefined : () => void submit()}
              />
              {register && (
                <>
                  <View className="mt-3 gap-1" accessibilityLiveRegion="polite">
                    {passwordRules(password).map(([label, valid]) => (
                      <Text
                        key={label}
                        className={
                          valid ? "text-emerald-700" : "text-slate-600"
                        }
                      >
                        {valid ? "✓" : "○"} {label}
                      </Text>
                    ))}
                  </View>
                  <PasswordInput
                    label={copy.confirm}
                    register
                    busy={busy}
                    value={confirmation}
                    onChange={(value) => {
                      setConfirmation(value);
                      setError("");
                    }}
                    onSubmit={() => void submit()}
                  />
                </>
              )}
            </>
          )}
          <Button
            label={
              busy
                ? copy.busy
                : !withPassword
                  ? copy.send
                  : register
                    ? copy.sendVerification
                    : copy.passwordSignIn
            }
            onPress={() => void submit()}
          />
          <Pressable
            role="button"
            disabled={busy}
            onPress={() => {
              clearPassword();
              setWithPassword(!withPassword);
            }}
          >
            <Text className="mt-3 py-2 text-center font-semibold text-indigo-700">
              {withPassword ? copy.useCode : copy.usePassword}
            </Text>
          </Pressable>
        </View>
      )}
      {!!error && (
        <Text role="alert" className="mt-3 text-red-800">
          {error}
        </Text>
      )}
      <Pressable
        role="button"
        disabled={busy}
        onPress={() => {
          clearPassword();
          if (sent) setSent(false);
          else setRegister(!register);
        }}
      >
        <Text className="mt-4 py-2 text-center font-semibold text-indigo-700">
          {sent ? copy.correct : register ? copy.existing : copy.newAccount}
        </Text>
      </Pressable>
    </Screen>
  );
}
