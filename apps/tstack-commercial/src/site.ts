import { en } from "./i18n/en";
export const site = {
  name: "TStack",
  brandLabel: "tstack",
  description: en.HomePage.metadata.description,
  url: process.env.SITE_URL || "http://localhost:4321",
  logo: "/tstack-logo.png",
  socialImage: "/og.png",
  repository: "https://github.com/0xtiby/tstack",
  documentation: "/docs/",
  x: "https://x.com/0xTiby",
};
