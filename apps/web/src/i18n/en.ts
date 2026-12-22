export const en = {
  locale: "en",
  appName: "TStack",
  pageTitle: "TStack | Web",
  navigation: {
    main: "Main navigation",
    home: "Home",
    health: "API health",
  },
  home: {
    heading: "Web application",
    description: "A starting point for your application.",
  },
  health: {
    title: "API health | TStack",
    heading: "API health",
    description: "Live status from the API, loaded through the generated SDK.",
    status: "Status",
    pending: "Checking API health…",
  },
  pending: "Loading…",
  error: {
    heading: "Something went wrong",
    description: "Please try again.",
    retry: "Try again",
  },
  notFound: {
    heading: "Page not found",
    description: "This page does not exist.",
    back: "Back to home",
  },
} as const;
