import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { ApiError, me } from '@tstack/sdk';

import { getAuthClient } from '../../../lib/auth-client';
import { getApiUrl } from '../../../lib/api-config';
import { AlternativeSignIn } from '../components/alternative-sign-in';
import { AccountSettings } from '../../account';
import { BillingSummary } from '../../billing';
import { Button, Text, TextInput } from '../../../components/themed-controls';
import { useTheme } from '../../../lib/theme';
import { messages } from '../../../i18n';

type Profile = Awaited<ReturnType<typeof me>>;

export function AuthScreen() {
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const auth = getAuthClient();
  const {
    data: session,
    isPending,
    error: sessionError,
    refetch,
  } = auth.useSession();
  const [mode, setMode] = useState<'signin' | 'signup' | 'otp'>('signin');
  const [purpose, setPurpose] = useState<
    'sign-in' | 'email-verification' | 'reset'
  >('sign-in');
  const [notice, setNotice] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [rejectedSession, setRejectedSession] = useState<string | null>(null);
  const logoutCookie = useRef<string | null>(null);
  const [logoutRequired, setLogoutRequired] = useState(false);
  const [checkedAt, setCheckedAt] = useState(Date.now);
  const sessionId = session?.session.id;
  const expiresAt = session?.session.expiresAt.getTime();
  const expired = expiresAt !== undefined && expiresAt <= checkedAt;
  const signedIn = Boolean(
    sessionId && sessionId !== rejectedSession && !sessionError && !expired,
  );

  useEffect(() => {
    if (expiresAt === undefined) return;
    const timer = setTimeout(
      () => {
        setCheckedAt(Date.now());
        void refetch().catch(() => undefined);
      },
      Math.max(0, expiresAt - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [expiresAt, refetch]);

  useEffect(() => {
    let active = true;
    setProfile(null);
    setProfileError(null);
    if (!signedIn || !sessionId) return;

    async function loadProfile() {
      try {
        const cookie = await auth.getCookie();
        const result = await me({
          baseUrl: getApiUrl(),
          headers: { Cookie: cookie },
          credentials: 'omit',
        });
        if (active) setProfile(result);
      } catch (cause) {
        if (!active) return;
        if (cause instanceof ApiError && cause.status === 401) {
          setRejectedSession(sessionId ?? null);
          setError(messages.auth.expired);
          // Never retain protected content while the server rejects this session.
          void refetch().catch(() => undefined);
        } else {
          setProfileError(messages.auth.profileFailed);
        }
      }
    }
    void loadProfile();
    return () => {
      active = false;
    };
  }, [auth, refetch, retry, sessionId, signedIn]);

  async function requestCode() {
    if (pending) return;
    setError(null);
    if (!email.trim()) {
      setError(messages.auth.enterEmail);
      return;
    }
    setPending(true);
    setSendingCode(true);
    try {
      const result =
        purpose === 'reset'
          ? await auth.emailOtp.requestPasswordReset({ email: email.trim() })
          : await auth.emailOtp.sendVerificationOtp({
              email: email.trim(),
              type: purpose,
            });
      if (result.error) {
        setError(result.error.message || messages.auth.sendFailed);
      } else {
        setEmail(email.trim());
        setOtp('');
        setCodeSent(true);
      }
    } catch {
      setError(messages.auth.networkFailed);
    } finally {
      setPending(false);
      setSendingCode(false);
    }
  }

  async function submit() {
    if (pending) return;
    setError(null);
    if (mode === 'otp' && !/^\d{6}$/.test(otp)) {
      setError(messages.auth.enterCode);
      return;
    }
    if (
      !email.trim() ||
      (mode !== 'otp' && !password) ||
      (mode === 'signup' && !name.trim())
    ) {
      setError(messages.auth.complete);
      return;
    }
    if (
      (mode === 'signup' || (mode === 'otp' && purpose === 'reset')) &&
      password.length < 12
    ) {
      setError(messages.auth.passwordHint);
      return;
    }
    setPending(true);
    try {
      const result =
        mode === 'otp'
          ? purpose === 'reset'
            ? await auth.emailOtp.resetPassword({
                email: email.trim(),
                otp,
                password,
              })
            : purpose === 'email-verification'
              ? await auth.emailOtp.verifyEmail({ email: email.trim(), otp })
              : await auth.signIn.emailOtp({ email: email.trim(), otp })
          : mode === 'signup'
            ? await auth.signUp.email({
                name: name.trim(),
                email: email.trim(),
                password,
              })
            : await auth.signIn.email({ email: email.trim(), password });
      if (result.error) {
        if (result.error.code === 'EMAIL_NOT_VERIFIED') {
          setPurpose('email-verification');
          setMode('otp');
          setCodeSent(true);
          setPassword('');
          setOtp('');
          return;
        }
        setError(result.error.message || messages.auth.failed);
      } else {
        setPassword('');
        setOtp('');
        if (mode === 'signup') {
          setPurpose('email-verification');
          setMode('otp');
          setCodeSent(true);
          return;
        }
        setCodeSent(false);
        if (mode === 'otp') setMode('signin');
        if (mode === 'otp' && purpose !== 'sign-in')
          setNotice(
            purpose === 'reset'
              ? messages.auth.passwordReset
              : messages.auth.emailVerified,
          );
        else await refetch();
      }
    } catch {
      setError(messages.auth.networkFailed);
    } finally {
      setPending(false);
    }
  }

  async function signOut() {
    if (pending) return;
    setPending(true);
    setError(null);
    // Hide protected content immediately, even if logout cannot reach the server.
    setRejectedSession(sessionId ?? null);
    setProfile(null);
    setLogoutRequired(true);
    try {
      // The Expo plugin clears its cookie before sending the request. Keep a
      // memory-only credential so an interrupted request can actually be retried.
      logoutCookie.current ||= await auth.getCookie();
      const result = await auth.signOut({
        fetchOptions: {
          headers: { cookie: logoutCookie.current },
        },
      });
      if (result.error) {
        setError(messages.auth.signOutFailed);
        return;
      }
      logoutCookie.current = null;
      setLogoutRequired(false);
    } catch {
      setError(messages.auth.signOutNetwork);
    } finally {
      setPending(false);
      setPassword('');
    }
  }

  if (isPending) {
    return (
      <View style={styles.container}>
        <ActivityIndicator accessibilityLabel={messages.auth.restoring} />
        <Text>{messages.auth.restoringNotice}</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.eyebrow}>{messages.welcome.eyebrow}</Text>
        <Text accessibilityRole="header" style={styles.title}>
          {signedIn
            ? messages.auth.account
            : mode === 'signup'
              ? messages.auth.create
              : mode === 'otp' && purpose === 'reset'
                ? messages.auth.reset
                : mode === 'otp' && purpose === 'email-verification'
                  ? messages.auth.verifyEmail
                  : messages.auth.signIn}
        </Text>
        {!!notice && <Text accessibilityRole="alert">{notice}</Text>}
        {error && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}
        {sessionError && (
          <View style={styles.group}>
            <Text accessibilityRole="alert" style={styles.error}>
              {messages.auth.sessionFailed}
            </Text>
            <Button
              title={messages.auth.retrySession}
              disabled={pending}
              onPress={() => {
                void refetch().catch(() =>
                  setError(messages.auth.verifySessionFailed),
                );
              }}
            />
          </View>
        )}
        {signedIn ? (
          <View style={styles.group}>
            {profile && profile.id === session?.user.id ? (
              <>
                <Text style={styles.name}>
                  {profile.name || messages.auth.welcome}
                </Text>
                <Text selectable>{profile.email || messages.auth.noEmail}</Text>
                <Text>
                  {profile.emailVerified
                    ? messages.auth.verified
                    : messages.auth.unverified}
                </Text>
                <BillingSummary key={`billing-${profile.id}`} />
                <AccountSettings
                  key={profile.id}
                  user={profile}
                  onChanged={async () => {
                    const cookie = await auth.getCookie();
                    setProfile(
                      await me({
                        baseUrl: getApiUrl(),
                        headers: { Cookie: cookie },
                        credentials: 'omit',
                      }),
                    );
                    await refetch();
                  }}
                  onDeleted={async () => {
                    setProfile(null);
                    setRejectedSession(sessionId ?? null);
                    await refetch();
                  }}
                />
              </>
            ) : profileError ? (
              <>
                <Text accessibilityRole="alert" style={styles.error}>
                  {profileError}
                </Text>
                <Button
                  title={messages.auth.retryProfile}
                  onPress={() => setRetry((value) => value + 1)}
                />
              </>
            ) : (
              <ActivityIndicator
                accessibilityLabel={messages.auth.loadingProfile}
              />
            )}
            <Button
              title={pending ? messages.auth.signingOut : messages.auth.signOut}
              disabled={pending}
              onPress={() => {
                void signOut();
              }}
            />
          </View>
        ) : logoutRequired ? (
          <View style={styles.group}>
            <Text>{messages.auth.completeSignOut}</Text>
            <Button
              title={
                pending ? messages.auth.signingOut : messages.auth.retrySignOut
              }
              disabled={pending}
              onPress={() => {
                void signOut();
              }}
            />
          </View>
        ) : (
          <View style={styles.group}>
            {mode === 'otp' ? (
              <>
                {codeSent ? (
                  <>
                    <Text>{messages.auth.codeSent(email)}</Text>
                    <Text style={styles.label}>{messages.auth.code}</Text>
                    <TextInput
                      accessibilityLabel={messages.auth.code}
                      autoComplete="one-time-code"
                      textContentType="oneTimeCode"
                      keyboardType="number-pad"
                      maxLength={6}
                      value={otp}
                      onChangeText={setOtp}
                      editable={!pending}
                      style={styles.input}
                      onSubmitEditing={() => {
                        void submit();
                      }}
                    />
                    {purpose === 'reset' && (
                      <>
                        <Text style={styles.label}>
                          {messages.auth.newPassword}
                        </Text>
                        <TextInput
                          accessibilityLabel={messages.auth.newPassword}
                          autoComplete="new-password"
                          secureTextEntry={!showPassword}
                          value={password}
                          onChangeText={setPassword}
                          editable={!pending}
                          style={styles.input}
                        />
                        <Button
                          title={
                            showPassword
                              ? messages.auth.hidePassword
                              : messages.auth.showPassword
                          }
                          disabled={pending}
                          onPress={() => setShowPassword(!showPassword)}
                        />
                        <Text>{messages.auth.shortPasswordHint}</Text>
                      </>
                    )}
                    <Button
                      title={
                        pending && !sendingCode
                          ? messages.auth.verifying
                          : purpose === 'reset'
                            ? messages.auth.reset
                            : purpose === 'email-verification'
                              ? messages.auth.verifyEmail
                              : messages.auth.verifySignIn
                      }
                      disabled={pending}
                      onPress={() => {
                        void submit();
                      }}
                    />
                    <Button
                      title={
                        sendingCode
                          ? messages.auth.sending
                          : messages.auth.resend
                      }
                      disabled={pending}
                      onPress={() => {
                        void requestCode();
                      }}
                    />
                    <Button
                      title={messages.auth.changeEmail}
                      disabled={pending}
                      onPress={() => {
                        setCodeSent(false);
                        setOtp('');
                        setError(null);
                      }}
                    />
                  </>
                ) : (
                  <>
                    <Text>
                      {purpose === 'reset'
                        ? messages.auth.resetIntro
                        : purpose === 'email-verification'
                          ? messages.auth.verifyIntro
                          : messages.auth.codeIntro}
                    </Text>
                    <Text style={styles.label}>{messages.auth.email}</Text>
                    <TextInput
                      accessibilityLabel={messages.auth.email}
                      autoComplete="email"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      value={email}
                      onChangeText={setEmail}
                      editable={!pending}
                      style={styles.input}
                      onSubmitEditing={() => {
                        void requestCode();
                      }}
                    />
                    <Button
                      title={
                        pending ? messages.auth.sending : messages.auth.send
                      }
                      disabled={pending}
                      onPress={() => {
                        void requestCode();
                      }}
                    />
                  </>
                )}
                <Button
                  title={messages.auth.back}
                  disabled={pending}
                  onPress={() => {
                    setMode('signin');
                    setCodeSent(false);
                    setOtp('');
                    setPassword('');
                    setNotice('');
                    setError(null);
                  }}
                />
              </>
            ) : (
              <>
                {mode === 'signup' && (
                  <>
                    <Text style={styles.label}>{messages.auth.name}</Text>
                    <TextInput
                      accessibilityLabel={messages.auth.name}
                      autoComplete="name"
                      value={name}
                      onChangeText={setName}
                      editable={!pending}
                      style={styles.input}
                    />
                  </>
                )}
                <Text style={styles.label}>{messages.auth.email}</Text>
                <TextInput
                  accessibilityLabel={messages.auth.email}
                  autoComplete="email"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={email}
                  onChangeText={setEmail}
                  editable={!pending}
                  style={styles.input}
                />
                <Text style={styles.label}>{messages.auth.password}</Text>
                <TextInput
                  accessibilityLabel={messages.auth.password}
                  autoComplete={
                    mode === 'signup' ? 'new-password' : 'current-password'
                  }
                  secureTextEntry={!showPassword}
                  value={password}
                  onChangeText={setPassword}
                  editable={!pending}
                  style={styles.input}
                  onSubmitEditing={() => {
                    void submit();
                  }}
                />
                <Button
                  title={
                    showPassword
                      ? messages.auth.hidePassword
                      : messages.auth.showPassword
                  }
                  disabled={pending}
                  onPress={() => setShowPassword(!showPassword)}
                />
                {mode === 'signup' && <Text>{messages.auth.passwordHint}</Text>}
                <Button
                  title={
                    pending
                      ? messages.auth.wait
                      : mode === 'signup'
                        ? messages.auth.create
                        : messages.auth.signIn
                  }
                  disabled={pending}
                  onPress={() => {
                    void submit();
                  }}
                />
                <Button
                  title={
                    mode === 'signup'
                      ? messages.auth.existing
                      : messages.auth.newAccount
                  }
                  disabled={pending}
                  onPress={() => {
                    setMode(mode === 'signup' ? 'signin' : 'signup');
                    setError(null);
                    setPassword('');
                  }}
                />
                <Button
                  title={messages.auth.continueCode}
                  disabled={pending}
                  onPress={() => {
                    setMode('otp');
                    setPurpose('sign-in');
                    setError(null);
                    setNotice('');
                    setPassword('');
                  }}
                />
                <Button
                  title={messages.auth.forgot}
                  disabled={pending}
                  onPress={() => {
                    setPurpose('reset');
                    setMode('otp');
                    setCodeSent(false);
                    setOtp('');
                    setPassword('');
                    setError(null);
                    setNotice('');
                  }}
                />
                <AlternativeSignIn
                  disabled={pending}
                  onAuthenticated={() => refetch()}
                />
              </>
            )}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    flex: { flex: 1 },
    container: { flexGrow: 1, justifyContent: 'center', padding: 28, gap: 20 },
    group: { gap: 14 },
    eyebrow: {
      color: colors.accent,
      fontSize: 12,
      fontWeight: '700',
      letterSpacing: 2,
    },
    title: { color: colors.text, fontSize: 36, fontWeight: '700' },
    name: { color: colors.text, fontSize: 24, fontWeight: '600' },
    label: { color: colors.text, fontSize: 16, fontWeight: '600' },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      padding: 14,
      backgroundColor: colors.surface,
      color: colors.text,
      fontSize: 16,
    },
    error: { color: colors.error, fontSize: 16 },
  });
