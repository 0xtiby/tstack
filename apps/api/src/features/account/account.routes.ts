import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint";
import * as HttpApiError from "effect/http-api/HttpApiError";
import * as HttpApiGroup from "effect/http-api/HttpApiGroup";
import { Account } from "./account.schema.ts";

export const AccountRoutes = HttpApiGroup.make("account").add(
  HttpApiEndpoint.get("getCurrent", "/account", {
    success: Account,
    error: [HttpApiError.Unauthorized, HttpApiError.ServiceUnavailable],
  }),
);
