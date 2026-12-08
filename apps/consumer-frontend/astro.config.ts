import { defineConfig } from "astro/config";
import nimbus, {
  defineConfig as defineNimbusConfig,
} from "@cloudflare/nimbus-docs";
import { site } from "./src/site";

export default defineConfig({
  site: site.url,
  trailingSlash: "always",
  integrations: [
    nimbus(
      defineNimbusConfig({
        site: site.url,
        title: site.name,
        description: site.description,
        locale: "en",
        search: false,
        sidebar: {
          items: [
            { label: "Overview", link: "/docs/" },
            { autogenerate: { collection: "guides" } },
          ],
        },
      }),
    ),
  ],
});
