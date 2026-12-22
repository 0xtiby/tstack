export const en = {
  locale: "en",
  siteDescription: "A calmer home for your team's next big idea.",
  navigation: {
    features: "Features",
    pricing: "Pricing",
    blog: "Blog",
    docs: "Docs",
    main: "Main navigation",
    footer: "Footer navigation",
    home: (name: string) => `${name} home`,
    skipToContent: "Skip to content",
    getStarted: "Get started",
  },
  footer: {
    tagline: "A little less noise. A lot more possibility.",
    documentation: "Documentation",
    rss: "RSS feed",
    notice: "Example site template.",
  },
  home: {
    title: "Good work starts with a little space",
    eyebrow: "FOR THE WAY YOU WANT TO WORK",
    heading: ["Big ideas.", "Less", "busywork."],
    description:
      "A calmer place to bring your team, plans and projects together. Make room for the work you love.",
    primaryAction: "Find your flow",
    secondaryAction: "Take a look around",
    reassurance: "Your workspace. Your pace.",
    artDescription:
      "Abstract green paper forms around a shared center, representing space for ideas",
    artMonogram: "f",
    artNote: "A little space to do great things.",
    artCaption: "LESS FRICTION. MORE FORMA.",
    introHeading: ["Thoughtfully simple.", "Right from the start."],
    introDescription:
      "No more scattered tabs or lost context. Just a clear view of what you're building, and the people building it with you.",
    featuresEyebrow: "A BETTER EVERYDAY",
    featuresHeading: ["Less in your way.", "More in your", "element."],
    features: [
      {
        number: "01",
        title: "Everything in its place.",
        text: "Give projects, notes and the small details a shared home. Find what matters without the scavenger hunt.",
      },
      {
        number: "02",
        title: "Room to think together.",
        text: "Bring a fresh perspective to a rough idea. Keep decisions close to the work, and everyone on the same page.",
      },
      {
        number: "03",
        title: "A rhythm that feels right.",
        text: "Trade the constant check-in for a clear next step. Make space for focused work and a proper end to the day.",
      },
    ],
    closingEyebrow: "START SOMETHING GOOD",
    closingHeading: ["Your next chapter", "starts with a little space."],
    closingAction: "Explore the plans",
  },
  pricing: {
    title: "Simple plans, room to grow",
    description:
      "Example plans for individuals, teams and growing studios. No checkout or payment integration.",
    eyebrow: "ROOM FOR EVERY CHAPTER",
    heading: ["Small start.", "Big possibilities."],
    introduction:
      "Choose the space that fits. These are example plans, not a live offer.",
    featuredLabel: "TEAM FAVORITE",
    planLabel: "YOUR SPACE",
    interval: "/ person / month",
    notice:
      "All actions open the getting-started guide. No payment is collected.",
    plans: [
      {
        name: "Personal",
        price: "$0",
        description: "A little room for your next idea.",
        features: [
          "One personal workspace",
          "Notes and project boards",
          "Getting-started guides",
        ],
        action: "Start small",
      },
      {
        name: "Team",
        price: "$12",
        description: "Find a shared rhythm, together.",
        features: [
          "Everything in Personal",
          "Shared team projects",
          "Collaborative planning",
        ],
        action: "Make room for your team",
      },
      {
        name: "Studio",
        price: "$29",
        description: "More space for growing ambitions.",
        features: [
          "Everything in Team",
          "Multiple workspaces",
          "Priority support",
        ],
        action: "Explore Studio",
      },
    ],
  },
  blog: {
    title: "Notes on a calmer workday",
    description:
      "Ideas, field notes and small steps toward more thoughtful teamwork.",
    eyebrow: "THE FORMA JOURNAL",
    heading: ["A fresh", "perspective."],
    introduction: "Notes on making room for better work.",
    category: "FIELD NOTES",
    followRss: "Follow along with RSS",
    back: "All field notes",
    feedLinkTitle: (name: string) => `${name} blog`,
    feedTitle: (name: string) => `${name} journal`,
  },
  docs: {
    description: "Forma documentation",
    navigation: "Documentation",
    handbook: "THE HANDBOOK",
    eyebrow: "DOCUMENTATION / FORMA",
    overview: "Overview",
  },
} as const;
