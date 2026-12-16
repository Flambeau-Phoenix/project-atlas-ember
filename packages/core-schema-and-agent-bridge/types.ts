export const artifactKinds = ["folder", "note", "design", "spec", "task", "visual", "office", "plan", "decision", "handoff", "record"] as const;
export const artifactStatuses = ["draft", "in-review", "approved", "done", "archived"] as const;
export const charterStatuses = ["exploring", "active", "paused", "shipped"] as const;
export const phaseStatuses = ["pending", "active", "done", "dropped"] as const;
export const recordGates = ["win", "decision", "commitment", "session"] as const;
export type Kind = typeof artifactKinds[number];
export type Status = typeof artifactStatuses[number];
export type CharterStatus = typeof charterStatuses[number];
export type PhaseStatus = typeof phaseStatuses[number];
export type RecordGate = typeof recordGates[number];
export type Charter = { purpose: string; function: string; strategy: string; repoPath: string; status: CharterStatus };
export type Phase = { id: string; title: string; status: PhaseStatus; summary: string };
export type Project = {
  id: string; title: string; description: string; createdAt: string; artifactCount?: number;
  charter?: Charter; activePlanId?: string | null;
};
export type Asset = { id: string; name: string; file: string; size: number; type: string };
export type Artifact = {
  id: string; projectId: string; parentId: string | null; kind: Kind; title: string;
  labels: string[]; status: Status; revision: number; links: string[]; updatedAt: string;
  summary?: string; order?: number; assets?: Asset[]; file: string;
  phases?: Phase[]; gate?: RecordGate; next?: string; blockers?: string;
  planId?: string | null; phaseId?: string | null; owner?: string; dependsOn?: string[];
};
export type ScratchNote = { id: string; projectId: string; title: string; body: string; updatedAt: string; promotedTo: string | null };
export type Brief = {
  projectId: string; title: string; markdown: string; charter: Charter; activePlanId: string | null;
  phaseId: string | null; handoffId: string | null; truncated: boolean;
};
export type NodeKind = "client" | "service" | "queue" | "worker" | "storage" | "external";
export type GraphNode = { id: string; title: string; kind: NodeKind; subtitle: string; x: number; y: number; labels: string[]; links: string[] };
export type GraphEdge = { id: string; source: string; target: string; label: string; labels: string[]; links: string[] };
export type Graph = { projectId: string; revision: number; updatedAt: string; nodes: GraphNode[]; edges: GraphEdge[] };
export type Incoming = { id: string; title: string; kind: Kind; source: "Markdown" | "Frontmatter" };
export type GraphRef = { id: string; title: string; kind: "node" | "edge"; anchor?: string };
export type DocumentRecord = { meta: Artifact; body: string; frontmatter: string; etag: string; incoming: Incoming[]; graphRefs: GraphRef[] };
export type Snapshot = {
  projects: Project[]; project: Project | null; artifacts: Artifact[]; labels: string[];
  doc: DocumentRecord | null; graph: Graph | null; warnings: string[]; mode: "local" | "preview";
};
export type Event = {
  id: string; projectId: string; entity: "artifact" | "graph" | "project"; entityId: string; title: string;
  action: string; actor: string; at: string; revision: number; before?: string | null; after?: string; diff?: string; canRestore?: boolean;
};
export type FilePreview = { mode: "image" | "text" | "table"; text?: string; rows?: string[][]; details: string; truncated?: boolean };
export type GitState = {
  available: boolean; initialized: boolean; client: string; version?: string; branch?: string; branches?: string[];
  changes?: { index: string; worktree: string; path: string }[];
  commits?: { id: string; short: string; title: string; author: string; date: string }[];
  remote?: string; endpoint?: string; binary?: string; diagnostic: string;
};
export type ForgejoRepo = {
  id: number; name: string; fullName: string; owner: string; description: string;
  htmlUrl: string; sshUrl: string; cloneUrl: string; defaultBranch: string;
  private: boolean; updatedAt: string; stars?: number; openIssues?: number;
};
export type ForgejoReposResult = {
  connected: boolean; baseUrl: string; repos: ForgejoRepo[]; error?: string;
};
export type TemplateArtifact = {
  id: string; title: string; kind: Kind; parentId: string | null;
  labels: string[]; status: Status; summary?: string; body: string;
};
export type ProjectTemplate = {
  id: string; name: string; description: string; category: string; builtIn?: boolean;
  artifacts: TemplateArtifact[]; nodes?: GraphNode[]; edges?: GraphEdge[];
};
export type HindsightBank = { bankId: string; name: string; mission: string };
export type HindsightBanksResult = {
  connected: boolean; apiUrl: string; controlUrl: string; needsToken: boolean; banks: HindsightBank[]; error?: string;
};
export type ScanFolder = { path: string; name: string; depth: number; fileCount: number; ignored: boolean };
export type ScanExtension = { ext: string; count: number; ignored: boolean };
export type ScanResult = {
  root: string; totalFiles: number; truncated: boolean; hasEmberIgnore: boolean;
  folders: ScanFolder[]; extensions: ScanExtension[];
};
export type ContextGraphPreview = {
  root: string; scannedFiles: number; moduleCount: number; edgeCount: number;
  nodes: GraphNode[]; edges: GraphEdge[]; applied?: boolean; graph?: Graph;
};
export type LlmProvider = { id: string; name: string; baseUrl: string; hasApiKey: boolean; models: string[]; resolvedModels?: string[]; resolvedAt?: string; isDefault: boolean; headerNames: string[]; sendSessionHeader: boolean };
export type LlmRoute = { id: string; label: string; providerId: string; model: string };
export type ChatDock = "hidden" | "bubble" | "open";
export type WidgetComponentKind =
  | "header"
  | "metric"
  | "progress"
  | "checklist"
  | "kv-list"
  | "badge-row"
  | "callout"
  | "markdown"
  | "table"
  | "timeline"
  | "code"
  | "sparkbar"
  | "countdown"
  | "button-bar"
  | "divider"
  | "spacer";
export type WidgetTone = "carbon" | "amber" | "molten" | "emerald" | "sky" | "violet";
export type WidgetBlock = {
  id: string;
  kind: WidgetComponentKind;
  label?: string;
  kicker?: string;
  value?: string;
  delta?: string;
  trend?: "up" | "down" | "flat";
  current?: number;
  max?: number;
  tone?: WidgetTone;
  text?: string;
  lang?: string;
  targetDate?: string;
  items?: Array<Record<string, unknown> | string>;
  rows?: string[][];
};
export type WidgetBlueprint = {
  id: string;
  name: string;
  description: string;
  category: string;
  tone: WidgetTone;
  defaultWidth: number;
  defaultHeight: number;
  mode: "composed" | "imported";
  builtIn?: boolean;
  blocks: WidgetBlock[];
  sourceCode?: string;
  safeHtml?: string;
};
export type WorkspaceSettings = {
  endpoint?: string;
  forgejoUrl: string;
  hasForgejoToken: boolean;
  hubUrl: string;
  hindsightUrl?: string;
  hindsightControlUrl?: string;
  hasHindsightToken?: boolean;
  llmBaseUrl?: string;
  llmModel?: string;
  hasLlmApiKey?: boolean;
  llmProviders?: LlmProvider[];
  llmRoutes?: LlmRoute[];
  activeRouteId?: string;
  chatDock?: ChatDock;
  pinnedProjects: string[];
  layout?: { tree: boolean; inspector: boolean; side: "left" | "right"; treeSize: number; dockSize: number };
};
