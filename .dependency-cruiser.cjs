/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'domain-has-no-outer-dependencies',
      severity: 'error',
      comment: 'Domain layer must remain pure TypeScript with zero framework, DB, or outer-layer imports.',
      from: { path: '^packages/domain/src' },
      to: {
        path: '^(packages/(application|infrastructure|contracts)|apps/|node_modules/)',
      },
    },
    {
      name: 'application-depends-only-on-domain-and-zod',
      severity: 'error',
      comment: 'Application layer may import packages/domain and validation/type helpers only, never infrastructure, apps, or DB/SDK packages.',
      from: { path: '^packages/application/src' },
      to: {
        path: '^(packages/(infrastructure|contracts)|apps/|node_modules/(drizzle-orm|pg|postgres|hono|better-auth|livekit-server-sdk|@supabase/))',
      },
    },
    {
      name: 'contracts-never-imports-implementation',
      severity: 'error',
      comment: 'Shared wire contracts must never leak DB rows, repositories, or server internals.',
      from: { path: '^packages/contracts/src' },
      to: {
        path: '^(packages/(infrastructure|domain|application)|apps/web|node_modules/(drizzle-orm|pg|postgres|@supabase/))',
      },
    },
    {
      name: 'infrastructure-never-imports-apps',
      severity: 'error',
      from: { path: '^packages/infrastructure/src' },
      to: { path: '^apps/' },
    },
    {
      name: 'web-never-imports-server-layers-or-db',
      severity: 'error',
      comment: 'Browser and UI code talks strictly to apps/api via Hono RPC and packages/contracts.',
      from: { path: '^apps/web/src' },
      to: {
        path: '^(packages/(infrastructure|application|domain)|apps/api/src/(?!index\\.ts$)|node_modules/(drizzle-orm|pg|postgres|@supabase/supabase-js|livekit-server-sdk))',
      },
    },
    {
      name: 'api-routes-never-import-drizzle-directly',
      severity: 'error',
      comment: 'Thin Hono routes dispatch application use cases instead of issuing raw DB queries.',
      from: { path: '^apps/api/src/routes' },
      to: {
        path: '^(packages/infrastructure/src/db|node_modules/(drizzle-orm|pg|postgres))',
      },
    },
    {
      name: 'no-circular-dependencies',
      severity: 'error',
      from: { path: '^(packages|apps)/' },
      to: { circular: true, viaOnly: { dependencyTypesNot: ['type-only'] } },
    },
  ],
  options: {
    parser: 'swc',
    tsPreCompilationDeps: true,
    doNotFollow: { path: 'node_modules' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
    },
    reporterOptions: {
      text: { highlightFocused: true },
    },
  },
};