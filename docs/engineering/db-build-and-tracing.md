# Ember runtime, DB probe, build tracing, and verification

Concise reference for agents working on production builds, optional PostgreSQL, and deploy traces.

## Architecture

| Surface | Workspace data | PostgreSQL |
| --- | --- | --- |
| Next `dev` / `start` | File store via `preview.mjs` (`EMBER_PREVIEW_ROOT` or `.ember-preview`, optional `sample-workspace` seed) | Optional health probe only |
| `GET /api/workspace/*` | Same preview `Workspace` | No |
| Electron `service.mjs` | User-chosen root; `/healthz` | No |
| Drizzle Kit (`drizzle.config.json`) | Dev/migration tooling only | Local URL in config; not loaded by Next at runtime |

Product persistence is files under project roots (see `src/db/schema.ts` comment). Postgres is not required for projects, artifacts, scratch, handoffs, or the agent bridge.

## Lazy PostgreSQL probe (`src/db/index.ts`)

- No import-time throw; `DATABASE_URL` may be absent during `next build`.
- `getPool()` builds a singleton `pg.Pool` only when `DATABASE_URL` is non-empty.
- `pingPostgres()` runs `select 1` via `pool.query` with bounded timeouts (connection ~4s, query ~3s). Drizzle is not used on the health path.
- `pool.on("error")` swallows background client errors so they do not crash Node.
- Errors are not surfaced to clients; callers map failures to `postgres.status: "unavailable"`.

## Health contract (`GET /api/health`)

Consumers in-repo are documentation/templates only; no code gates workspace features on this route.

| `DATABASE_URL` | HTTP | `ok` | `workspace.status` | `postgres` |
| --- | --- | --- | --- | --- |
| absent/blank | 200 | `true` | `ok` | `{ configured: false, status: "not_configured" }` |
| set, `select 1` OK | 200 | `true` | `ok` | `{ configured: true, status: "connected" }` |
| set, fails/timeout | 200 | `true` | `ok` | `{ configured: true, status: "unavailable" }` |

Core workspace availability stays `ok: true` when Postgres is optional and down. Electron continues to use `/healthz` without Postgres.

## Next file tracing (`next.config.ts`)

- **Includes:** `sample-workspace` fixtures only on `/$` (home `initialWorkspace`) and `/api/workspace/[[...segments]]`. Use `/$` — picomatch `contains` makes a bare `'/'` key match every route (including `/api/health`).
- Catch-all key (escaped): `/api/workspace/\[\[\.\.\.segments\]\]`
- **Includes** are narrowed to `project.json`, `graph.json`, and `artifacts/**` (not `scratch/`, not `files/` attachments).
- **Excludes:** `**/.env*`, `**/.ember-preview/**`, `**/scratch/**`, `**/.ember/**`, `**/release/**`, etc. On Windows, some exclude globs are ineffective after `path.join(dir, pattern)`; prefer narrowed includes and `/*turbopackIgnore: true*/` on runtime `path.join` in `workspace.mjs`, `hub.mjs`, and `preview.mjs`.

Post-build audit: `node scripts/check-nft.mjs` (expects `.next` after `npm run build`).

Observed (2025-12-15):

- `/api/health` trace: no `sample-workspace`, no scratch, no `.env`.
- Home/workspace traces: include fixture artifacts; may still list `release/` or `Ember_Forge_Redesign_Packet/` from Turbopack dynamic-FS warnings — do not ship those trees in standalone images; keep them out of the repo root on CI builders if needed.

## Electron packaging (`electron/package.mjs`)

Bundles `astro-app/dist`, `packages/core-schema-and-agent-bridge`, and `sample-workspace/projects` only. Runtime deps: `zod`, `yaml`, `diff`, `fflate`, `saxes`, `pdf-parse` — no Next, `pg`, or Drizzle in the desktop install tree.

## Dependency overrides (`package.json`)

| Override | Purpose | Verification |
| --- | --- | --- |
| `@esbuild-kit/core-utils` → nested `esbuild@0.25.12` | Drizzle Kit loader chain | `node_modules/@esbuild-kit/core-utils/node_modules/esbuild` version `0.25.12`; `npx drizzle-kit generate` reads `drizzle.config.json` with empty schema (0 tables) |
| `svgo` → pinned `css-select` / `css-what` | Astro SVG pipeline | `npx astro build --root astro-app` completes; `astro-app/dist/ember.svg` present |

`npm audit`: 0 vulnerabilities (regression check).

## Verification matrix (acceptance)

| Check | Command / action | Expected |
| --- | --- | --- |
| Production build | `npm run build` (no `DATABASE_URL` required) | Success; no import-time DB throw |
| Types | `npm run typecheck` | Pass |
| Bridge / file store | `node --test packages/core-schema-and-agent-bridge/bridge.test.mjs` | 11/11 pass; no Postgres |
| Health states | `next start` with env: unset → `not_configured`; bad URL → `unavailable`; local URL → `connected` | `ok: true`, workspace `ok` for all |
| Astro | `npx astro build --root astro-app` | Success |
| Electron | `node electron/package.mjs` | `release/Ember Workspace-*`; no `.env` in staged app tree |
| NFT hygiene | `node scripts/check-nft.mjs` | Health clean; review home/workspace sensitive lines |

## Out of scope here

- Preview agent `local:false` unlock (separate plan).
- MUI X agent overlay.
- Postgres schema migrations or new tables.