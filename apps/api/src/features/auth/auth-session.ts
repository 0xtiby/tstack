import { APIError, getAuthoritativeSessionFromCtx } from "better-auth/api";
import { en } from "../../i18n/en.ts";

export async function requireRecentAuthentication(
  ctx: Parameters<typeof getAuthoritativeSessionFromCtx>[0],
) {
  const identity = await getAuthoritativeSessionFromCtx(ctx);
  if (!identity)
    throw new APIError("UNAUTHORIZED", {
      code: "UNAUTHORIZED",
      message: en.auth.signInRequired,
    });
  if (!identity.user.emailVerified)
    throw new APIError("FORBIDDEN", {
      code: "EMAIL_NOT_VERIFIED",
      message: en.auth.verificationRequired,
    });
  if (
    Date.now() - new Date(identity.session.createdAt).getTime() >=
    ctx.context.sessionConfig.freshAge * 1000
  )
    throw new APIError("FORBIDDEN", {
      code: "SESSION_NOT_FRESH",
      message: en.auth.reauthenticationRequired,
    });
  return identity;
}
