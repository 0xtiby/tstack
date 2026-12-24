import { useEffect, useState } from "react";
import { Platform, Pressable, Text, TextInput } from "react-native";
import { en } from "@/i18n/en";

export function Resend({
  busy,
  onPress,
}: {
  busy: boolean;
  onPress: () => void;
}) {
  const [seconds, setSeconds] = useState(30);
  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
  return (
    <Pressable role="button" disabled={busy || seconds > 0} onPress={onPress}>
      <Text
        className={
          seconds ? "py-2 text-slate-600" : "py-2 font-semibold text-indigo-700"
        }
      >
        {busy
          ? en.auth.busy
          : seconds
            ? en.auth.countdown(seconds)
            : en.auth.resend}
      </Text>
    </Pressable>
  );
}

export function OtpInput({
  busy,
  code,
  setCode,
  submit,
}: {
  busy: boolean;
  code: string;
  setCode: (value: string) => void;
  submit?: (otp: string) => void;
}) {
  return (
    <TextInput
      autoFocus
      accessibilityLabel={en.auth.code}
      autoComplete={Platform.OS === "android" ? "sms-otp" : "one-time-code"}
      textContentType="oneTimeCode"
      inputMode="numeric"
      editable={!busy}
      value={code}
      onChangeText={(value) => {
        const digits = value.replace(/\D/g, "").slice(0, 6);
        setCode(digits);
        if (digits.length === 6) submit?.(digits);
      }}
      className="rounded-xl border border-slate-300 p-4 text-center text-2xl font-semibold tracking-[8px] text-slate-950"
    />
  );
}
