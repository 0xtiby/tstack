import { get } from "node:http";
import expo from "expo/metro-config";
import { withUniwindConfig } from "uniwind/metro";

const config = withUniwindConfig(expo.getDefaultConfig(import.meta.dirname), {
  cssEntryFile: "./src/global.css",
});

// Keep the Worker private and serve its health check on the Web portal origin.
const port = process.env.ORB_API_PORT;
if (port) {
  const enhance = config.server.enhanceMiddleware;
  config.server.enhanceMiddleware = (middleware, server) => {
    const metro = enhance(middleware, server);
    return (req, res, next) => {
      if (req.method !== "GET" || req.url !== "/api/health") {
        return metro(req, res, next);
      }
      get({ host: "127.0.0.1", port, path: "/health" }, (response) => {
        res.writeHead(response.statusCode, response.headers);
        response.pipe(res);
      }).on("error", () => res.writeHead(502).end());
    };
  };
}

export default config;
