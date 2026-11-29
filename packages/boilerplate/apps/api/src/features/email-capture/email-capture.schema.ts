import { Schema } from 'effect';

export const CaptureEmail = Schema.Struct({
  email: Schema.String.check(
    Schema.isMaxLength(254),
    Schema.isPattern(/^[^\s@]+@[^\s@]+\.[^\s@]+$/),
  ),
  consent: Schema.Literal(true),
  source: Schema.String.check(Schema.isMaxLength(64)),
  consentVersion: Schema.String.check(Schema.isMaxLength(64)),
  turnstileToken: Schema.optional(
    Schema.String.check(Schema.isMaxLength(2048)),
  ),
});
export const CaptureAccepted = Schema.Struct({
  accepted: Schema.Literal(true),
});
export class CaptureInvalid extends Schema.TaggedError<CaptureInvalid>()(
  'CaptureInvalid',
  { message: Schema.String },
) {}
export class CaptureForbidden extends Schema.TaggedError<CaptureForbidden>()(
  'CaptureForbidden',
  { message: Schema.String },
) {}
export class CaptureChallenge extends Schema.TaggedError<CaptureChallenge>()(
  'CaptureChallenge',
  { message: Schema.String },
) {}
export class CaptureLimited extends Schema.TaggedError<CaptureLimited>()(
  'CaptureLimited',
  { message: Schema.String },
) {}
export class CaptureUnavailable extends Schema.TaggedError<CaptureUnavailable>()(
  'CaptureUnavailable',
  { message: Schema.String },
) {}
