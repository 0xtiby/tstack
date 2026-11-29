// Nimbus continues to own page languages, directions and content collections.
const en = {
  navigation: {
    docs: 'Docs',
    api: 'API reference',
    sections: 'Sections',
    open: 'Open navigation',
    sidebar: 'Sidebar',
    site: 'Site navigation',
    close: 'Close sidebar',
    skip: 'Skip to content',
    edit: 'Edit this page',
    breadcrumb: 'Breadcrumb',
    more: (count: number) => `Show ${count} more path segments`,
    pagination: 'Pagination',
    previous: 'Previous',
    next: 'Next',
    filter: 'Filter…',
    filterLabel: 'Filter navigation',
  },
  search: {
    untitled: 'Untitled',
    label: 'Search',
    documentation: ' documentation',
    dialog: 'Search documentation',
    placeholder: 'Search documentation…',
    idle: 'Type to search…',
    results: 'Results',
    navigate: '↑↓ navigate',
    select: '↵ select',
    close: 'Esc close',
    dev: 'Search is available after a production build.',
    loadFailed:
      'Search could not load. Check your connection and reload the page. If it persists, ask the site owner to rebuild and deploy the search index.',
    pending: 'Searching…',
    empty: 'No results found.',
    unavailable: 'Search is temporarily unavailable.',
  },
  actions: {
    label: 'Page actions',
    updated: 'Updated',
    copy: 'Copy page',
    copied: 'Copied',
    copyFailed: "Couldn't copy",
    markdown: 'Markdown',
    viewMarkdown: 'View as Markdown',
    mcpTitle: 'Copy MCP server URL',
    mcp: 'Copy MCP URL',
    mcpCopied: 'MCP server URL copied',
    mcpFailed: "Couldn't copy the MCP server URL",
    shortcuts: 'Single-key shortcuts',
    darkMode: 'Dark mode',
    dismiss: 'Dismiss banner',
    packageManager: 'Package manager',
    clipboard: 'Copy to clipboard',
    enlarged: 'Enlarged image',
    close: 'Close',
    enlarge: 'Enlarge image',
    enlargeAlt: (alt: string) => `Enlarge image: ${alt}`,
  },
  toc: {
    label: 'On this page',
    title: 'Table of contents',
    jump: 'Jump to section',
    overview: 'Overview',
  },
  aside: { note: 'Note', tip: 'Tip', caution: 'Caution', danger: 'Danger' },
  notFound: {
    title: 'Page not found',
    description: "The page you're looking for doesn't exist.",
    body: "The page you're looking for doesn't exist or has moved.",
    home: 'Back home',
  },
  versions: {
    sibling: (version: string, url: string) =>
      `This is the <strong>${version}</strong> version of the docs and is no longer maintained. The latest version of this page is at <a href="${url}">${url}</a>.`,
    current: (version: string, url: string) =>
      `This is the <strong>${version}</strong> version of the docs and is no longer maintained. See the <a href="${url}">current docs</a> for up-to-date content.`,
  },
  agents: {
    label: 'For AI agents',
    markdown:
      'This page is available in Markdown format. Markdown is recommended for AI consumption. See',
    thisPageOr: 'for this page, or',
    index: 'for the full documentation index.',
    thisPage: 'for this page.',
    see: 'See',
    indexOnly:
      'for the full documentation index. Markdown is recommended for AI consumption.',
  },
};

export type Dictionary = typeof en;
export const dictionaries = { en } satisfies Record<string, Dictionary>;
export type Locale = keyof typeof dictionaries;
export const defaultLocale: Locale = 'en';
export const messages = dictionaries[defaultLocale];
