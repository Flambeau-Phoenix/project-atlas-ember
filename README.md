<p align="center">
  <img src="public/ember.svg" alt="Ember Workspace logo" width="200">
</p>

<h1 align="center">Ember Workspace</h1>

<p align="center">
  <img alt="Node.js 22.23.4+" src="https://img.shields.io/badge/node-%3E%3D22.23.4-blue.svg">
  <img alt="Astro 7" src="https://img.shields.io/badge/astro-7-blue.svg">
  <img alt="Electron 45" src="https://img.shields.io/badge/electron-45-brightgreen.svg">
  <img alt="Platforms: Windows, macOS, Linux" src="https://img.shields.io/badge/platform-Windows%20%E2%80%A2%20macOS%20%E2%80%A2%20Linux-blue.svg">
</p>

<p align="center">
  <img src="Node-Chart.png" width="760" alt="Ember Workspace Architecture view: a node graph running from Brainstorm to Blueprint to Build, with the Node Inspector and Graph inventory beside it."><br>
  <em>Architecture: map service boundaries, data flows, and the artifacts behind them.</em>
</p>

A local-first project workbench for Markdown artifacts, architecture, files, agents, and Git. The desktop app runs **Electron → Astro + React islands → a Node service bound to `127.0.0.1` → ordinary workspace files**. Use the same Astro workbench in a regular browser without Electron. Neither local mode requires a database or a network connection after installation.

## Quick start (Windows 11 / PowerShell)

Install **Node.js 22.23.4 or newer**, npm, and [Git for Windows](https://git-scm.com/download/win). Run these commands in the project directory:

```powershell
npm ci
$env:ASTRO_TELEMETRY_DISABLED = '1'
npx astro build --root astro-app
npx electron .\electron\main.cjs
```

On first launch, Ember copies the examples to `$HOME\EmberWorkspace`. It opens **Atlas Platform** on the System Architecture design document. Use the project picker to switch to Tide Toolkit or create another project. Use **Workspace settings → Open** to pick a different local folder. An explicit empty folder starts empty; Ember does not migrate or overwrite your existing files.

### Browser, development, and packaging

```powershell
# Serve the built Astro frontend (no Electron). Open http://127.0.0.1:4317.
node .\electron\local.mjs

# Start a separate, explicit workspace and seed examples if it's empty.
node .\electron\local.mjs --workspace .\my-workspace --sample --port 4317

# Astro hot reload + loopback API. Open http://127.0.0.1:4321.
node .\electron\local.mjs --dev

# Or start the Electron shell against the Astro dev server.
npx electron .\electron\main.cjs --dev

# Pack a standalone, unsigned Windows x64 app after building Astro.
node .\electron\package.mjs --platform win32 --arch x64
```

Run one service per workspace. Stop the browser server before using the same workspace in Electron. Packaged output is under `release/Ember Workspace-win32-x64/`; run `Ember Workspace.exe`. Windows may warn about unsigned apps; distribute via your normal signing process. You can also package macOS or Linux builds with the matching target and architecture. Use a native target for release signing and OS-specific verification. The preview hosted by the development platform uses Next.js to mount the **same** UI and file API against a copy of the examples on its own host. It cannot access your Windows filesystem or run native dialogs. Use Astro/Electron for your real workspaces.

## Workbench

| View | Actions |
| --- | --- |
| **Workspace** | Expand the recursive artifact tree; filter by label, status, or type; open multiple tabs; edit Markdown or choose Split for live GFM. `[[` offers artifact/node links. Use the right dock to inspect or edit frontmatter, labels, backlinks, and the revision log. |
| **Architecture** | Follow links in either direction, drag nodes, add/edit nodes and edges, label them, and save the graph. Links support `artifact-id#section`, `artifact-id#L12`, `node:node-id`, `edge:edge-id`, or HTTP(S). Insert `<!-- ember:architecture -->` on its own line in Markdown to embed the project's graph. |
| **Files** | Attach an image, PDF, Word document, spreadsheet, or slide deck (up to 12 MiB). The native dialog is used in Electron; the browser also supports file pickers and dropping a file in the preview pane. View SVG/raster images, CSV/XLSX tables, or extracted DOCX/PPTX/PDF text. PDFs also have a rasterized first-page view. Copy a Markdown attachment link or download the unchanged original. |
| **Hub** | Edit the project charter (purpose, function, strategy), move plan phases, promote scratch notes, and leave handoffs and gate records. This is the same material agents read in the brief. |
| **Agent & Git** | Generate a project, artifact subtree, label, or graph-neighborhood context bundle. Inspect an activity diff and restore the last revision as a new write. Use **Git & Forgejo** to initialize a repo, inspect branches and diffs, stage/commit, link Forgejo repos, and push/pull `origin`. |

**Shortcuts:** Ctrl+K quick open, Ctrl+S save, Ctrl+N create an artifact. Drag the dock dividers to resize the explorer/inspector or use Workspace settings to move or hide them. Layout settings live with the workspace.

Office previews are read-only and bounded: Excel shows the first worksheet, PDFs index the first eight pages of embedded text, and previews do not execute macros, recalculate formulas, or OCR scanned PDFs. Originals retain formatting and can be edited in the native Office application. MDX files are read as Markdown; embedded executable components are not run.

<p align="center">
  <img src="Artifacts.png" width="820" alt="New Artifact dialog with the type picker open, showing artifact kinds such as Folder, Markdown note, Design doc, Specification, Office document, Plan, Decision, Handoff, and Context record."><br>
  <em>New Artifact: 11 artifact kinds, from notes and specs to plans, decisions, and handoffs.</em>
</p>

## Agent bridge

Start the desktop app or Astro loopback service first. The service writes `.ember/agent.json` in the chosen workspace with its current URL and a local bearer token. The CLI picks it up automatically from `$HOME\EmberWorkspace`, the active workspace directory, or `EMBER_WORKSPACE`. **Do not commit or share the descriptor**. It is refreshed when the service restarts or opens another folder.

<p align="center">
  <img src="agent_onboard.png" width="380" alt="Ember Control Panel, Workspace Settings and Tools, Onboarding and API tab: a copyable Agent Onboarding Prompt above the Loopback API reference."><br>
  <em>Workspace settings → Onboarding &amp; API: copy an onboarding prompt for your agent, or browse the loopback API.</em>
</p>

```powershell
$cli = '.\packages\core-schema-and-agent-bridge\cli.mjs'
node $cli projects
node $cli artifacts atlas-platform --label architecture
$doc = node $cli read atlas-platform system-architecture | ConvertFrom-Json
node $cli context atlas-platform --artifact api-design
node $cli context atlas-platform --node api-gateway --depth 1

# Review a diff before saving (edit your changes.md first).
node $cli write atlas-platform system-architecture --input .\changes.md --expected-revision $doc.meta.revision --etag $doc.etag --dry-run
# Remove --dry-run to perform the write. Read the latest revision and merge on HTTP 409.

# File-backed context example: sample-workspace/context-example.md
node $cli context atlas-platform --artifact api-design | Set-Content -Encoding utf8 .\api-context.md
```

Use `node $cli --help` for all commands. The API accepts structured JSON for artifacts and graphs, returns 409 for stale revisions, and supports a non-mutating `dryRun`. Review [the API and storage reference](docs/workspace-api.md) for payloads, anchors, and revision semantics.

Agents should start with the brief, not the full context bundle. The CLI starts the loopback service if it is not already running.

```powershell
node $cli brief atlas-platform
node $cli scratch atlas-platform --title "Working note" --body "What is true so far."
node $cli record atlas-platform --gate decision --title "What was decided" --what "The choice and why."
node $cli handoff atlas-platform --next "The next step" --blockers "None"
node $cli link atlas-platform --repo E:\path\to\repo --harness cursor
```

`ember link` writes a marked block into that repo's `AGENTS.md`. `--harness cursor` also writes `.cursor/mcp.json` and a session-start hook that prints the brief. `--harness claude` writes `.mcp.json` and a Claude Code session hook. Codex and `generic` get the `AGENTS.md` block only. The block never contains the bearer token.

Any MCP client can launch `node packages/core-schema-and-agent-bridge/mcp.mjs --workspace <dir> --project <id>`. The first tool to call is `brief`. `record` is for a verified win, a hard decision, a commitment to a plan, or the end of a substantial session.

<p align="center">
  <img src="Context-Bridge.png" width="760" alt="Agent and Git, Context Bridge tab: scoped context controls on the left, the Context output panel on the right, and Workspace activity below."><br>
  <em>Context Bridge: choose a scope, generate a Markdown bundle for your agent, and review workspace activity.</em>
</p>

## Configure Git & Forgejo

Ember uses standard **Git** (`git` on `PATH`, or a custom executable via `EMBER_GIT_BINARY` / Electron picker) with the standard `origin` remote and integrates directly with your self-hosted **Forgejo** server (`http://192.168.1.230:8105` by default).

1. Open **Settings (⚙️)** on the Ember Home page to configure your Forgejo URL, optional API token (for private repos and remote repo creation), and Mission Control Hub URL.
2. On the Home page, browse live **Forgejo Repos** on the right column and click **Link** to create an Ember project pre-wired to that repo's `origin` remote, or click **+ New Proj** to scaffold from a built-in or custom **Template**.
3. Inside any project's **Agent & Git → Git & Forgejo** tab, initialize Git, stage & commit changes, link a Forgejo repo, and **Pull / Push** directly.

## Verification and layout

```powershell
node --test .\packages\core-schema-and-agent-bridge\bridge.test.mjs
npx astro build --root astro-app
```

Verify the desktop-specific path by opening a folder, attaching a document from the native picker, and selecting a Git binary. In the sample, open **Design → API Design → Authentication**, follow a canvas link in **System Architecture**, preview the PDF/CSV under **Files**, and generate a context bundle from **API Gateway**. Save a small edit and inspect its activity diff and Git status. The integration tests cover exact revision conflicts, outside-file edits with ETags, dry runs, restore, scope filtering, Office indexes, Git changes, and token rotation.

- `electron/` — Electron main/preload, loopback service, development/start and desktop packaging scripts.
- `astro-app/` — Astro configuration and page, interactive React workbench and local styles.
- `packages/core-schema-and-agent-bridge/` — schemas, file store, HTTP handler, Git, Office indexing, CLI, tests.
- `sample-workspace/` — two example projects and reproducible Office/visual fixtures.
- `src/app/` — the platform's browser preview adapter; not used in the local desktop bundle.
