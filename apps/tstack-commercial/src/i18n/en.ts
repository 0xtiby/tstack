export const en = {
  locale: "en",
  skipToContent: "Skip to content",
  docs: {
    overview: "Overview",
    description: "TStack documentation is being built.",
    navigation: "Documentation",
    handbook: "TStack",
    eyebrow: "Documentation",
  },
  notFound: {
    title: "Page not found",
    description: "The page you are looking for does not exist.",
    back: "Back to home",
  },
  HomePage: {
    metadata: {
      title: "TStack — The AI Engineering Stack for Coding Agents",
      description:
        "TStack is a free AI engineering stack with public source on GitHub: an engineering harness, an agent-ready Next.js SaaS boilerplate, and a planned Remote Workflow.",
    },
    navigation: {
      logoAlt: "TStack",
      links: [
        { label: "Stack", href: "#stack" },
        { label: "Harness", href: "#harness" },
        { label: "Boilerplate", href: "#boilerplate" },
        { label: "Remote", href: "#remote-workflow" },
        { label: "FAQ", href: "#faq" },
      ],
      blogLabel: "Blog",
      socialLinks: {
        x: {
          label: "Follow TStack on X",
        },
        github: {
          label: "View TStack on GitHub",
        },
      },
      ctaLabel: "Get TStack free",
    },
    logoCloud: {
      title: "Built with tools you already trust",
      items: ["Next.js", "Prisma", "Polar", "Resend", "Tailwind", "Vercel"],
    },
    hero: {
      eyebrow: "Ship better software with agents, not vibes.",
      title: "Ship real software with AI agents, not vibe-coded chaos.",
      description: [
        "TStack is a practical AI engineering stack for developers who want to delegate real work to coding agents without losing engineering discipline.",
        "It gives you a reusable harness for any codebase, an agent-ready SaaS boilerplate for new products, and a path toward running agents on a remote workspace beyond your local IDE.",
      ],
      primaryCta: "Get TStack free on GitHub",
      secondaryCta: "See the stack",
      helperText:
        "The harness and boilerplate are free with public source on GitHub. No account or payment required. Remote Workflow is planned, not yet available.",
      layers: [
        {
          number: "01",
          title: "Engineering Harness",
          description: "Context · standards · skills · review loops",
        },
        {
          number: "02",
          title: "Agent-Ready Boilerplate",
          description: "Next.js · auth · payments · email · storage",
        },
        {
          number: "03",
          title: "Remote Workflow",
          description: "Planned: background agents on your VPS via SSH/WebSSH.",
        },
      ],
    },
    problem: {
      label: "The AI coding trap",
      title:
        "AI agents can write code. That does not mean they know how to ship software.",
      body: [
        "Claude, Cursor, Codex, OpenCode, Pi, and other tools give agents hands inside a codebase. They can read files, edit code, run commands, and open pull requests.",
        "But hands are not enough. Without project context, engineering standards, scoped tasks, validation, and review loops, agents turn speed into chaos.",
      ],
      trapLabel: "vibe-coding-loop",
      trap: "prompt → generate → skim → merge → hope",
      conclusion: "TStack is built for the opposite: structured delegation.",
      bullets: [
        "Vague product intent makes agents guess.",
        "Work jumps straight to implementation while rules stay buried in prompts.",
        "Without tests, review loops, and reusable setup, output is hard to trust or scale.",
      ],
    },
    stack: {
      label: "The TStack model",
      title: "Three layers for agentic software delivery.",
      body: [
        "Agents need more than a better prompt. They need a system around the work.",
      ],
      pillars: [
        {
          title: "Engineering Harness",
          subtitle: "The generic layer",
          description:
            "Install it into an existing project to give agents durable context, coding standards, engineering doctrine, reusable skills, and review/validation loops.",
          useCase:
            "Use it when you already have a codebase and want agents to work with more discipline.",
        },
        {
          title: "Agent-Ready Boilerplate",
          subtitle: "The starting-point layer",
          description:
            "A production-ready Next.js SaaS boilerplate designed to work well with agent workflows from day one.",
          useCase:
            "Use it when you want to start a new product without asking agents to rebuild auth, payments, email, storage, and deployment from scratch.",
        },
        {
          title: "Remote Workflow",
          subtitle: "The delegation layer — planned",
          description:
            "A planned managed path for running CLI agents on a customer-owned VPS, with SSH/WebSSH access, GitHub-synced workspaces, persistent sessions, and human checkpoints.",
          useCase:
            "Planned for when you want agents to keep working beyond your laptop without pretending review and ownership disappear.",
        },
      ],
    },
    included: {
      title: "Available now and planned for TStack",
      description:
        "Free harness, skills, and boilerplate source for existing projects and new products. Remote Workflow is planned and not yet available.",
      comingSoonLabel: "Planned",
      groups: [
        {
          availability: "available",
          title: "Engineering Harness",
          description:
            "A reusable agent-facing harness that gives coding agents project memory, quality rules, and engineering discipline.",
          items: [
            "AGENTS.md as the agent entrypoint",
            "durable product and domain context",
            "project-level coding standards",
            "engineering doctrine for testing, TDD, interfaces, debugging, refactoring, architecture, security review, and data modeling",
            "ADR structure for decisions that should not be lost",
            "installable structure for existing projects",
          ],
        },
        {
          availability: "available",
          title: "Agent Skills / Workflows",
          description:
            "Reusable workflows for the work you actually delegate to coding agents.",
          items: [
            "clarify ideas against project context",
            "write PRDs and break them into vertical issues",
            "triage issues for implementation readiness",
            "implement with TDD",
            "diagnose bugs with a disciplined loop",
            "review PRs and fix review feedback",
            "inspect architecture and refactor safely",
          ],
        },
        {
          availability: "available",
          title: "Agent-Ready SaaS Boilerplate",
          description:
            "A production-ready Next.js SaaS foundation for people who want to start from a real app instead of an empty repo.",
          items: [
            "auth, payments, email, storage, analytics, and deployment paths",
            "type-safe server patterns and feature conventions",
            "pre-launch email capture",
            "rate limiting and safer server-side boundaries",
            "documentation that makes the codebase easier for humans and agents to navigate",
          ],
        },
        {
          availability: "comingSoon",
          title: "Managed Remote Workflow",
          description:
            "Planned, not yet available: a managed setup for running agents on your own remote workspace.",
          items: [
            "VPS setup with SSH-only access",
            "optional Cloudflare WebSSH browser access",
            "CLI coding agents installed on the remote box",
            "GitHub-synced project, docs, and idea folders",
            "tmux/zellij background-agent sessions",
            "Looper-style issue runner for long tasks",
          ],
        },
      ],
    },
    harness: {
      label: "Layer 01 — Engineering Harness",
      title:
        "Give your agents more than tools. Give them an engineering system.",
      body: [
        "Most AI coding tools answer one question: how can the agent operate inside this project?",
        "TStack answers the next one: how should the agent deliver high-quality software?",
        "The harness is generic. It can be used in many kinds of projects because it is not tied to one app framework.",
      ],
      modelLabel: "harness.model",
      model: [
        "Context tells the agent what the project means.",
        "Rules tell the agent what good work looks like.",
        "Skills tell the agent how to work.",
        "Issues tell the agent what to do now.",
      ],
      cards: [
        {
          title: "Project memory",
          description:
            "Durable context files capture product language, business rules, external systems, and decisions so you do not explain the same thing every session.",
        },
        {
          title: "Engineering doctrine",
          description:
            "Testing, TDD, mocking, interfaces, boundaries, security review, debugging, and refactoring rules live in focused docs the agent can load when relevant.",
        },
        {
          title: "Reusable skills",
          description:
            "Common workflows become repeatable: idea clarification, PRD writing, issue breakdown, implementation, debugging, PR review, and safe refactoring.",
        },
        {
          title: "Human checkpoints",
          description:
            "TStack keeps humans in control of intent, scope, acceptance criteria, and merge decisions while giving agents better instructions for execution.",
        },
        {
          title: "Existing-project friendly",
          description:
            "Install the harness into a repo you already have. Replace placeholder context with your actual product language and validation commands.",
        },
        {
          title: "Stack-aware",
          description:
            "Use the harness alone, or pair it with the included boilerplate and, in the future, the planned remote workflow as your agentic development process matures.",
        },
      ],
    },
    workflow: {
      label: "The delivery loop",
      title: "From fuzzy idea to reviewable pull request.",
      body: "Most agent failures start before implementation. The task is vague, the context is missing, and the agent guesses. TStack changes the order of work.",
      steps: [
        {
          title: "Clarify",
          description:
            "Start with the rough idea. The agent helps expose missing decisions, define the smallest useful version, and align the work with product context.",
        },
        {
          title: "Specify",
          description:
            "Turn the clarified idea into a PRD with problem statement, user stories, acceptance criteria, constraints, non-goals, and testing notes.",
        },
        {
          title: "Slice",
          description:
            "Break the PRD into small vertical issues that can be implemented, tested, reviewed, and merged independently.",
        },
        {
          title: "Build with tests",
          description:
            "Use the TDD workflow to implement one behavior at a time: red, green, refactor. The agent works against observable behavior, not vague intent.",
        },
        {
          title: "Review and fix",
          description:
            "Review PRs against project doctrine, not vibes. Then use the fix workflow to address feedback cleanly without unrelated changes.",
        },
        {
          title: "Improve safely",
          description:
            "Inspect architecture, identify friction, and refactor with a safety net. Improvement work stays separate from feature work.",
        },
      ],
    },
    boilerplate: {
      label: "Layer 02 — Agent-Ready Boilerplate",
      title:
        "When you start fresh, start from a codebase agents can actually work in.",
      body: [
        "The harness is generic. The boilerplate is the fast path for new SaaS products.",
        "It gives you a production-ready app foundation with common infrastructure already wired, documented, and organized around clear conventions.",
      ],
      features: [
        {
          title: "Authentication that just works",
          description:
            "Email/password, OAuth, passwordless flows, and wallet-auth paths give new products a serious starting point.",
        },
        {
          title: "Payments without the headache",
          description:
            "Checkout, subscriptions, one-time products, customer portal, webhooks, and access patterns are part of the product foundation.",
        },
        {
          title: "Provider boundaries",
          description:
            "Analytics, email, and storage are kept behind application boundaries so providers can change without rewriting the whole app.",
        },
        {
          title: "Deploy your way",
          description:
            "Use a fast hosted deployment path or self-host when you want more infrastructure control.",
        },
        {
          title: "Launch checkout ready",
          description:
            "Sell access with Polar checkout, success sync, customer portal, and benefit grants already wired.",
        },
        {
          title: "Type-safe everything",
          description:
            "TypeScript-first patterns, validation, and structured feature modules keep the code easier for humans and agents to reason about.",
        },
        {
          title: "Transactional email",
          description:
            "Responsive email templates are ready to customize for auth, account, and product flows.",
        },
        {
          title: "File uploads and storage",
          description:
            "Storage boundaries support profile images, documents, product assets, and future provider swaps.",
        },
        {
          title: "Safer server-side patterns",
          description:
            "Auth endpoints, server actions, redirects, user input, and external service boundaries are treated as production concerns.",
        },
      ],
    },
    remoteWorkflow: {
      label: "Layer 03 — Remote Workflow (planned)",
      title: "Run agents on a remote dev box, not your laptop.",
      body: [
        "The end goal is not to sit in front of an IDE babysitting every agent step.",
        "The planned remote workflow would provide a managed setup for your own VPS. You bring the server. The goal is a setup command for SSH-only access, optional Cloudflare WebSSH, CLI coding agents, and a GitHub-synced workspace for projects, docs, ideas, and issues.",
        "The goal is for agents to keep working in tmux/zellij sessions or through Looper-style issue runs while you disconnect, come back, validate the work, and decide what ships.",
        "The harness, skills, docs, and boilerplate are available free now. The managed remote setup is planned and not yet available.",
      ],
      checkpoints: [
        {
          title: "Agent VPS",
          description:
            "Start from a customer-owned server configured through a TStack setup command for SSH-only access and optional browser access through Cloudflare WebSSH.",
        },
        {
          title: "Synced workspace",
          description:
            "Projects, docs, ideas, and issues stay backed by GitHub so work can move between the remote box and your local machine.",
        },
        {
          title: "Background sessions",
          description:
            "Run CLI agents inside tmux or zellij so long tasks can continue after you disconnect.",
        },
        {
          title: "Issue runner",
          description:
            "Use Looper-style runs to execute split issues with validation checkpoints and a human handoff at the end.",
        },
      ],
    },
    comparison: {
      title: "Prompting an agent vs giving it a stack",
      promptingLabel: "Prompting an agent",
      tstackLabel: "Using TStack",
      rows: [
        {
          prompting: "Start from a vague request.",
          tstack: "Start from clarified context and acceptance criteria.",
        },
        {
          prompting: "Rules live in one overloaded prompt.",
          tstack: "Context, rules, skills, and tasks are separated.",
        },
        {
          prompting: "Agent guesses product and architecture decisions.",
          tstack: "Agent follows project context and documented decisions.",
        },
        {
          prompting: "Tests are often added after the fact or skipped.",
          tstack: "Implementation can follow a test-first workflow.",
        },
        {
          prompting: "PR review depends on human memory.",
          tstack: "Reviews run against explicit engineering doctrine.",
        },
        {
          prompting: "New products begin with repeated setup work.",
          tstack: "New products can start from an agent-ready boilerplate.",
        },
        {
          prompting: "Agent work stays trapped in local chat sessions.",
          tstack:
            "The stack is designed for remote agent work on a GitHub-synced VPS workspace.",
        },
      ],
      quote:
        "The advantage is not asking AI to type more code. The advantage is giving AI a better system to work inside.",
    },
    audience: {
      title:
        "Built for developers who want AI speed without losing engineering discipline.",
      forTitle: "TStack is for you if",
      forItems: [
        "you are an indie hacker or developer shipping products with AI agents",
        "you already use Claude Code, Cursor, Codex, OpenCode, Pi, or similar tools",
        "you want agents to work from specs, issues, tests, and review loops",
        "you want a generic harness you can bring into existing projects",
        "you also want an agent-ready SaaS starter for new products",
        "you want to move toward a safe remote agent workspace on your own VPS",
        "you care about maintainable code, not just impressive demos",
      ],
      notForTitle: "TStack is not for you if",
      notForItems: [
        "you want a magic agent that replaces all engineering judgment",
        "you are not willing to review AI-generated code before merging",
        "you only want a UI template with no process or backend infrastructure",
        "you do not want markdown/project docs as part of your agent workflow",
      ],
    },
    faq: {
      title: "FAQ",
      items: [
        {
          question: "What is TStack?",
          answer:
            "TStack is an AI engineering stack for building real software with coding agents. It combines a generic engineering harness, reusable agent workflows, an agent-ready SaaS boilerplate, and a planned remote agent-workspace workflow.",
        },
        {
          question:
            "Is TStack a harness, a boilerplate, or a remote agent tool?",
          answer:
            "It is a stack. The engineering harness is the generic layer. The boilerplate is the agent-ready starting point for new SaaS products. The remote workflow is the direction for safely running agents on a customer-owned VPS beyond the local IDE.",
        },
        {
          question: "Can I use TStack on an existing project?",
          answer:
            "Yes. The harness is designed to be generic. You can install the agent instructions, docs, and skills into an existing repository and adapt the context to that project.",
        },
        {
          question: "What is available for free?",
          answer:
            "The public GitHub repository contains the TStack harness, agent skills/workflows, documentation, and agent-ready SaaS boilerplate. No account or payment is required. Remote Workflow is planned, not yet available.",
        },
        {
          question: "How do I get TStack?",
          answer:
            "Follow any Get TStack link to the public GitHub repository to browse or clone the public source for free.",
        },
        {
          question: "What stack does the included boilerplate use?",
          answer:
            "The boilerplate is a modern TypeScript SaaS foundation with auth, payments, email, storage, analytics, deployment paths, and conventions that make agent work easier to review.",
        },
        {
          question: "How is this different from other boilerplates?",
          answer:
            "Most boilerplates give you app code. TStack gives you the agentic engineering system around the code: context, standards, skills, issue workflows, implementation loops, review loops, and a path toward remote agent work.",
        },
        {
          question: "How is this different from just using Claude or Cursor?",
          answer:
            "Those tools give agents hands inside your codebase. TStack gives agents a disciplined way to work: clarify, specify, slice, implement, verify, review, and refactor safely.",
        },
        {
          question: "Which coding agents does TStack support?",
          answer:
            "TStack is markdown-first, so the harness can be used by agents that can read repository files and follow instructions. It is designed to work with tools like Claude Code, Codex-style agents, OpenCode, Pi, and Cursor with lightweight adapters where needed.",
        },
        {
          question: "Is the remote workflow included today?",
          answer:
            "No. The harness, docs, core skills, and agent-ready SaaS boilerplate are available free now. The managed remote workflow is planned, not yet available: a setup path for running CLI agents on your own VPS with GitHub sync, SSH/WebSSH access, tmux/zellij sessions, Looper-style issue runs, and human review before merge.",
        },
        {
          question: "Do agents replace code review?",
          answer:
            "No. TStack improves task definition, implementation discipline, and review loops, but you remain responsible for what gets merged.",
        },
      ],
    },
    finalCta: {
      title: "Give your agents the stack they need to ship real software.",
      body: "Stop relying on one-off prompts and vibe-coded output. Give your coding agents project context, standards, workflows, tests, review loops, an agent-ready starting point, and a path toward a managed remote agent workspace.",
      primaryCta: "Get TStack free on GitHub",
      secondaryCta: "See the delivery loop",
    },
    footer: {
      tagline:
        "A practical AI engineering stack for disciplined agentic software delivery.",
      topLabel: "Back to top",
      blogLabel: "Blog",
    },
  },
  FreeAccessCta: {
    title: "Build with TStack",
    description:
      "Get the engineering harness, skills, and agent-ready boilerplate free from the public GitHub repository. No account or payment required.",
    label: "Get TStack free on GitHub",
  },
  SiteNavbar: {
    brandAlt: "tstack",
    brandLabel: "tstack",
    blog: "Blog",
  },
  StopVibeCodingGuidePage: {
    metadata: {
      title: "Get Better Code from AI Agents — TStack",
      description:
        "Get the Stop Vibe Coding guide and learn a practical workflow for clearer context, sharper tasks, and reviewable agent output.",
      openGraphTitle: "Get Better Code from AI Agents",
      openGraphDescription:
        "Download the Stop Vibe Coding guide and learn a practical workflow for clearer context, sharper tasks, and reviewable agent output.",
      twitterTitle: "Get Better Code from AI Agents",
      twitterDescription:
        "Download the Stop Vibe Coding guide and learn how to get clearer, more reviewable code from AI agents.",
    },
    eyebrow: "Free guide for agent-ready software",
    heroTitle: "Stop Vibe coding",
    heroSubtitle: "A Practical Guide to Getting Better Code from AI Agents",
    heroDescription:
      "Learn how to turn AI agents from chaotic autocomplete into delegated engineering partners with clearer context, sharper tasks, and reviewable output.",
    promise:
      "The guide shows the practical workflow shift for getting useful code from agents without losing engineering discipline, maintainability, or human oversight.",
    availabilityNote:
      "Email delivery is not available on this site. Read the public blog for practical guidance.",
    mockupAlt:
      "Book mockup for Stop Vibe Coding: A Practical Guide to Getting Better Code from AI Agents",
  },
  ThemeSelector: {
    light: "Light",
    dark: "Dark",
    system: "System",
    toggleTheme: "Toggle Theme",
  },
  Footer: {
    builtWith: "TStack. All rights reserved.",
    termsOfService: "Terms of Service",
    privacyPolicy: "Privacy Policy",
  },
  NavBar: {
    documentation: "Docs",
    repository: "Get TStack free",
  },
  BlogPage: {
    metadata: {
      title: "Blog — TStack",
      description:
        "Educational notes on building agent-ready software: AI engineering harnesses, delivery workflows, and the discipline behind high-quality agent-assisted code.",
      openGraphTitle: "TStack Blog",
      openGraphDescription:
        "Read practical notes on AI engineering harnesses, background-agent workflows, and building software that agents can change safely.",
      twitterTitle: "TStack Blog",
      twitterDescription:
        "Practical notes on AI engineering harnesses, background-agent workflows, and agent-ready software delivery.",
    },
    title: "Blog",
    subtitle:
      "Educational notes on building agent-ready software: AI engineering harnesses, delivery workflows, and the discipline behind high-quality agent-assisted code.",
    backLabel: "cd ..",
    noPosts: "No posts yet. Check back soon!",
  },
  BlogPostPage: {
    metadata: {
      titleTemplate: "%s — TStack",
    },
    backToBlog: "cd ..",
    notFound: "Post Not Found",
  },
} as const;
