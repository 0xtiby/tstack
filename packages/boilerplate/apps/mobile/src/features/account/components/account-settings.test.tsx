import { fireEvent, render, screen } from '@testing-library/react-native';
import { getAuthClient } from '../../../lib/auth-client';
import { AccountSettings } from './account-settings';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';

jest.mock('../../../lib/auth-client', () => ({ getAuthClient: jest.fn() }));
jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));
jest.mock('expo-file-system', () => ({ File: jest.fn() }));
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
const client = {
  getCookie: jest.fn().mockResolvedValue('session=test'),
  listAccounts: jest.fn().mockResolvedValue({ data: [], error: null }),
  updateUser: jest.fn().mockResolvedValue({ error: null }),
  changePassword: jest.fn().mockResolvedValue({ error: null }),
  deleteUser: jest.fn().mockResolvedValue({ error: null }),
  emailOtp: {
    requestEmailChange: jest.fn().mockResolvedValue({ error: null }),
    changeEmail: jest.fn().mockResolvedValue({ error: null }),
  },
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(expoFetch).mockImplementation(
    async () =>
      ({
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({ allowed: true, forfeitsRemainingAccess: false }),
      }) as never,
  );
  process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test';
  jest
    .mocked(getAuthClient)
    .mockReturnValue(client as unknown as ReturnType<typeof getAuthClient>);
});

it('handles photo permission denial, previews a gallery selection and saves through the SDK with the native cookie', async () => {
  const changed = jest.fn();
  await render(
    <AccountSettings
      user={{
        id: 'gallery',
        name: 'Taylor',
        email: '',
        emailVerified: false,
        image: null,
      }}
      onChanged={changed}
      onDeleted={jest.fn()}
    />,
  );
  jest
    .mocked(ImagePicker.requestMediaLibraryPermissionsAsync)
    .mockResolvedValueOnce({ granted: false } as never);
  await fireEvent.press(
    screen.getByRole('button', { name: 'Choose from photos' }),
  );
  expect(
    await screen.findByText('Allow photo access to choose an avatar.'),
  ).toBeOnTheScreen();
  expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
  jest
    .mocked(ImagePicker.requestMediaLibraryPermissionsAsync)
    .mockResolvedValueOnce({ granted: true } as never);
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
    canceled: false,
    assets: [
      {
        uri: 'file:///gallery/avatar.png',
        mimeType: 'image/png',
        width: 128,
        height: 128,
      },
    ],
  });
  jest
    .mocked(File)
    .mockImplementation(() => ({ size: 1024, type: 'image/png' }) as never);
  await fireEvent.press(
    screen.getByRole('button', { name: 'Choose from photos' }),
  );
  expect(
    await screen.findByLabelText('Selected avatar preview'),
  ).toBeOnTheScreen();
  expect(changed).not.toHaveBeenCalled();
  jest
    .mocked(expoFetch)
    .mockResolvedValueOnce({ status: 204, ok: true } as Awaited<
      ReturnType<typeof expoFetch>
    >);
  await fireEvent.press(screen.getByRole('button', { name: 'Save avatar' }));
  expect(await screen.findByText('Avatar updated.')).toBeOnTheScreen();
  expect(changed).toHaveBeenCalledTimes(1);
  expect(screen.queryByLabelText('Selected avatar preview')).toBeNull();
  expect(expoFetch).toHaveBeenCalledWith(
    'https://api.example.test/me/avatar',
    expect.objectContaining({
      method: 'POST',
      credentials: 'omit',
      headers: expect.objectContaining({
        Cookie: 'session=test',
        'Content-Type': 'application/octet-stream',
      }),
    }),
  );
});

it('edits the native profile without asking passwordless users for an old password', async () => {
  jest
    .mocked(getAuthClient)
    .mockReturnValue(client as unknown as ReturnType<typeof getAuthClient>);
  const changed = jest.fn();
  await render(
    <AccountSettings
      user={{
        id: 'otp-user',
        name: 'Taylor',
        email: 'taylor@example.test',
        emailVerified: true,
        image: null,
      }}
      onChanged={changed}
      onDeleted={jest.fn()}
    />,
  );
  await fireEvent.changeText(
    screen.getByLabelText('Display name'),
    'Taylor Example',
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Save name' }));
  expect(await screen.findByText('Name updated.')).toBeOnTheScreen();
  expect(client.updateUser).toHaveBeenCalledWith({ name: 'Taylor Example' });
  expect(changed).toHaveBeenCalled();
  expect(screen.queryByLabelText('Current password')).toBeNull();
});

it('confirms the new email through the native plugin before refreshing the profile', async () => {
  const changed = jest.fn();
  await render(
    <AccountSettings
      user={{
        id: 'otp-user',
        name: 'Taylor',
        email: 'taylor@example.test',
        emailVerified: true,
        image: null,
      }}
      onChanged={changed}
      onDeleted={jest.fn()}
    />,
  );
  await fireEvent.changeText(
    screen.getByLabelText('New email'),
    'next@example.test',
  );
  await fireEvent.press(
    screen.getByRole('button', { name: 'Send verification code' }),
  );
  expect(
    await screen.findByText(/Code sent to your new email/),
  ).toBeOnTheScreen();
  expect(changed).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('New email code'), '987654');
  await fireEvent.press(
    screen.getByRole('button', { name: 'Confirm new email' }),
  );
  expect(
    await screen.findByText('Email updated and verified.'),
  ).toBeOnTheScreen();
  expect(client.emailOtp.changeEmail).toHaveBeenCalledWith({
    newEmail: 'next@example.test',
    otp: '987654',
  });
  expect(changed).toHaveBeenCalledTimes(1);
});

it('changes an existing password with session revocation and requires confirmation for deletion', async () => {
  client.listAccounts.mockResolvedValueOnce({
    data: [{ providerId: 'credential' }],
    error: null,
  });
  const deleted = jest.fn();
  await render(
    <AccountSettings
      user={{
        id: 'credential-user',
        name: 'Taylor',
        email: 'taylor@example.test',
        emailVerified: true,
        image: null,
      }}
      onChanged={jest.fn()}
      onDeleted={deleted}
    />,
  );
  await fireEvent.changeText(
    await screen.findByLabelText('Current password'),
    'Old-password-123',
  );
  await fireEvent.changeText(
    screen.getByLabelText('New password'),
    'New-password-987',
  );
  await fireEvent.press(
    screen.getByRole('button', { name: 'Change password' }),
  );
  expect(
    await screen.findByText(
      'Password changed. Other sessions were signed out.',
    ),
  ).toBeOnTheScreen();
  expect(client.changePassword).toHaveBeenCalledWith({
    currentPassword: 'Old-password-123',
    newPassword: 'New-password-987',
    revokeOtherSessions: true,
  });
  const button = screen.getByRole('button', { name: 'Delete my account' });
  expect(button).toBeDisabled();
  await fireEvent.changeText(
    screen.getByLabelText('Deletion password'),
    'New-password-987',
  );
  await fireEvent(
    screen.getByRole('switch', { name: 'Confirm permanent account deletion' }),
    'valueChange',
    true,
  );
  await fireEvent.press(button);
  expect(await screen.findByText('Account deleted.')).toBeOnTheScreen();
  expect(client.deleteUser).toHaveBeenCalledWith({
    password: 'New-password-987',
  });
  expect(deleted).toHaveBeenCalledTimes(1);
});

it.each([false, true])(
  'blocks native deletion while renewing or unverifiable, and supports rechecking (failure: %s)',
  async (failure) => {
    jest.mocked(expoFetch).mockImplementationOnce(
      async () =>
        ({
          ok: !failure,
          status: failure ? 503 : 200,
          headers: { get: () => 'application/json' },
          json: async () => ({
            allowed: false,
            forfeitsRemainingAccess: false,
          }),
        }) as never,
    );
    await render(
      <AccountSettings
        user={{
          id: 'blocked',
          name: 'Taylor',
          email: '',
          emailVerified: false,
          image: null,
        }}
        onChanged={jest.fn()}
        onDeleted={jest.fn()}
      />,
    );
    const retry = await screen.findByRole('button', {
      name: 'Recheck subscriptions',
    });
    const button = screen.getByRole('button', { name: 'Delete my account' });
    await fireEvent(
      screen.getByRole('switch', {
        name: 'Confirm permanent account deletion',
      }),
      'valueChange',
      true,
    );
    expect(button).toBeDisabled();
    await fireEvent.press(button);
    expect(client.deleteUser).not.toHaveBeenCalled();
    await fireEvent.press(retry);
    expect(button).toBeEnabled();
  },
);

it('requires native confirmation of immediate permanent access loss separately from account deletion', async () => {
  jest.mocked(expoFetch).mockImplementationOnce(
    async () =>
      ({
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({ allowed: true, forfeitsRemainingAccess: true }),
      }) as never,
  );
  const deleted = jest.fn();
  await render(
    <AccountSettings
      user={{
        id: 'canceling',
        name: 'Taylor',
        email: '',
        emailVerified: false,
        image: null,
      }}
      onChanged={jest.fn()}
      onDeleted={deleted}
    />,
  );
  const loss = await screen.findByRole('switch', {
    name: 'Confirm immediate and permanent subscription access loss',
  });
  const button = screen.getByRole('button', { name: 'Delete my account' });
  await fireEvent(
    screen.getByRole('switch', { name: 'Confirm permanent account deletion' }),
    'valueChange',
    true,
  );
  expect(button).toBeDisabled();
  await fireEvent.press(button);
  expect(client.deleteUser).not.toHaveBeenCalled();
  await fireEvent(loss, 'valueChange', true);
  expect(button).toBeEnabled();
  await fireEvent.press(button);
  expect(await screen.findByText('Account deleted.')).toBeOnTheScreen();
  expect(client.deleteUser).toHaveBeenCalledWith(
    {},
    { headers: { 'x-confirm-remaining-access-loss': 'true' } },
  );
  expect(deleted).toHaveBeenCalledTimes(1);
});
