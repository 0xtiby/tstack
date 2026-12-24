import { Text, TextInput, View } from "react-native";
import { en } from "@/i18n/en";

const copy = en.auth;

function passwordRules(password: string) {
  return [
    [copy.length, password.length >= 8 && password.length <= 128],
    [copy.uppercase, /\p{Lu}/u.test(password)],
    [copy.digit, /\d/.test(password)],
    [copy.special, /[\p{P}\p{S}]/u.test(password)],
  ] as const;
}

export function passwordError(password: string, confirmation: string) {
  if (passwordRules(password).some(([, valid]) => !valid))
    return copy.requirements;
  if (password !== confirmation) return copy.mismatch;
}

export function PasswordInput({
  label,
  value,
  onChange,
  busy,
  kind,
  onSubmit,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  busy: boolean;
  kind: "new" | "current" | "confirm";
  onSubmit?: () => void;
}) {
  return (
    <>
      <Text className="mb-2 mt-4 font-medium text-slate-700">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoComplete={kind === "current" ? "current-password" : "new-password"}
        secureTextEntry
        editable={!busy}
        value={value}
        onChangeText={onChange}
        onSubmitEditing={onSubmit}
        className="rounded-xl border border-slate-300 p-3 text-base text-slate-950"
      />
      {kind === "new" && (
        <View className="mt-3 gap-1" accessibilityLiveRegion="polite">
          {passwordRules(value).map(([rule, valid]) => (
            <Text
              key={rule}
              className={valid ? "text-emerald-700" : "text-slate-600"}
            >
              {valid ? "✓" : "○"} {rule}
            </Text>
          ))}
        </View>
      )}
    </>
  );
}
