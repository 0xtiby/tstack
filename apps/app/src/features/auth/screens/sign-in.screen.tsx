import { uuid } from "expo";
import * as Apple from "expo-apple-authentication";
import { useEffect, useState } from "react";
import { Platform, Pressable, Text, TextInput, View } from "react-native";
import { Screen } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/en";
import { auth } from "@/lib/auth";
import { OtpInput, Resend } from "../components/otp-input";
import { passwordError, PasswordInput } from "../components/password-input";
import { otpFeedback } from "../otp-feedback";
import { PasswordScreen } from "./password.screen";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function SignInScreen({ onSuccess }: { onSuccess: () => void }) {
  const [recover, setRecover] = useState(false);
  const [register, setRegister] = useState(false);
  const [withPassword, setWithPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(0);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [appleAvailable, setAppleAvailable] = useState(false);

  useEffect(() => {
    if (
      Platform.OS === "ios" &&
      process.env.EXPO_PUBLIC_APPLE_SIGN_IN_ENABLED === "true"
    )
      void Apple.isAvailableAsync().then(setAppleAvailable, () =>
        setAppleAvailable(false),
      );
  }, []);

  async function signInWithApple() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const nonce = uuid.v4();
      const { identityToken, fullName } = await Apple.signInAsync({
        nonce,
        requestedScopes: [
          Apple.AppleAuthenticationScope.FULL_NAME,
          Apple.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!identityToken) return setError(t.auth.appleFailed);
      const result = await auth!.signIn.social({
        provider: "apple",
        idToken: {
          token: identityToken,
          nonce,
          user: fullName
            ? {
                name: {
                  firstName: fullName.givenName ?? "",
                  lastName: fullName.familyName ?? "",
                },
              }
            : undefined,
        },
      });
      if (result.data?.redirect !== false) setError(t.auth.appleFailed);
      else onSuccess();
    } catch (error) {
      if ((error as { code?: string } | null)?.code !== "ERR_REQUEST_CANCELED")
        setError(t.auth.appleFailed);
    } finally {
      setBusy(false);
    }
  }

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
    setBusy(true);
    try {
      const result = await authenticate(address, otp);
      if (result === "signed-in") onSuccess();
      else if (result === "sent") {
        setEmail(address);
        setConfirmation("");
        setSent(sent + 1);
      } else setError(result);
    } catch {
      setError(t.auth.failed);
    } finally {
      setCode("");
      setBusy(false);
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
          {appleAvailable && (
            <Apple.AppleAuthenticationButton
              testID="apple-sign-in"
              buttonType={Apple.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={Apple.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={12}
              style={{ width: "100%", height: 48, marginBottom: 12 }}
              accessibilityState={{ disabled: busy }}
              onPress={() => void signInWithApple()}
            />
          )}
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
              busy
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
