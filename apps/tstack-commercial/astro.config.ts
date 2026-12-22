import { defineConfig } from "astro/config";
import nimbus, {
  defineConfig as defineNimbusConfig,
} from "@cloudflare/nimbus-docs";
import { site } from "./src/site";
import { en } from "./src/i18n/en";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  site: site.url,
  trailingSlash: "always",
  vite: { plugins: [tailwindcss()] },
  markdown: {
    smartypants: false,
    shikiConfig: { themes: { light: "github-light", dark: "github-dark" } },
  },
  redirects: {
    "/home": "/",
    "/landing": "/",
    "/pricing": site.repository,
    "/choose-plan": site.repository,
  },
  integrations: [
    nimbus(
      defineNimbusConfig({
        site: site.url,
        title: site.name,
        description: site.description,
        locale: en.locale,
        search: false,
        sidebar: {
          items: [
            { label: en.docs.overview, link: "/docs/" },
            { autogenerate: { collection: "guides" } },
          ],
        },
      }),
    ),
  ],
});
