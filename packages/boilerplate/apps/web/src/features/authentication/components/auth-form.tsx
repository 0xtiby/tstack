import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from '@tanstack/react-router';
import { authClient } from '../../../lib/auth-client';
import { Button } from '../../../components/ui/button';
import { AlternativeSignIn } from './alternative-sign-in';
import { messages } from '../../../i18n';

export function AuthForm() {
  const navigate = useNavigate();
  const search = useLocation({ select: (location) => location.searchStr });
  const callbackFailed = new URLSearchParams(search).has('error');
  const [creating, setCreating] = useState(false);
  const [method, setMethod] = useState<'password' | 'email' | 'code'>(
    'password',
  );
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [purpose, setPurpose] = useState<
    'sign-in' | 'email-verification' | 'reset'
  >('sign-in');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  async function sendCode() {
    if (pending) return;
    setPending(true);
    setError('');
    setNotice('');
    try {
      const result =
        purpose === 'reset'
          ? await authClient.emailOtp.requestPasswordReset({
              email: email.trim(),
            })
          : await authClient.emailOtp.sendVerificationOtp({
              email: email.trim(),
              type: purpose,
            });
      if (result.error) {
        setError(messages.auth.sendFailed);
        return;
      }
      setEmail(email.trim());
      setOtp('');
      setMethod('code');
      if (method === 'code') {
        setNotice(messages.auth.resent);
      }
    } catch {
      setError(messages.auth.networkFailed);
    } finally {
      setPending(false);
    }
  }

  async function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (method === 'email') {
      await sendCode();
      return;
    }
    setPending(true);
    setError('');
    setNotice('');
    try {
      const result =
        purpose === 'reset'
          ? await authClient.emailOtp.resetPassword({
              email,
              otp,
              password: newPassword,
            })
          : purpose === 'email-verification'
            ? await authClient.emailOtp.verifyEmail({ email, otp })
            : await authClient.signIn.emailOtp({ email, otp });
      if (result.error) {
        setError(messages.auth.verifyFailed);
        return;
      }
      if (purpose === 'sign-in') await navigate({ to: '/account' });
      else {
        setMethod('password');
        setCreating(false);
        setOtp('');
        setNewPassword('');
        setNotice(
          purpose === 'reset'
            ? messages.auth.passwordReset
            : messages.auth.emailVerified,
        );
      }
    } catch {
      setError(messages.auth.networkFailed);
    } finally {
      setPending(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const email = String(values.get('email')).trim();
    const password = String(values.get('password'));
    setPending(true);
    setError('');
    try {
      const result = creating
        ? await authClient.signUp.email({
            name: String(values.get('name')).trim(),
            email,
            password,
          })
        : await authClient.signIn.email({ email, password });
      if (result.error) {
        if (result.error.code === 'EMAIL_NOT_VERIFIED') {
          setEmail(email);
          setPurpose('email-verification');
          setOtp('');
          setMethod('code');
          return;
        }
        setError(
          creating ? messages.auth.createFailed : messages.auth.signInFailed,
        );
        return;
      }
      if (creating) {
        setEmail(email);
        setPurpose('email-verification');
        setOtp('');
        setMethod('code');
      } else await navigate({ to: '/account' });
    } catch {
      setError(messages.auth.networkFailed);
    } finally {
      setPending(false);
    }
  }

  if (method !== 'password') {
    return (
      <section className="auth-panel" aria-label={messages.auth.access}>
        <h1>
          {purpose === 'reset'
            ? messages.auth.resetHeading
            : purpose === 'email-verification'
              ? messages.auth.verifyHeading
              : method === 'code'
                ? messages.auth.codeHeading
                : messages.auth.emailHeading}
        </h1>
        <p className="intro">
          {method === 'code'
            ? messages.auth.codeSent(email)
            : purpose === 'reset'
              ? messages.auth.resetIntro
              : purpose === 'email-verification'
                ? messages.auth.verifyIntro
                : messages.auth.emailIntro}
        </p>
        <form key={method} onSubmit={submitCode} className="auth-form">
          <fieldset disabled={pending}>
            {method === 'email' ? (
              <label>
                {messages.auth.email}
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </label>
            ) : (
              <label>
                {messages.auth.code}
                <input
                  name="otp"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  aria-describedby="email-code-hint"
                  value={otp}
                  onChange={(event) => setOtp(event.target.value)}
                  required
                />
              </label>
            )}
            {method === 'code' && (
              <p id="email-code-hint" className="auth-hint">
                {messages.auth.codeHint}
              </p>
            )}
            {method === 'code' && purpose === 'reset' && (
              <label>
                {messages.auth.newPassword}
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
              </label>
            )}
            {method === 'code' && purpose === 'reset' && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword
                  ? messages.auth.hidePassword
                  : messages.auth.showPassword}
              </Button>
            )}
            {error && (
              <p role="alert" className="auth-error">
                {error}
              </p>
            )}
            {notice && (
              <p role="status" className="auth-hint">
                {notice}
              </p>
            )}
            <Button type="submit">
              {pending
                ? messages.auth.wait
                : method === 'email'
                  ? messages.auth.sendCode
                  : purpose === 'reset'
                    ? messages.auth.resetPassword
                    : messages.auth.verify}
            </Button>
            {method === 'code' && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void sendCode()}
                >
                  {messages.auth.resend}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setMethod('email');
                    setOtp('');
                    setError('');
                    setNotice('');
                  }}
                >
                  {messages.auth.changeEmail}
                </Button>
              </>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setMethod('password');
                setOtp('');
                setNewPassword('');
                setError('');
                setNotice('');
              }}
            >
              {messages.auth.back}
            </Button>
          </fieldset>
        </form>
      </section>
    );
  }

  return (
    <section className="auth-panel" aria-label={messages.auth.access}>
      <h1>{creating ? messages.auth.createHeading : messages.auth.welcome}</h1>
      <p className="intro">
        {creating ? messages.auth.createIntro : messages.auth.signInIntro}
      </p>
      <form key="password" onSubmit={submit} className="auth-form">
        <fieldset disabled={pending}>
          {creating && (
            <label>
              {messages.auth.name}
              <input name="name" autoComplete="name" required maxLength={100} />
            </label>
          )}
          <label>
            {messages.auth.email}
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>
            {messages.auth.password}
            <input
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete={creating ? 'new-password' : 'current-password'}
              minLength={creating ? 12 : 1}
              maxLength={128}
              required
            />
          </label>
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowPassword(!showPassword)}
          >
            {showPassword
              ? messages.auth.hidePassword
              : messages.auth.showPassword}
          </Button>
          {creating && (
            <p className="auth-hint">{messages.auth.passwordHint}</p>
          )}
          {notice && (
            <p role="status" className="auth-hint">
              {notice}
            </p>
          )}
          {(error || callbackFailed) && (
            <p role="alert" className="auth-error">
              {error || messages.auth.providerFailed}
            </p>
          )}
          <Button type="submit">
            {pending
              ? messages.auth.wait
              : creating
                ? messages.auth.create
                : messages.auth.signIn}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setMethod('email');
              setPurpose('sign-in');
              setError('');
            }}
          >
            {messages.auth.useCode}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setPurpose('reset');
              setMethod('email');
              setError('');
              setNotice('');
            }}
          >
            {messages.auth.forgot}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setCreating(!creating);
              setError('');
            }}
          >
            {creating ? messages.auth.existing : messages.auth.newAccount}
          </Button>
        </fieldset>
      </form>
      <AlternativeSignIn disabled={pending} />
    </section>
  );
}
