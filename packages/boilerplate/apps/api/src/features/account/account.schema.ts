import { Schema } from 'effect';

export class User extends Schema.Class<User>('User')({
  id: Schema.String,
  name: Schema.String,
  email: Schema.String,
  emailVerified: Schema.Boolean,
  image: Schema.NullOr(Schema.String),
}) {}

export class Unauthorized extends Schema.TaggedError<Unauthorized>()(
  'Unauthorized',
  { message: Schema.String },
) {}

export class InvalidAvatar extends Schema.TaggedError<InvalidAvatar>()(
  'InvalidAvatar',
  { message: Schema.String },
) {}

export class Forbidden extends Schema.TaggedError<Forbidden>()('Forbidden', {
  message: Schema.String,
}) {}

export class AvatarNotFound extends Schema.TaggedError<AvatarNotFound>()(
  'AvatarNotFound',
  { message: Schema.String },
) {}
