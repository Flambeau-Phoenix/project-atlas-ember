<p align="center">
  <img src="public/ember.svg" alt="" width="104">
</p>

<h1 align="center">Ember Workspace</h1>

<p align="center"><strong>Plan the project. Build the board you actually need.</strong></p>

Ember is a local-first project workbench for notes, plans, architecture, and handoffs. Keep the work in a folder you control. Edit it as Markdown, lay it out on a canvas, or give a coding agent a short brief so the next session can start where the last one left off.

[Quick start](#quick-start) · [Build a widget board](#build-a-widget-board) · [Work with agents](#work-with-agents) · [API reference](docs/workspace-api.md)

![A Blank Widget Canvas with the widget palette open and a code snippet and action checklist arranged side by side.](docs/screenshots/widget-canvas.png)

## Build a widget board

1. In **New Artifact**, choose **Blank Widget Canvas**. Start with an empty board, or write a note and add widgets beside it.
2. Open **Widgets** and click or drag in a sticky note, checklist, decision callout, code snippet, or table. Move and resize each card to fit the board.
3. Need something more specific? Choose **Create Widget**. Combine the built-in blocks, tune them in the inspector, and check the live preview. **Save & Drop on Canvas** places it now; **Save to Library** makes it available to reuse across documents in the same workspace.

The v1 block library is a starting set. For example, a goal card can combine a header, a progress bar, and a checklist without needing a new module.

![Widget Creator Studio building a Goal Progress Card, with the component palette, live preview, inspector, and Save & Drop on Canvas button.](docs/screenshots/widget-creator.png)

## What else is in the workbench?

| View | What you can do |
| --- | --- |
| **Workspace** | Organize artifacts in a searchable tree. Edit Markdown in the live editor or switch to Split or Source. Use `[[` for artifact and architecture links. |
| **Architecture** | Map how parts of the project fit together, link nodes to artifacts, and embed a graph in a document. [See the architecture example](Node-Chart.png). |
| **Files** | Attach and preview images, PDFs, spreadsheets, and Office documents. Previews are read-only; the original files stay intact. |
| **Hub** | Keep the charter, active plan, scratch notes, decisions, and handoffs together. Start a phased plan from **Project Roadmap** in **New Artifact**. |
| **Agent / Agent & Git** | Use Agent Studio for project chat, generate a scoped context bundle for another agent, or review diffs and revisions. Use Git with your existing `origin`, or configure your own Forgejo server. |

<details>
<summary>See the live Markdown editor and New Artifact dialog</summary>

![The live Markdown editor showing an editable table and code block.](docs/screenshots/live-markdown.png)

![New Artifact dialog showing Project Roadmap, Blank Widget Canvas, and the artifact type picker.](docs/screenshots/new-artifact.png)

</details>


## An integrated BYOK Agent to help organize your project worksapce, create design, architecture, and roadmaps for your projects. A widget creator lets you or your agent design the perfectly shaped progress pages. 


![BigLLMchat.png]( Native Agent )
![copilotAgent.png]( smaller agent chat )

## Quick start

From a checkout of this repo on Windows, with **Node.js 22.23.4 or newer**, npm, and [Git for Windows](https://git-scm.com/download/win):

```powershell
npm ci
$env:ASTRO_TELEMETRY_DISABLED = '1'
npx astro build --root astro-app
npx electron .\electron\main.cjs
```

A fresh desktop session uses `$HOME\EmberWorkspace` by default. To choose another folder, open **Workspace settings** and use **Open**. For a disposable workspace populated with examples, run the browser command with `--sample` below.

Ember serves the local app on loopback. The core desktop and local browser workflows use workspace files and don't require PostgreSQL or an internet connection after installation. Optional integrations such as remote Git and model providers need access to their respective services.

<details>
<summary>Run in a browser, develop, or package for Windows</summary>

```powershell
# Serve the built frontend at http://127.0.0.1:4317 with example projects.
node .\electron\local.mjs --workspace .\demo-workspace --sample --port 4317

# Use Astro hot reload and the loopback API at http://127.0.0.1:4321.
node .\electron\local.mjs --dev

# After building Astro, create the unsigned Windows x64 app.
node .\electron\package.mjs --platform win32 --arch x64
```

Use one running service per workspace. Packaged Windows output is under `release/Ember Workspace-win32-x64/`; launch `Ember Workspace.exe`. The hosted Next.js preview cannot open your local workspace or native file dialogs.

</details>

## Work with agents

Start with the brief: project purpose, active plan, open tasks, and the last handoff. Read more only when you need it. Leave the next session a concrete next step and the evidence for what worked.

```powershell
# These examples use the seeded demo workspace from Quick start.
$workspace = (Resolve-Path .\demo-workspace).Path
$cli = '.\packages\core-schema-and-agent-bridge\cli.mjs'
node $cli projects --workspace $workspace
node $cli brief atlas-platform --workspace $workspace
node $cli context atlas-platform --artifact api-design --workspace $workspace
node $cli handoff atlas-platform --next "Review the API draft" --blockers "None" --workspace $workspace
```

For an MCP client, configure `node packages/core-schema-and-agent-bridge/mcp.mjs --workspace <dir> --project <id>` as a local stdio server and call `brief` first. The configured project is a default, not a permission boundary. Use `node $cli --help` for scratch notes, decisions, and repository onboarding. Review generated repo instructions and any hooks before enabling them.

**Keep `.ember/agent.json` private.** It contains the local service URL and bearer token. Don't commit or share it. See the [API and storage reference](docs/workspace-api.md) for authentication, scoped context and revision-safe writes.

## Develop and verify

```powershell
node --test .\packages\core-schema-and-agent-bridge\bridge.test.mjs
npx astro build --root astro-app
```

- [`electron/`](electron/) contains the desktop shell, local service, and packaging.
- [`astro-app/`](astro-app/) contains the Astro frontend and React workbench.
- [`packages/core-schema-and-agent-bridge/`](packages/core-schema-and-agent-bridge/) contains the workspace store, API, CLI, and MCP server.
- [`sample-workspace/`](sample-workspace/) contains example projects and fixtures.
