'use client';

import type { Kind, RecordGate, Status } from '../../../../../packages/core-schema-and-agent-bridge/types';

export interface PlaygroundProject {
  id: string;
  title: string;
  description: string;
  artifactCount: number;
  pinned: boolean;
  charterStatus: 'exploring' | 'active' | 'paused' | 'shipped';
  repoFullName?: string;
  updatedLabel: string;
  recentArtifacts: string[];
  tags: string[];
}

export interface PlaygroundArtifact {
  id: string;
  title: string;
  kind: Kind;
  parentId: string | null;
  status: Status;
  labels: string[];
  revision: number;
  summary: string;
  body: string;
}

export interface PlaygroundRepo {
  id: number;
  name: string;
  fullName: string;
  description: string;
  private: boolean;
  linked: boolean;
  sshUrl: string;
}

export interface PlaygroundTool {
  id: string;
  name: string;
  tag: string;
  group: string;
  description: string;
  url: string;
  status: 'configured' | 'unknown';
}

export interface PlaygroundTask {
  id: string;
  title: string;
  phaseId: string;
  owner: string;
  done: boolean;
}

export interface PlaygroundScratch {
  id: string;
  title: string;
  body: string;
  promotedTo?: string;
}

export interface PlaygroundGateRecord {
  id: string;
  title: string;
  gate: RecordGate;
  what: string;
  revision: number;
}

export const ARTIFACT_KIND_META: Record<Kind, { label: string; desc: string; tag: string }> = {
  folder: { label: 'Folder', desc: 'Group related specifications, plans, and notes', tag: 'container' },
  note: { label: 'Markdown note', desc: 'General engineering documentation & working notes', tag: 'doc' },
  design: { label: 'Design doc', desc: 'System architecture, trade-offs, and topology', tag: 'arch' },
  spec: { label: 'Specification', desc: 'API contracts, schemas, and protocol invariants', tag: 'contract' },
  task: { label: 'Task', desc: 'Actionable engineering work item tied to a phase', tag: 'work' },
  visual: { label: 'Visual asset', desc: 'Diagrams, mockups, and attached imagery', tag: 'media' },
  office: { label: 'Office document', desc: 'Spreadsheets, decks, and PDF reference files', tag: 'file' },
  plan: { label: 'Plan', desc: 'Phased execution roadmap read by humans & agents', tag: 'roadmap' },
  decision: { label: 'Decision', desc: 'Architecture Decision Record (ADR) with rationale', tag: 'adr' },
  handoff: { label: 'Handoff', desc: 'Session continuation state, next steps, and blockers', tag: 'sync' },
  record: { label: 'Context record', desc: 'Milestone gate entry (win, decision, commitment)', tag: 'gate' },
};

export const INITIAL_PROJECTS: PlaygroundProject[] = [
  {
    id: 'atlas-platform',
    title: 'Atlas Platform',
    description: 'Local-first background workflow engine with deterministic revision guards and scoped agent context bundles.',
    artifactCount: 16,
    pinned: true,
    charterStatus: 'active',
    repoFullName: 'ember-org/atlas-platform',
    updatedLabel: 'Updated 12m ago',
    recentArtifacts: ['System Architecture', 'API & Contracts', 'Phase 2 Execution Plan'],
    tags: ['architecture', 'core', 'v2'],
  },
  {
    id: 'ember-core',
    title: 'Ember Core',
    description: 'File-backed workspace schema, loopback bridge HTTP router, MCP server, and Git synchronization.',
    artifactCount: 11,
    pinned: true,
    charterStatus: 'active',
    repoFullName: 'ember-org/ember-core',
    updatedLabel: 'Updated 2h ago',
    recentArtifacts: ['Revision ETag Protocol', 'MCP Tool Contracts', 'Release Checklist'],
    tags: ['bridge', 'mcp', 'schema'],
  },
  {
    id: 'forge-cli',
    title: 'Forge CLI',
    description: 'Zero-dependency command line interface for reading, diffing, and dry-run writing workspace artifacts.',
    artifactCount: 7,
    pinned: false,
    charterStatus: 'shipped',
    repoFullName: 'ember-org/forge-cli',
    updatedLabel: 'Updated yesterday',
    recentArtifacts: ['CLI Flag Spec', 'Dry-Run Diff Format'],
    tags: ['cli', 'dx'],
  },
  {
    id: 'signal-mesh',
    title: 'Signal Mesh',
    description: 'Offline-capable telemetry pipeline and local event replay harness for distributed workers.',
    artifactCount: 9,
    pinned: false,
    charterStatus: 'exploring',
    updatedLabel: 'Updated 3d ago',
    recentArtifacts: ['Transport Benchmarks', 'Backpressure Decision'],
    tags: ['distributed', 'research'],
  },
  {
    id: 'tide-toolkit',
    title: 'Tide Toolkit',
    description: 'Shared developer utilities, template presets, and Markdown lint checks for multi-repo workspaces.',
    artifactCount: 5,
    pinned: false,
    charterStatus: 'paused',
    updatedLabel: 'Updated 6d ago',
    recentArtifacts: ['Template Manifest', 'Starter Blueprints'],
    tags: ['tooling', 'templates'],
  },
];

export const INITIAL_ARTIFACTS: PlaygroundArtifact[] = [
  {
    id: 'overview',
    title: 'Overview',
    kind: 'folder',
    parentId: null,
    status: 'approved',
    labels: ['core'],
    revision: 2,
    summary: 'Project orientation and high-level roadmap.',
    body: '# Overview\n\nOrientation documents for **Atlas Platform**.',
  },
  {
    id: 'design',
    title: 'Design',
    kind: 'folder',
    parentId: null,
    status: 'approved',
    labels: ['architecture'],
    revision: 4,
    summary: 'System topology, contracts, and technical decisions.',
    body: '# Design\n\nArchitectural specifications and topology.',
  },
  {
    id: 'system-architecture',
    title: 'System Architecture',
    kind: 'design',
    parentId: 'design',
    status: 'in-review',
    labels: ['architecture', 'core', 'v2'],
    revision: 7,
    summary: 'Component topology, revision-guarded persistence, and agent context assembly.',
    body: `## Context

Atlas Platform coordinates local-first Markdown specifications, architecture graphs, and coding agent handoffs without requiring an external database.

## Goals & Boundaries

- Preserve canonical Markdown files on disk with deterministic ETag & revision checks.
- Generate bounded context bundles via [[api-design]] and the local CLI bridge.
- Keep visual topology synchronized with [[release-plan]].

## Trade-offs

| Decision | Rationale |
|---|---|
| File-backed artifacts | Zero lock-in, Git-native diffs, instant agent readability |
| Scoped CSS tokens | Preserves isolation for independent overlays |`,
  },
  {
    id: 'api-design',
    title: 'API & Contracts',
    kind: 'spec',
    parentId: 'design',
    status: 'approved',
    labels: ['api', 'backend'],
    revision: 5,
    summary: 'Loopback HTTP endpoints, revision headers, and dry-run diff contract.',
    body: `## Loopback Endpoints

All workspace requests are served under \`/api/workspace\`:

- \`GET /api/workspace/projects\` — list projects & counts
- \`PUT /api/workspace/projects/:id/artifacts/:artifactId\` — revision-guarded write with \`expectedRevision\` and \`dryRun\`
- \`GET /api/workspace/projects/:id/context\` — generate scoped Markdown bundle

See [[system-architecture]] for node topology.`,
  },
  {
    id: 'auth-decision',
    title: 'Loopback Token Rotation',
    kind: 'decision',
    parentId: 'api-design',
    status: 'approved',
    labels: ['security', 'api'],
    revision: 3,
    summary: 'Short-lived workspace bearer tokens rotated on folder switch.',
    body: `## Decision

Write a short-lived loopback token to \`.ember/agent.json\` with owner-only permissions. Never surface raw tokens in UI previews or copy snippets.`,
  },
  {
    id: 'release-plan',
    title: 'Phase 2 Execution Plan',
    kind: 'plan',
    parentId: 'overview',
    status: 'draft',
    labels: ['planning', 'v2'],
    revision: 4,
    summary: 'Phased rollout for Ember Forge design system and workspace shell.',
    body: `## Milestones

1. **Foundation** — Near-black tokens, original geometric brand mark, accessible primitives.
2. **Command Center** — Adaptive Magic Bento landing & collapsible tool dock.
3. **Workbench** — Split Markdown editor, dynamic toolbar, and Living Hub.`,
  },
  {
    id: 'latest-handoff',
    title: 'Session Handoff · Dec 15',
    kind: 'handoff',
    parentId: 'overview',
    status: 'in-review',
    labels: ['sync'],
    revision: 2,
    summary: 'Playground ready for visual review before production propagation.',
    body: `## Next Step

Review the isolated Ember Forge playground across Command Center, Workspace, Hub, and Design System Lab.

## Blockers

None — all 11 bridge tests and TypeScript checks are green.`,
  },
];

export const INITIAL_REPOS: PlaygroundRepo[] = [
  {
    id: 101,
    name: 'atlas-platform',
    fullName: 'ember-org/atlas-platform',
    description: 'Local-first workflow engine and context bridge.',
    private: false,
    linked: true,
    sshUrl: 'ssh://git@forge.local:2222/ember-org/atlas-platform.git',
  },
  {
    id: 102,
    name: 'ember-core',
    fullName: 'ember-org/ember-core',
    description: 'Schema, HTTP router, and MCP bridge server.',
    private: true,
    linked: true,
    sshUrl: 'ssh://git@forge.local:2222/ember-org/ember-core.git',
  },
  {
    id: 103,
    name: 'forge-cli',
    fullName: 'ember-org/forge-cli',
    description: 'Terminal client for revision-guarded writes.',
    private: false,
    linked: true,
    sshUrl: 'ssh://git@forge.local:2222/ember-org/forge-cli.git',
  },
  {
    id: 104,
    name: 'obsidian-sync',
    fullName: 'ember-org/obsidian-sync',
    description: 'Bidirectional Markdown vault bridge for local agents.',
    private: true,
    linked: false,
    sshUrl: 'ssh://git@forge.local:2222/ember-org/obsidian-sync.git',
  },
  {
    id: 105,
    name: 'vector-indexer',
    fullName: 'ember-org/vector-indexer',
    description: 'Incremental AST & Markdown chunker for fast recall.',
    private: false,
    linked: false,
    sshUrl: 'ssh://git@forge.local:2222/ember-org/vector-indexer.git',
  },
];

export const PLAYGROUND_TOOLS: PlaygroundTool[] = [
  { id: 'hub', name: 'Mission Control', tag: 'Control', group: 'Control & Research', description: 'Service overview, MCP & Skill installer', url: 'https://tools.local/mission-control', status: 'configured' },
  { id: 'searxng', name: 'SearXNG', tag: 'Search', group: 'Control & Research', description: 'Private metasearch engine for engineering research', url: 'https://tools.local/search', status: 'configured' },
  { id: 'hindsight', name: 'Hindsight', tag: 'Memory', group: 'Control & Research', description: 'Persistent engineering memory banks & recall', url: 'https://tools.local/hindsight', status: 'configured' },
  { id: 'forgejo', name: 'Forgejo', tag: 'Git', group: 'Git & Review', description: 'Self-hosted repositories, PRs, and CI mirrors', url: 'https://forge.local', status: 'configured' },
  { id: 'mira', name: 'Mira Reviewer', tag: 'PR AI', group: 'Git & Review', description: 'Automated pull request review assistant', url: 'https://tools.local/mira', status: 'unknown' },
  { id: 'hoppscotch', name: 'Hoppscotch', tag: 'API', group: 'Dev & API Tools', description: 'REST, GraphQL, SSE & WebSocket client', url: 'https://tools.local/hoppscotch', status: 'configured' },
  { id: 'it-tools', name: 'IT-Tools', tag: 'Utils', group: 'Dev & API Tools', description: 'JWT, regex, JSON, and encoding utilities', url: 'https://tools.local/it-tools', status: 'configured' },
  { id: 'excalidraw', name: 'Excalidraw', tag: 'Canvas', group: 'Diagrams & Visuals', description: 'Architecture whiteboards and sketches', url: 'https://tools.local/excalidraw', status: 'configured' },
  { id: 'mermaid', name: 'Mermaid Live', tag: 'Diagrams', group: 'Diagrams & Visuals', description: 'Sequence, state, and flowchart editor', url: 'https://tools.local/mermaid', status: 'configured' },
  { id: 'drawdb', name: 'drawDB', tag: 'ERD', group: 'Diagrams & Visuals', description: 'Relational database schema & SQL designer', url: 'https://tools.local/drawdb', status: 'unknown' },
];

export const INITIAL_TASKS: PlaygroundTask[] = [
  { id: 't1', title: 'Audit MUI X overlay & launcher CSS isolation boundaries', phaseId: 'phase-1', owner: 'Workspace', done: true },
  { id: 't2', title: 'Craft original geometric Ember Forge SVG brand assets', phaseId: 'phase-1', owner: 'Workspace', done: true },
  { id: 't3', title: 'Build interactive Magic Bento & Morphing Dialog playground', phaseId: 'phase-2', owner: 'Agent', done: true },
  { id: 't4', title: 'Verify keyboard focus, reduced motion, and contrast across views', phaseId: 'phase-2', owner: 'Workspace', done: false },
  { id: 't5', title: 'Propagate approved Forge components to production shell', phaseId: 'phase-3', owner: 'Agent', done: false },
];

export const INITIAL_SCRATCH: PlaygroundScratch[] = [
  { id: 's1', title: 'Dock clearance check', body: 'Keep the self-hosted tool dock centered at bottom with >=120px right margin so the excluded MUI X agent button never collides.' },
  { id: 's2', title: 'API prefix alignment', body: 'Align Bridge reference modal paths to /api/workspace/projects/... to match api.mjs router.' },
];

export const INITIAL_GATES: PlaygroundGateRecord[] = [
  { id: 'g1', title: 'Scoped [data-ember-forge] CSS token boundary verified', gate: 'decision', what: 'Rejected global :root overrides to preserve MUI X ThemeProvider & .chat-launcher isolation.', revision: 3 },
  { id: 'g2', title: '11/11 core bridge tests & zero npm vulnerabilities confirmed', gate: 'win', what: 'Baseline verified before introducing local Space Grotesk & Geist font bundles.', revision: 2 },
  { id: 'g3', title: 'Two-stage playground approval rollout committed', gate: 'commitment', what: 'Present isolated interactive playground at /forge-playground before mutating production views.', revision: 1 },
];

export const GRAPH_NODES = [
  { id: 'client-app', title: 'Ember Client', kind: 'client', subtitle: 'Next.js / Electron UI', links: ['system-architecture'] },
  { id: 'bridge-api', title: 'Bridge Router', kind: 'service', subtitle: 'Loopback HTTP + MCP', links: ['api-design', 'auth-decision'] },
  { id: 'local-fs', title: 'Workspace FS', kind: 'storage', subtitle: 'Markdown + graph.json', links: ['system-architecture', 'release-plan'] },
];
