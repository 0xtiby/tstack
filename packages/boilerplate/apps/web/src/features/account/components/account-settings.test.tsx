import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AccountSettings } from './account-settings';

const auth = vi.hoisted(() => ({
  listAccounts: vi.fn(
    async (): Promise<{
      data: Array<{ providerId: string }>;
      error: null;
    }> => ({ data: [], error: null }),
  ),
  updateUser: vi.fn(async () => ({ error: null })),
  changePassword: vi.fn(async () => ({ error: null })),
  deleteUser: vi.fn(async () => ({ error: null })),
  emailOtp: {
    requestEmailChange: vi.fn(async () => ({ error: null })),
    changeEmail: vi.fn(async () => ({ error: null })),
  },
}));
vi.mock('../../../lib/auth-client', () => ({ authClient: auth }));
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({ allowed: true, forfeitsRemainingAccess: false }),
          { headers: { 'content-type': 'application/json' } },
        ),
    ),
  );
});
afterEach(() => vi.unstubAllGlobals());

it('rejects unsupported selections and lets an avatar preview be cancelled without saving', async () => {
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL() {
        return 'blob:avatar-preview';
      }
      static revokeObjectURL() {}
    },
  );
  const changed = vi.fn();
  render(
    <AccountSettings
      user={{
        id: 'preview',
        name: 'Taylor',
        email: '',
        emailVerified: false,
        image: null,
      }}
      onChanged={changed}
      onDeleted={vi.fn()}
    />,
  );
  const input = screen.getByLabelText('Choose avatar');
  fireEvent.change(input, {
    target: {
      files: [new File(['<svg/>'], 'avatar.svg', { type: 'image/svg+xml' })],
    },
  });
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Choose a PNG, JPEG or WebP',
  );
  expect(screen.getByRole('button', { name: 'Save avatar' })).toBeDisabled();
  fireEvent.change(input, {
    target: {
      files: [new File(['image'], 'avatar.png', { type: 'image/png' })],
    },
  });
  expect(await screen.findByAltText('Selected avatar preview')).toHaveAttribute(
    'src',
    'blob:avatar-preview',
  );
  expect(screen.getByRole('button', { name: 'Save avatar' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel selection' }));
  expect(
    screen.queryByAltText('Selected avatar preview'),
  ).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save avatar' })).toBeDisabled();
  expect(changed).not.toHaveBeenCalled();
});

it('edits the name through Better Auth without offering a first password to passwordless accounts', async () => {
  const changed = vi.fn();
  render(
    <AccountSettings
      user={{
        id: 'alice',
        name: 'Alice',
        email: 'alice@example.test',
        emailVerified: true,
        image: null,
      }}
      onChanged={changed}
      onDeleted={vi.fn()}
    />,
  );
  fireEvent.change(screen.getByLabelText('Display name'), {
    target: { value: 'Alice Example' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Save name' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Name updated.');
  expect(auth.updateUser).toHaveBeenCalledWith({ name: 'Alice Example' });
  expect(changed).toHaveBeenCalled();
  expect(screen.queryByLabelText('Current password')).not.toBeInTheDocument();
  expect(
    screen.getByText(/Sign in again immediately before deleting/),
  ).toBeVisible();
});

it('keeps the old address until the new-address code is accepted and preserves errors for retry', async () => {
  const changed = vi.fn();
  render(
    <AccountSettings
      user={{
        id: 'alice',
        name: 'Alice',
        email: 'alice@example.test',
        emailVerified: true,
        image: null,
      }}
      onChanged={changed}
      onDeleted={vi.fn()}
    />,
  );
  fireEvent.change(screen.getByLabelText('New email'), {
    target: { value: 'next@example.test' },
  });
  fireEvent.click(
    screen.getByRole('button', { name: 'Send verification code' }),
  );
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Code sent to your new email',
  );
  expect(changed).not.toHaveBeenCalled();
  expect(screen.getByText('alice@example.test')).toBeVisible();
  auth.emailOtp.changeEmail.mockResolvedValueOnce({
    error: { message: 'Invalid code' },
  } as never);
  fireEvent.change(screen.getByLabelText('New email code'), {
    target: { value: '123456' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Confirm new email' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Invalid code');
  fireEvent.change(screen.getByLabelText('New email code'), {
    target: { value: '987654' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Confirm new email' }));
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Email updated and verified.',
  );
  expect(changed).toHaveBeenCalledTimes(1);
  expect(auth.emailOtp.changeEmail).toHaveBeenLastCalledWith({
    newEmail: 'next@example.test',
    otp: '987654',
  });
});

it('requires the current password for credentials and always revokes other sessions on change', async () => {
  auth.listAccounts.mockResolvedValueOnce({
    data: [{ providerId: 'credential' }],
    error: null,
  });
  render(
    <AccountSettings
      user={{
        id: 'alice',
        name: 'Alice',
        email: 'alice@example.test',
        emailVerified: true,
        image: null,
      }}
      onChanged={vi.fn()}
      onDeleted={vi.fn()}
    />,
  );
  fireEvent.change(await screen.findByLabelText('Current password'), {
    target: { value: 'Old-password-123' },
  });
  fireEvent.change(screen.getByLabelText('New password'), {
    target: { value: 'New-password-987' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Password changed. Other sessions were signed out.',
  );
  expect(auth.changePassword).toHaveBeenCalledWith({
    currentPassword: 'Old-password-123',
    newPassword: 'New-password-987',
    revokeOtherSessions: true,
  });
  expect(screen.getByLabelText('Current password')).toHaveValue('');
  expect(screen.getByLabelText('New password')).toHaveValue('');
});

it('requires explicit confirmation and keeps account settings after a rejected passwordless deletion', async () => {
  const deleted = vi.fn();
  render(
    <AccountSettings
      user={{
        id: 'wallet',
        name: '',
        email: '',
        emailVerified: false,
        image: null,
      }}
      onChanged={vi.fn()}
      onDeleted={deleted}
    />,
  );
  const button = await screen.findByRole('button', {
    name: 'Delete my account',
  });
  expect(button).toBeDisabled();
  fireEvent.click(
    screen.getByLabelText(/I understand this permanently deletes/),
  );
  expect(button).toBeEnabled();
  auth.deleteUser.mockResolvedValueOnce({
    error: { message: 'Session expired. Sign in again.' },
  } as never);
  fireEvent.click(button);
  expect(await screen.findByRole('alert')).toHaveTextContent('Sign in again.');
  expect(deleted).not.toHaveBeenCalled();
  expect(auth.deleteUser).toHaveBeenCalledWith({});
  expect(screen.queryByLabelText('Deletion password')).not.toBeInTheDocument();
  fireEvent.click(button);
  await screen.findByText('Account deleted.');
  expect(deleted).toHaveBeenCalledTimes(1);
});

it('requires a separate acknowledgement of losing remaining subscription access', async () => {
  vi.mocked(fetch).mockResolvedValueOnce(
    new Response(
      JSON.stringify({ allowed: true, forfeitsRemainingAccess: true }),
      { headers: { 'content-type': 'application/json' } },
    ),
  );
  const deleted = vi.fn();
  render(
    <AccountSettings
      user={{
        id: 'canceling',
        name: 'Taylor',
        email: '',
        emailVerified: false,
        image: null,
      }}
      onChanged={vi.fn()}
      onDeleted={deleted}
    />,
  );
  const loss = await screen.findByLabelText(
    'I accept the immediate and permanent loss of all remaining subscription access.',
  );
  const button = screen.getByRole('button', { name: 'Delete my account' });
  fireEvent.click(
    screen.getByLabelText(/I understand this permanently deletes/),
  );
  expect(button).toBeDisabled();
  fireEvent.click(button);
  expect(auth.deleteUser).not.toHaveBeenCalled();
  fireEvent.click(loss);
  expect(button).toBeEnabled();
  fireEvent.click(button);
  await screen.findByText('Account deleted.');
  expect(auth.deleteUser).toHaveBeenCalledWith(
    {},
    { headers: { 'x-confirm-remaining-access-loss': 'true' } },
  );
  expect(deleted).toHaveBeenCalledOnce();
});

it.each([false, true])(
  'blocks deletion until subscriptions can be verified as non-renewing (provider failure: %s)',
  async (failure) => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(
        JSON.stringify({ allowed: false, forfeitsRemainingAccess: false }),
        {
          status: failure ? 503 : 200,
          headers: { 'content-type': 'application/json' },
        },
      ),
    );
    render(
      <AccountSettings
        user={{
          id: 'blocked',
          name: 'Taylor',
          email: '',
          emailVerified: false,
          image: null,
        }}
        onChanged={vi.fn()}
        onDeleted={vi.fn()}
      />,
    );
    const retry = await screen.findByRole('button', {
      name: 'Recheck subscriptions',
    });
    const button = screen.getByRole('button', { name: 'Delete my account' });
    fireEvent.click(
      screen.getByLabelText(/I understand this permanently deletes/),
    );
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(auth.deleteUser).not.toHaveBeenCalled();
    fireEvent.click(retry);
    await waitFor(() => expect(button).toBeEnabled());
  },
);
