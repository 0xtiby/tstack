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

export function SignInScreen({ onSuccess }: { onSuccess: () => void }) {
  const [register, setRegister] = useState(false);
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

  async function submit(otp?: string) {
    if (busy) return;
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError(copy.invalidEmail);
      return;
    }
    setError("");
    setBusy(true);
    try {
      const result = otp
        ? await auth!.signIn.emailOtp({ email: address, otp })
        : await auth!.emailOtp.sendVerificationOtp({
            email: address,
            type: "sign-in",
          });
      if (result.error) {
        setError(feedback(result.error, !!otp));
        setCode("");
      } else if (otp) onSuccess();
      else {
        setEmail(address);
        setSent(true);
        setSeconds(30);
        setCode("");
      }
    } catch {
      setError(copy.failed);
      setCode("");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen title={sent ? copy.verify : register ? copy.register : copy.signIn}>
      {sent ? (
        <View className="gap-3">
          <Text className="text-base leading-6 text-slate-600">
            {copy.sent}{" "}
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
            onSubmitEditing={() => void submit()}
            className="rounded-xl border border-slate-300 p-3 text-base text-slate-950"
          />
          <Button
            label={busy ? copy.busy : copy.send}
            onPress={() => void submit()}
          />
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
          setError("");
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
