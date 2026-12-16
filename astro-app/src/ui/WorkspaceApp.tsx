'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { createTwoFilesPatch } from 'diff';
import {
  Activity,
  ArrowDownToLine,
  Bot,
  Box,
  Brain,
  ChevronRight,
  Circle,
  CloudOff,
  Code2,
  Columns2,
  FileText,
  Files,
  FolderSearch,
  GitBranch,
  HardDrive,
  History,
  Home,
  LayoutGrid,
  Library,
  Maximize2,
  Network,
  PanelLeft,
  PanelRight,
  PanelsTopLeft,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings2,
  Sparkles,
  SquareTerminal,
  X,
} from 'lucide-react';
import {
  artifactKinds,
  type Artifact,
  type Asset,
  type ChatDock,
  type DocumentRecord,
  type Event,
  type ForgejoRepo,
  type ForgejoReposResult,
  type GitState,
  type Graph,
  type Kind,
  type Project,
  type ProjectTemplate,
  type Snapshot,
  type WorkspaceSettings,
} from '../../../packages/core-schema-and-agent-bridge/types';
import { AgentGitView, type AgentScope } from './AgentGit';
import { EmberChat } from './AgentChat';
import { ArchitectureView, type Selection } from './Architecture';
import { ContextMapperModal } from './ContextMapperModal';
import { DocumentView, Inspector, MetadataDialog, NoDocument, type ViewMode } from './Document';
import { Explorer } from './Explorer';
import { FileView, type AssetSelection } from './Files';
import { HindsightModal } from './HindsightModal';
import { HubView } from './Hub';
import { HomeLanding } from './HomeLanding';
import { HomelabSettingsModal } from './HomelabModal';
import { getSuggestedDocs, type SuggestedDocPreset } from './SuggestedDocs';
import {
  EmberWordmark,
  ForgeChipInput,
  ForgeCombobox,
  ForgeCommandPalette,
  ForgeGlideSelect,
  ForgeJellyRadio,
  ForgePillNav,
  ForgeProvider,
  ForgeRubberSegment,
  ForgeSpecularButton,
  ForgeStepper,
  ForgeTooltipProvider,
  ForgeTreeSelect,
  ForgeWarmTooltip,
  type ForgeCommandItem,
} from './forge';
import {
  api,
  ApiError,
  Blank,
  copyText,
  desktop,
  docApi,
  filenameId,
  formatDate,
  IconButton,
  kindDescriptions,
  kindIcons,
  kindLabels,
  message,
  Modal,
  projectApi,
  request,
  saveDownload,
  TextDiff,
} from './kit';
import { TemplateBuilderModal } from './TemplateBuilder';
import { WidgetCreatorModal } from './WidgetCreatorModal';

type View = 'home' | 'workspace' | 'architecture' | 'files' | 'hub' | 'assistant' | 'agent';
type ProjectTab = 'workspace' | 'architecture' | 'files' | 'hub' | 'assistant' | 'agent';
type LayoutSettings = { tree: boolean; inspector: boolean; side: 'left' | 'right'; treeSize: number; dockSize: number };
type Draft = { base: DocumentRecord; body: string };

const defaultLayout: LayoutSettings = { tree: true, inspector: true, side: 'right', treeSize: 250, dockSize: 292 };
const defaultWsSettings: WorkspaceSettings = {
  forgejoUrl: '',
  hasForgejoToken: false,
  hubUrl: '',
  pinnedProjects: [],
};
const defaultScope: AgentScope = { type: 'project', value: '' };
const tabIcons = {
  workspace: PanelsTopLeft,
  architecture: Network,
  files: Files,
  hub: Library,
  assistant: Bot,
  agent: SquareTerminal,
};
const tabNames: Record<ProjectTab, string> = {
  workspace: 'Workspace',
  architecture: 'Architecture',
  files: 'Files',
  hub: 'Hub',
  assistant: 'Agent',
  agent: 'Agent & Git',
};
const initialTabs = (snapshot: Snapshot | null) =>
  snapshot?.doc
    ? [
        ...new Set([
          snapshot.doc.meta.id,
          ...(snapshot.doc.meta.id === 'system-architecture' && snapshot.artifacts.some((a) => a.id === 'api-design')
            ? ['api-design']
            : []),
        ]),
      ]
    : [];
const recordKey = (p: string, id: string) => `${p}:${id}`;

export default function WorkspaceApp({ initial }: { initial: Snapshot | null }) {
  return (
    <ForgeProvider defaultEffects="subtle">
      <ForgeTooltipProvider>
        <WorkspaceAppInner initial={initial} />
      </ForgeTooltipProvider>
    </ForgeProvider>
  );
}

function WorkspaceAppInner({ initial }: { initial: Snapshot | null }) {
  const [snap, setSnap] = useState(initial);
  const [doc, setDoc] = useState<DocumentRecord | null>(initial?.doc ?? null);
  const [view, setView] = useState<View>('home');
  const [mode, setMode] = useState<ViewMode>('canvas');
  const [tabs, setTabs] = useState(initialTabs(initial));
  const [layout, setLayout] = useState<LayoutSettings>(defaultLayout);
  const [focusMode, setFocusMode] = useState(false);
  const [wsSettings, setWsSettings] = useState<WorkspaceSettings>(defaultWsSettings);
  const [layoutLoaded, setLayoutLoaded] = useState(false);
  const [folderVersion, setFolderVersion] = useState(0);
  const [widgetVersion, setWidgetVersion] = useState(0);
  const [widgetCreatorOpen, setWidgetCreatorOpen] = useState(false);
  const [compactTree, setCompactTree] = useState(false);
  const [compactDock, setCompactDock] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [git, setGit] = useState<GitState | null>(null);
  const [forgejo, setForgejo] = useState<ForgejoReposResult | null>(null);
  const [forgejoLoading, setForgejoLoading] = useState(false);
  const [templates, setTemplates] = useState<ProjectTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('blank');
  const [events, setEvents] = useState<Event[]>([]);
  const [agentTab, setAgentTab] = useState<'agent' | 'git'>('agent');
  const overlaySlot = useRef<HTMLDivElement>(null);
  const holdSlot = useRef<HTMLDivElement>(null);
  const [chatNode, setChatNode] = useState<HTMLElement | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [threadId, setThreadId] = useState('');
  const [rightTab, setRightTab] = useState<'inspector' | 'activity'>('inspector');
  const [scope, setScope] = useState<AgentScope>(defaultScope);
  const [selection, setSelection] = useState<Selection | null>(
    initial?.graph?.nodes.some((n) => n.id === 'api-gateway') ? { kind: 'node', id: 'api-gateway' } : null,
  );
  const [file, setFile] = useState<AssetSelection | null>(null);
  const [seek, setSeek] = useState<{ anchor: string; tick: number } | null>(null);
  const [dialog, setDialog] = useState<
    'search' | 'project' | 'artifact' | 'layout' | 'templates' | 'mapper' | 'hindsight' | 'workspace-path' | 'warnings' | null
  >(null);
  const [settingsTab, setSettingsTab] = useState<'general' | 'homelab' | 'agent'>('general');
  const [parent, setParent] = useState<string | undefined>();
  const [metadata, setMetadata] = useState<'fields' | 'raw' | null>(null);
  const [eventDetail, setEventDetail] = useState<Event | null>(null);
  const [conflict, setConflict] = useState<{ draft: Draft; fresh: DocumentRecord } | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingDoc, setPendingDoc] = useState(false);
  const [initialError, setInitialError] = useState('');
  const [toast, setToast] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fetchIndex = useRef(0);
  const seekTick = useRef(1);
  const saving = useRef(false);
  const lastGitJsonRef = useRef('');
  const lastEventsJsonRef = useRef('');

  const project = snap?.project ?? null;
  const projectId = project?.id || '';
  const hasDoc = Boolean(doc);
  const currentKey = doc ? recordKey(doc.meta.projectId, doc.meta.id) : '';
  const draft = drafts[currentKey];
  const body = draft?.body ?? doc?.body ?? '';
  const docEvents = events.filter((e) => e.entityId === doc?.meta.id);
  const graph = snap?.graph ?? null;
  const artifacts = useMemo(() => snap?.artifacts ?? [], [snap?.artifacts]);
  const dock: ChatDock = wsSettings.chatDock || 'bubble';
  const showOverlay = panelOpen && view !== 'home' && view !== 'assistant' && Boolean(project);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      if (dock === 'open') setPanelOpen(true);
      if (dock === 'hidden') setPanelOpen(false);
    });
    return () => cancelAnimationFrame(raf);
  }, [dock]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setChatNode(showOverlay ? overlaySlot.current : holdSlot.current);
    });
    return () => cancelAnimationFrame(raf);
  }, [showOverlay, projectId, threadId]);

  const notify = useCallback((text: string) => {
    setToast(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3600);
  }, []);

  async function setChatDock(next: ChatDock) {
    try {
      const saved = await request<WorkspaceSettings>(`${api}/settings`, { method: 'PATCH', data: { chatDock: next } });
      setWsSettings(saved);
    } catch (err) {
      notify(message(err));
    }
  }

  const acceptDoc = useCallback((record: DocumentRecord) => {
    setDoc((value) =>
      value?.meta.id === record.meta.id && value.meta.projectId === record.meta.projectId ? record : value,
    );
    setSnap((value) => {
      if (value?.project?.id !== record.meta.projectId) return value;
      const current = value.artifacts.some((a) => a.id === record.meta.id);
      const nextArtifacts = current
        ? value.artifacts.map((a) => (a.id === record.meta.id ? record.meta : a))
        : [...value.artifacts, record.meta];
      nextArtifacts.sort(
        (a, b) =>
          (a.order ?? 10000) - (b.order ?? 10000) || a.title.localeCompare(b.title, 'en') || a.id.localeCompare(b.id, 'en'),
      );
      return { ...value, artifacts: nextArtifacts, labels: [...new Set(nextArtifacts.flatMap((a) => a.labels))].sort() };
    });
  }, []);

  function updateGraph(next: Graph) {
    setSnap((value) => (value?.project?.id === next.projectId ? { ...value, graph: next } : value));
  }

  const loadGit = useCallback(async () => {
    if (!projectId) return;
    const id = projectId;
    try {
      const status = await request<GitState>(`${projectApi(id)}/git`);
      const serialized = JSON.stringify(status);
      if (serialized !== lastGitJsonRef.current) {
        lastGitJsonRef.current = serialized;
        setGit(status);
      }
    } catch (e) {
      const fallback: GitState = { initialized: false, available: false, client: 'Unavailable', diagnostic: message(e) };
      const serialized = JSON.stringify(fallback);
      if (serialized !== lastGitJsonRef.current) {
        lastGitJsonRef.current = serialized;
        setGit(fallback);
      }
    }
  }, [projectId]);

  const loadEvents = useCallback(async () => {
    if (!projectId) return;
    try {
      const list = await request<Event[]>(`${projectApi(projectId)}/events`);
      const serialized = JSON.stringify(list);
      if (serialized !== lastEventsJsonRef.current) {
        lastEventsJsonRef.current = serialized;
        setEvents(list);
      }
    } catch (e) {
      notify(message(e));
    }
  }, [projectId, notify]);

  const loadForgejo = useCallback(async () => {
    setForgejoLoading(true);
    try {
      setForgejo(await request<ForgejoReposResult>(`${api}/forgejo/repos`));
    } catch (e) {
      setForgejo({ connected: false, baseUrl: wsSettings.forgejoUrl, repos: [], error: message(e) });
    } finally {
      setForgejoLoading(false);
    }
  }, [wsSettings.forgejoUrl]);

  const loadTemplates = useCallback(async () => {
    try {
      setTemplates(await request<ProjectTemplate[]>(`${api}/templates`));
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    request<WorkspaceSettings>(`${api}/settings`, { signal: controller.signal })
      .then((data) => {
        setWsSettings({ ...defaultWsSettings, ...data });
        const value = data.layout;
        if (value) {
          setLayout({
            tree: value.tree !== false,
            inspector: value.inspector !== false,
            side: value.side === 'left' ? 'left' : 'right',
            treeSize: Math.max(185, Math.min(410, Number(value.treeSize) || 250)),
            dockSize: Math.max(235, Math.min(460, Number(value.dockSize) || 292)),
          });
        } else {
          setLayout(defaultLayout);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) notify(message(e));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLayoutLoaded(true);
      });
    return () => controller.abort();
  }, [folderVersion, notify]);

  useEffect(() => {
    if (!layoutLoaded) return;
    const timer = setTimeout(
      () => void request(`${api}/settings`, { method: 'PATCH', data: { layout } }).catch((e) => notify(message(e))),
      250,
    );
    return () => clearTimeout(timer);
  }, [layout, layoutLoaded, notify]);

  useEffect(() => {
    if (!projectId) return;
    const raf = requestAnimationFrame(() => {
      void loadGit();
      void loadEvents();
    });
    return () => cancelAnimationFrame(raf);
  }, [projectId, loadGit, loadEvents]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      void loadForgejo();
      void loadTemplates();
    });
    return () => cancelAnimationFrame(raf);
  }, [folderVersion, loadForgejo, loadTemplates]);

  const reload = useCallback(
    async (id?: string, artifact?: string, opts: { reset?: boolean; quiet?: boolean } = {}) => {
      const i = ++fetchIndex.current;
      if (!opts.quiet) setPendingDoc(true);
      try {
        const query = artifact ? `?artifact=${encodeURIComponent(artifact)}` : '';
        const data = await request<Snapshot>((id ? projectApi(id) : api) + query);
        if (i !== fetchIndex.current) return;
        setSnap(data);
        setDoc(data.doc);
        setInitialError('');
        if (opts.reset) {
          setTabs(initialTabs(data));
          setFile(null);
          setGit(null);
          setEvents([]);
          setScope(defaultScope);
          setSelection(data.graph?.nodes.some((n) => n.id === 'api-gateway') ? { kind: 'node', id: 'api-gateway' } : null);
          if (id === projectId) {
            void loadGit();
            void loadEvents();
          }
        } else if (data.doc) {
          setTabs((v) => (v.includes(data.doc!.meta.id) ? v : [...v, data.doc!.meta.id]));
        }
      } catch (e) {
        if (i !== fetchIndex.current) return;
        if (!snap) setInitialError(message(e));
        else if (!opts.quiet) notify(message(e));
      } finally {
        if (i === fetchIndex.current) setPendingDoc(false);
      }
    },
    [projectId, loadGit, loadEvents, snap, notify],
  );

  const init = useRef(false);
  useEffect(() => {
    if (init.current) return;
    init.current = true;
    const params = new URLSearchParams(window.location.search);
    if (params.has('project') || params.has('artifact')) {
      requestAnimationFrame(() => {
        setView('workspace');
        void reload(params.get('project') || undefined, params.get('artifact') || undefined, { reset: true });
      });
    } else if (!initial) {
      requestAnimationFrame(() => {
        void reload(undefined, undefined, { reset: true });
      });
    }
  }, [initial, reload]);

  const activeId = doc?.meta.id || '';
  useEffect(() => {
    if (!projectId || view === 'home') return;
    const tick = setInterval(() => {
      if (document.visibilityState !== 'visible' || saving.current) return;
      void loadGit();
      if (view === 'agent' || rightTab === 'activity') void loadEvents();
    }, 10000);
    return () => clearInterval(tick);
  }, [projectId, loadGit, loadEvents, view, rightTab]);

  async function openDoc(id: string, anchor?: string) {
    if (!projectId) return;
    setView('workspace');
    setCompactTree(false);
    setTabs((v) => (v.includes(id) ? v : [...v, id]));
    const i = ++fetchIndex.current;
    setPendingDoc(true);
    try {
      const record = await request<DocumentRecord>(docApi(projectId, id));
      if (i !== fetchIndex.current) return;
      setDoc(record);
      acceptDoc(record);
      if (anchor) {
        setMode(/^L\d+$/i.test(anchor) ? 'source' : mode === 'source' ? 'preview' : mode);
        setSeek({ anchor, tick: seekTick.current++ });
      } else {
        setSeek(null);
      }
    } catch (e) {
      if (i === fetchIndex.current) notify(message(e));
    } finally {
      if (i === fetchIndex.current) setPendingDoc(false);
    }
  }

  function closeTab(id: string) {
    const index = tabs.indexOf(id);
    const rest = tabs.filter((t) => t !== id);
    setTabs(rest);
    if (id === activeId) {
      const next = rest[Math.max(0, index - 1)];
      if (next) void openDoc(next);
      else {
        fetchIndex.current++;
        setPendingDoc(false);
        setDoc(null);
      }
    }
  }

  function jump(value: string) {
    if (/^https?:\/\//i.test(value)) {
      window.open(value, '_blank', 'noreferrer');
      return;
    }
    const [raw, anchorText] = value.split('#', 2);
    let anchor = anchorText;
    if (anchor) {
      try {
        anchor = decodeURIComponent(anchor);
      } catch {
        /* use literal fragment */
      }
    }
    if (raw.startsWith('node:') || raw.startsWith('edge:')) {
      const [kind, id] = raw.split(':') as ['node' | 'edge', string];
      if (!graph?.[kind === 'node' ? 'nodes' : 'edges'].some((e) => e.id === id)) {
        notify(`Architecture link not found: ${id}`);
        return;
      }
      setSelection({ kind, id });
      setView('architecture');
      return;
    }
    const id = raw.split('/').at(-1)?.replace(/\.mdx?$/i, '') || activeId;
    if (!artifacts.some((a) => a.id === id)) {
      notify(`Artifact not found: ${id}`);
      return;
    }
    if (id === activeId && anchor) {
      setView('workspace');
      setMode(/^L\d+$/i.test(anchor) ? 'source' : mode === 'source' ? 'preview' : mode);
      setSeek({ anchor, tick: seekTick.current++ });
    } else {
      void openDoc(id, anchor);
    }
  }

  async function save(extra?: { frontmatter?: string; meta?: Partial<Artifact> }) {
    if (!doc || saving.current || (!draft && !extra)) return;
    const base = draft?.base || doc;
    const key = recordKey(base.meta.projectId, base.meta.id);
    const submittedBody = draft?.body ?? doc.body;
    saving.current = true;
    setBusy(true);
    try {
      const result = await request<DocumentRecord>(docApi(base.meta.projectId, base.meta.id), {
        method: 'PUT',
        data: { ...extra, body: submittedBody, expectedRevision: base.meta.revision, expectedEtag: base.etag, actor: 'Workspace' },
      });
      setDrafts((v) => {
        const next = { ...v };
        if (v[key] && v[key].body !== submittedBody) next[key] = { body: v[key].body, base: result };
        else delete next[key];
        return next;
      });
      acceptDoc(result);
      notify(`Saved · revision ${result.meta.revision}`);
      void loadGit();
      void loadEvents();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        const latest = await request<DocumentRecord>(docApi(base.meta.projectId, base.meta.id)).catch(() => null);
        if (latest) {
          setMetadata(null);
          setConflict({ draft: { base, body: draft?.body ?? doc.body }, fresh: latest });
        } else {
          notify(message(e));
        }
      } else {
        notify(message(e));
      }
      if (extra) throw e;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function edit(text: string) {
    if (!doc) return;
    setDrafts((v) => {
      const value = v[currentKey];
      const base = value?.base || doc;
      if (text === base.body) {
        if (!value) return v;
        const next = { ...v };
        delete next[currentKey];
        return next;
      }
      return { ...v, [currentKey]: { base, body: text } };
    });
  }

  function newArtifact(p?: string) {
    if (!project) {
      setDialog('project');
      return;
    }
    setParent(p ?? (doc?.meta.kind === 'folder' ? activeId : doc?.meta.parentId || undefined));
    setDialog('artifact');
  }

  async function createPresetArtifact(preset: SuggestedDocPreset) {
    if (!projectId) {
      setDialog('project');
      return;
    }
    let candidateId = preset.id;
    let suffix = 2;
    while (artifacts.some((a) => a.id === candidateId)) {
      candidateId = `${preset.id}-${suffix++}`;
    }
    try {
      const next = await request<DocumentRecord>(`${projectApi(projectId)}/artifacts`, {
        method: 'POST',
        data: {
          title: preset.title,
          id: candidateId,
          kind: preset.kind,
          parentId: null,
          summary: preset.summary,
          labels: preset.labels,
          body: preset.body,
          actor: 'Workspace',
        },
      });
      acceptDoc(next);
      setDoc(next);
      setTabs((v) => (v.includes(next.meta.id) ? v : [...v, next.meta.id]));
      setMode('canvas');
      setView('workspace');
      void loadGit();
      void loadEvents();
      notify(`Created ${preset.title}`);
    } catch (e) {
      notify(message(e));
    }
  }

  function chooseProject(id: string) {
    setView('workspace');
    setMode('canvas');
    setFocusMode(false);
    setSeek(null);
    setCompactTree(false);
    setCompactDock(false);
    void reload(id, undefined, { reset: true });
  }

  function showFile(asset: Asset, owner = activeId) {
    setFile({ asset, owner });
    setView('files');
  }

  async function chooseWorkspace() {
    const bridge = desktop();
    if (!bridge) {
      setDialog('workspace-path');
      return;
    }
    if (Object.keys(drafts).length) {
      notify('Save your open drafts before switching workspace folders.');
      return;
    }
    try {
      const result = await bridge.chooseWorkspace();
      if (result) {
        setLayoutLoaded(false);
        setFolderVersion((v) => v + 1);
        setView('home');
        setMode('canvas');
        setDialog(null);
        await reload(undefined, undefined, { reset: true });
        notify('Workspace folder opened');
      }
    } catch (e) {
      notify(message(e));
    }
  }

  async function togglePin(id: string) {
    const current = wsSettings.pinnedProjects || [];
    const next = current.includes(id) ? current.filter((p) => p !== id) : [id, ...current].slice(0, 6);
    setWsSettings((s) => ({ ...s, pinnedProjects: next }));
    try {
      const saved = await request<WorkspaceSettings>(`${api}/settings`, { method: 'PATCH', data: { pinnedProjects: next } });
      setWsSettings(saved);
    } catch (e) {
      notify(message(e));
    }
  }

  async function importForgejoRepo(repo: ForgejoRepo) {
    try {
      const created = await request<Project>(`${api}/forgejo/import`, {
        method: 'POST',
        data: {
          name: repo.name,
          fullName: repo.fullName,
          description: repo.description,
          sshUrl: repo.sshUrl,
          cloneUrl: repo.cloneUrl,
          htmlUrl: repo.htmlUrl,
        },
      });
      notify(`Linked ${repo.fullName}`);
      chooseProject(created.id);
    } catch (e) {
      notify(message(e));
    }
  }

  async function loadExamples() {
    try {
      const res = await request<{ added: string[] }>(`${api}/examples`, { method: 'POST', data: {} });
      await reload(undefined, undefined, { reset: true, quiet: true });
      notify(res.added.length ? `Loaded example projects: ${res.added.join(', ')}` : 'Example projects already loaded');
    } catch (e) {
      notify(message(e));
    }
  }

  async function openEvent(event: Event) {
    try {
      setEventDetail(await request<Event>(`${projectApi(event.projectId)}/events/${event.id}`));
    } catch (e) {
      notify(message(e));
    }
  }

  async function restoreEvent() {
    if (!eventDetail || busy) return;
    const e = eventDetail;
    const key = recordKey(e.projectId, e.entityId);
    if (drafts[key]) {
      notify('Save or clear the artifact draft before restoring a revision.');
      return;
    }
    setBusy(true);
    try {
      const base = e.entity === 'artifact' ? await request<DocumentRecord>(docApi(e.projectId, e.entityId)) : null;
      const result = await request<DocumentRecord | Graph>(`${projectApi(e.projectId)}/events/${e.id}/restore`, {
        method: 'POST',
        data: { expectedRevision: base?.meta.revision ?? graph?.revision, expectedEtag: base?.etag, actor: 'Workspace' },
      });
      if ('meta' in result) acceptDoc(result);
      else updateGraph(result);
      setEventDetail(null);
      notify('Prior content restored as a new revision');
      void loadGit();
      void loadEvents();
    } catch (err) {
      notify(message(err));
    } finally {
      setBusy(false);
    }
  }

  function resize(event: ReactPointerEvent<HTMLDivElement>, target: 'tree' | 'dock') {
    const element = event.currentTarget;
    const id = event.pointerId;
    const start = event.clientX;
    const property = target === 'tree' ? 'treeSize' : 'dockSize';
    const initialVal = layout[property];
    const direction = target === 'tree' ? 1 : layout.side === 'right' ? -1 : 1;
    element.setPointerCapture(id);
    function move(e: globalThis.PointerEvent) {
      const limit = target === 'tree' ? [185, 410] : [235, 460];
      const v = Math.max(limit[0], Math.min(limit[1], initialVal + (e.clientX - start) * direction));
      setLayout((old) => ({ ...old, [property]: v }));
    }
    const end = () => {
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', end);
      element.removeEventListener('pointercancel', end);
      document.body.classList.remove('resizing');
    };
    document.body.classList.add('resizing');
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', end);
    element.addEventListener('pointercancel', end);
  }

  function toggleTree() {
    setFocusMode(false);
    if (window.innerWidth < 800) {
      setCompactTree((v) => !v);
      return;
    }
    setLayout((v) => ({ ...v, tree: !v.tree }));
  }

  function toggleDock() {
    setFocusMode(false);
    if (window.innerWidth < 1150) {
      setCompactDock((v) => !v);
      return;
    }
    setLayout((v) => ({ ...v, inspector: !v.inspector }));
  }

  const shortcutRef = useRef<(e: KeyboardEvent) => void>(() => {});
  shortcutRef.current = (e: KeyboardEvent) => {
    if (!e.ctrlKey && !e.metaKey) return;
    const key = e.key.toLowerCase();
    if (key === 'k') {
      e.preventDefault();
      setDialog((d) => (d === 'search' ? null : 'search'));
    }
    if (key === 's' && view === 'workspace') {
      e.preventDefault();
      void save();
    }
    if (key === 'n' && !e.shiftKey && view !== 'home') {
      e.preventDefault();
      newArtifact();
    }
  };
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => shortcutRef.current(e);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!Object.keys(drafts).length) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [drafts]);

  const breadcrumbs: Artifact[] = [];
  if (doc) {
    const byId = new Map(artifacts.map((a) => [a.id, a]));
    const visited = new Set([doc.meta.id]);
    let up = doc.meta.parentId;
    while (up && !visited.has(up)) {
      visited.add(up);
      const item = byId.get(up);
      if (!item) break;
      breadcrumbs.unshift(item);
      up = item.parentId;
    }
  }

  const changes = git?.changes?.length || 0;
  const setViewTab = (tab: ProjectTab) => {
    setView(tab);
    if (tab === 'agent') {
      void loadEvents();
      void loadGit();
    }
  };
  const shouldTree = !focusMode && (layout.tree || compactTree);
  const shouldDock = !focusMode && view === 'workspace' && hasDoc && (layout.inspector || compactDock);
  const openSettingsModal = (tab: 'general' | 'homelab' | 'agent' = 'general') => {
    setSettingsTab(tab);
    setDialog('layout');
  };

  const commandItems: ForgeCommandItem[] = [
    ...artifacts.map((a) => {
      const Icon = kindIcons[a.kind];
      return {
        id: `art-${a.id}`,
        group: 'Artifacts',
        title: a.title,
        subtitle: `${a.id}${a.labels.length ? ` · ${a.labels.join(', ')}` : ''}`,
        badge: kindLabels[a.kind],
        icon: <Icon size={14} />,
        onSelect: () => jump(a.id),
      };
    }),
    ...(graph?.nodes || []).map((n) => ({
      id: `node-${n.id}`,
      group: 'Architecture Nodes',
      title: n.title,
      subtitle: n.subtitle || n.id,
      badge: n.kind,
      icon: <Network size={14} />,
      onSelect: () => jump(`node:${n.id}`),
    })),
    ...(snap?.projects || []).map((p) => ({
      id: `proj-${p.id}`,
      group: 'Projects',
      title: p.title,
      subtitle: p.id,
      badge: p.id === projectId ? 'Active' : 'Switch',
      icon: <Box size={14} />,
      onSelect: () => chooseProject(p.id),
    })),
    {
      id: 'cmd-new-artifact',
      group: 'Commands',
      title: 'New Artifact',
      subtitle: 'Create a Markdown note, spec, design doc, plan, or decision',
      shortcut: 'Ctrl N',
      icon: <Plus size={14} />,
      onSelect: () => newArtifact(),
    },
    {
      id: 'cmd-new-project',
      group: 'Commands',
      title: 'New Project',
      subtitle: 'Guided project creation wizard',
      icon: <Box size={14} />,
      onSelect: () => {
        setSelectedTemplateId('blank');
        setDialog('project');
      },
    },
    {
      id: 'cmd-hub',
      group: 'Commands',
      title: 'Open Living Hub',
      subtitle: 'Charter, plan phases, scratch, handoff & context records',
      icon: <Library size={14} />,
      onSelect: () => setViewTab('hub'),
    },
    {
      id: 'cmd-settings',
      group: 'Commands',
      title: 'Workspace Settings & Homelab Tools',
      subtitle: 'Forgejo, Hindsight, layout, and agent onboarding',
      icon: <Settings2 size={14} />,
      onSelect: () => openSettingsModal('general'),
    },
    {
      id: 'cmd-hindsight',
      group: 'Commands',
      title: 'Quick Hindsight Memory Bank',
      subtitle: 'Open recall snippets and configured memory banks',
      icon: <Brain size={14} />,
      onSelect: () => setDialog('hindsight'),
    },
    {
      id: 'cmd-widget-creator',
      group: 'Commands',
      title: 'Open Widget Creator Studio',
      subtitle: 'Compose custom widgets from 16 components or import React/JSX code',
      icon: <Sparkles size={14} />,
      onSelect: () => setWidgetCreatorOpen(true),
    },
    {
      id: 'cmd-focus',
      group: 'Commands',
      title: focusMode ? 'Exit Focus Mode' : 'Enter Focus Mode',
      subtitle: 'Hide explorer and inspector panels',
      icon: <Maximize2 size={14} />,
      onSelect: () => setFocusMode((v) => !v),
    },
  ];

  return (
    <div className="ember-root">
      <div
        className="ember-app"
        data-ember-forge=""
        style={{ '--explorer-size': `${layout.treeSize}px`, '--dock-size': `${layout.dockSize}px` } as CSSProperties}
      >
        {view === 'home' ? (
          <HomeLanding
            projects={snap?.projects || []}
            settings={wsSettings}
            forgejo={forgejo}
            forgejoLoading={forgejoLoading}
            local={snap?.mode === 'local'}
            onOpenProject={chooseProject}
            onNewProject={() => {
              setSelectedTemplateId('blank');
              setDialog('project');
            }}
            onOpenTemplates={() => setDialog('templates')}
            onOpenSettings={openSettingsModal}
            onOpenHindsight={() => setDialog('hindsight')}
            onTogglePin={(id) => void togglePin(id)}
            onRefreshForgejo={() => void loadForgejo()}
            onImportRepo={importForgejoRepo}
            onLoadExamples={loadExamples}
          />
        ) : (
          <>
            <header className="app-header">
              <button
                className="brand"
                type="button"
                onClick={() => setView('home')}
                title="Back to Ember Home"
                aria-label="Back to Ember Home"
              >
                <EmberWordmark size={30} subtitle="WORKSPACE" />
              </button>

              <ForgeWarmTooltip label="Back to Home" side="bottom">
                <IconButton title="Back to Home" onClick={() => setView('home')}>
                  <Home size={16} />
                </IconButton>
              </ForgeWarmTooltip>

              <ForgeWarmTooltip label="Toggle explorer" side="bottom">
                <IconButton title="Toggle project explorer" active={shouldTree} onClick={toggleTree}>
                  <PanelLeft size={16} />
                </IconButton>
              </ForgeWarmTooltip>

              <ForgePillNav<ProjectTab>
                compact
                ariaLabel="Workspace views"
                value={view}
                onChange={setViewTab}
                items={(Object.keys(tabNames) as ProjectTab[]).map((t) => {
                  const Icon = tabIcons[t];
                  return { id: t, label: tabNames[t], icon: <Icon size={14} /> };
                })}
              />

              <div className="header-actions">
                <button
                  type="button"
                  className="global-search"
                  aria-label="Search workspace"
                  onClick={() => setDialog('search')}
                >
                  <Search size={14} />
                  <span>Search workspace</span>
                  <kbd className="forge-kbd">Ctrl K</kbd>
                </button>
                {project ? (
                  <ForgeWarmTooltip label="Context Graph & Ignore Mapper" side="bottom">
                    <IconButton title="Ignore File Creator & Context Graph" onClick={() => setDialog('mapper')}>
                      <FolderSearch size={16} />
                    </IconButton>
                  </ForgeWarmTooltip>
                ) : null}
                <ForgeWarmTooltip label="Quick Hindsight Bank" side="bottom">
                  <IconButton title="Quick Hindsight Bank" onClick={() => setDialog('hindsight')}>
                    <Brain size={16} />
                  </IconButton>
                </ForgeWarmTooltip>
                <ForgeWarmTooltip label="Settings & Homelab Tools" side="bottom">
                  <IconButton title="Workspace settings & Homelab tools" onClick={() => openSettingsModal('general')}>
                    <Settings2 size={16} />
                  </IconButton>
                </ForgeWarmTooltip>
                <span
                  className="local-chip"
                  title={snap?.mode === 'local' ? 'Loopback service · local filesystem' : 'Example workspace · files on the preview host'}
                >
                  <i className="green-dot" /> {snap?.mode === 'local' ? 'Local' : 'Preview'}
                </span>
              </div>
            </header>

            <div className={`workarea${layout.side === 'left' ? ' dock-left' : ''}`}>
              {shouldTree ? (
                <aside className={`explorer${compactTree ? ' mobile-open' : ''}`} aria-label="Project explorer">
                  <Explorer
                    project={project}
                    projects={snap?.projects || []}
                    artifacts={artifacts}
                    activeId={activeId}
                    onProject={chooseProject}
                    onArtifact={(id) => void openDoc(id)}
                    onCreateArtifact={newArtifact}
                    onCreatePreset={(preset) => void createPresetArtifact(preset)}
                    onCreateProject={() => {
                      setSelectedTemplateId('blank');
                      setDialog('project');
                    }}
                    onOpenWorkspace={() => void chooseWorkspace()}
                    onFiles={() => setView('files')}
                    onAgent={() => {
                      setAgentTab('git');
                      setViewTab('agent');
                    }}
                    onRefresh={() => {
                      void reload(projectId || undefined, activeId || undefined);
                      void loadGit();
                      void loadEvents();
                    }}
                  />
                  <div className="drag-handle tree-handle" title="Resize explorer" onPointerDown={(e) => resize(e, 'tree')} />
                </aside>
              ) : null}

              <main className="work-main">
                {view === 'workspace' ? (
                  <div className="document-workbench">
                    <div className="tab-strip">
                      <div className="doc-tabs">
                        {tabs.map((id) => {
                          const a = artifacts.find((item) => item.id === id);
                          if (!a) return null;
                          const Icon = kindIcons[a.kind];
                          const modified = Boolean(drafts[recordKey(projectId, id)]);
                          return (
                            <div className={`doc-tab${id === activeId ? ' active' : ''}`} key={id}>
                              <button
                                type="button"
                                className="tab-label"
                                onClick={() => void openDoc(id)}
                                aria-current={id === activeId ? 'page' : undefined}
                              >
                                <Icon size={14} />
                                <span>{a.title}</span>
                              </button>
                              <button
                                type="button"
                                aria-label={`Close ${a.title} tab`}
                                title={modified ? 'Close tab (draft retained)' : 'Close tab'}
                                className={`tab-close${modified ? ' dirty' : ''}`}
                                onClick={() => closeTab(id)}
                              >
                                {modified ? <Circle size={8} fill="currentColor" /> : <X size={13} />}
                              </button>
                            </div>
                          );
                        })}
                        <IconButton title="Open another artifact" onClick={() => setDialog('search')}>
                          <Plus size={15} />
                        </IconButton>
                      </div>

                      <div className="tab-tools">
                        {doc ? (
                          doc.meta.kind === 'folder' ? (
                            <ForgeRubberSegment<'canvas' | 'source'>
                              ariaLabel="Folder view mode"
                              size="sm"
                              value={mode === 'source' ? 'source' : 'canvas'}
                              onChange={setMode}
                              options={[
                                { value: 'canvas', label: 'Overview', icon: <LayoutGrid size={13} /> },
                                { value: 'source', label: 'Source', icon: <Code2 size={13} /> },
                              ]}
                            />
                          ) : (
                            <ForgeRubberSegment<'canvas' | 'split' | 'source'>
                              ariaLabel="Document view mode"
                              size="sm"
                              value={mode === 'preview' ? 'canvas' : mode}
                              onChange={setMode}
                              options={[
                                { value: 'canvas', label: 'Canvas', icon: <LayoutGrid size={13} /> },
                                { value: 'split', label: 'Split', icon: <Columns2 size={13} /> },
                                { value: 'source', label: 'Source', icon: <Code2 size={13} /> },
                              ]}
                            />
                          )
                        ) : null}
                        <ForgeWarmTooltip label={focusMode ? 'Exit Focus Mode' : 'Focus Mode'} side="bottom">
                          <IconButton title="Toggle focus mode" active={focusMode} onClick={() => setFocusMode((v) => !v)}>
                            <Maximize2 size={15} />
                          </IconButton>
                        </ForgeWarmTooltip>
                        <ForgeWarmTooltip label="Toggle artifact inspector" side="bottom">
                          <IconButton title="Toggle artifact inspector" active={shouldDock} onClick={toggleDock}>
                            <PanelRight size={16} />
                          </IconButton>
                        </ForgeWarmTooltip>
                      </div>
                    </div>

                    <div className="document-toolbar">
                      <div className="breadcrumbs" aria-label="Breadcrumb">
                        <button className="crumb-project" type="button" onClick={() => setDialog('search')}>
                          <Box size={14} />
                          {project?.title || 'Workspace'}
                        </button>
                        {breadcrumbs.map((item) => (
                          <span key={item.id}>
                            <ChevronRight size={12} />
                            <button type="button" onClick={() => void openDoc(item.id)}>
                              {item.title}
                            </button>
                          </span>
                        ))}
                        {doc ? (
                          <span className="current-crumb">
                            <ChevronRight size={12} />
                            <span title={doc.meta.title}>{doc.meta.title}</span>
                          </span>
                        ) : null}
                      </div>

                      <div className="document-actions">
                        {doc ? (
                          <>
                            <span className={`save-state${draft ? ' unsaved' : ''}`}>
                              <i />
                              {busy ? 'Saving…' : draft ? 'Unsaved changes' : 'Saved'}
                            </span>
                            <IconButton
                              title="Revision history"
                              onClick={() => {
                                setFocusMode(false);
                                setRightTab('activity');
                                setLayout((v) => ({ ...v, inspector: true }));
                                setCompactDock(true);
                                void loadEvents();
                              }}
                            >
                              <History size={15} />
                            </IconButton>
                            <ForgeSpecularButton
                              variant="primary"
                              size="sm"
                              loading={busy}
                              disabled={pendingDoc}
                              icon={<Save size={14} />}
                              title="Save artifact (Ctrl+S)"
                              onClick={() => (draft ? void save() : notify('No unsaved changes'))}
                            >
                              Save
                            </ForgeSpecularButton>
                          </>
                        ) : null}
                      </div>
                    </div>

                    {snap?.warnings.length ? (
                      <button type="button" className="file-warning" onClick={() => setDialog('warnings')}>
                        {snap.warnings.length} workspace warning{snap.warnings.length === 1 ? '' : 's'} <ChevronRight size={13} />
                      </button>
                    ) : null}

                    {doc ? (
                      <DocumentView
                        key={currentKey}
                        doc={doc}
                        body={body}
                        artifacts={artifacts}
                        mode={mode}
                        graph={graph}
                        selection={selection}
                        onEdit={edit}
                        onJump={jump}
                        onOpenCanvas={() => setView('architecture')}
                        onSelectCanvas={(s) => {
                          setSelection(s);
                          setView('architecture');
                        }}
                        onFile={showFile}
                        onCreateChild={(parentId) => newArtifact(parentId)}
                        onChangeMode={setMode}
                        seek={seek}
                        widgetVersion={widgetVersion}
                      />
                    ) : pendingDoc || (!snap && !initialError) ? (
                      <div className="blank">
                        <div className="spinner" />
                        <p>Opening workspace…</p>
                      </div>
                    ) : initialError ? (
                      <Blank title="Workspace unavailable" description={initialError} icon={<CloudOff size={23} />}>
                        <ForgeSpecularButton
                          variant="secondary"
                          icon={<RefreshCw size={14} />}
                          onClick={() => void reload(undefined, undefined, { reset: true })}
                        >
                          Retry
                        </ForgeSpecularButton>
                      </Blank>
                    ) : (
                      <NoDocument
                        onNew={() => newArtifact()}
                        hasProject={Boolean(project)}
                        artifacts={artifacts}
                        onCreatePreset={(preset) => void createPresetArtifact(preset)}
                      />
                    )}
                  </div>
                ) : null}

                {graph && project ? (
                  <div className="scroll-view" hidden={view !== 'architecture'}>
                    <ArchitectureView
                      key={projectId}
                      graph={graph}
                      artifacts={artifacts}
                      selection={selection}
                      onSelect={setSelection}
                      onSaved={updateGraph}
                      onReload={() => {
                        void request<Graph>(`${projectApi(projectId)}/graph`)
                          .then(updateGraph)
                          .catch((e) => notify(message(e)));
                      }}
                      onJump={jump}
                      onScope={(id) => {
                        setScope({ type: 'node', value: id });
                        setAgentTab('agent');
                        setViewTab('agent');
                      }}
                      onNotify={notify}
                    />
                  </div>
                ) : null}

                {view === 'architecture' && !graph ? (
                  <Blank
                    title="No architecture available"
                    description="Select a project with a valid graph.json, or create a new project."
                    icon={<Network size={24} />}
                  />
                ) : null}

                {view === 'files'
                  ? project
                    ? (
                        <div className="scroll-view">
                          <FileView
                            key={projectId}
                            project={project}
                            artifacts={artifacts}
                            activeArtifact={activeId}
                            selected={file}
                            onSelect={setFile}
                            onJump={jump}
                            onSaved={(d) => {
                              acceptDoc(d);
                              void loadGit();
                              void loadEvents();
                            }}
                            onNotify={notify}
                            onCreate={() => newArtifact()}
                          />
                        </div>
                      )
                    : <NoDocument hasProject={false} onNew={() => setDialog('project')} />
                  : null}

                {view === 'hub'
                  ? project
                    ? (
                        <div className="scroll-view">
                          <HubView
                            project={project}
                            artifacts={artifacts}
                            onOpen={(id) => void openDoc(id)}
                            onMutated={() => {
                              void reload(projectId, activeId || undefined, { quiet: true });
                            }}
                            onNotify={notify}
                          />
                        </div>
                      )
                    : <NoDocument hasProject={false} onNew={() => setDialog('project')} />
                  : null}

                {view === 'assistant'
                  ? project
                    ? (
                        <div className="forge-agent-tab-host">
                          <EmberChat
                            key={projectId}
                            project={project}
                            threadId={threadId}
                            settings={wsSettings}
                            local={snap?.mode === 'local'}
                            variant="full"
                            onSettings={setWsSettings}
                            onMutated={() => {
                              void reload(projectId, activeId || undefined, { quiet: true });
                              void loadGit();
                              void loadEvents();
                              void loadTemplates();
                              setWidgetVersion((v) => v + 1);
                            }}
                            onDock={(next) => {
                              if (next === 'hidden') setPanelOpen(false);
                              void setChatDock(next);
                            }}
                            onThread={setThreadId}
                          />
                        </div>
                      )
                    : <NoDocument hasProject={false} onNew={() => setDialog('project')} />
                  : null}

                {view === 'agent'
                  ? project
                    ? (
                        <div className="scroll-view">
                          <AgentGitView
                            key={projectId}
                            project={project}
                            artifacts={artifacts}
                            graph={graph}
                            current={activeId}
                            tab={agentTab}
                            onTab={setAgentTab}
                            scope={scope}
                            onScope={setScope}
                            events={events}
                            onEvent={(e) => void openEvent(e)}
                            onNotify={notify}
                            git={git}
                            onGitReload={loadGit}
                            local={snap?.mode === 'local'}
                            forgejoRepos={forgejo?.repos || []}
                            forgejoUrl={wsSettings.forgejoUrl}
                          />
                        </div>
                      )
                    : <NoDocument hasProject={false} onNew={() => setDialog('project')} />
                  : null}
              </main>

              {shouldDock && doc ? (
                <aside className={`right-dock${compactDock ? ' mobile-open' : ''}`} aria-label="Artifact inspector">
                  <div className="drag-handle dock-handle" title="Resize inspector" onPointerDown={(e) => resize(e, 'dock')} />
                  <Inspector
                    key={currentKey}
                    doc={doc}
                    tab={rightTab}
                    onTab={(t) => {
                      setRightTab(t);
                      if (t === 'activity') void loadEvents();
                    }}
                    onHide={() => {
                      setCompactDock(false);
                      if (window.innerWidth >= 1150) setLayout((v) => ({ ...v, inspector: false }));
                    }}
                    onMetadata={(raw) => setMetadata(raw ? 'raw' : 'fields')}
                    onJump={jump}
                    onNotify={notify}
                    events={docEvents}
                    onEvent={(e) => void openEvent(e)}
                    onFiles={() => setView('files')}
                  />
                </aside>
              ) : null}
            </div>

            <footer className="status-bar">
              <div>
                <button
                  type="button"
                  title="Open Git & Forgejo"
                  onClick={() => {
                    setAgentTab('git');
                    setViewTab('agent');
                  }}
                >
                  <GitBranch size={13} />
                  <code>{git?.branch || 'main'}</code>
                </button>
                <span className="status-divider" />
                <span className="status-detail">
                  <i className={changes ? 'amber-dot' : 'green-dot'} />
                  {git?.initialized
                    ? changes
                      ? `${changes} change${changes === 1 ? '' : 's'}`
                      : 'Working tree clean'
                    : git?.available
                      ? 'Git not initialized'
                      : git
                        ? 'Git unavailable'
                        : 'Checking Git…'}
                </span>
                <span className="status-divider file-count" />
                <span className="file-count">{artifacts.length} artifacts</span>
              </div>
              <div>
                {view === 'workspace' && doc ? (
                  <>
                    <span className="status-detail">Markdown</span>
                    <span className="status-detail mono">UTF-8</span>
                    <span className="status-detail mono">r{doc.meta.revision}</span>
                    <span className="status-divider" />
                  </>
                ) : null}
                <button type="button" title="Workspace settings" onClick={() => openSettingsModal('general')}>
                  <HardDrive size={13} />
                  <span>{snap?.mode === 'local' ? 'Local filesystem' : 'Preview host'}</span>
                </button>
              </div>
            </footer>
          </>
        )}

        {toast ? (
          <div className="toast" role="status">
            <span>
              <Activity size={15} />
            </span>
            {toast}
            <IconButton title="Dismiss notification" onClick={() => setToast('')}>
              <X size={14} />
            </IconButton>
          </div>
        ) : null}

        <ForgeCommandPalette
          open={dialog === 'search'}
          onClose={() => setDialog(null)}
          items={commandItems}
        />

        {(dialog === 'project' || dialog === 'artifact') ? (
          <CreateDialog
            kind={dialog}
            artifacts={artifacts}
            existingLabels={snap?.labels || []}
            parent={parent}
            templates={templates}
            defaultTemplateId={selectedTemplateId}
            forgejoRepos={forgejo?.repos || []}
            onClose={() => setDialog(null)}
            onCreate={async (value) => {
              if (dialog === 'project') {
                const next = await request<Project>(`${api}/projects`, { method: 'POST', data: value });
                setDialog(null);
                chooseProject(next.id);
                notify('Project created');
                return;
              }
              if (!projectId) return;
              const next = await request<DocumentRecord>(`${projectApi(projectId)}/artifacts`, {
                method: 'POST',
                data: { ...value, actor: 'Workspace' },
              });
              acceptDoc(next);
              setDoc(next);
              setTabs((v) => (v.includes(next.meta.id) ? v : [...v, next.meta.id]));
              setMode('canvas');
              setView('workspace');
              setDialog(null);
              void loadGit();
              void loadEvents();
              notify('Artifact created');
            }}
          />
        ) : null}

        {dialog === 'templates' ? (
          <TemplateBuilderModal
            templates={templates}
            onClose={() => setDialog(null)}
            onChanged={loadTemplates}
            onUseTemplate={(id) => {
              setSelectedTemplateId(id);
              setDialog('project');
            }}
            onNotify={notify}
          />
        ) : null}

        {dialog === 'mapper' && project ? (
          <ContextMapperModal
            project={project}
            local={snap?.mode === 'local'}
            onClose={() => setDialog(null)}
            onGraphApplied={(g) => {
              updateGraph(g);
              setView('architecture');
              void loadGit();
              void loadEvents();
            }}
            onNotify={notify}
          />
        ) : null}

        {dialog === 'hindsight' ? (
          <HindsightModal
            project={project}
            settings={wsSettings}
            local={snap?.mode === 'local'}
            onClose={() => setDialog(null)}
            onOpenSettings={() => openSettingsModal('general')}
            onNotify={notify}
          />
        ) : null}

        {dialog === 'layout' ? (
          <HomelabSettingsModal
            initialTab={settingsTab}
            settings={wsSettings}
            layout={layout}
            project={project}
            local={snap?.mode === 'local'}
            onClose={() => setDialog(null)}
            onLayoutChange={setLayout}
            onResetLayout={() => {
              setLayout(defaultLayout);
              notify('Layout reset');
            }}
            onChooseWorkspace={() => void chooseWorkspace()}
            onSettingsSaved={(next) => {
              setWsSettings(next);
              void loadForgejo();
            }}
            onNotify={notify}
          />
        ) : null}

        {dialog === 'workspace-path' ? (
          <Modal title="Open a local workspace" kicker="LOCAL STORAGE" onClose={() => setDialog(null)}>
            <p className="muted">
              Use the Electron app&rsquo;s folder picker, or start the loopback service with a local folder. This browser preview
              cannot open folders on your computer.
            </p>
            <pre className="command-block">node electron/local.mjs --workspace ./my-workspace</pre>
            <div className="modal-actions">
              <ForgeSpecularButton variant="primary" onClick={() => setDialog(null)}>
                Done
              </ForgeSpecularButton>
            </div>
          </Modal>
        ) : null}

        {dialog === 'warnings' ? (
          <Modal title="Workspace warnings" kicker="INDEXING" onClose={() => setDialog(null)}>
            <div className="stack-form">
              {snap?.warnings.map((w, i) => (
                <p key={i} className="notice">
                  {w}
                </p>
              ))}
            </div>
          </Modal>
        ) : null}

        {metadata && doc ? (
          <MetadataDialog
            doc={doc}
            artifacts={artifacts}
            rawInitially={metadata === 'raw'}
            onClose={() => setMetadata(null)}
            onApply={save}
          />
        ) : null}

        {eventDetail ? (
          <Modal
            title={eventDetail.title}
            kicker={`CHANGE DIFF · REVISION ${eventDetail.revision}`}
            wide
            onClose={() => setEventDetail(null)}
          >
            <p className="muted">
              {eventDetail.actor} · {eventDetail.action} · {formatDate(eventDetail.at)}
            </p>
            <TextDiff text={eventDetail.diff || ''} />
            <div className="modal-actions">
              <ForgeSpecularButton
                variant="secondary"
                icon={<ArrowDownToLine size={14} />}
                onClick={() => saveDownload(`${eventDetail.entityId}-r${eventDetail.revision}.diff`, eventDetail.diff || '')}
              >
                Download diff
              </ForgeSpecularButton>
              {eventDetail.canRestore ? (
                <ForgeSpecularButton
                  variant="primary"
                  loading={busy}
                  icon={<History size={14} />}
                  onClick={() => void restoreEvent()}
                >
                  Restore prior content
                </ForgeSpecularButton>
              ) : null}
            </div>
          </Modal>
        ) : null}

        {conflict ? (
          <Modal title="This artifact changed on disk" kicker="REVISION CONFLICT" wide onClose={() => setConflict(null)}>
            <p className="muted">
              Your draft was not overwritten. The comparison below shows the differences between revision{' '}
              {conflict.fresh.meta.revision} on disk and your unsaved Markdown.
            </p>
            <TextDiff text={createTwoFilesPatch('on disk', 'your draft', conflict.fresh.body, conflict.draft.body)} />
            <div className="modal-actions">
              <ForgeSpecularButton
                variant="secondary"
                onClick={() =>
                  void copyText(conflict.draft.body)
                    .then(() => notify('Draft copied'))
                    .catch((e) => notify(message(e)))
                }
              >
                Copy my draft
              </ForgeSpecularButton>
              <ForgeSpecularButton variant="secondary" onClick={() => setConflict(null)}>
                Keep draft
              </ForgeSpecularButton>
              <ForgeSpecularButton
                variant="primary"
                onClick={() => {
                  const k = recordKey(conflict.fresh.meta.projectId, conflict.fresh.meta.id);
                  setDrafts((v) => {
                    const next = { ...v };
                    delete next[k];
                    return next;
                  });
                  acceptDoc(conflict.fresh);
                  setConflict(null);
                  notify('Loaded the disk revision');
                }}
              >
                Load disk revision
              </ForgeSpecularButton>
            </div>
          </Modal>
        ) : null}
      </div>

      {/* ── Quick Agent Slide-Over Drawer (on non-Agent tabs) ── */}
      <div ref={holdSlot} hidden />
      {showOverlay ? (
        <div
          className="agent-overlay-backdrop"
          onClick={() => {
            setPanelOpen(false);
            if (dock === 'open') void setChatDock('bubble');
          }}
        />
      ) : null}
      {showOverlay ? (
        <section data-ember-forge-portal="" className="forge-agent-drawer" role="dialog" aria-label="Agent drawer">
          <div ref={overlaySlot} className="agent-overlay-body" />
        </section>
      ) : null}
      {project && view !== 'home' && view !== 'assistant' && dock !== 'hidden' && !showOverlay ? (
        <button
          type="button"
          className="chat-launcher"
          aria-label="Open agent"
          onClick={() => {
            setPanelOpen(true);
            void setChatDock('open');
          }}
        >
          <Bot size={20} />
        </button>
      ) : null}
      {project && chatNode && view !== 'assistant'
        ? createPortal(
            <EmberChat
              project={project}
              threadId={threadId}
              settings={wsSettings}
              local={snap?.mode === 'local'}
              variant="drawer"
              onSettings={setWsSettings}
              onMutated={() => {
                void reload(projectId, activeId || undefined, { quiet: true });
                void loadGit();
                void loadEvents();
                void loadTemplates();
                setWidgetVersion((v) => v + 1);
              }}
              onDock={(next) => {
                if (next === 'hidden') setPanelOpen(false);
                void setChatDock(next);
              }}
              onThread={setThreadId}
              onExpand={() => {
                setPanelOpen(false);
                if (dock === 'open') void setChatDock('bubble');
                setViewTab('assistant');
              }}
              onClose={() => {
                setPanelOpen(false);
                if (dock === 'open') void setChatDock('bubble');
              }}
            />,
            chatNode,
          )
        : null}
      {widgetCreatorOpen ? (
        <WidgetCreatorModal
          onClose={() => setWidgetCreatorOpen(false)}
          onSaved={() => {
            setWidgetVersion((v) => v + 1);
            notify('Widget saved to workspace library.');
          }}
        />
      ) : null}
    </div>
  );
}

function CreateDialog({
  kind,
  artifacts,
  existingLabels,
  parent,
  templates,
  defaultTemplateId,
  forgejoRepos,
  onClose,
  onCreate,
}: {
  kind: 'project' | 'artifact';
  artifacts: Artifact[];
  existingLabels: string[];
  parent?: string;
  templates: ProjectTemplate[];
  defaultTemplateId: string;
  forgejoRepos: ForgejoRepo[];
  onClose: () => void;
  onCreate: (value: Record<string, unknown>) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [id, setId] = useState('');
  const [editId, setEditId] = useState(false);
  const [description, setDescription] = useState('');
  const [templateId, setTemplateId] = useState(defaultTemplateId);
  const [forgejoRemote, setForgejoRemote] = useState('');
  const [artKind, setArtKind] = useState<Kind>('note');
  const [artParent, setArtParent] = useState(parent || '');
  const [artLabels, setArtLabels] = useState<string[]>([]);
  const [artBody, setArtBody] = useState('');
  const [step, setStep] = useState(0);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const computedId = editId ? id : filenameId(name);
  const idValid = /^[a-z0-9]+(-[a-z0-9]+)*$/.test(computedId);

  async function submitProject() {
    if (busy || !name.trim() || !idValid) return;
    setErr('');
    setBusy(true);
    try {
      await onCreate({
        title: name.trim(),
        id: computedId,
        description,
        ...(templateId ? { templateId } : {}),
        ...(forgejoRemote ? { forgejoRemote } : {}),
        initGit: true,
      });
    } catch (e) {
      setErr(message(e));
    } finally {
      setBusy(false);
    }
  }

  async function submitArtifact(e: FormEvent) {
    e.preventDefault();
    if (busy || !name.trim() || !idValid) return;
    setErr('');
    setBusy(true);
    try {
      await onCreate({
        title: name.trim(),
        id: computedId,
        kind: artKind,
        parentId: artParent || null,
        summary: description,
        labels: artLabels,
        ...(artBody ? { body: artBody } : {}),
      });
    } catch (error) {
      setErr(message(error));
    } finally {
      setBusy(false);
    }
  }

  if (kind === 'project') {
    const selectedTpl = templates.find((t) => t.id === templateId);
    return (
      <Modal title="New Project" kicker="GUIDED PROJECT SETUP" wide onClose={onClose}>
        {err ? (
          <div className="notice error" role="alert" style={{ marginBottom: 12 }}>
            {err}
          </div>
        ) : null}
        <ForgeStepper
          activeIndex={step}
          onStepChange={setStep}
          onComplete={() => void submitProject()}
          completeLabel={busy ? 'Creating…' : 'Create Project'}
          steps={[
            {
              id: 'identity',
              title: 'Identity',
              subtitle: 'Name & ID',
              canProceed: Boolean(name.trim() && idValid),
              content: (
                <div className="forge-stack">
                  <div className="forge-form-grid-2">
                    <div className="forge-field">
                      <span className="forge-field-label">Title <small>required</small></span>
                      <input
                        className="forge-input"
                        autoFocus
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        maxLength={130}
                        placeholder="Project name"
                      />
                    </div>
                    <div className="forge-field">
                      <span className="forge-field-label">Stable ID <small>directory slug</small></span>
                      <input
                        className="forge-input forge-mono"
                        value={computedId}
                        onChange={(e) => {
                          setEditId(true);
                          setId(e.target.value);
                        }}
                        maxLength={80}
                        placeholder="generated-from-title"
                      />
                    </div>
                  </div>
                  <div className="forge-field">
                    <span className="forge-field-label">Description <small>optional</small></span>
                    <textarea
                      className="forge-textarea"
                      rows={2}
                      maxLength={500}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="What does this project build or track?"
                    />
                  </div>
                  {name.trim() && idValid ? (
                    <div className="forge-row" style={{ justifyContent: 'flex-end' }}>
                      <ForgeSpecularButton
                        variant="ghost"
                        size="sm"
                        loading={busy}
                        onClick={() => void submitProject()}
                      >
                        Quick Create Now
                      </ForgeSpecularButton>
                    </div>
                  ) : null}
                </div>
              ),
            },
            {
              id: 'template',
              title: 'Template',
              subtitle: 'Starter docs',
              content: (
                <ForgeJellyRadio
                  ariaLabel="Project template"
                  value={templateId}
                  onChange={setTemplateId}
                  options={[
                    { value: '', label: 'Empty workspace', badge: '0 docs', description: 'Clean project directory with no starter artifacts.' },
                    ...templates.map((t) => ({
                      value: t.id,
                      label: t.name,
                      badge: `${t.artifacts.length} docs`,
                      description: t.description || t.category,
                    })),
                  ]}
                />
              ),
            },
            {
              id: 'repo',
              title: 'Forgejo Link',
              subtitle: 'Optional remote',
              content: (
                <div className="forge-field">
                  <span className="forge-field-label">Link Forgejo repo <small>optional · sets origin remote</small></span>
                  <ForgeGlideSelect
                    ariaLabel="Link Forgejo repo"
                    value={forgejoRemote}
                    onChange={setForgejoRemote}
                    options={[
                      { value: '', label: 'None (local Git only)' },
                      ...forgejoRepos.map((r) => ({
                        value: r.sshUrl || r.cloneUrl,
                        label: r.fullName,
                        tag: r.private ? 'private' : 'public',
                      })),
                    ]}
                  />
                </div>
              ),
            },
            {
              id: 'review',
              title: 'Review',
              subtitle: 'Confirm',
              canProceed: Boolean(name.trim() && idValid && !busy),
              content: (
                <div className="forge-stack" style={{ gap: 8 }}>
                  <div className="forge-row-between">
                    <span className="forge-muted">Project</span>
                    <strong>{name} ({computedId})</strong>
                  </div>
                  <div className="forge-row-between">
                    <span className="forge-muted">Template</span>
                    <span className="forge-chip-mini is-molten">{selectedTpl?.name || 'Empty workspace'}</span>
                  </div>
                  <div className="forge-row-between">
                    <span className="forge-muted">Origin Remote</span>
                    <span className="forge-mono" style={{ fontSize: 11.5 }}>{forgejoRemote || 'Local Git only'}</span>
                  </div>
                </div>
              ),
            },
          ]}
        />
      </Modal>
    );
  }

  const suggestedPresets = getSuggestedDocs(artifacts).all;

  return (
    <Modal title="New Artifact" kicker="ARTIFACT EXPLORER" wide onClose={onClose}>
      <form className="forge-stack" onSubmit={submitArtifact}>
        <div className="forge-field">
          <span className="forge-field-label">Quick start <small>optional starter template</small></span>
          <div className="forge-row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {suggestedPresets.map((preset) => {
              const Icon = preset.icon;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className="forge-ed-pill"
                  onClick={() => {
                    setName(preset.title);
                    setEditId(false);
                    setArtKind(preset.kind);
                    setDescription(preset.summary);
                    setArtLabels(preset.labels);
                    setArtBody(preset.body);
                  }}
                >
                  <Icon size={12} /> {preset.title}
                </button>
              );
            })}
          </div>
        </div>

        {err ? (
          <div className="notice error" role="alert">
            {err}
          </div>
        ) : null}

        <div className="forge-form-grid-2">
          <div className="forge-field">
            <span className="forge-field-label">Title <small>required</small></span>
            <input
              className="forge-input"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={130}
              placeholder="Artifact title"
            />
          </div>
          <div className="forge-field">
            <span className="forge-field-label">Stable ID <small>immutable on disk</small></span>
            <input
              className="forge-input forge-mono"
              value={computedId}
              onChange={(e) => {
                setEditId(true);
                setId(e.target.value);
              }}
              required
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              maxLength={80}
              placeholder="generated-from-title"
            />
          </div>
        </div>

        <div className="forge-form-grid-2">
          <div className="forge-field">
            <span className="forge-field-label">Type <small>11 supported kinds</small></span>
            <ForgeCombobox
              ariaLabel="Artifact type"
              value={artKind}
              onChange={(v) => setArtKind(v as Kind)}
              placeholder="Search artifact types…"
              options={artifactKinds.map((k) => {
                const Icon = kindIcons[k];
                return {
                  value: k,
                  label: kindLabels[k],
                  description: kindDescriptions[k],
                  tag: k,
                  icon: <Icon size={14} />,
                };
              })}
            />
          </div>

          <div className="forge-field">
            <span className="forge-field-label">Parent <small>folders &amp; non-folders</small></span>
            <ForgeTreeSelect
              ariaLabel="Parent artifact"
              value={artParent}
              onChange={setArtParent}
              nodes={artifacts.map((a) => {
                const Icon = kindIcons[a.kind];
                return {
                  id: a.id,
                  title: a.title,
                  parentId: a.parentId,
                  kindLabel: kindLabels[a.kind],
                  icon: <Icon size={14} />,
                };
              })}
            />
          </div>
        </div>

        <div className="forge-field">
          <span className="forge-field-label">Labels <small>press Enter or comma</small></span>
          <ForgeChipInput
            values={artLabels}
            onChange={setArtLabels}
            suggestions={existingLabels.length ? existingLabels : ['architecture', 'backend', 'api', 'planning']}
          />
        </div>

        <div className="forge-field">
          <span className="forge-field-label">Summary <small>optional</small></span>
          <textarea
            className="forge-textarea"
            maxLength={500}
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Concise summary for explorer & context bundles…"
          />
        </div>

        <div className="modal-actions">
          <ForgeSpecularButton variant="secondary" onClick={onClose}>
            Cancel
          </ForgeSpecularButton>
          <ForgeSpecularButton
            type="submit"
            variant="primary"
            loading={busy}
            disabled={!name.trim() || !idValid}
            icon={<Plus size={15} />}
          >
            {busy ? 'Creating…' : 'Create Artifact'}
          </ForgeSpecularButton>
        </div>
      </form>
    </Modal>
  );
}
