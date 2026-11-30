import { BetterAuth } from '@alchemy.run/better-auth';
import { expo } from '@better-auth/expo';
import type { BetterAuthOptions } from 'better-auth';
import { APIError } from 'better-auth/api';
import { emailOTP, siwe } from 'better-auth/plugins';
import { Context, Effect, Layer, Redacted } from 'effect';
import { SiweMessage } from 'siwe';
import { getAddress, verifyMessage } from 'viem';
import { generateSiweNonce } from 'viem/siwe';
import { accountDeletionPolicy } from '../features/billing/billing.lifecycle.js';
import { authEmail } from './auth-email.js';

export interface AuthOptions {
  // Omit only in Alchemy deployments to use its state-backed native secret.
  secret?: string | Redacted.Redacted<string>;
  baseURL: string;
  webOrigin: string;
  preLaunch?: boolean;
  socialProviders?: BetterAuthOptions['socialProviders'];
  migrate?: boolean;
  deleteAccountData?: (userId: string) => Promise<void>;
  sendEmail?: (message: ReturnType<typeof authEmail>) => Promise<void>;
}

export const authOptions = (
  options: AuthOptions,
  checkDeletion?: (userId: string, request?: Request) => Promise<void>,
) => ({
  secret: options.secret,
  baseURL: options.baseURL,
  basePath: '/api/auth',
  trustedOrigins: [options.webOrigin, 'tstack://'],
  socialProviders: options.socialProviders,
  // Enforce at the native insertion boundary, including SIWE and indirect
  // creation after a lookup races with account deletion. Never infer an
  // existing identity from a provider email or block existing-user sessions.
  databaseHooks: {
    user: {
      create: {
        async before() {
          if (options.preLaunch)
            throw new APIError('FORBIDDEN', {
              code: 'SIGNUP_CLOSED',
              message: 'New account registration is closed during pre-launch.',
            });
        },
      },
    },
  },
  // A matching email alone must not silently link an OAuth identity. Explicit
  // linking is a separate authenticated account-management operation.
  account: { accountLinking: { disableImplicitLinking: true } },
  user: {
    deleteUser: {
      enabled: true,
      // Native Better Auth checks the password or session freshness first.
      async beforeDelete(user: { id: string }, request?: Request) {
        if (!checkDeletion)
          throw new APIError('SERVICE_UNAVAILABLE', {
            message: 'Account deletion is unavailable.',
          });
        await checkDeletion(user.id, request);
        try {
          if (!options.deleteAccountData)
            throw new Error('Missing account storage');
          await options.deleteAccountData(user.id);
        } catch {
          throw new APIError('SERVICE_UNAVAILABLE', {
            message: 'Account deletion is unavailable.',
          });
        }
      },
      // A second sweep covers uploads finishing during native deletion.
      async afterDelete(user: { id: string }) {
        try {
          await options.deleteAccountData!(user.id);
        } catch {
          throw new APIError('SERVICE_UNAVAILABLE', {
            message:
              'Account deletion could not be fully confirmed. Please contact support.',
          });
        }
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    disableSignUp: options.preLaunch ?? false,
    minPasswordLength: 12,
    requireEmailVerification: true,
    revokeSessionsOnPasswordReset: true,
  },
  // Password registration falls back to requireEmailVerification. Do not send
  // verification mail to a social provider's native placeholder address.
  emailVerification: { sendOnSignIn: true },
  advanced: {
    disableOriginCheck: false,
    disableCSRFCheck: false,
    // Cloudflare supplies this header at public ingress. Never trust a
    // caller-controlled X-Forwarded-For chain for authentication rate limits.
    ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
  },
  session: {
    freshAge: 300,
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: false },
  },
  rateLimit: {
    enabled: true,
    storage: 'database' as const,
    customRules: {
      '/siwe/nonce': { window: 60, max: 3 },
      '/siwe/get-nonce': { window: 60, max: 3 },
      '/siwe/verify': { window: 60, max: 3 },
    },
  },
  plugins: [
    expo(),
    siwe({
      domain: new URL(options.webOrigin).host,
      anonymous: true,
      getNonce: async () => generateSiweNonce(),
      async verifyMessage({ message, signature, address, chainId, cacao }) {
        try {
          const parsed = new SiweMessage(message);
          const now = Date.now();
          return (
            parsed.domain === new URL(options.webOrigin).host &&
            parsed.uri === options.webOrigin &&
            parsed.nonce === cacao?.p.nonce &&
            getAddress(parsed.address) === getAddress(address) &&
            parsed.chainId === chainId &&
            [1, 137, 10, 42161, 8453].includes(chainId) &&
            !!parsed.issuedAt &&
            Number.isFinite(Date.parse(parsed.issuedAt)) &&
            Date.parse(parsed.issuedAt) <= now &&
            !!parsed.expirationTime &&
            Number.isFinite(Date.parse(parsed.expirationTime)) &&
            Date.parse(parsed.expirationTime) > now &&
            Date.parse(parsed.expirationTime) - Date.parse(parsed.issuedAt) <=
              600_000 &&
            (!parsed.notBefore || Date.parse(parsed.notBefore) <= now) &&
            (await verifyMessage({
              address: getAddress(address),
              message,
              signature: signature as `0x${string}`,
            }))
          );
        } catch {
          return false;
        }
      },
    }),
    {
      id: 'await-email-delivery',
      init: () => ({
        context: {
          // The native default catches delivery errors, even without a
          // background handler. Propagate them before acknowledging a send.
          async runInBackgroundOrAwait(promise: Promise<unknown> | void) {
            await promise;
          },
        },
      }),
    },
    emailOTP({
      disableSignUp: options.preLaunch ?? false,
      changeEmail: { enabled: true, verifyCurrentEmail: false },
      overrideDefaultEmailVerification: true,
      otpLength: 6,
      expiresIn: 300,
      allowedAttempts: 3,
      storeOTP: 'hashed',
      resendStrategy: 'rotate',
      rateLimit: { window: 60, max: 3 },
      async sendVerificationOTP({ email, otp, type }) {
        try {
          if (!options.sendEmail) throw new Error('Missing email transport');
          await options.sendEmail(authEmail({ email, otp, type }));
        } catch {
          throw new APIError('SERVICE_UNAVAILABLE', {
            message: 'Email delivery is unavailable. Please try again later.',
          });
        }
      },
    }),
  ],
  migrate: options.migrate ?? false,
});

const makeAuth = Effect.fn('makeAuth')(function* (options: AuthOptions) {
  const deletionCheck = yield* accountDeletionPolicy;
  return yield* BetterAuth(
    authOptions(options, async (userId, request) => {
      // This native Promise callback has no Effect request scope. Alchemy's
      // deferred D1 client must open and release its connection in this check.
      const state = await Effect.runPromise(
        Effect.scoped(deletionCheck(userId)),
      ).catch(() => {
        throw new APIError('SERVICE_UNAVAILABLE', {
          message:
            'Unable to verify subscriptions. Account deletion is unavailable; please retry.',
        });
      });
      if (!state.allowed)
        throw new APIError('CONFLICT', {
          message:
            'Cancel every renewing subscription before deleting your account. No subscription will be canceled automatically.',
        });
      if (
        state.forfeitsRemainingAccess &&
        request?.headers.get('x-confirm-remaining-access-loss') !== 'true'
      )
        throw new APIError('CONFLICT', {
          message:
            'Confirm the immediate and permanent loss of all remaining subscription access before deleting your account.',
        });
    }),
  );
});

export class Auth extends Context.Service<
  Auth,
  Effect.Success<ReturnType<typeof makeAuth>>
>()('api/Auth') {}

export const authLayer = (options: AuthOptions) =>
  Layer.effect(Auth, makeAuth(options));
