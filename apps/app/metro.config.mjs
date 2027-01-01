import { request } from "node:http";
import expo from "expo/metro-config";
import { withUniwindConfig } from "uniwind/metro";

const config = withUniwindConfig(expo.getDefaultConfig(import.meta.dirname), {
  cssEntryFile: "./src/global.css",
});

// Keep the Worker private and serve the app's endpoints on the portal origin.
const port = process.env.ORB_API_PORT;
if (port) {
  const origin = new URL(process.env.EXPO_PUBLIC_API_URL).origin;
  const routes = new Set([
    "GET /api/health",
    "GET /api/account",
    "GET /api/api/auth/get-session",
    "GET /api/api/auth/list-accounts",
    "POST /api/api/auth/link-social",
    "POST /api/api/auth/unlink-account",
    "GET /api/api/auth/list-sessions",
    "POST /api/api/auth/revoke-session",
    "POST /api/api/auth/revoke-other-sessions",
    "POST /api/api/auth/update-user",
    "POST /api/api/auth/delete-user",
    "POST /api/api/auth/sign-up/email",
    "POST /api/api/auth/sign-in/email",
    "POST /api/api/auth/sign-in/social",
    "POST /api/api/auth/change-password",
    "POST /api/api/auth/email-otp/request-password-reset",
    "POST /api/api/auth/email-otp/reset-password",
    "POST /api/api/auth/email-otp/verify-email",
    "POST /api/api/auth/email-otp/request-email-change",
    "POST /api/api/auth/email-otp/change-email",
    "POST /api/api/auth/oauth2/public-client-prelogin",
    "POST /api/api/auth/oauth2/consent",
    "POST /api/api/auth/device/approve",
    "POST /api/api/auth/device/deny",
    "POST /api/api/auth/email-otp/send-verification-otp",
    "POST /api/api/auth/sign-in/email-otp",
    "POST /api/api/auth/sign-out",
  ]);
  const enhance = config.server.enhanceMiddleware;
  config.server.enhanceMiddleware = (middleware, server) => {
    const metro = enhance(middleware, server);
    return (req, res, next) => {
      const review =
        req.method === "GET" &&
        /^\/api\/api\/auth\/device\?user_code=[A-Z2-9]{8}$/.test(req.url);
      if (!review && !routes.has(`${req.method} ${req.url}`)) {
        return metro(req, res, next);
      }
      if (req.method === "POST" && req.headers.origin !== origin) {
        return res.writeHead(403).end();
      }
      const headers = {};
      if (req.headers.accept) headers.accept = req.headers.accept;
      if (req.headers["user-agent"])
        headers["user-agent"] = req.headers["user-agent"];
      if (req.headers["content-type"])
        headers["content-type"] = req.headers["content-type"];
      if (req.method === "POST") headers.origin = `http://localhost:${port}`;
      const cookie = req.headers.cookie
        ?.split(/;\s*/)
        .find((value) => value.startsWith("better-auth.session_token="));
      if (cookie) headers.cookie = cookie;
      const upstream = request(
        {
          host: "127.0.0.1",
          port,
          method: req.method,
          path: req.url.slice(4),
          headers,
        },
        (response) => {
          res.writeHead(response.statusCode, response.headers);
          response.pipe(res);
        },
      ).on("error", () => res.writeHead(502).end());
      req.pipe(upstream);
    };
  };
}

export default config;
