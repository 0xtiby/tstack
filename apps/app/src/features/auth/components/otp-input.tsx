import { Platform, TextInput } from "react-native";
import { en } from "@/i18n/en";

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
