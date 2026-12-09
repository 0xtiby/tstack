import { en } from "./i18n/en";

export const site = {
  name: "Forma",
  description: en.siteDescription,
  url: process.env.SITE_URL || "http://localhost:4321",
  logo: "/logo.svg",
  socialImage: "/social.png",
  appUrl: "/docs/getting-started/",
  links: [
    { label: en.navigation.features, href: "/#features" },
    { label: en.navigation.pricing, href: "/pricing/" },
    { label: en.navigation.blog, href: "/blog/" },
    { label: en.navigation.docs, href: "/docs/" },
  ],
};
