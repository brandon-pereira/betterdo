# AGENTS.md

BetterDo is a Yarn workspaces monorepo: `api/` (Hono + Drizzle + Postgres), `app/` (React + Vite PWA), `website/` (Astro). Node 22.14.0 (`.nvmrc`), ESM everywhere.

## Commands

- Dev (all): `yarn start` (runs docker compose + all workspaces)
- Lint: `yarn lint` (per-workspace `eslint . && tsc --noemit`, plus `knip`)
- Lint one workspace: `yarn workspace <api|app|website> lint`
- Test (api only): `yarn workspace api test` (Vitest, watch by default)
- Single test file: `yarn workspace api vitest run tasks.test.ts`
- Single test by name: `yarn workspace api test -t "Default priority is normal"`
- Build: `yarn build:api` / `yarn build:app` / `yarn build:website`
- DB migrate: `yarn migrate` (drizzle-kit push)

## Code Style

- Prettier-enforced: double quotes, semicolons, 2-space indent, 120 print width, no trailing commas, `arrowParens: avoid` (omit parens on single-arg arrows).
- Strict TypeScript. Prefer `interface` for object/prop shapes. Use `import type { ... }` for type-only imports.
- API/Node relative imports MUST use explicit `.js` extensions (nodenext), even in `.ts` files: `import { db } from "../db.js";`.
- App uses path aliases (`@components`, `@hooks`, `@utilities`, `@customTypes`), not deep relative paths.
- Naming: `camelCase` vars/functions, `PascalCase` components/types/interfaces, `use*` hooks (one per file, default export), verb-first service functions (`createTask`).
- Drizzle: `camelCase` TS props → `snake_case` columns; use inferred types (`typeof tasks.$inferInsert`).

## Architecture & Patterns

- API layers: `routes/` (Hono routers, one per resource, default-exported) and `mcp/tools/` → `controllers/` (per-user use cases: resolving "inbox"/smart lists, access checks, notifications; shared by routes and MCP) → `services/` (business logic + DB) → `schema/` (Drizzle) → `db.ts`.
- Controllers throw `ControllerError` (code + HTTP status + message) for expected failures; `handleApiError` turns them into `{ error }` responses and the MCP tools reword them by code. Keep route handlers to validation, input conversion and `c.json`.
- Validate with `zValidator("json", schema, errHandler)`; Zod schemas in `validators/`. Guard routes with `authMiddleware`; get user via `c.get("user")`.
- Errors: routes backed by controllers (lists, tasks) let `ControllerError`s propagate; `handleApiError` (the global `app.onError`, also registered as those routers' `onError`) answers them as `{ error: "..." }` with their status and anything else with a 500. Other routes return `c.json({ error: "..." }, statusCode)` with explicit codes. Log prefix `[api]`. Services `throw new Error(...)` for invariant violations, or a typed error subclass when a controller needs to tell that failure apart (e.g. `TaskPlacementError`).
- App components: own folder with `Component.tsx`, `Component.styles.ts`, `index.ts` barrel.
- App styling uses Linaria (`styled` from `@linaria/react`): zero-runtime, extracted to static CSS, so interpolations must be build-time resolvable. Theme is CSS-variable based (`app/src/theme.ts`): `theme.*` are `var(--...)` refs; `ThemeProvider` writes `LIGHT_VARS`/`DARK_VARS` to the root and sets `data-theme`. Dark mode via `[data-theme="dark"]` + `theme.effects.*` tokens.
- No conditional CSS blocks (use `data-*` selectors) and no `.attrs` (use inline `style`/CSS vars). Prop *value* interpolations and `${Other} { ... }` selectors are supported.

## Testing

- Vitest, files `*.test.ts` in `api/test/`. Explicit imports (`import { describe, test, expect } from "vitest"`) despite `globals: true`.
- Tests run serially (`fileParallelism: false`) against in-memory PGlite; use `test/helpers/createRouter.ts` factory.
- Descriptive names: `describe("Feature API", ...)`, `test("Can be created with valid data", ...)`.
