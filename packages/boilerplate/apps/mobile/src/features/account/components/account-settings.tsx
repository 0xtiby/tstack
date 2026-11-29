import { useEffect, useState } from 'react';
import { Image, Platform, StyleSheet, Switch, View } from 'react-native';
import {
  ApiError,
  billingDeletionCheck,
  removeAvatar,
  uploadAvatar,
  type BillingDeletionCheck200,
  type UserEncoded,
} from '@tstack/sdk';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';
import { getAuthClient } from '../../../lib/auth-client';
import { getApiUrl } from '../../../lib/api-config';
import { Button, Text, TextInput } from '../../../components/themed-controls';
import { useTheme } from '../../../lib/theme';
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
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const auth = getAuthClient();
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
  const [avatar, setAvatar] = useState<ImagePicker.ImagePickerAsset | null>(
    null,
  );
  const [avatarCookie, setAvatarCookie] = useState('');

  useEffect(() => {
    let active = true;
    void Promise.resolve(auth.getCookie())
      .then((cookie) => {
        if (active) setAvatarCookie(cookie);
      })
      .catch(() => {
        if (active) setError(messages.account.avatarFailed);
      });
    return () => {
      active = false;
    };
  }, [auth, user.image]);

  async function chooseAvatar() {
    setError('');
    setNotice('');
    setPending(true);
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError(messages.account.photoPermission);
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.9,
      });
      if (result.canceled) return;
      const image = result.assets[0];
      const file = new File(image.uri);
      if (
        file.size > 2 * 1024 * 1024 ||
        !['image/png', 'image/jpeg', 'image/webp'].includes(
          image.mimeType ?? file.type,
        )
      ) {
        setError(messages.account.invalidAvatar);
        return;
      }
      setAvatar(image);
    } catch {
      setError(messages.account.photosFailed);
    } finally {
      setPending(false);
    }
  }

  async function apiOptions() {
    return {
      baseUrl: getApiUrl(),
      headers: { Cookie: await auth.getCookie() },
      credentials: 'omit' as const,
      fetch: expoFetch,
    };
  }

  useEffect(() => {
    let active = true;
    setDeletionCheck(undefined);
    setDeletionCheckError(false);
    setLossConfirmed(false);
    void (async () => billingDeletionCheck(await apiOptions()))()
      .then((result) => {
        if (active) setDeletionCheck(result);
      })
      .catch(() => {
        if (active) setDeletionCheckError(true);
      });
    return () => {
      active = false;
    };
  }, [auth, user.id, deletionRevision]);

  useEffect(() => {
    let active = true;
    void auth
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
  }, [auth, user.id]);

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
          : messages.account.networkFailed,
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <View style={styles.group}>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>
          {messages.account.avatar}
        </Text>
        {avatar ? (
          <Image
            accessibilityLabel={messages.account.preview}
            source={{ uri: avatar.uri }}
            style={styles.avatar}
          />
        ) : user.image && avatarCookie ? (
          <Image
            accessibilityLabel={messages.account.yourAvatar}
            source={{
              uri: `${getApiUrl()}${user.image}`,
              headers: { Cookie: avatarCookie },
            }}
            style={styles.avatar}
          />
        ) : (
          <Text>{messages.account.noAvatar}</Text>
        )}
        <Text>{messages.account.avatarHint}</Text>
        <Button
          title={messages.account.choosePhotos}
          disabled={pending}
          onPress={() => {
            void chooseAvatar();
          }}
        />
        {avatar ? (
          <>
            <Button
              title={messages.account.saveAvatar}
              disabled={pending}
              onPress={() => {
                void run(
                  async () => {
                    await uploadAvatar(
                      new File(avatar.uri),
                      await apiOptions(),
                    );
                    return {};
                  },
                  messages.account.avatarUpdated,
                  async () => {
                    await onChanged();
                    setAvatar(null);
                  },
                );
              }}
            />
            <Button
              title={messages.account.cancelSelection}
              disabled={pending}
              onPress={() => setAvatar(null)}
            />
          </>
        ) : null}
        {user.image ? (
          <Button
            title={messages.account.removeAvatar}
            disabled={pending}
            onPress={() => {
              void run(
                async () => {
                  await removeAvatar(await apiOptions());
                  return {};
                },
                messages.account.avatarRemoved,
                onChanged,
              );
            }}
          />
        ) : null}
      </View>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>
          {messages.account.profile}
        </Text>
        <Text>{messages.account.displayName}</Text>
        <TextInput
          accessibilityLabel={messages.account.displayName}
          value={name}
          onChangeText={setName}
          editable={!pending}
          autoComplete="name"
          maxLength={100}
          style={styles.input}
        />
        <Button
          title={messages.account.saveName}
          disabled={pending || !name.trim()}
          onPress={() => {
            void run(
              () => auth.updateUser({ name: name.trim() }),
              messages.account.nameUpdated,
              onChanged,
            );
          }}
        />
      </View>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>
          {messages.account.emailAddress}
        </Text>
        <Text>{user.email || messages.account.noEmail}</Text>
        <Text>{messages.account.newEmail}</Text>
        <TextInput
          accessibilityLabel={messages.account.newEmail}
          value={newEmail}
          onChangeText={(value) => {
            setNewEmail(value);
            setRequestedEmail('');
          }}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          editable={!pending}
          style={styles.input}
        />
        <Button
          title={messages.account.sendVerification}
          disabled={pending || !newEmail.trim()}
          onPress={() => {
            const target = newEmail.trim();
            void run(
              () => auth.emailOtp.requestEmailChange({ newEmail: target }),
              messages.account.emailSent,
              () => {
                setRequestedEmail(target);
                setEmailCode('');
              },
            );
          }}
        />
        {requestedEmail ? (
          <>
            <Text>{messages.account.newEmailCode}</Text>
            <TextInput
              accessibilityLabel={messages.account.newEmailCode}
              value={emailCode}
              onChangeText={setEmailCode}
              autoComplete="one-time-code"
              keyboardType="number-pad"
              maxLength={6}
              editable={!pending}
              style={styles.input}
            />
            <Button
              title={messages.account.confirmEmail}
              disabled={pending || !/^\d{6}$/.test(emailCode)}
              onPress={() => {
                void run(
                  () =>
                    auth.emailOtp.changeEmail({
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
            />
          </>
        ) : null}
      </View>
      {hasPassword ? (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>
            {messages.account.changePassword}
          </Text>
          <Text>{messages.account.currentPassword}</Text>
          <TextInput
            accessibilityLabel={messages.account.currentPassword}
            value={currentPassword}
            onChangeText={setCurrentPassword}
            secureTextEntry
            autoComplete="current-password"
            editable={!pending}
            style={styles.input}
          />
          <Text>{messages.auth.newPassword}</Text>
          <TextInput
            accessibilityLabel={messages.auth.newPassword}
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
            autoComplete="new-password"
            maxLength={128}
            editable={!pending}
            style={styles.input}
          />
          <Text>{messages.account.passwordHint}</Text>
          <Button
            title={messages.account.changePassword}
            disabled={pending || !currentPassword || newPassword.length < 12}
            onPress={() => {
              void run(
                () =>
                  auth.changePassword({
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
          />
        </View>
      ) : null}
      {hasPassword !== null ? (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>
            {messages.account.delete}
          </Text>
          <Text>{messages.account.deleteHint}</Text>
          {!deletionCheck && !deletionCheckError ? (
            <Text>{messages.account.checkingSubscriptions}</Text>
          ) : null}
          {deletionCheckError ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {messages.account.subscriptionsFailed}
            </Text>
          ) : null}
          {deletionCheck?.allowed === false ? (
            <Text style={styles.error}>
              {messages.account.cancelSubscriptions}
            </Text>
          ) : null}
          {deletionCheckError || deletionCheck?.allowed === false ? (
            <Button
              title={messages.account.recheck}
              disabled={pending}
              onPress={() => setDeletionRevision((value) => value + 1)}
            />
          ) : null}
          {deletionCheck?.forfeitsRemainingAccess ? (
            <>
              <Text style={styles.error}>{messages.account.forfeitHint}</Text>
              <Text>{messages.account.acceptLoss}</Text>
              <Switch
                accessibilityLabel={messages.account.confirmLoss}
                value={lossConfirmed}
                onValueChange={setLossConfirmed}
                disabled={pending}
              />
            </>
          ) : null}
          {hasPassword ? (
            <>
              <Text>{messages.account.deletionPassword}</Text>
              <TextInput
                accessibilityLabel={messages.account.deletionPassword}
                value={deletionPassword}
                onChangeText={setDeletionPassword}
                secureTextEntry
                autoComplete="current-password"
                editable={!pending}
                style={styles.input}
              />
            </>
          ) : (
            <Text>{messages.account.recentSignIn}</Text>
          )}
          <Text>{messages.account.confirmDeletion}</Text>
          <Switch
            accessibilityLabel={messages.account.confirmDeletionLabel}
            value={confirmed}
            onValueChange={setConfirmed}
            disabled={pending}
          />
          <Button
            title={messages.account.deleteMine}
            color={Platform.OS === 'ios' ? colors.error : '#9d2929'}
            disabled={
              pending ||
              !confirmed ||
              (hasPassword && !deletionPassword) ||
              !deletionCheck?.allowed ||
              (deletionCheck.forfeitsRemainingAccess && !lossConfirmed)
            }
            onPress={() => {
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
                      ? await auth.deleteUser(body, {
                          headers: {
                            'x-confirm-remaining-access-loss': 'true',
                          },
                        })
                      : await auth.deleteUser(body);
                  } finally {
                    setDeletionRevision((value) => value + 1);
                  }
                },
                messages.account.deleted,
                onDeleted,
              );
            }}
          />
        </View>
      ) : null}
      {accountsError ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {messages.account.methodsFailed}
        </Text>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {notice ? <Text accessibilityLiveRegion="polite">{notice}</Text> : null}
    </View>
  );
}

const createStyles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    avatar: { width: 96, height: 96, borderRadius: 48 },
    group: { gap: 20 },
    card: {
      gap: 14,
      padding: 20,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      backgroundColor: colors.surface,
    },
    heading: { color: colors.text, fontSize: 22, fontWeight: '600' },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      padding: 14,
      color: colors.text,
      backgroundColor: colors.surface,
      fontSize: 16,
    },
    error: { color: colors.error, fontSize: 16 },
  });
