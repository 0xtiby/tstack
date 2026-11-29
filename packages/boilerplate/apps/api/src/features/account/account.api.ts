import {
  HttpApiEndpoint,
  HttpApiGroup,
  HttpApiSchema,
  OpenApi,
} from 'effect/http-api';
import { StorageUnavailable } from '../../lib/http-errors.js';
import { Schema } from 'effect';
import {
  AvatarNotFound,
  Forbidden,
  InvalidAvatar,
  Unauthorized,
  User,
} from './account.schema.js';

const sessionErrors = [
  Unauthorized.pipe(HttpApiSchema.status(401)),
  StorageUnavailable.pipe(HttpApiSchema.status(503)),
];

export class AccountApi extends HttpApiGroup.make('account', {
  topLevel: true,
}).add(
  HttpApiEndpoint.get('me', '/me', {
    success: User,
    error: [
      Unauthorized.pipe(HttpApiSchema.status(401)),
      StorageUnavailable.pipe(HttpApiSchema.status(503)),
    ],
  }).annotate(
    OpenApi.Description,
    'Returns the current user. Requires a valid Better Auth session cookie.',
  ),
  HttpApiEndpoint.get('getAvatar', '/me/avatar', {
    success: Schema.Uint8Array.pipe(HttpApiSchema.asUint8Array()),
    error: [...sessionErrors, AvatarNotFound.pipe(HttpApiSchema.status(404))],
  }),
  HttpApiEndpoint.post('uploadAvatar', '/me/avatar', {
    payload: Schema.Uint8Array.pipe(HttpApiSchema.asUint8Array()),
    success: HttpApiSchema.NoContent,
    error: [
      ...sessionErrors,
      Forbidden.pipe(HttpApiSchema.status(403)),
      InvalidAvatar.pipe(HttpApiSchema.status(400)),
    ],
  }),
  HttpApiEndpoint.post('removeAvatar', '/me/avatar/remove', {
    success: HttpApiSchema.NoContent,
    error: [...sessionErrors, Forbidden.pipe(HttpApiSchema.status(403))],
  }),
) {}
