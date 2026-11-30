# marks

Self-hosted bookmark manager: one Cloudflare Worker (Hono, server-rendered JSX), D1, behind Cloudflare Access. README.md describes what it does and how it is deployed; read it first.

## Commands

```sh
npm run dev      # wrangler dev on :8787, local D1, simulated Access user
npm test         # vitest
npm run check    # wrangler types, then tsc
npm run deploy   # uses wrangler.local.jsonc when it exists
```

Run `npm test` and `npm run check` before calling a change done. For anything that touches a route or a page, also try it against `npm run dev`.

## Principles

- Less is more. Simple and readable beats clever; add a dependency or an abstraction only when it removes more than it adds.
- The right tool for the task. Each piece of work is done where it fits best, not where a rule says everything goes:
  - Pages are rendered on the server and work without JavaScript. That is the default, not a ban on scripts.
  - The browser does what it is better at: drag to reorder, the tag picker, and reading an imported bookmarks file (it has a real HTML parser and no CPU limit, the Worker has neither).
  - The Worker does what only it can: fetching other sites for titles and icons, and deciding what is stored. Rules about data (duplicates, cleaning, tags) stay on the server even when the browser prepares the input.
- When a change is easier or smaller on the other side, move it there and say why in a comment. Prefer deleting the old path to keeping two.
- No client framework, no build step.
- Keep the page weight small. This is a browser start page.

## Rules

- **Private, always.** The first middleware in `worker/index.tsx` rejects every request that Cloudflare Access did not authenticate. There is deliberately no option to turn this off: every visitor can edit and delete. Nothing may be served before it, and no route may bypass it.
- **No Workers static assets.** Asset requests would skip the Worker and with it the Access check. The stylesheet and scripts are imported as text (see `rules` in `wrangler.jsonc`) and served by routes.
- **This repository is meant to be public.** Never commit hostnames, account or database ids, email addresses, API keys, real bookmarks or anything else personal. Personal settings go in `wrangler.local.jsonc` and `.dev.vars`, both ignored by git. Examples and tests use `example.com`.
- **Schema** lives in `worker/schema.ts` and is created by the Worker on first use. Every statement must be idempotent, so a one-click deploy needs no migration. Changing a table means adding a statement that upgrades an existing database.
- **All SQL is in `worker/db.ts`.** Routes call its functions. Keep the number of queries and the CPU time per request low (the free plan caps both); bulk work goes through `json_each` in one statement, as `importAll` and `reorder` do, and large jobs arrive in batches, as the import does.
- **Duplicates** are decided by `normalizeUrl` in `worker/url.ts`. A change there changes which bookmarks count as the same, and existing `url_norm` values would need recomputing.
- **Escaping**: pages are JSX, which escapes for you. Do not build HTML from strings and do not use `dangerouslySetInnerHTML`.
- **State changes are POST** forms or JSON calls. The `csrf()` middleware rejects form posts from other origins.
- **Content security policy**: set for every response in `worker/index.tsx`. No inline scripts and nothing loaded from other origins; a new script or stylesheet is a new route.
- **Content from other sites** (titles, icons) is untrusted. Titles go through JSX; icons are served with a sandboxing CSP and only ever used in `<img>`.
- **Quick notes stay small**: plain text, open or done, nothing else. No editing, titles, tags or markdown; this is not a notes app.
- **The extension stays thin.** `extension/` is plain Manifest V3 for Chromium and Firefox, no build step. It opens `/add?popup=1` like the bookmarklet; the form and every rule about data stay on the server. Try it with `npm run dev` after a change.
- **The tagger is optional.** Every path must work with `ANTHROPIC_API_KEY` unset, and a failed API call must never fail a save.

## Style

- TypeScript, strict. Two space indent, double quotes, semicolons.
- Comments say why, not what. One short comment at the top of each file.
- Plain wording in the interface and the docs. No em dashes anywhere, in code, comments, docs or commit messages.
- New behaviour in `url.ts` gets a test in `test/`. Browser scripts in `worker/static/` have no test runner; try them in a browser, the import against a real export.
