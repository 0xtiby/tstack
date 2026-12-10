import * as cloudflare from "cloudflare:workers";
import type { WebsiteEnv } from "../alchemy.run";

export const env = new Proxy({} as WebsiteEnv, {
  get(_, key: keyof WebsiteEnv) {
    return (cloudflare.env as WebsiteEnv)[key];
  },
});
