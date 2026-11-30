# Development and validation

Run all commands from the repository root.

pnpm 11.18.0 is the default package manager, pinned by `packageManager` in `package.json`. Use `pnpm install --frozen-lockfile` after checkout. `pnpm-lock.yaml` is the sole repository lockfile; dependency changes update it with pnpm. `pnpm-workspace.yaml` allows the pinned esbuild build script, disables optional fsevents builds and rejects unreviewed dependency builds. npm's `allowScripts` remains available for npm users; consumer acceptance validates pnpm installations.

For a persistent `fdg` command, follow [global installation and Git Bash PATH configuration](operations.md#global-installation-and-git-bash). After rebuilding the tarball, reinstall it to update the global command; use `--force` when retaining the same package version. Packing an archive and initializing an instance are separate operations.

HTML extraction uses the existing `jsdom` dependency and standard DOM queries. Source adapters parse inert fragments, load the DOM lazily and share its fragment document; only Readability extraction and developer checks allocate full windows, which they close after use. This removes `cheerio`, its `encoding-sniffer` dependency and the deprecated `whatwg-encoding` from consumer installs without npm root-only overrides. jsdom still uses the separate `html-encoding-sniffer` package.

Fragment parsing keeps descendant elements such as metadata, articles and headings, but drops the `html`, `head` and `body` wrappers and their attributes. Nested `template.content` is a separate tree outside descendant queries and text extraction. Adapters must query descendant elements and confine mutations to their returned fragment. A caller needing document-level structure must use a full `JSDOM` window and close it after use. Known plain text from JSON, XML or DOM `textContent` receives whitespace normalization without HTML reparsing; HTML snippets are parsed separately. Readable text extraction walks the DOM without cloning or mutating it, retaining spaces between text blocks. Hacker News JSON `title` and `text` fields contain HTML under the [official API contract](https://github.com/HackerNews/API#items), so they are decoded once as HTML.

RSS titles and untyped Atom text retain literal markup characters. Atom HTML and XHTML constructs are decoded according to their declared type; XHTML preserves mixed text order, namespace-prefixed elements and literal escaped markup.

Source module boundaries are documented in [Architecture](architecture.md) and enforced by `pnpm run check:architecture`. Each module exposes named public entries; new cross-module dependencies must satisfy `src/modules.json`. The worker handshake has a separate small dependency budget.

Tests mirror the source modules under `tests/agent/`, `tests/content/`, `tests/instance/`, `tests/platform/`, `tests/publishing/`, `tests/runs/`, `tests/sources/`, `tests/storage/` and `tests/ui/`. Cross-module and CLI behavior lives in `tests/integration/` and `tests/e2e/`; reusable fixtures and deliberate raw database access belong in `tests/support/`. `pnpm test` discovers test files recursively. To select cases across the suite, use `pnpm test --test-name-pattern="pattern"`.

`pnpm run build` checks architecture and the generated configuration schema, removes the previous `dist/` tree and compiles. Removing stale output is required after source moves so `pnpm pack` cannot include obsolete flat modules. `pnpm run schema` regenerates the single v3 schema at `resources/schemas/feedgarden.v3.json`; setup and upgrade copy that same input schema into instances. The frozen v2 schema remains an editor aid for the retained legacy configuration. `pnpm run test:package` validates the freshly built archive; it does not build implicitly. Development and CI use Node 26 from `.nvmrc`. Node 24.12+ on 24.x remains allowed by `engines` on a best-effort basis, with no dedicated tests or CI. `pnpm test --suite=package` discovers every test in agent, e2e, instance, platform, publishing, runs and storage.

Verification commands default to the isolated v3 `feedgarden.development.jsonc` and accept `--config FILE`; their evidence defaults to `<stateDir>/validation/`. `FEEDGARDEN_VALIDATION_DIR` explicitly overrides that location. Database-backed fixtures select an independent storage root, including their Agent workspaces; they must never open the production database. `verify:clippings` and `verify:footer` use the same evidence resolver.

`verify:collect` reuses the selected configuration's Twitter installation when checking X, while collection evidence and database state remain isolated.

## Relation evaluation

Run `pnpm run eval:relations` for offline candidate counts, batch counts and serialized input sizes against the frozen corpus. It accepts `--mode=baseline|candidate|both` and `--output=FILE`. Corpus hashes are checked before evaluation. The frozen baseline under `tests/support/fixtures/` is evaluation code only. Character counts exclude instruction/tool overhead, responses and retries; they are not measured token usage.

`pnpm run eval:relations:live --model=provider/model` explicitly makes paid model calls through the configured local OpenCode account. It uses three labeled synthetic cases, compares padded and compact evidence, and records verdicts, attempts and provider usage in `.local/validation/relations-live/results.json`. `--output=DIR` selects another isolated destination. The harness has a 24-call daily cap and reuses its saved task cache; a fresh output directory starts a fresh comparison. It runs independently of the ordinary `relations.enabled` generation flag. Treat its small sample as a regression check, not a quality benchmark.

## Pinned theme changes

Developer `verify:scale` and `dev:site:build` use the root Gemfile/Gemfile.lock. Consumer publication uses the identical trusted copies in resources/ui. Run `bundle install` after checkout. Implement reusable theme changes upstream, publish and verify the gem, then update the exact version and run `bundle update jekyll-obsidian-site`. Commit both dependency files with Windows and Linux platforms. Builds use frozen Bundler resolution and precompiled gem assets; they do not clone the theme or run its frontend toolchain.

## Local Clippings validation

Clippings uses shared-content and Web Clipper support from the pinned `jekyll-obsidian-site` 0.3.4 release, including `published`/`source`, directory tags, published Markdown image URLs and the footer API.

Both verifiers default to the frozen published dependency in `Gemfile` and `Gemfile.lock`; they need no theme checkout or personal-site directory. CI runs them for every non-docs change and retains their screenshots, exports and result records with the visual-validation artifact.

For future theme upgrades, publish and verify the upstream gem first, then update both dependency files. Validate a clean checkout without `.references/` or a local theme gem: run `pnpm run build`, `pnpm test`, `pnpm run dev:site:build`, `pnpm run test:visual`, `pnpm run verify:scale`, both verifiers, and the fixture visual check below. Require the full PR CI job before merging.

```sh
pnpm run verify:clippings
pnpm run verify:footer
```

For upstream development, explicitly select a local package. The upstream checkout also pins pnpm 11.18.0:

```powershell
Push-Location .references/jekyll-obsidian/website
pnpm run build
bundle exec ruby scripts/package.rb --skip-assets
Pop-Location
pnpm run verify:clippings --gem .references/jekyll-obsidian/pkg/jekyll-obsidian-site-0.3.4.gem
```

The package filename uses the upstream checkout's version; adjust it if that version changes. The local artifact is identified by its SHA-256, not treated as a new published release. Published-mode results instead record the locked version and bundle SHA-256. The verifier installs it into a fresh gem home under `.local/feedgarden/state/validation/clippings/run-*/`, reusing installed runtime dependencies without downloading or replacing the normal theme. It builds a copy of the current content and a 52-clipping fixture, runs desktop/mobile checks in both languages, and saves screenshots, Markdown exports and `results.json`. Existing site browser checks run against the real-content copy as well. No production database is opened, no collected content is rendered, and nothing is published. The real-content check accepts an empty or populated Clippings tab; the synthetic fixture exercises pagination and content interactions.

The fixture also covers local inline/reference images, Copy page clipboard content and absolute attachment URLs in exports. The current real article is checked for hosted image loading and absence of requests to its original image host. Run the manual image-fetch and preservation tests with `node --import tsx --test --test-concurrency=1 tests/ui/fetch-clippings.test.ts tests/ui/clippings.test.ts`; see [Clippings](clippings.md#fetch-and-host-images-manually) for usage. Image fetching is never part of the verifier or production build.

## Local sidebar preview

The pinned 0.3.4 release supports `website.navigation.layout: top|sidebar` in both themes. Feedgarden and its consumer template use `sidebar`; the upstream default remains `top`. Preview either layout with the published dependency:

```powershell
pnpm run verify:clippings --navigation-layout sidebar
pnpm run verify:footer --navigation-layout sidebar
$preview = Get-Content .local/feedgarden/state/validation/footer/current.json -Raw | ConvertFrom-Json
pnpm run dev:site:serve --root $preview.builds.'feedgarden-minimal' --baseurl /feedgarden --port 58002
```

Open `http://127.0.0.1:58002/feedgarden/`. Both verifiers accept `--navigation-layout top|sidebar` with the published dependency or an optional `--gem` for upstream development. The override merges into each isolated host copy and preserves other navigation settings. Omitting it keeps the host's configured layout. Both verifiers check the rendered layout against the configuration, then record it under `results.json.navigationLayouts`, keyed by the corresponding `builds` entry. This also supports paired sites with different configured layouts. Receipts identify the published version and bundle SHA-256, or the local gem SHA-256 when selected. These commands leave production configuration, consumer templates, dependency locks and authored content unchanged. See [中文说明](site.zh-CN.md#左侧导航本地预览).

## Footer navigation and two-site previews

`website.footer.links` in `.github/jekyll-obsidian.yml` links to Sinputer's Site. The Chinese override is an explicit full URL. Contacts and navigation are rendered by the upstream theme on every page. The footer API is supported by the pinned 0.3.4 release.

Without `--personal-site`, `verify:footer` validates Feedgarden alone. The optional second host uses its own configuration and content with the same selected theme package. Contact counts, language routes and base paths come from each host configuration; `--port` and `--personal-port` override the preview ports (58002 and 58000).

For paired previews using the published dependency, run:

```powershell
pnpm run verify:footer --personal-site D:/Projects/wowfun.github.io
$preview = Get-Content .local/feedgarden/state/validation/footer/current.json -Raw | ConvertFrom-Json
# Run these in separate terminals; stop any older preview occupying the same port first.
pnpm run dev:site:serve --root $preview.builds.'personal-minimal' --baseurl / --port 58000
pnpm run dev:site:serve --root $preview.builds.'feedgarden-minimal' --baseurl /feedgarden --port 58002
```

Open `http://127.0.0.1:58000/` and `http://127.0.0.1:58002/feedgarden/`. The verifier uses the frozen published bundle by default, copies each site's configured content directory and any imported-document cache, and disables comments and analytics in the copies. An explicit `--gem` installs a local development package in an isolated gem home. It retains each site's configured theme, checks footer URLs on every rendered page before remapping, and saves 1440px/390px, English/Chinese, light/dark screenshots and browser results in `run-*/results.json`. Every generated HTML page must have a footer. Only raw HTML listed by the theme manifest and bare redirect documents are exempt, and the result record lists each exemption. Browser cases cover home, available article/archive pages and actual missing routes: missing routes must return HTTP 404 with the localized header, title and footer. Checks include keyboard focus, touch areas, overflow and toolbar clearance. Upstream compiler, integration and browser tests cover both Minimal and Docs. Feedgarden requires Minimal for favorites and archive visibility rules; forcing its configuration into Docs is unsupported.

Only generated preview HTML maps configured host origins and base paths to the local ports; Jekyll Obsidian continues to link to the live documentation site. Repository configuration keeps production HTTPS URLs. The verifier never opens the production database, renders collected content, edits authored files, upgrades the pinned gem or deploys. These previews are static snapshots; rerun the verifier after source changes.

## Validation commands

`pnpm test` runs test files sequentially so cold CLI/SDK imports and other subprocess fixtures do not compete with parallel test files for their startup budget. Run clean builds, the test suite, package acceptance and UI acceptance sequentially: subprocess tests use `dist/` and copy durable runtimes, so deleting output or running several large copies concurrently can invalidate their timing assumptions. Active-request cancellation still has its separate five-second assertion.

```sh
pnpm run build
pnpm test
pnpm run verify:opencode
pnpm run dev:site:build
pnpm exec playwright install --with-deps --only-shell chromium
pnpm run test:visual
pnpm run verify:scale
FEEDGARDEN_VISUAL_ROOT=.local/feedgarden/state/validation/fixture/.jekyll-obsidian-cache/site FEEDGARDEN_VISUAL_FIXTURE=1 pnpm run test:visual
```

`build` compiles and typechecks the same TypeScript project. Use `pnpm run typecheck` when you only need diagnostics without emitted files. The fixture browser command above uses POSIX environment syntax; in PowerShell, set `$env:FEEDGARDEN_VISUAL_ROOT` and `$env:FEEDGARDEN_VISUAL_FIXTURE` before running `pnpm run test:visual`, then remove both variables. `pnpm run verify:agent` is a separate paid live check, not part of CI.

`pnpm run test:browser` checks the preview dialog helpers after Chromium is installed. These tests live in `tests/browser/`; the ordinary Node test suite runs without a browser installation.

## CI scope and deployment

The Pages workflow keeps two jobs: `build`, then `deploy`. A dependency-free Node script classifies changes before installing JavaScript or Ruby dependencies. The workflow always starts for PRs and pushes to `main`, so documentation changes still receive a completed check.

| Changed files | Validation | Deployment |
| --- | --- | --- |
| Only `docs/**`, `README.md`, `README.zh-CN.md`, `AGENTS.md`, or `THIRD_PARTY_NOTICES.md` | Classification only (`docs`) | None |
| Only `content/**`, optionally mixed with the documentation above | Production site build and production browser checks (`site`) | On `main` after validation |
| Any other path | Compile/typecheck, serial tests, OpenCode acceptance, production site/browser checks, and the 101-item fixture build/browser checks (`full`) | On `main` after validation |
| Manual dispatch | Full validation | Only on `main` |

In particular, topic registries, locale catalogs, theme configuration, dependencies, scripts, tests, workflows and unknown paths require full validation. The OpenCode acceptance keeps its 7000 ms MCP startup delay. Chromium installation uses only the headless shell used by the browser checks; pnpm and Bundler cache their dependency stores.

PR classification compares the PR head with its merge base. Main-branch pushes compare against the latest successful `push` or manual run of this same workflow on `main`, including the deployment result. This carries changes forward when an earlier run failed or was cancelled, even if the latest push only changes documentation. The baseline must be an ancestor of the current commit. Missing or unreadable history, a failed API request, or no eligible baseline in the first 1000 successful runs selects full validation. Renames consider both old and new paths. An empty diff needs classification only.

The build job has read-only Actions access for this history lookup. Its summary records the chosen scope and comparison commits. Deployment requires a successful build and a Pages artifact uploaded by the current run; PRs, non-main manual runs and documentation-only runs cannot deploy. Validation failures block deployment. Full history checkout and cancellation of superseded runs remain enabled.

## Fixtures and evidence

The 101-item bilingual fixture exercises full static build and browser flows. `fixture-planning.json` records its summary/render planning checks before the theme build; `fixture-build.json` is written only after the complete pinned build passes. The upstream index/query tests cover 100,000 records without generating 100,000 full Jekyll pages. `verify:agent` uses real OpenAI RSS items and the configured ACP backend in an isolated database, registry and content tree. It performs no publication. `pnpm run verify:opencode` uses a temporary OpenCode profile, delayed MCP startup and a local simulated model to check inherited selections, tool readiness, probe-session cleanup, all three fixed task contracts and forbidden-tool rejection without paid calls. MCP startup is delayed by 7000 ms per task by default; pass `--mcp-delay-ms 250` for a shorter local check, or combine it with `--command PATH`. CI installs OpenCode 2.0.31 and runs this acceptance script against its local simulated provider. Reusable validation artifacts default to `.local/feedgarden/state/validation/`; set `FEEDGARDEN_VALIDATION_DIR` to choose an evidence directory. Historical refactor notes remain in `.local/notes/1009/`.

## Related documentation

- [Deployment and publishing](deployment.md)
- [Runner operations](operations.md)

## Installable CLI acceptance

`pnpm run build` creates all runtime JavaScript before packing. `pnpm run test:package` requires pnpm, packs with `pnpm pack` and validates a pnpm consumer install with a strict dependency-build policy. It rejects deprecation warnings and exercises default user paths, read-only diagnosis, detached completion, Skill receipts, copied-runtime parsers and a fresh pnpm dlx cache. The consumer install uses pnpm's default linked dependency layout. Package contents exclude test/developer code, source history, private data and reference checkouts. Core dependencies contain neither better-sqlite3 nor DSH; node:sqlite provides storage, and DSH installation is an explicit operation.

The package CI matrix runs Node 26 on Windows, Linux and macOS. All three platforms build and run tarball acceptance; Windows and macOS also run `pnpm test --suite=package`. Pages runs the complete test suite once on Linux for full validation, alongside the existing theme/browser checks. This avoids repeating Linux tests in the package workflow. Both workflows cancel superseded runs on the same ref. Configuring CI does not establish that those remote jobs passed. Record local Node/platform results separately from unrun remote CI, real provider work, push/deployment and registry publication.

`pnpm run verify:ui` exercises consumer export and isolated UI building with a temporary instance, bilingual accepted content and shared Clippings. It uses the bundled trusted template and dependency files, runs the browser checks, and retains screenshots and a receipt under `.local/acceptance/ui/run-*/`. It requires the optional Ruby/Bundler and Chromium dependencies. The existing `verify:clippings` separately checks a copy of the site's current content and its larger fixture.

`tests/e2e/end-to-end.test.ts` uses a simulated ACP peer and a local bare Git repository to verify a complete sync: explicitly saved historical items enter processing, a model quota permits partial publication, and switching the primary model processes only the remaining content. It makes no paid calls or remote pushes. Storage tests cover nested transaction rollback, WAL readers during writes, online backup, search cursor ceilings and interrupted upgrade recovery.
