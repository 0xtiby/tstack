const en = {
  title: 'Welcome to tstack',
  description: 'Welcome to tstack.',
  skip: 'Skip to content',
  home: 'tstack home',
  eyebrow: 'A new beginning',
  heading: 'Welcome to tstack.',
  intro: 'A starting point for what comes next.',
  repository: 'View the repository',
  theme: { label: 'Theme', system: 'System', light: 'Light', dark: 'Dark' },
};

export type Dictionary = typeof en;
export const dictionaries = { en } satisfies Record<string, Dictionary>;
export type Locale = keyof typeof dictionaries;
export const defaultLocale: Locale = 'en';
export const messages = dictionaries[defaultLocale];
