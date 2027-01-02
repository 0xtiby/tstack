import * as Apple from "expo-apple-authentication";
import { usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, Pressable, Text, TextInput, View } from "react-native";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/en";
import { auth } from "@/lib/auth";
import { OtpInput, Resend } from "../components/otp-input";
import { passwordError, PasswordInput } from "../components/password-input";
import { otpFeedback } from "../otp-feedback";
import { authenticateSocial, useSocialProviders } from "../social";
import { PasswordScreen } from "./password.screen";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
declare const location: {
  href: string;
  search: string;
};
declare const history: {
  state: unknown;
  replaceState(state: unknown, title: string, url: string): void;
};

export function SignInScreen({
  refreshSession,
}: {
  refreshSession: () => Promise<boolean>;
}) {
  const pathname = usePathname();
  const [recover, setRecover] = useState(false);
  const [register, setRegister] = useState(false);
  const [withPassword, setWithPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(0);
  const [code, setCode] = useState("");
  const { apple: appleAvailable, google } = useSocialProviders();
  const [pending, setPending] = useState<"email" | "google" | "apple" | null>(
    null,
  );
  const busy = pending !== null;
  const socialWeb = (google || appleAvailable) && Platform.OS === "web";
  const [error, setError] = useState(() =>
    socialWeb && new URLSearchParams(location.search).has("error")
      ? t.auth.socialFailed
      : "",
  );

  async function signInWith(provider: "apple" | "google") {
    if (busy) return;
    setPending(provider);
    setError("");
    try {
      if (!(await authenticateSocial(provider, "sign-in", pathname))) return;
      if (!(await refreshSession())) throw new Error();
    } catch {
      setError(provider === "apple" ? t.auth.appleFailed : t.auth.googleFailed);
    } finally {
      setPending(null);
    }
  }

  useEffect(() => {
    if (!socialWeb) return;
    // Remove provider errors without re-encoding the signed consent query.
    const original = location.href.replace(/[?&]error=[^#]*$/, "");
    if (original !== location.href)
      history.replaceState(history.state, "", original);
  }, [socialWeb]);

  function clearPassword() {
    setPassword("");
    setConfirmation("");
    setError("");
  }

  function validationError(address: string) {
    if (!emailPattern.test(address)) return t.auth.invalidEmail;
    if (!withPassword) return;
    if (!register) return password ? undefined : t.auth.credentials;
    return passwordError(password, confirmation);
  }

  async function authenticate(email: string, otp?: string) {
    const client = auth!;
    if (otp) {
      const result = withPassword
        ? await client.emailOtp.verifyEmail({ email, otp })
        : await client.signIn.emailOtp({ email, otp });
      return result.error ? otpFeedback(result.error, true) : "signed-in";
    }
    if (withPassword && (!register || sent)) {
      const { error } = await client.signIn.email({ email, password });
      if (!error) return "signed-in";
      return error.code === "EMAIL_NOT_VERIFIED"
        ? "sent"
        : error.status === 401
          ? t.auth.credentials
          : otpFeedback(error, false);
    }
    const result = withPassword
      ? await client.signUp.email({ email, password, name: "" })
      : await client.emailOtp.sendVerificationOtp({ email, type: "sign-in" });
    return result.error ? otpFeedback(result.error, false) : "sent";
  }

  async function submit(otp?: string) {
    if (busy) return;
    const address = email.trim();
    const invalid = !sent && validationError(address);
    if (invalid) return setError(invalid);
    setError("");
    setPending("email");
    try {
      const result = await authenticate(address, otp);
      if (result === "signed-in") await refreshSession();
      else if (result === "sent") {
        setEmail(address);
        setConfirmation("");
        setSent(sent + 1);
      } else setError(result);
    } catch {
      setError(t.auth.failed);
    } finally {
      setCode("");
      setPending(null);
    }
  }
  if (recover)
    return (
      <PasswordScreen
        email={email.trim()}
        mode="reset"
        onBack={() => setRecover(false)}
      />
    );
  const browserApple = appleAvailable && (
    <Pressable
      role="button"
      disabled={busy}
      onPress={() => void signInWith("apple")}
      className="mb-3 min-h-12 items-center justify-center rounded-xl bg-black px-5 py-3 hover:bg-slate-800 active:bg-slate-900 focus-visible:ring-2 focus-visible:ring-indigo-400"
    >
      <Text className="text-base font-semibold text-white">
        {pending === "apple" ? t.auth.busy : t.auth.apple}
      </Text>
    </Pressable>
  );
  return (
    <Screen
      title={sent ? t.auth.verify : register ? t.auth.register : t.auth.signIn}
    >
      {sent ? (
        <View className="gap-3">
          <Text className="text-base leading-6 text-slate-600">
            {withPassword && register ? t.auth.verificationSent : t.auth.sent}{" "}
            <Text className="font-semibold text-slate-950">{email}</Text>
          </Text>
          <OtpInput busy={busy} code={code} setCode={setCode} submit={submit} />
          <Resend key={sent} busy={busy} onPress={() => void submit()} />
        </View>
      ) : (
        <View>
          {Platform.OS === "ios" && appleAvailable && (
            <Apple.AppleAuthenticationButton
              testID="apple-sign-in"
              buttonType={Apple.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={Apple.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={12}
              style={{ width: "100%", height: 48, marginBottom: 12 }}
              accessibilityState={{ disabled: busy }}
              onPress={() => void signInWith("apple")}
            />
          )}
          {google && (
            <Pressable
              role="button"
              disabled={busy}
              onPress={() => void signInWith("google")}
              className="mb-3 mt-2 min-h-12 items-center justify-center rounded-xl border border-slate-400 bg-white px-5 py-3 hover:bg-slate-50 active:bg-slate-100 focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <Text className="text-base font-semibold text-slate-900">
                {pending === "google" ? t.auth.busy : t.auth.google}
              </Text>
            </Pressable>
          )}
          {Platform.OS === "web" && browserApple}
          <Text className="mb-2 mt-2 font-medium text-slate-700">
            {t.auth.email}
          </Text>
          <TextInput
            key="email"
            accessibilityLabel={t.auth.email}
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
                label={t.auth.password}
                kind={register ? "new" : "current"}
                busy={busy}
                value={password}
                onChange={(value) => {
                  setPassword(value);
                  setError("");
                }}
                onSubmit={register ? undefined : () => void submit()}
              />
              {register ? (
                <PasswordInput
                  label={t.auth.confirm}
                  kind="confirm"
                  busy={busy}
                  value={confirmation}
                  onChange={(value) => {
                    setConfirmation(value);
                    setError("");
                  }}
                  onSubmit={() => void submit()}
                />
              ) : (
                <Pressable
                  role="button"
                  disabled={busy}
                  onPress={() => {
                    clearPassword();
                    if (!emailPattern.test(email.trim()))
                      return setError(t.auth.invalidEmail);
                    setRecover(true);
                  }}
                >
                  <Text className="pt-3 font-semibold text-indigo-700">
                    {t.auth.forgot}
                  </Text>
                </Pressable>
              )}
            </>
          )}
          <Button
            label={
              pending === "email"
                ? t.auth.busy
                : !withPassword
                  ? t.auth.send
                  : register
                    ? t.auth.sendVerification
                    : t.auth.passwordSignIn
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
              {withPassword ? t.auth.useCode : t.auth.usePassword}
            </Text>
          </Pressable>
          {Platform.OS === "android" && browserApple}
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
          if (sent) setSent(0);
          else setRegister(!register);
        }}
      >
        <Text className="mt-4 py-2 text-center font-semibold text-indigo-700">
          {sent
            ? t.auth.correct
            : register
              ? t.auth.existing
              : t.auth.newAccount}
        </Text>
      </Pressable>
    </Screen>
  );
}
