import {
  HttpApiEndpoint,
  HttpApiGroup,
  HttpApiSchema,
  OpenApi,
} from 'effect/http-api';
import {
  CaptureEmail,
  CaptureAccepted,
  CaptureInvalid,
  CaptureForbidden,
  CaptureChallenge,
  CaptureLimited,
  CaptureUnavailable,
} from './email-capture.schema.js';

export class EmailCaptureApi extends HttpApiGroup.make('emailCapture', {
  topLevel: true,
}).add(
  HttpApiEndpoint.post('captureEmail', '/public/email-captures', {
    payload: CaptureEmail,
    success: CaptureAccepted,
    error: [
      CaptureInvalid.pipe(HttpApiSchema.status(400)),
      CaptureForbidden.pipe(HttpApiSchema.status(403)),
      CaptureChallenge.pipe(HttpApiSchema.status(422)),
      CaptureLimited.pipe(HttpApiSchema.status(429)),
      CaptureUnavailable.pipe(HttpApiSchema.status(503)),
    ],
  }).annotate(
    OpenApi.Description,
    'Records an unverified email and explicit versioned consent. Does not create an account or send email. Existing contacts receive the same response.',
  ),
) {}
