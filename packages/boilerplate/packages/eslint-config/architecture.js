import path from 'node:path';

function location(filename) {
  const normalized = filename.replaceAll('\\', '/');
  const match = /^(.*\/(?:apps|packages)\/([^/]+))(?:\/(.*))?$/.exec(
    normalized,
  );
  if (!match) return null;
  return { root: match[1], name: match[2], file: match[3] ?? '' };
}

// Preserve only the checked-in upstream Nimbus components, not arbitrary
// PascalCase names in the docs app or in first-party website components.
const nimbusFiles = new Set([
  'components/ConnectMcp.astro',
  'components/AgentDirective.astro',
  'components/WebMCP.astro',
  'components/Header.astro',
  'components/Logo.astro',
  'layouts/DocsLayout.astro',
  'layouts/BaseLayout.astro',
  ...[
    'collapsible/CollapsibleContent',
    'collapsible/CollapsibleTrigger',
    'collapsible/Collapsible',
    'badge/Badge',
    'banner/Banner',
    'page-actions/PageActions',
    'button/Button',
    'search/SearchTrigger',
    'search/SearchDialog',
    'breadcrumbs/Breadcrumbs',
    'pagination/Pagination',
    'pagination/PaginationLink',
    'pagination/PaginationKey',
    'toc/TOC',
    'toc/MobileTOC',
    'card/Card',
    'dialog/DialogClose',
    'dialog/DialogContent',
    'dialog/Dialog',
    'package-managers/PackageManagers',
    'image-zoom/ImageZoom',
    'sidebar/SidebarGroup',
    'sidebar/SidebarLink',
    'sidebar/SidebarFilter',
    'sidebar/SidebarGroupHeader',
    'sidebar/Sidebar',
    'tabs/TabItem',
    'tabs/TabsList',
    'tabs/TabsContent',
    'tabs/TabsTrigger',
    'tabs/Tabs',
    'theme-toggle/ThemeToggle',
    'switch/Switch',
    'layer-card/LayerCardContent',
    'layer-card/LayerCard',
    'layer-card/LayerCardHeader',
    'link-button/LinkButton',
    'card-grid/CardGrid',
    'aside/Aside',
    'code/Code',
    'steps/Step',
    'steps/Steps',
    'shortcuts/ShortcutsToggle',
  ].map((file) => `components/ui/${file}.astro`),
]);

const sourceFilename = {
  meta: {
    type: 'suggestion',
    schema: [],
    messages: { kebab: 'Custom source filenames must use kebab-case.' },
  },
  create(context) {
    const source = location(context.physicalFilename);
    if (!source) return {};
    const { name, file } = source;
    const framework =
      (name === 'mobile' && file === 'App.tsx') ||
      (name === 'web' && file.startsWith('src/routes/')) ||
      (['website', 'docs'].includes(name) && file.startsWith('src/pages/')) ||
      (name === 'docs' && nimbusFiles.has(file.replace(/^src\//, '')));
    if (framework) return {};
    const basename = path.posix.basename(file);
    if (
      /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)*$/.test(basename)
    ) {
      return {};
    }
    return {
      Program(node) {
        context.report({ node, messageId: 'kebab' });
      },
    };
  },
};

function resolveImport(source, specifier) {
  // Classify source identities, not filesystem existence: .js ESM specifiers
  // name the corresponding TS source, and extensionless feature roots mean index.
  const clean = specifier.split(/[?#]/)[0];
  let resolved;
  if (clean.startsWith('.')) {
    resolved = path.posix.resolve(
      source.root,
      path.posix.dirname(source.file),
      clean,
    );
  } else if (clean.startsWith('@/') && source.name === 'web') {
    resolved = path.posix.resolve(source.root, 'src', clean.slice(2));
  }
  return resolved ? location(resolved) : null;
}

function withoutExtension(filename) {
  return filename.replace(/\.(?:[cm]?[jt]sx?|astro)$/, '');
}

function feature(file) {
  return /^src\/features\/([^/]+)(?:\/|$)/.exec(file)?.[1];
}

function pureApiFile(file) {
  return (
    file === 'src/contract' ||
    file === 'src/lib/http-errors' ||
    /\.(api|schema)$/.test(file)
  );
}

const databaseImport =
  /^(?:bun:sqlite|node:sqlite|better-sqlite3|sqlite3?|kysely|drizzle-orm|@libsql\/client|@prisma\/client|@alchemy\.run\/sql|@effect\/sql[^/]*|effect\/sql)(?:\/|$)/;
const backendImport = /^@tstack\/(?:api|backend)(?:\/|$)/;
const businessImport =
  /^(?:@tstack\/(?:sdk|billing)|better-auth|@polar-sh\/sdk|wagmi|@reown\/[^/]+|@rainbow-me\/[^/]+)(?:\/|$)/;

const importBoundaries = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      frontendFeature:
        'Import another frontend feature through its index.ts entry point.',
      apiFeature:
        'Import another API feature through .api.ts, .schema.ts, .handlers.ts or .lifecycle.ts.',
      backend:
        'Frontend, MCP and SDK code must not import API/backend implementations or database libraries.',
      primitive:
        'Generic web UI primitives must not depend on features or business integrations.',
      pure: 'API contracts and schemas may import only pure contract/schema surfaces and Effect schema/HTTP contract modules.',
    },
  },
  create(context) {
    const source = location(context.physicalFilename);
    if (!source) return {};
    const frontend = ['web', 'mobile', 'website', 'docs'].includes(source.name);
    const consumer = frontend || ['mcp', 'sdk'].includes(source.name);
    const sourceFeature = feature(source.file);
    const pure =
      source.name === 'api' && pureApiFile(withoutExtension(source.file));

    function check(node) {
      const value = node.source?.value;
      if (typeof value !== 'string') return;
      const specifier = value.split(/[?#]/)[0];
      const target = resolveImport(source, specifier);
      const targetFile = target && withoutExtension(target.file);
      const targetFeature = target && feature(target.file);
      const sameWorkspace = target?.root === source.root;
      const report = (messageId) =>
        context.report({ node: node.source, messageId });

      if (
        consumer &&
        (backendImport.test(specifier) ||
          databaseImport.test(specifier) ||
          (target && ['api', 'backend'].includes(target.name)))
      ) {
        report('backend');
        return;
      }
      if (
        frontend &&
        sameWorkspace &&
        targetFeature &&
        targetFeature !== sourceFeature &&
        ![
          `src/features/${targetFeature}`,
          `src/features/${targetFeature}/index`,
        ].includes(targetFile)
      ) {
        report('frontendFeature');
      }
      // Technical host/bootstrap/auth composition is deliberately not a feature.
      if (
        source.name === 'api' &&
        sourceFeature &&
        sameWorkspace &&
        targetFeature &&
        targetFeature !== sourceFeature &&
        !/\.(api|schema|handlers|lifecycle)$/.test(targetFile)
      ) {
        report('apiFeature');
      }
      if (
        source.name === 'web' &&
        source.file.startsWith('src/components/ui/') &&
        (businessImport.test(specifier) ||
          (sameWorkspace &&
            (targetFeature ||
              /^src\/lib\/(?:auth|session|api|billing)(?:[-./]|$)/.test(
                target.file,
              ))))
      ) {
        report('primitive');
      }
      if (pure) {
        const allowed = target
          ? sameWorkspace && pureApiFile(targetFile)
          : /^(?:effect|effect\/http-api(?:\/[^/]+)?|effect\/(?:Schema[^/]*|Brand|Data|Option|Result))$/.test(
              specifier,
            );
        if (!allowed) report('pure');
      }
    }

    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
    };
  },
};

export default {
  'source-filename': sourceFilename,
  'import-boundaries': importBoundaries,
};
