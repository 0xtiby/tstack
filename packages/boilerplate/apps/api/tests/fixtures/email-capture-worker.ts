import type { D1Database } from '@cloudflare/workers-types';
import { D1Layer } from '@alchemy.run/cloudflare/D1/SQL';
import { ConfigProvider, Effect, Layer } from 'effect';
import { HttpApi, HttpApiBuilder } from 'effect/http-api';
import { HttpRouter, HttpServer } from 'effect/http';
import { EmailCaptureApi } from '../../src/features/email-capture/email-capture.api.js';
import {
  EmailCaptureHandlers,
  EmailCaptureCors,
} from '../../src/features/email-capture/email-capture.handlers.js';

// The production feature's actual contract, handlers and CORS, without unrelated
// auth/provider fixtures. The default production test-key prohibition remains.
class PublicApi extends HttpApi.make('tstack').add(EmailCaptureApi) {}
export default {
  async fetch(request: Request, env: { DB: D1Database; CONFIG: string }) {
    const app = HttpRouter.toWebHandler(
      Layer.mergeAll(
        HttpApiBuilder.layer(PublicApi).pipe(
          Layer.provide(EmailCaptureHandlers),
        ),
        EmailCaptureCors,
      ).pipe(
        Layer.provide(D1Layer(Effect.succeed(env.DB))),
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromUnknown(JSON.parse(env.CONFIG)),
          ),
        ),
        Layer.provide(HttpServer.layerServices),
      ),
      { disableLogger: true },
    );
    try {
      return await app.handler(request);
    } finally {
      await app.dispose();
    }
  },
};
