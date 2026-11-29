import { messages } from '../i18n';

export interface SiteConfig {
  brand: { name: string; tagline: string };
  metadata: {
    title: string;
    description: string;
    image?: string;
    imageAlt?: string;
  };
  // Set only after replacing the scaffold with your real public site identity.
  identity?: { name: string };
  links: {
    app: string;
    signup: string;
    docs?: string;
    blog?: string;
    supportEmail?: string;
    privacy?: string;
    terms?: string;
  };
  navigation: { label: string; href: string }[];
  labels: {
    menu: string;
    app: string;
    signup: string;
    home: string;
    features: string;
    pricing: string;
    skip: string;
  };
  hero: {
    eyebrow: string;
    title: string;
    description: string;
    secondary: string;
    note: string;
    artwork: string;
    artworkCaption: string;
  };
  features: {
    enabled: boolean;
    eyebrow: string;
    title: string;
    description: string;
    items: { title: string; description: string }[];
  };
  pricing: { enabled: boolean; eyebrow: string; description: string };
  proof: {
    logosTitle: string;
    logos: { name: string; src: string; width: number; height: number }[];
    testimonialsTitle: string;
    testimonials: { quote: string; name: string; role: string }[];
  };
  faq: {
    enabled: boolean;
    eyebrow: string;
    title: string;
    items: { question: string; answer: string }[];
  };
  cta: {
    enabled: boolean;
    eyebrow: string;
    title: string;
    description: string;
  };
  footer: {
    note: string;
    docs: string;
    blog: string;
    support: string;
    privacy: string;
    terms: string;
  };
}

// Local development uses the existing web app. Set PUBLIC_APP_URL when deploying.
const appUrl = import.meta.env.PUBLIC_APP_URL ?? 'http://localhost:3000';

export const site: SiteConfig = {
  brand: { name: 'Your SaaS', tagline: messages.site.tagline },
  metadata: {
    title: 'Your SaaS',
    description: messages.site.description,
    image: '/social.png',
    imageAlt: 'Your SaaS',
  },
  links: {
    app: new URL('/', appUrl).href,
    // Registration lives in the app's unified sign-in / create-account form.
    signup: new URL('/login', appUrl).href,
    blog: '/blog',
    // Replace the legal templates before publication, or point to your policies.
    privacy: '/privacy',
    terms: '/terms-of-service',
    // Add docs and supportEmail only when they exist.
  },
  navigation: [],
  labels: messages.site.labels,
  hero: messages.site.hero,
  features: {
    enabled: true,
    ...messages.site.features,
  },
  pricing: {
    enabled: true,
    ...messages.site.pricing,
  },
  proof: {
    logosTitle: messages.site.logosTitle,
    logos: [],
    testimonialsTitle: messages.site.testimonialsTitle,
    testimonials: [],
  },
  faq: {
    enabled: true,
    ...messages.site.faq,
  },
  cta: {
    enabled: true,
    ...messages.site.cta,
  },
  footer: messages.site.footer,
};
