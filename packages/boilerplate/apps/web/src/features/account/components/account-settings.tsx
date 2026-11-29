import { useEffect, useRef, useState } from 'react';
import {
  ApiError,
  billingDeletionCheck,
  removeAvatar,
  uploadAvatar,
  type BillingDeletionCheck200,
  type UserEncoded,
} from '@tstack/sdk';
import { authClient } from '../../../lib/auth-client';
import { Button } from '../../../components/ui/button';
import './account-settings.css';
import { messages } from '../../../i18n';

export function AccountSettings({
  user,
  onChanged,
  onDeleted,
}: {
  user: UserEncoded;
  onChanged: () => void | Promise<void>;
  onDeleted: () => void | Promise<void>;
}) {
  const [name, setName] = useState(user.name);
  const [newEmail, setNewEmail] = useState('');
  const [requestedEmail, setRequestedEmail] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deletionPassword, setDeletionPassword] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [lossConfirmed, setLossConfirmed] = useState(false);
  const [deletionCheck, setDeletionCheck] = useState<BillingDeletionCheck200>();
  const [deletionCheckError, setDeletionCheckError] = useState(false);
  const [deletionRevision, setDeletionRevision] = useState(0);
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [accountsError, setAccountsError] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [avatar, setAvatar] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const feedback = useRef<HTMLParagraphElement>(null);
  const avatarInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (error || notice)
      feedback.current?.scrollIntoView?.({ block: 'nearest' });
  }, [error, notice]);

  useEffect(() => {
    let active = true;
    setDeletionCheck(undefined);
    setDeletionCheckError(false);
    setLossConfirmed(false);
    void billingDeletionCheck()
      .then((result) => {
        if (active) setDeletionCheck(result);
      })
      .catch(() => {
        if (active) setDeletionCheckError(true);
      });
    return () => {
      active = false;
    };
  }, [user.id, deletionRevision]);

  useEffect(() => {
    if (!avatar) {
      setPreview('');
      if (avatarInput.current) avatarInput.current.value = '';
      return;
    }
    const url = URL.createObjectURL(avatar);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatar]);

  useEffect(() => {
    let active = true;
    void authClient
      .listAccounts()
      .then((result) => {
        if (!active) return;
        if (result.error) setAccountsError(true);
        else
          setHasPassword(
            result.data.some((account) => account.providerId === 'credential'),
          );
      })
      .catch(() => {
        if (active) setAccountsError(true);
      });
    return () => {
      active = false;
    };
  }, [user.id]);

  async function run(
    action: () => Promise<{ error?: { message?: string } | null }>,
    message: string,
    after?: () => void | Promise<void>,
  ) {
    setPending(true);
    setError('');
    setNotice('');
    try {
      const result = await action();
      if (result.error) {
        setError(result.error.message ?? messages.account.updateFailed);
        return;
      }
      await after?.();
      setNotice(message);
    } catch (cause) {
      setError(
        cause instanceof ApiError &&
          typeof cause.data === 'object' &&
          cause.data &&
          'message' in cause.data &&
          typeof cause.data.message === 'string'
          ? cause.data.message
          : messages.auth.networkFailed,
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      className="account-settings"
      aria-label={messages.account.settings}
    >
      {(error || notice) && (
        <p
          ref={feedback}
          className={`account-feedback${error ? ' auth-error' : ''}`}
          role={error ? 'alert' : 'status'}
        >
          {error || notice}
        </p>
      )}
      <form
        className="status-card auth-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!avatar) return;
          void run(
            async () => {
              await uploadAvatar(avatar);
              return {};
            },
            messages.account.avatarUpdated,
            async () => {
              await onChanged();
              setAvatar(null);
            },
          );
        }}
      >
        <fieldset disabled={pending}>
          <h3>{messages.account.avatar}</h3>
          {preview || user.image ? (
            <img
              className="account-avatar"
              src={preview || `/api${user.image}`}
              alt={
                preview ? messages.account.preview : messages.account.yourAvatar
              }
            />
          ) : (
            <div
              className="account-avatar account-avatar-empty"
              aria-label={messages.account.noAvatar}
            >
              {user.name.trim().charAt(0).toUpperCase() || '?'}
            </div>
          )}
          <label>
            {messages.account.chooseAvatar}
            <input
              ref={avatarInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                setError('');
                setNotice('');
                if (
                  file &&
                  (file.size > 2 * 1024 * 1024 ||
                    !['image/png', 'image/jpeg', 'image/webp'].includes(
                      file.type,
                    ))
                ) {
                  event.target.value = '';
                  setAvatar(null);
                  setError(messages.account.invalidAvatar);
                  return;
                }
                setAvatar(file);
              }}
            />
          </label>
          <p className="auth-hint">{messages.account.avatarHint}</p>
          <Button type="submit" disabled={!avatar}>
            {messages.account.saveAvatar}
          </Button>
          {avatar && (
            <Button type="button" onClick={() => setAvatar(null)}>
              {messages.account.cancelSelection}
            </Button>
          )}
          {user.image && (
            <Button
              type="button"
              onClick={() => {
                void run(
                  async () => {
                    await removeAvatar();
                    return {};
                  },
                  messages.account.avatarRemoved,
                  async () => {
                    setAvatar(null);
                    await onChanged();
                  },
                );
              }}
            >
              {messages.account.removeAvatar}
            </Button>
          )}
        </fieldset>
      </form>
      <form
        className="status-card auth-form"
        onSubmit={(event) => {
          event.preventDefault();
          void run(
            () => authClient.updateUser({ name: name.trim() }),
            messages.account.nameUpdated,
            onChanged,
          );
        }}
      >
        <fieldset disabled={pending}>
          <h3>{messages.account.profile}</h3>
          <label>
            {messages.account.displayName}
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={100}
              autoComplete="name"
            />
          </label>
          <Button type="submit" disabled={!name.trim()}>
            {messages.account.saveName}
          </Button>
        </fieldset>
      </form>
      <form
        className="status-card auth-form"
        onSubmit={(event) => {
          event.preventDefault();
          const target = newEmail.trim();
          void run(
            () => authClient.emailOtp.requestEmailChange({ newEmail: target }),
            messages.account.emailSent,
            () => {
              setRequestedEmail(target);
              setEmailCode('');
            },
          );
        }}
      >
        <fieldset disabled={pending}>
          <h3>{messages.account.emailAddress}</h3>
          <p>{user.email || messages.account.noEmail}</p>
          <label>
            {messages.account.newEmail}
            <input
              type="email"
              value={newEmail}
              onChange={(event) => {
                setNewEmail(event.target.value);
                setRequestedEmail('');
              }}
              autoComplete="email"
              required
            />
          </label>
          <Button type="submit">{messages.account.sendVerification}</Button>
        </fieldset>
      </form>
      {requestedEmail && (
        <form
          className="status-card auth-form"
          onSubmit={(event) => {
            event.preventDefault();
            void run(
              () =>
                authClient.emailOtp.changeEmail({
                  newEmail: requestedEmail,
                  otp: emailCode,
                }),
              messages.account.emailUpdated,
              async () => {
                setRequestedEmail('');
                setEmailCode('');
                setNewEmail('');
                await onChanged();
              },
            );
          }}
        >
          <fieldset disabled={pending}>
            <label>
              {messages.account.newEmailCode}
              <input
                value={emailCode}
                onChange={(event) => setEmailCode(event.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
              />
            </label>
            <Button type="submit">{messages.account.confirmEmail}</Button>
          </fieldset>
        </form>
      )}
      {hasPassword && (
        <form
          className="status-card auth-form"
          onSubmit={(event) => {
            event.preventDefault();
            void run(
              () =>
                authClient.changePassword({
                  currentPassword,
                  newPassword,
                  revokeOtherSessions: true,
                }),
              messages.account.passwordChanged,
              async () => {
                setCurrentPassword('');
                setNewPassword('');
                await onChanged();
              },
            );
          }}
        >
          <fieldset disabled={pending}>
            <h3>{messages.account.changePassword}</h3>
            <label>
              {messages.account.currentPassword}
              <input
                type="password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                autoComplete="current-password"
                required
              />
            </label>
            <label>
              {messages.auth.newPassword}
              <input
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                autoComplete="new-password"
                minLength={12}
                maxLength={128}
                required
              />
            </label>
            <p className="auth-hint">{messages.account.passwordHint}</p>
            <Button type="submit">{messages.account.changePassword}</Button>
          </fieldset>
        </form>
      )}
      {hasPassword !== null && (
        <form
          className="status-card auth-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (
              !confirmed ||
              !deletionCheck?.allowed ||
              (deletionCheck.forfeitsRemainingAccess && !lossConfirmed)
            )
              return;
            void run(
              async () => {
                try {
                  const body = hasPassword
                    ? { password: deletionPassword }
                    : {};
                  return lossConfirmed
                    ? await authClient.deleteUser(body, {
                        headers: { 'x-confirm-remaining-access-loss': 'true' },
                      })
                    : await authClient.deleteUser(body);
                } finally {
                  setDeletionRevision((value) => value + 1);
                }
              },
              messages.account.deleted,
              onDeleted,
            );
          }}
        >
          <fieldset disabled={pending}>
            <h3>{messages.account.delete}</h3>
            <p>{messages.account.deleteHint}</p>
            {!deletionCheck && !deletionCheckError && (
              <p>{messages.account.checkingSubscriptions}</p>
            )}
            {deletionCheckError && (
              <p role="alert" className="auth-error">
                {messages.account.subscriptionsFailed}
              </p>
            )}
            {deletionCheck?.allowed === false && (
              <p className="auth-error">
                {messages.account.cancelSubscriptions}
              </p>
            )}
            {(deletionCheckError || deletionCheck?.allowed === false) && (
              <Button
                type="button"
                onClick={() => setDeletionRevision((value) => value + 1)}
              >
                {messages.account.recheck}
              </Button>
            )}
            {deletionCheck?.forfeitsRemainingAccess && (
              <>
                <p className="auth-error">{messages.account.forfeitHint}</p>
                <label className="account-confirm">
                  <input
                    type="checkbox"
                    checked={lossConfirmed}
                    onChange={(event) => setLossConfirmed(event.target.checked)}
                    required
                  />
                  {messages.account.acceptLoss}
                </label>
              </>
            )}
            {hasPassword ? (
              <label>
                {messages.account.deletionPassword}
                <input
                  type="password"
                  value={deletionPassword}
                  onChange={(event) => setDeletionPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                />
              </label>
            ) : (
              <p className="auth-hint">{messages.account.recentSignIn}</p>
            )}
            <label className="account-confirm">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
                required
              />
              {messages.account.confirmDeletion}
            </label>
            <Button
              type="submit"
              className="account-danger"
              disabled={
                !confirmed ||
                !deletionCheck?.allowed ||
                (deletionCheck.forfeitsRemainingAccess && !lossConfirmed)
              }
            >
              {messages.account.deleteMine}
            </Button>
          </fieldset>
        </form>
      )}
      {accountsError && (
        <p role="alert" className="auth-error">
          {messages.account.methodsFailed}
        </p>
      )}
    </section>
  );
}
