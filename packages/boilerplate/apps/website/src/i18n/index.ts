const en = {
  theme: { label: 'Theme', system: 'System', light: 'Light', dark: 'Dark' },
  navigation: {
    main: 'Main navigation',
    mobile: 'Mobile navigation',
    footer: 'Footer navigation',
  },
  site: {
    tagline: 'A new beginning.',
    description: 'A starting point for your SaaS website.',
    labels: {
      menu: 'Menu',
      app: 'Open app',
      signup: 'Create your account',
      home: 'home',
      features: 'Features',
      pricing: 'Pricing',
      skip: 'Skip to content',
    },
    hero: {
      eyebrow: 'A new beginning',
      title: 'Your next chapter starts here.',
      description:
        'A simple starting point, with room to make it your own. Create an account and take your first step.',
      secondary: 'Explore the features',
      note: 'Your space. Your next step.',
      artwork: 'Small beginnings.\nRoom to grow.',
      artworkCaption: 'A fresh perspective',
    },
    features: {
      eyebrow: 'The essentials',
      title: 'Less friction. More possibility.',
      description:
        'Start with the basics, thoughtfully connected. A clear path from your first visit to your own account.',
      items: [
        {
          title: 'A straightforward start',
          description:
            'Create an account with your email and password, then verify your email with a code.',
        },
        {
          title: 'An account that feels like you',
          description:
            'Update your profile and manage your account settings in one place.',
        },
        {
          title: 'A simpler way back',
          description:
            'Sign in with your password or choose an email code when you return.',
        },
      ],
    },
    pricing: {
      eyebrow: 'A clear starting point',
      description:
        'Review the available plans below. Example offers are marked and cannot be purchased.',
    },
    logosTitle: 'In good company',
    testimonialsTitle: 'In their own words',
    faq: {
      eyebrow: 'Good to know',
      title: 'A few questions, answered.',
      items: [
        {
          question: 'How do I get started?',
          answer:
            'Select “Create your account” to open the app. Choose “New here? Create an account” in the sign-in form, enter your details, and verify your email with the code you receive.',
        },
        {
          question: 'Where can I manage my account?',
          answer:
            'Open the app and sign in to access your account page. You can update your profile and manage your account settings there.',
        },
        {
          question: 'Where can I review the plans?',
          answer:
            'The plans section displays the current catalog. Offers marked as examples are for illustration only and are not available to purchase.',
        },
      ],
    },
    cta: {
      eyebrow: 'Make a start',
      title: 'Good things start with a first step.',
      description:
        'Make space for what comes next. Your account is a place to begin.',
    },
    footer: {
      note: 'A little less noise. A little more possibility.',
      docs: 'Documentation',
      blog: 'Blog',
      support: 'Email support',
      privacy: 'Privacy',
      terms: 'Terms',
    },
  },
  preLaunch: {
    title: 'Pre-launch',
    description:
      'We are preparing our product. New account registration is not open yet.',
    eyebrow: 'In preparation',
    heading: 'A new beginning is taking shape.',
    introduction: 'We are getting ready to share our product with you.',
    availability: 'New account registration is not open yet.',
    existingAccount: 'Already have an account?',
    signIn: 'Sign in',
    capture: {
      heading: 'Stay in the loop',
      submitLabel: 'Get product updates',
      unavailable: 'Email updates are not available here right now.',
    },
    footer: 'In preparation. More to come.',
  },
  capture: {
    updates: 'Product updates',
    heading: 'Stay in the loop',
    submit: 'Keep me updated',
    description:
      'Leave your email for the purpose shown above. No account is created and no confirmation email is sent.',
    email: 'Email address',
    placeholder: 'you@example.com',
    readPrivacy: 'Read our',
    privacy: 'Privacy Policy',
    noScript:
      'Enable JavaScript to send this form. Nothing has been submitted.',
    sending: 'Sending…',
    checking: 'Checking before sending…',
    checkForm: 'Check your email and consent before sending.',
    request: 'Sending your request…',
    success:
      'Thank you. Your request has been received. No confirmation email will be sent.',
    limited: 'Too many requests. Wait one minute before trying again.',
    securityFailed:
      'We could not complete the security check. Please submit again.',
    invalid:
      'Check your email and consent, or reload this form if it has changed.',
    failed: 'We could not save your request. Please try again.',
    networkFailed: 'Connection failed. Please try again.',
    unavailable: 'Email capture is unavailable. Nothing has been submitted.',
    unconfigured: 'This form is not configured yet. Please try again later.',
  },
  pricing: {
    title: 'Plans',
    example: 'Example prices only — not a commercial offer.',
    year: 'year',
    month: 'month',
    view: 'View plans in the app',
    disabled: 'Purchases are not enabled.',
  },
  blog: {
    title: 'Blog',
    pageTitle: (page: number) => `Blog — Page ${page}`,
    description: 'Updates, ideas, and stories from the team.',
    eyebrow: 'From the team',
    articles: 'Articles, newest first',
    author: (name: string) => `By ${name}`,
    tags: 'Tags',
    empty: 'No articles yet. Check back soon.',
    pagination: 'Blog pagination',
    newer: 'Newer articles',
    older: 'Older articles',
    page: (page: number, total: number) => `Page ${page} of ${total}`,
    back: '← Back to blog',
  },
  legal: {
    label: 'Legal',
    dates:
      'Effective date: [EFFECTIVE_DATE] · Last updated: [LAST_UPDATED_DATE]',
    notice: 'Template notice',
    heading: 'Replaceable legal template — not a published legal policy.',
    description:
      "This starter describes the included SaaS foundation, not TStack's own service. The operator must replace all bracketed fields, review the text against their actual product and providers, and obtain appropriate legal advice before publication. It is not legal advice or a compliance guarantee.",
  },
};

export type Dictionary = typeof en;
export const dictionaries = { en } satisfies Record<string, Dictionary>;
export type Locale = keyof typeof dictionaries;
export const defaultLocale: Locale = 'en';
export const messages = dictionaries[defaultLocale];
