'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  Bot,
  Box,
  Braces,
  Brain,
  Check,
  ChevronRight,
  Code2,
  Columns2,
  Compass,
  Copy,
  Database,
  Eye,
  FileCode2,
  FileText,
  Folder,
  FolderGit2,
  GitBranch,
  Globe,
  History,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Library,
  Link2,
  List,
  ListTodo,
  Maximize2,
  MoreHorizontal,
  Network,
  NotebookPen,
  PanelLeft,
  PanelRight,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Scale,
  Search,
  Send,
  Server,
  Sparkles,
  SquareTerminal,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';
import { artifactKinds, type Kind, type RecordGate } from '../../../../../packages/core-schema-and-agent-bridge/types';
import {
  ElectricEmberReveal,
  EmberWordmark,
  ForgeAnimatedBeam,
  ForgeAnimatedContent,
  ForgeAnimatedList,
  ForgeBranchedMenu,
  ForgeChipInput,
  ForgeCombobox,
  ForgeCommandPalette,
  ForgeDitherBackdrop,
  ForgeDock,
  ForgeDynamicToolbar,
  ForgeGlideSelect,
  ForgeIconButton,
  ForgeJellyRadio,
  ForgeMagicBento,
  ForgeMagicCard,
  ForgeMorphDialog,
  ForgePillNav,
  ForgeProvider,
  ForgeRubberSegment,
  ForgeScrubField,
  ForgeSpecularButton,
  ForgeSpringCheck,
  ForgeStepper,
  ForgeTerminal,
  ForgeTooltipProvider,
  ForgeTreeSelect,
  ForgeWarmTooltip,
  useForgeEffects,
  type ForgeCommandItem,
  type ForgeEffectsMode,
} from '../index';
import {
  ARTIFACT_KIND_META,
  GRAPH_NODES,
  INITIAL_ARTIFACTS,
  INITIAL_GATES,
  INITIAL_PROJECTS,
  INITIAL_REPOS,
  INITIAL_SCRATCH,
  INITIAL_TASKS,
  PLAYGROUND_TOOLS,
  type PlaygroundArtifact,
  type PlaygroundProject,
  type PlaygroundTool,
} from './fixtures';
import { ForgeLabTab } from './ForgeLabTab';

type PlaygroundTab = 'landing' | 'workspace' | 'hub' | 'lab';

const KIND_ICONS: Record<Kind, React.ReactNode> = {
  folder: <Folder size={14} />,
  note: <FileText size={14} />,
  design: <Layers size={14} />,
  spec: <Braces size={14} />,
  task: <ListTodo size={14} />,
  visual: <ImageIcon size={14} />,
  office: <FileText size={14} />,
  plan: <Layers size={14} />,
  decision: <Scale size={14} />,
  handoff: <Send size={14} />,
  record: <NotebookPen size={14} />,
};

function slugify(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function ForgePlayground() {
  return (
    <ForgeProvider defaultEffects="subtle">
      <ForgeTooltipProvider>
        <ForgePlaygroundInner />
      </ForgeTooltipProvider>
    </ForgeProvider>
  );
}

function ForgePlaygroundInner() {
  const { effects, setEffects } = useForgeEffects();
  const [tab, setTab] = useState<PlaygroundTab>('landing');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [toast, setToast] = useState('');
  const toastRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seqRef = useRef(1);

  // Command Center state
  const [projects, setProjects] = useState<PlaygroundProject[]>(INITIAL_PROJECTS);
  const [repos, setRepos] = useState(INITIAL_REPOS);
  const [projectQuery, setProjectQuery] = useState('');
  const [repoQuery, setRepoQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState<'all' | 'pinned' | 'linked'>('all');
  const [layoutMode, setLayoutMode] = useState<'bento' | 'auto' | 'list'>('bento');
  const [reposCollapsed, setReposCollapsed] = useState(false);
  const [inspectedProject, setInspectedProject] = useState<PlaygroundProject | null>(null);
  const [selectedTool, setSelectedTool] = useState<PlaygroundTool | null>(null);
  const [heroReplay, setHeroReplay] = useState(0);

  // New Project Stepper modal
  const [newProjOpen, setNewProjOpen] = useState(false);
  const [projStep, setProjStep] = useState(0);
  const [projTitle, setProjTitle] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projTemplate, setProjTemplate] = useState<'agent-os' | 'architecture' | 'blank'>('agent-os');
  const [projRepo, setProjRepo] = useState('');

  // Workspace & Editor state
  const [activeProject, setActiveProject] = useState<PlaygroundProject>(INITIAL_PROJECTS[0]);
  const [artifacts, setArtifacts] = useState<PlaygroundArtifact[]>(INITIAL_ARTIFACTS);
  const [activeArtId, setActiveArtId] = useState('system-architecture');
  const [openTabs, setOpenTabs] = useState(['system-architecture', 'api-design']);
  const [docMode, setDocMode] = useState<'edit' | 'split' | 'preview'>('split');
  const [focusMode, setFocusMode] = useState(false);
  const [showTree, setShowTree] = useState(true);
  const [showInspector, setShowInspector] = useState(true);
  const [treeQuery, setTreeQuery] = useState('');
  const [treeKindFilter, setTreeKindFilter] = useState('');
  const [readingWidth, setReadingWidth] = useState(760);
  const [dirtyIds, setDirtyIds] = useState<Set<string>>(new Set());
  const [topoModalOpen, setTopoModalOpen] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState('bridge-api');
  const [canvasZoom, setCanvasZoom] = useState(100);
  const [frontmatterOpen, setFrontmatterOpen] = useState(false);

  // New Artifact Dialog state
  const [newArtOpen, setNewArtOpen] = useState(false);
  const [artTitle, setArtTitle] = useState('');
  const [artKind, setArtKind] = useState<Kind>('design');
  const [artParent, setArtParent] = useState<string>('design');
  const [artLabels, setArtLabels] = useState<string[]>(['architecture', 'v2']);
  const [artSummary, setArtSummary] = useState('');

  // Hub & Context Bridge state
  const [hubSubTab, setHubSubTab] = useState<'notebook' | 'bridge'>('notebook');
  const [charterEditing, setCharterEditing] = useState(false);
  const [charterStatus, setCharterStatus] = useState('active');
  const [charterPurpose, setCharterPurpose] = useState(
    'Provide a deterministic, local-first command center where engineers and coding agents share Markdown specs, topology, and handoffs.',
  );
  const [charterStrategy, setCharterStrategy] = useState(
    'Keep files canonical on disk, enforce revision/ETag write guards, and scope context bundles to exact architectural subgraphs.',
  );
  const [activePhaseIdx, setActivePhaseIdx] = useState(1);
  const [tasks, setTasks] = useState(INITIAL_TASKS);
  const [scratchList, setScratchList] = useState(INITIAL_SCRATCH);
  const [scratchTitle, setScratchTitle] = useState('');
  const [scratchBody, setScratchBody] = useState('');
  const [handoffNext, setHandoffNext] = useState('Review Ember Forge playground visuals and approve propagation to production shell.');
  const [handoffBlockers, setHandoffBlockers] = useState('None — baseline verification green (11/11 bridge tests, 0 npm vulnerabilities).');
  const [gates, setGates] = useState(INITIAL_GATES);
  const [gateTitle, setGateTitle] = useState('');
  const [gateKind, setGateKind] = useState<RecordGate>('decision');
  const [bridgeScope, setBridgeScope] = useState('project');
  const [bundleGenerated, setBundleGenerated] = useState(true);

  const searchInputRef = useRef<HTMLInputElement>(null);

  function notify(msg: string) {
    setToast(msg);
    if (toastRef.current) clearTimeout(toastRef.current);
    toastRef.current = setTimeout(() => setToast(''), 3000);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (
        e.key === '/' &&
        tab === 'landing' &&
        !paletteOpen &&
        !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement | null)?.tagName || '')
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, paletteOpen]);

  const activeDoc = artifacts.find((a) => a.id === activeArtId) ?? artifacts[2];

  const filteredProjects = useMemo(() => {
    const q = projectQuery.trim().toLowerCase();
    return projects
      .filter((p) => {
        if (projectFilter === 'pinned' && !p.pinned) return false;
        if (projectFilter === 'linked' && !p.repoFullName) return false;
        if (!q) return true;
        return `${p.title} ${p.id} ${p.description} ${p.tags.join(' ')}`.toLowerCase().includes(q);
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [projects, projectQuery, projectFilter]);

  const filteredRepos = useMemo(() => {
    const q = repoQuery.trim().toLowerCase();
    if (!q) return repos;
    return repos.filter((r) => `${r.name} ${r.fullName} ${r.description}`.toLowerCase().includes(q));
  }, [repos, repoQuery]);

  const filteredArtifacts = useMemo(() => {
    const q = treeQuery.trim().toLowerCase();
    return artifacts.filter((a) => {
      if (treeKindFilter && a.kind !== treeKindFilter) return false;
      if (!q) return true;
      return `${a.title} ${a.id} ${a.labels.join(' ')} ${a.kind}`.toLowerCase().includes(q);
    });
  }, [artifacts, treeQuery, treeKindFilter]);

  function openProjectInWorkspace(proj: PlaygroundProject) {
    setActiveProject(proj);
    setInspectedProject(null);
    setTab('workspace');
    notify(`Opened ${proj.title}`);
  }

  function openArtifact(id: string) {
    setActiveArtId(id);
    setOpenTabs((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setTab('workspace');
  }

  function updateActiveBody(nextBody: string) {
    setArtifacts((prev) => prev.map((a) => (a.id === activeDoc.id ? { ...a, body: nextBody } : a)));
    setDirtyIds((prev) => new Set(prev).add(activeDoc.id));
  }

  function saveActiveDoc() {
    setArtifacts((prev) =>
      prev.map((a) => (a.id === activeDoc.id ? { ...a, revision: a.revision + 1 } : a)),
    );
    setDirtyIds((prev) => {
      const next = new Set(prev);
      next.delete(activeDoc.id);
      return next;
    });
    notify(`Saved ${activeDoc.title} · revision r${activeDoc.revision + 1}`);
  }

  function handleCreateProject() {
    const title = projTitle.trim() || 'Untitled Project';
    const id = slugify(title) || `project-${seqRef.current++}`;
    const created: PlaygroundProject = {
      id,
      title,
      description: projDesc.trim() || 'New Ember Forge project initialized from guided stepper.',
      artifactCount: projTemplate === 'agent-os' ? 6 : projTemplate === 'architecture' ? 3 : 1,
      pinned: true,
      charterStatus: 'exploring',
      repoFullName: projRepo || undefined,
      updatedLabel: 'Just now',
      recentArtifacts: projTemplate === 'agent-os' ? ['Charter', 'Phase 1 Plan', 'System Architecture'] : ['Overview'],
      tags: [projTemplate, 'new'],
    };
    setProjects((prev) => [created, ...prev]);
    setNewProjOpen(false);
    setProjStep(0);
    setProjTitle('');
    setProjDesc('');
    setProjRepo('');
    notify(`Created project "${title}"`);
  }

  function handleCreateArtifact() {
    const title = artTitle.trim();
    if (!title) return;
    const id = slugify(title) || `artifact-${seqRef.current++}`;
    const created: PlaygroundArtifact = {
      id,
      title,
      kind: artKind,
      parentId: artParent || null,
      status: 'draft',
      labels: artLabels,
      revision: 1,
      summary: artSummary.trim() || `${ARTIFACT_KIND_META[artKind].label} created in Ember Forge.`,
      body: `## ${title}\n\n${artSummary.trim() || 'Document context and invariants here.'}\n`,
    };
    setArtifacts((prev) => [...prev, created]);
    setActiveArtId(created.id);
    setOpenTabs((prev) => [...prev, created.id]);
    setNewArtOpen(false);
    setArtTitle('');
    setArtSummary('');
    notify(`Created ${ARTIFACT_KIND_META[artKind].label}: ${title}`);
  }

  const commandItems: ForgeCommandItem[] = useMemo(
    () => [
      ...artifacts.map((a) => ({
        id: `art-${a.id}`,
        group: 'Artifacts',
        title: a.title,
        subtitle: `${a.id} · r${a.revision} · ${a.labels.join(', ')}`,
        badge: ARTIFACT_KIND_META[a.kind].label,
        icon: KIND_ICONS[a.kind],
        onSelect: () => openArtifact(a.id),
      })),
      ...GRAPH_NODES.map((n) => ({
        id: `node-${n.id}`,
        group: 'Architecture Nodes',
        title: n.title,
        subtitle: n.subtitle,
        badge: n.kind,
        icon: <Network size={14} />,
        onSelect: () => {
          setSelectedNodeId(n.id);
          setTab('workspace');
          setTopoModalOpen(true);
        },
      })),
      {
        id: 'cmd-new-project',
        group: 'Commands',
        title: 'Create New Project (Guided Stepper)',
        subtitle: 'Launch 4-step project wizard',
        shortcut: 'W',
        icon: <Plus size={14} />,
        onSelect: () => {
          setTab('landing');
          setProjStep(0);
          setNewProjOpen(true);
        },
      },
      {
        id: 'cmd-new-artifact',
        group: 'Commands',
        title: 'Create New Artifact',
        subtitle: 'Searchable 11-kind selector & parent tree',
        shortcut: 'Ctrl+N',
        icon: <FileText size={14} />,
        onSelect: () => {
          setTab('workspace');
          setNewArtOpen(true);
        },
      },
      {
        id: 'cmd-hub',
        group: 'Commands',
        title: 'Open Living Operational Hub',
        subtitle: 'Charter, plan phases, scratch, handoff & context bridge',
        icon: <Library size={14} />,
        onSelect: () => setTab('hub'),
      },
      ...PLAYGROUND_TOOLS.slice(0, 4).map((t) => ({
        id: `tool-${t.id}`,
        group: 'Self-Hosted Tools',
        title: t.name,
        subtitle: t.description,
        badge: t.tag,
        icon: <Compass size={14} />,
        onSelect: () => {
          setTab('landing');
          setSelectedTool(t);
        },
      })),
    ],
    [artifacts],
  );

  const completedTasks = tasks.filter((t) => t.done).length;
  const taskPct = Math.round((completedTasks / Math.max(1, tasks.length)) * 100);
  const bridgeCli = `node packages/core-schema-and-agent-bridge/cli.mjs context ${activeProject.id}${
    bridgeScope === 'artifact'
      ? ' --artifact "system-architecture"'
      : bridgeScope === 'label'
        ? ' --label "architecture"'
        : bridgeScope === 'node'
          ? ' --node "bridge-api" --depth 1'
          : ''
  }`;
  const sampleBundle = `# Context Bundle · ${activeProject.title}\nScope: ${bridgeScope} · Artifacts: ${artifacts.length} · Nodes: ${GRAPH_NODES.length}\n\n## System Architecture (r${activeDoc.revision})\n${activeDoc.summary}\n\n## Linked Contracts\n- [[api-design]] — Loopback endpoints under /api/workspace\n- [[auth-decision]] — Short-lived local token rotation`;

  return (
    <div data-ember-forge="" className="forge-playground-root">
      {/* Persistent Top Playground Navigation Bar */}
      <header className="forge-pg-topbar">
        <div className="forge-pg-topbar-left">
          <EmberWordmark size={30} subtitle="FORGE OVERHAUL" badge="PLAYGROUND" />
          <ForgePillNav<PlaygroundTab>
            ariaLabel="Playground surfaces"
            value={tab}
            onChange={setTab}
            items={[
              { id: 'landing', label: 'Command Center', icon: <Compass size={14} /> },
              { id: 'workspace', label: 'Workspace & Editor', icon: <Columns2 size={14} /> },
              { id: 'hub', label: 'Hub & Bridge', icon: <Library size={14} /> },
              { id: 'lab', label: 'Design System Lab', icon: <Wrench size={14} /> },
            ]}
          />
        </div>

        <div className="forge-pg-topbar-right">
          <button
            type="button"
            className="forge-pg-search-trigger"
            onClick={() => setPaletteOpen(true)}
            aria-label="Open command palette"
          >
            <Search size={13} />
            <span>Quick open</span>
            <kbd className="forge-kbd">Ctrl K</kbd>
          </button>

          <ForgeRubberSegment<ForgeEffectsMode>
            ariaLabel="Motion effects level"
            size="sm"
            value={effects}
            onChange={setEffects}
            options={[
              { value: 'off', label: 'Off' },
              { value: 'subtle', label: 'Subtle' },
              { value: 'expressive', label: 'Expressive' },
            ]}
          />
        </div>
      </header>

      <main className="forge-pg-main">
        {/* ═══ TAB 1: REIMAGINED COMMAND CENTER (LANDING PAGE) ════════════ */}
        {tab === 'landing' ? (
          <ForgeAnimatedContent>
            {/* Bounded Hero Strip with Dither Backdrop + One-Shot Electric Brand Reveal */}
            <section className="forge-hero" aria-label="Ember Forge Hero">
              <ForgeDitherBackdrop />
              <div className="forge-hero-left">
                <button
                  type="button"
                  title="Click to replay one-shot Ember Forge reveal"
                  aria-label="Replay Ember brand reveal"
                  onClick={() => setHeroReplay((k) => k + 1)}
                >
                  <ElectricEmberReveal size={58} replayKey={heroReplay} />
                </button>
                <div className="forge-hero-copy">
                  <span className="forge-kicker">EMBER WORKSPACE · LOCAL-FIRST COMMAND CENTER</span>
                  <h1>Where projects take shape.</h1>
                  <p>
                    Your projects, your tools, and your persistent development context — structured for humans and coding agents.
                  </p>
                  <div className="forge-hero-meta">
                    <span className="forge-chip-mini is-success">
                      <span className="forge-status-dot" /> Local Workspace · {projects.length} projects
                    </span>
                    <span className="forge-chip-mini">
                      <FolderGit2 size={11} /> {repos.filter((r) => r.linked).length}/{repos.length} Forgejo linked
                    </span>
                    <span className="forge-chip-mini is-molten">
                      <Sparkles size={11} /> Playground Fixtures (Redacted)
                    </span>
                  </div>
                </div>
              </div>

              <div className="forge-hero-actions">
                <ForgeSpecularButton
                  variant="secondary"
                  icon={<Brain size={14} />}
                  onClick={() => setSelectedTool(PLAYGROUND_TOOLS[2])}
                >
                  Hindsight Bank
                </ForgeSpecularButton>
                <ForgeSpecularButton
                  variant="primary"
                  icon={<Plus size={15} />}
                  onClick={() => {
                    setProjStep(0);
                    setNewProjOpen(true);
                  }}
                >
                  New Project
                </ForgeSpecularButton>
              </div>
            </section>

            {/* Adaptive Stage: Projects Primary (~75%) + Collapsible Forgejo Rail */}
            <div className="forge-landing-layout" data-repos-collapsed={reposCollapsed ? '' : undefined}>
              <section aria-label="Projects stage">
                <div className="forge-stage-controls">
                  <label className="forge-search-bar">
                    <Search size={15} aria-hidden="true" />
                    <input
                      ref={searchInputRef}
                      type="search"
                      value={projectQuery}
                      onChange={(e) => setProjectQuery(e.target.value)}
                      placeholder="Search projects by title, ID, or tag… (press /)"
                      aria-label="Search projects"
                    />
                    {projectQuery ? (
                      <ForgeIconButton label="Clear project search" size="sm" onClick={() => setProjectQuery('')}>
                        <X size={13} />
                      </ForgeIconButton>
                    ) : null}
                  </label>

                  <div className="forge-row">
                    <ForgeRubberSegment<'all' | 'pinned' | 'linked'>
                      ariaLabel="Filter projects"
                      size="sm"
                      value={projectFilter}
                      onChange={setProjectFilter}
                      options={[
                        { value: 'all', label: `All (${projects.length})` },
                        { value: 'pinned', label: 'Pinned' },
                        { value: 'linked', label: 'Linked' },
                      ]}
                    />
                    <ForgeRubberSegment<'bento' | 'auto' | 'list'>
                      ariaLabel="Project card layout"
                      size="sm"
                      value={layoutMode}
                      onChange={setLayoutMode}
                      options={[
                        { value: 'bento', label: 'Bento', icon: <Sparkles size={12} /> },
                        { value: 'auto', label: 'Grid', icon: <LayoutGrid size={12} /> },
                        { value: 'list', label: 'List', icon: <List size={12} /> },
                      ]}
                    />
                  </div>
                </div>

                <ForgeMagicBento columns={layoutMode}>
                  {filteredProjects.map((proj) => {
                    const isList = layoutMode === 'list';
                    return (
                      <ForgeMagicCard key={proj.id} featured={proj.pinned && layoutMode === 'bento'}>
                        {isList ? (
                          <div className="forge-project-list-row">
                            <div className="forge-project-card-id">
                              <span className="forge-project-glyph"><Box size={15} /></span>
                              <div>
                                <h3>{proj.title}</h3>
                                <small>{proj.id} · {proj.artifactCount} artifacts · {proj.updatedLabel}</small>
                              </div>
                            </div>
                            <div className="forge-row">
                              <span className={`forge-chip-mini ${proj.charterStatus === 'active' ? 'is-molten' : proj.charterStatus === 'shipped' ? 'is-success' : ''}`}>
                                {proj.charterStatus}
                              </span>
                              <ForgeSpecularButton variant="secondary" size="sm" onClick={() => setInspectedProject(proj)}>
                                Inspect
                              </ForgeSpecularButton>
                              <ForgeSpecularButton variant="primary" size="sm" onClick={() => openProjectInWorkspace(proj)}>
                                Open
                              </ForgeSpecularButton>
                            </div>
                          </div>
                        ) : (
                          <div className="forge-project-card-inner">
                            <div className="forge-project-card-head">
                              <div className="forge-project-card-id">
                                <span className="forge-project-glyph"><Box size={16} /></span>
                                <div>
                                  <h3>{proj.title}</h3>
                                  <small>{proj.id}</small>
                                </div>
                              </div>
                              <div className="forge-row" style={{ gap: 4 }}>
                                <ForgeWarmTooltip label={proj.pinned ? 'Unpin project' : 'Pin project'}>
                                  <ForgeIconButton
                                    label={proj.pinned ? `Unpin ${proj.title}` : `Pin ${proj.title}`}
                                    size="sm"
                                    active={proj.pinned}
                                    onClick={() =>
                                      setProjects((prev) =>
                                        prev.map((p) => (p.id === proj.id ? { ...p, pinned: !p.pinned } : p)),
                                      )
                                    }
                                  >
                                    {proj.pinned ? <PinOff size={13} /> : <Pin size={13} />}
                                  </ForgeIconButton>
                                </ForgeWarmTooltip>
                                <ForgeBranchedMenu
                                  ariaLabel={`Actions for ${proj.title}`}
                                  trigger={
                                    <span className="forge-icon-btn" data-size="sm">
                                      <MoreHorizontal size={14} />
                                    </span>
                                  }
                                  items={[
                                    { id: 'open', label: 'Open Workspace', icon: <ArrowUpRight size={13} />, onSelect: () => openProjectInWorkspace(proj) },
                                    { id: 'hub', label: 'Open Living Hub', icon: <Library size={13} />, onSelect: () => { setActiveProject(proj); setTab('hub'); } },
                                    {
                                      id: 'cli',
                                      label: 'Agent CLI',
                                      icon: <Terminal size={13} />,
                                      children: [
                                        { id: 'brief', label: 'Copy brief command', onSelect: () => notify(`Copied CLI brief for ${proj.id}`) },
                                        { id: 'ctx', label: 'Copy context command', onSelect: () => notify(`Copied CLI context for ${proj.id}`) },
                                      ],
                                    },
                                  ]}
                                />
                              </div>
                            </div>

                            <p className="forge-project-desc">{proj.description}</p>

                            <div className="forge-project-meta-row">
                              <span className={`forge-chip-mini ${proj.charterStatus === 'active' ? 'is-molten' : proj.charterStatus === 'shipped' ? 'is-success' : ''}`}>
                                {proj.charterStatus}
                              </span>
                              <span className="forge-chip-mini">{proj.artifactCount} artifacts</span>
                              {proj.repoFullName ? (
                                <span className="forge-chip-mini is-info">
                                  <GitBranch size={10} /> {proj.repoFullName}
                                </span>
                              ) : null}
                            </div>

                            <div className="forge-project-foot">
                              <span className="forge-dim" style={{ fontSize: 11.5 }}>{proj.updatedLabel}</span>
                              <div className="forge-row" style={{ gap: 6 }}>
                                <ForgeSpecularButton
                                  variant="secondary"
                                  size="sm"
                                  icon={<Eye size={12} />}
                                  onClick={() => setInspectedProject(proj)}
                                >
                                  Inspect
                                </ForgeSpecularButton>
                                <ForgeSpecularButton
                                  variant="primary"
                                  size="sm"
                                  onClick={() => openProjectInWorkspace(proj)}
                                >
                                  Open
                                </ForgeSpecularButton>
                              </div>
                            </div>
                          </div>
                        )}
                      </ForgeMagicCard>
                    );
                  })}
                </ForgeMagicBento>
              </section>

              {/* Collapsible Forgejo Repositories Panel */}
              <aside className="forge-repo-panel" aria-label="Forgejo Repositories">
                <header className="forge-panel-head">
                  <h2>
                    <FolderGit2 size={15} className="forge-text-molten" />
                    {!reposCollapsed ? 'Forgejo Repos' : null}
                  </h2>
                  <div className="forge-row" style={{ gap: 4 }}>
                    <ForgeWarmTooltip label={reposCollapsed ? 'Expand repos' : 'Collapse repos'}>
                      <ForgeIconButton
                        label={reposCollapsed ? 'Expand Forgejo panel' : 'Collapse Forgejo panel'}
                        size="sm"
                        onClick={() => setReposCollapsed((v) => !v)}
                      >
                        <ChevronRight
                          size={14}
                          style={{ transform: reposCollapsed ? 'rotate(180deg)' : 'none', transition: 'transform 160ms' }}
                        />
                      </ForgeIconButton>
                    </ForgeWarmTooltip>
                  </div>
                </header>

                {!reposCollapsed ? (
                  <>
                    <div style={{ padding: '10px 10px 0' }}>
                      <label className="forge-search-bar" style={{ height: 32, minWidth: 0 }}>
                        <Search size={13} />
                        <input
                          value={repoQuery}
                          onChange={(e) => setRepoQuery(e.target.value)}
                          placeholder="Filter repos…"
                          aria-label="Filter Forgejo repositories"
                        />
                      </label>
                    </div>
                    <div className="forge-repo-list">
                      <ForgeAnimatedList
                        items={filteredRepos.map((repo) => ({
                          id: String(repo.id),
                          content: (
                            <div className="forge-repo-item">
                              <div className="forge-repo-info">
                                <strong>{repo.name}</strong>
                                <small>{repo.fullName}</small>
                              </div>
                              <div className="forge-row" style={{ gap: 4 }}>
                                <ForgeSpecularButton
                                  variant={repo.linked ? 'secondary' : 'primary'}
                                  size="sm"
                                  onClick={() => {
                                    if (repo.linked) {
                                      const match = projects.find((p) => p.id === repo.name) ?? projects[0];
                                      openProjectInWorkspace(match);
                                    } else {
                                      setRepos((prev) =>
                                        prev.map((r) => (r.id === repo.id ? { ...r, linked: true } : r)),
                                      );
                                      notify(`Linked ${repo.fullName} to Ember`);
                                    }
                                  }}
                                >
                                  {repo.linked ? 'Open' : 'Link'}
                                </ForgeSpecularButton>
                              </div>
                            </div>
                          ),
                        }))}
                      />
                    </div>
                  </>
                ) : null}
              </aside>
            </div>

            {/* Bottom Self-Hosted Tools Dock (centered with MUI X bottom-right clearance) */}
            <div className="forge-dock-fixed">
              <ForgeDock
                label="Self-Hosted Tools"
                items={PLAYGROUND_TOOLS.map((tool) => ({
                  id: tool.id,
                  label: tool.name,
                  tag: tool.tag,
                  active: selectedTool?.id === tool.id,
                  icon:
                    tool.id === 'hindsight' ? (
                      <Brain size={16} />
                    ) : tool.id === 'forgejo' ? (
                      <FolderGit2 size={16} />
                    ) : tool.id === 'searxng' ? (
                      <Search size={16} />
                    ) : (
                      <Compass size={16} />
                    ),
                  onSelect: () => setSelectedTool(tool),
                }))}
              />
            </div>
          </ForgeAnimatedContent>
        ) : null}

        {/* ═══ TAB 2: REIMAGINED WORKSPACE & EDITOR SHELL ═════════════════ */}
        {tab === 'workspace' ? (
          <ForgeAnimatedContent>
            <div className="forge-ide-frame">
              {/* Top IDE Shell Header */}
              <div className="forge-ide-header">
                <div className="forge-row">
                  <ForgeWarmTooltip label="Toggle explorer sidebar">
                    <ForgeIconButton
                      label="Toggle explorer"
                      active={showTree && !focusMode}
                      onClick={() => {
                        setFocusMode(false);
                        setShowTree((v) => !v);
                      }}
                    >
                      <PanelLeft size={16} />
                    </ForgeIconButton>
                  </ForgeWarmTooltip>
                  <ForgePillNav
                    compact
                    ariaLabel="Workspace views"
                    value="workspace"
                    onChange={(next) => {
                      if (next === 'hub') setTab('hub');
                      else if (next === 'architecture') setTopoModalOpen(true);
                      else notify(`Switched view: ${next}`);
                    }}
                    items={[
                      { id: 'workspace', label: 'Workspace', icon: <FileText size={13} /> },
                      { id: 'architecture', label: 'Architecture', icon: <Network size={13} /> },
                      { id: 'files', label: 'Files', icon: <Folder size={13} /> },
                      { id: 'hub', label: 'Hub', icon: <Library size={13} /> },
                      { id: 'agent', label: 'Agent & Git', icon: <SquareTerminal size={13} /> },
                    ]}
                  />
                </div>

                <div className="forge-row">
                  <ForgeScrubField
                    label="Width"
                    value={readingWidth}
                    onChange={setReadingWidth}
                    min={620}
                    max={1020}
                    step={20}
                    unit="px"
                  />
                  <ForgeSpecularButton
                    variant={focusMode ? 'primary' : 'secondary'}
                    size="sm"
                    icon={<Maximize2 size={12} />}
                    onClick={() => setFocusMode((v) => !v)}
                  >
                    {focusMode ? 'Exit Focus' : 'Focus Mode'}
                  </ForgeSpecularButton>
                  <ForgeSpecularButton
                    variant="primary"
                    size="sm"
                    icon={<Check size={13} />}
                    onClick={saveActiveDoc}
                  >
                    Save {dirtyIds.has(activeDoc.id) ? '•' : ''}
                  </ForgeSpecularButton>
                </div>
              </div>

              {/* 3-Pane IDE Body */}
              <div
                className="forge-ide-body"
                data-focus={focusMode ? 'true' : 'false'}
                data-tree={showTree ? 'true' : 'false'}
                data-inspector={showInspector ? 'true' : 'false'}
              >
                {/* Left Artifact Explorer */}
                {!focusMode && showTree ? (
                  <aside className="forge-ide-sidebar" aria-label="Artifact Explorer">
                    <div style={{ padding: 12, borderBottom: '1px solid var(--forge-steel)' }}>
                      <div className="forge-row-between" style={{ marginBottom: 8 }}>
                        <span className="forge-kicker">PROJECT · {activeProject.title}</span>
                        <ForgeWarmTooltip label="New artifact" shortcut="Ctrl+N">
                          <ForgeIconButton label="New artifact" size="sm" onClick={() => setNewArtOpen(true)}>
                            <Plus size={14} />
                          </ForgeIconButton>
                        </ForgeWarmTooltip>
                      </div>
                      <label className="forge-search-bar" style={{ height: 32, minWidth: 0, marginBottom: 8 }}>
                        <Search size={13} />
                        <input
                          value={treeQuery}
                          onChange={(e) => setTreeQuery(e.target.value)}
                          placeholder="Filter artifacts…"
                          aria-label="Filter artifacts"
                        />
                      </label>
                      <ForgeGlideSelect
                        ariaLabel="Filter by kind"
                        value={treeKindFilter}
                        onChange={setTreeKindFilter}
                        options={[
                          { value: '', label: 'All kinds', tag: String(artifacts.length) },
                          { value: 'design', label: 'Design doc' },
                          { value: 'spec', label: 'Specification' },
                          { value: 'decision', label: 'Decision' },
                          { value: 'plan', label: 'Plan' },
                          { value: 'handoff', label: 'Handoff' },
                        ]}
                      />
                    </div>

                    <nav style={{ padding: 8, flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {filteredArtifacts.map((a) => {
                        const depth = a.parentId ? (a.parentId === 'api-design' ? 2 : 1) : 0;
                        const active = a.id === activeDoc.id;
                        return (
                          <button
                            key={a.id}
                            type="button"
                            data-active={active ? '' : undefined}
                            className="forge-tree-row"
                            style={{ paddingLeft: 10 + depth * 14 }}
                            onClick={() => openArtifact(a.id)}
                          >
                            <span style={{ color: active ? 'var(--forge-orange)' : 'var(--forge-muted)' }}>
                              {KIND_ICONS[a.kind]}
                            </span>
                            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {a.title}
                            </span>
                            {dirtyIds.has(a.id) ? <span className="forge-status-dot is-molten" /> : null}
                          </button>
                        );
                      })}
                    </nav>

                    <div style={{ padding: 10, borderTop: '1px solid var(--forge-steel)' }}>
                      <ForgeSpecularButton
                        variant="secondary"
                        size="sm"
                        icon={<Plus size={13} />}
                        style={{ width: '100%' }}
                        onClick={() => setNewArtOpen(true)}
                      >
                        New Artifact
                      </ForgeSpecularButton>
                    </div>
                  </aside>
                ) : null}

                {/* Center Document Workbench */}
                <section className="forge-ide-center" aria-label="Document Workbench">
                  <div className="forge-tab-strip">
                    <div className="forge-doc-tabs">
                      {openTabs.map((id) => {
                        const item = artifacts.find((a) => a.id === id);
                        if (!item) return null;
                        const active = item.id === activeDoc.id;
                        return (
                          <div key={id} className="forge-doc-tab" data-active={active ? '' : undefined}>
                            <button
                              type="button"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                              onClick={() => setActiveArtId(id)}
                            >
                              {KIND_ICONS[item.kind]}
                              <span>{item.title}</span>
                              {dirtyIds.has(id) ? <span className="forge-status-dot is-molten" /> : null}
                            </button>
                            <button
                              type="button"
                              aria-label={`Close ${item.title}`}
                              onClick={() => {
                                const rest = openTabs.filter((t) => t !== id);
                                setOpenTabs(rest.length ? rest : [artifacts[2].id]);
                                if (active && rest.length) setActiveArtId(rest[0]);
                              }}
                            >
                              <X size={12} />
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    <div className="forge-row">
                      <ForgeRubberSegment<'edit' | 'split' | 'preview'>
                        ariaLabel="Markdown view mode"
                        size="sm"
                        value={docMode}
                        onChange={setDocMode}
                        options={[
                          { value: 'edit', label: 'Edit', icon: <Code2 size={12} /> },
                          { value: 'split', label: 'Split', icon: <Columns2 size={12} /> },
                          { value: 'preview', label: 'Preview', icon: <FileText size={12} /> },
                        ]}
                      />
                      <ForgeWarmTooltip label="Toggle artifact inspector">
                        <ForgeIconButton
                          label="Toggle inspector"
                          size="sm"
                          active={showInspector && !focusMode}
                          onClick={() => {
                            setFocusMode(false);
                            setShowInspector((v) => !v);
                          }}
                        >
                          <PanelRight size={15} />
                        </ForgeIconButton>
                      </ForgeWarmTooltip>
                    </div>
                  </div>

                  {/* Edit / Split / Preview Canvas */}
                  <div className="forge-editor-split" data-mode={docMode}>
                    {docMode !== 'preview' ? (
                      <div className="forge-source-pane">
                        <textarea
                          aria-label="Markdown source editor"
                          value={activeDoc.body}
                          onChange={(e) => updateActiveBody(e.target.value)}
                          spellCheck={false}
                        />
                      </div>
                    ) : null}

                    {docMode !== 'edit' ? (
                      <div className="forge-preview-pane">
                        <article className="forge-preview-article" style={{ maxWidth: readingWidth }}>
                          <div className="forge-row" style={{ marginBottom: 4 }}>
                            <span className="forge-kicker">{ARTIFACT_KIND_META[activeDoc.kind].label}</span>
                            <span className="forge-chip-mini">REV {String(activeDoc.revision).padStart(2, '0')}</span>
                            <span className="forge-chip-mini is-molten">{activeDoc.status}</span>
                          </div>
                          <h1>{activeDoc.title}</h1>
                          <p style={{ color: 'var(--forge-muted)', marginBottom: 14 }}>{activeDoc.summary}</p>
                          <div className="forge-row" style={{ marginBottom: 16 }}>
                            {activeDoc.labels.map((l) => (
                              <span key={l} className="forge-chip-mini">#{l}</span>
                            ))}
                          </div>

                          <div className="forge-md">
                            <Markdown remarkPlugins={[remarkGfm]}>{activeDoc.body}</Markdown>
                          </div>

                          {/* Embedded Interactive Topology Preview (expands into Morphing Canvas) */}
                          <div className="forge-topo-card">
                            <header className="forge-panel-head">
                              <h3><Network size={14} className="forge-text-molten" /> Service Topology Preview</h3>
                              <ForgeSpecularButton
                                variant="ghost"
                                size="sm"
                                icon={<Maximize2 size={12} />}
                                onClick={() => setTopoModalOpen(true)}
                              >
                                Expand Canvas
                              </ForgeSpecularButton>
                            </header>
                            <div className="forge-topo-stage">
                              {GRAPH_NODES.map((node) => (
                                <button
                                  key={node.id}
                                  type="button"
                                  data-selected={selectedNodeId === node.id ? '' : undefined}
                                  className="forge-topo-node"
                                  onClick={() => {
                                    setSelectedNodeId(node.id);
                                    notify(`Selected node: ${node.title}`);
                                  }}
                                >
                                  <span className="forge-beam-icon is-molten">
                                    {node.kind === 'client' ? (
                                      <Globe size={14} />
                                    ) : node.kind === 'service' ? (
                                      <Server size={14} />
                                    ) : (
                                      <Database size={14} />
                                    )}
                                  </span>
                                  <span>
                                    <strong style={{ display: 'block', fontSize: 12 }}>{node.title}</strong>
                                    <small style={{ color: 'var(--forge-muted)', fontSize: 10.5 }}>{node.subtitle}</small>
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        </article>
                      </div>
                    ) : null}
                  </div>

                  {/* Floating Dynamic Contextual Toolbar */}
                  <div className="forge-floating-editor-bar">
                    <ForgeDynamicToolbar
                      ariaLabel="Markdown quick actions"
                      actions={[
                        {
                          id: 'heading',
                          label: 'Heading',
                          icon: <FileText size={13} />,
                          onClick: () => {
                            updateActiveBody(`${activeDoc.body}\n\n## New Section\n`);
                            notify('Inserted section heading');
                          },
                        },
                        {
                          id: 'checklist',
                          label: 'Checklist',
                          icon: <ListTodo size={13} />,
                          onClick: () => {
                            updateActiveBody(`${activeDoc.body}\n- [ ] Verify invariant`);
                            notify('Inserted checklist item');
                          },
                        },
                        {
                          id: 'link',
                          label: 'Insert [[Link]]',
                          shortcut: '[[',
                          icon: <Link2 size={13} />,
                          panel: (close) => (
                            <div className="forge-row" style={{ gap: 6 }}>
                              {artifacts
                                .filter((a) => a.id !== activeDoc.id)
                                .slice(0, 3)
                                .map((target) => (
                                  <ForgeSpecularButton
                                    key={target.id}
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => {
                                      updateActiveBody(`${activeDoc.body}\nSee [[${target.id}]].`);
                                      notify(`Linked [[${target.id}]]`);
                                      close();
                                    }}
                                  >
                                    [[{target.id}]]
                                  </ForgeSpecularButton>
                                ))}
                            </div>
                          ),
                        },
                        {
                          id: 'code',
                          label: 'Code Block',
                          icon: <Code2 size={13} />,
                          onClick: () => {
                            updateActiveBody(`${activeDoc.body}\n\n\`\`\`bash\nnode packages/core-schema-and-agent-bridge/cli.mjs read ${activeProject.id} ${activeDoc.id}\n\`\`\``);
                            notify('Inserted CLI code block');
                          },
                        },
                      ]}
                    />
                  </div>
                </section>

                {/* Right Artifact Inspector */}
                {!focusMode && showInspector ? (
                  <aside className="forge-ide-inspector" aria-label="Artifact Inspector">
                    <header className="forge-panel-head">
                      <h3>Artifact Inspector</h3>
                      <span className="forge-chip-mini">r{activeDoc.revision}</span>
                    </header>
                    <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 16, overflow: 'auto' }}>
                      <div className="forge-stack" style={{ gap: 6 }}>
                        <span className="forge-kicker">PROPERTIES</span>
                        <div className="forge-row-between" style={{ fontSize: 12 }}>
                          <span className="forge-muted">Stable ID</span>
                          <code className="forge-mono">{activeDoc.id}</code>
                        </div>
                        <div className="forge-row-between" style={{ fontSize: 12 }}>
                          <span className="forge-muted">Kind</span>
                          <span>{ARTIFACT_KIND_META[activeDoc.kind].label}</span>
                        </div>
                        <div className="forge-row-between" style={{ fontSize: 12 }}>
                          <span className="forge-muted">Status</span>
                          <span className="forge-chip-mini is-molten">{activeDoc.status}</span>
                        </div>
                      </div>

                      <div className="forge-stack" style={{ gap: 8 }}>
                        <span className="forge-kicker">BACKLINKS (2)</span>
                        <button type="button" className="forge-tree-row" onClick={() => openArtifact('api-design')}>
                          <Braces size={13} /> <span>API &amp; Contracts</span>
                        </button>
                        <button type="button" className="forge-tree-row" onClick={() => openArtifact('release-plan')}>
                          <Layers size={13} /> <span>Phase 2 Execution Plan</span>
                        </button>
                      </div>

                      <div className="forge-stack" style={{ gap: 8 }}>
                        <button
                          type="button"
                          className="forge-row-between"
                          style={{ width: '100%' }}
                          onClick={() => setFrontmatterOpen((v) => !v)}
                        >
                          <span className="forge-kicker">FRONTMATTER YAML</span>
                          <ChevronRight
                            size={13}
                            style={{ transform: frontmatterOpen ? 'rotate(90deg)' : 'none', transition: 'transform 150ms' }}
                          />
                        </button>
                        {frontmatterOpen ? (
                          <pre className="forge-terminal-code" style={{ background: 'var(--forge-obsidian)', borderRadius: 8, border: '1px solid var(--forge-steel)', fontSize: 11 }}>
                            {`id: ${activeDoc.id}\nkind: ${activeDoc.kind}\nstatus: ${activeDoc.status}\nrevision: ${activeDoc.revision}\nlabels: [${activeDoc.labels.join(', ')}]`}
                          </pre>
                        ) : null}
                      </div>
                    </div>
                  </aside>
                ) : null}
              </div>

              {/* Status Bar */}
              <footer className="forge-ide-statusbar">
                <div className="forge-row">
                  <span><GitBranch size={11} style={{ verticalAlign: -1 }} /> main</span>
                  <span>·</span>
                  <span><span className="forge-status-dot" /> Working tree clean</span>
                  <span>·</span>
                  <span>{artifacts.length} artifacts</span>
                </div>
                <div className="forge-row">
                  <span>Markdown</span>
                  <span>UTF-8</span>
                  <span>r{activeDoc.revision}</span>
                  <span>Local filesystem</span>
                </div>
              </footer>
            </div>

            {/* Visual indicator showing excluded bottom-right MUI X launcher clearance */}
            <div className="forge-muix-clearance-note" aria-label="Excluded MUI X AI agent button clearance">
              <Bot size={13} className="forge-text-molten" />
              <span>Excluded MUI X Launcher Zone (Untouched)</span>
            </div>
          </ForgeAnimatedContent>
        ) : null}

        {/* ═══ TAB 3: LIVING HUB & CONTEXT BRIDGE ═════════════════════════ */}
        {tab === 'hub' ? (
          <ForgeAnimatedContent className="forge-stack">
            <div className="forge-row-between">
              <div>
                <span className="forge-kicker">LIVING OPERATIONAL NOTEBOOK · {activeProject.title}</span>
                <h2 style={{ fontFamily: 'var(--forge-font-display)', fontSize: 26, letterSpacing: '-0.035em', marginTop: 4 }}>
                  Hub &amp; Context Bridge
                </h2>
              </div>
              <ForgeRubberSegment<'notebook' | 'bridge'>
                ariaLabel="Hub section"
                value={hubSubTab}
                onChange={setHubSubTab}
                options={[
                  { value: 'notebook', label: 'Living Notebook', icon: <BookOpen size={13} /> },
                  { value: 'bridge', label: 'Context Bridge', icon: <SquareTerminal size={13} /> },
                ]}
              />
            </div>

            {hubSubTab === 'notebook' ? (
              <div className="forge-hub-grid">
                {/* Primary Column: Charter + Active Plan Stepper & Tasks + Agent Brief */}
                <div className="forge-stack">
                  <ForgeMagicCard className="forge-surface-card">
                    <div className="forge-row-between" style={{ marginBottom: 12 }}>
                      <div className="forge-row">
                        <span className="forge-kicker">PROJECT CHARTER</span>
                        <span className="forge-chip-mini is-molten">{charterStatus}</span>
                      </div>
                      <ForgeSpecularButton
                        variant={charterEditing ? 'primary' : 'secondary'}
                        size="sm"
                        onClick={() => {
                          if (charterEditing) notify('Charter saved to disk');
                          setCharterEditing((v) => !v);
                        }}
                      >
                        {charterEditing ? 'Save Charter' : 'Edit Charter'}
                      </ForgeSpecularButton>
                    </div>

                    {charterEditing ? (
                      <div className="forge-stack" style={{ gap: 10 }}>
                        <ForgeGlideSelect
                          ariaLabel="Charter status"
                          value={charterStatus}
                          onChange={setCharterStatus}
                          options={[
                            { value: 'exploring', label: 'Exploring' },
                            { value: 'active', label: 'Active' },
                            { value: 'paused', label: 'Paused' },
                            { value: 'shipped', label: 'Shipped' },
                          ]}
                        />
                        <textarea
                          className="forge-textarea"
                          rows={2}
                          value={charterPurpose}
                          onChange={(e) => setCharterPurpose(e.target.value)}
                          aria-label="Charter purpose"
                        />
                        <textarea
                          className="forge-textarea"
                          rows={2}
                          value={charterStrategy}
                          onChange={(e) => setCharterStrategy(e.target.value)}
                          aria-label="Charter strategy"
                        />
                      </div>
                    ) : (
                      <div className="forge-stack" style={{ gap: 10 }}>
                        <div>
                          <small className="forge-dim" style={{ fontSize: 11 }}>PURPOSE</small>
                          <p style={{ fontSize: 13.5, color: 'var(--forge-text-secondary)', marginTop: 3 }}>{charterPurpose}</p>
                        </div>
                        <div>
                          <small className="forge-dim" style={{ fontSize: 11 }}>STRATEGY</small>
                          <p style={{ fontSize: 13.5, color: 'var(--forge-muted)', marginTop: 3 }}>{charterStrategy}</p>
                        </div>
                      </div>
                    )}
                  </ForgeMagicCard>

                  <div className="forge-surface-card forge-stack">
                    <div className="forge-row-between">
                      <div>
                        <span className="forge-kicker">ACTIVE EXECUTION PLAN</span>
                        <h3 style={{ fontFamily: 'var(--forge-font-display)', fontSize: 16, marginTop: 3 }}>
                          Ember Forge Rollout
                        </h3>
                      </div>
                      <span className="forge-chip-mini is-success">{completedTasks}/{tasks.length} tasks ({taskPct}%)</span>
                    </div>

                    <div className="forge-progress-track">
                      <div className="forge-progress-fill" style={{ width: `${taskPct}%` }} />
                    </div>

                    <ForgeStepper
                      mode="phases"
                      activeIndex={activePhaseIdx}
                      onStepChange={setActivePhaseIdx}
                      steps={[
                        { id: 'phase-1', title: 'Phase 1', subtitle: 'Design System', status: 'done' },
                        { id: 'phase-2', title: 'Phase 2', subtitle: 'Playground Review', status: activePhaseIdx > 1 ? 'done' : 'active' },
                        { id: 'phase-3', title: 'Phase 3', subtitle: 'Production Shell', status: activePhaseIdx === 2 ? 'active' : 'pending' },
                      ]}
                    />

                    <div className="forge-stack" style={{ gap: 6, marginTop: 4 }}>
                      {tasks.map((task) => (
                        <div key={task.id} className="forge-repo-item">
                          <ForgeSpringCheck
                            checked={task.done}
                            onChange={(next) =>
                              setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, done: next } : t)))
                            }
                            label={
                              <span style={{ textDecoration: task.done ? 'line-through' : 'none', color: task.done ? 'var(--forge-dim)' : 'var(--forge-text)' }}>
                                {task.title}
                              </span>
                            }
                            description={`${task.phaseId} · ${task.owner}`}
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <ForgeTerminal
                    title="GENERATED AGENT BRIEF · READ BY CLI & MCP"
                    command={`# ${activeProject.title} — Session Brief\nCharter: ${charterStatus.toUpperCase()}\nActive Phase: Phase ${activePhaseIdx + 1} (${completedTasks}/${tasks.length} tasks done)\nNext Step: ${handoffNext}`}
                    onCopied={() => notify('Agent brief copied')}
                  />
                </div>

                {/* Secondary Column: Handoff + Scratch + Context Gate Timeline */}
                <div className="forge-stack">
                  <ForgeMagicCard featured className="forge-surface-card forge-stack">
                    <div className="forge-row-between">
                      <span className="forge-kicker"><Send size={11} /> LATEST SESSION HANDOFF</span>
                      <span className="forge-chip-mini is-molten">Continuation Point</span>
                    </div>
                    <div className="forge-field">
                      <span className="forge-field-label">Next step</span>
                      <input className="forge-input" value={handoffNext} onChange={(e) => setHandoffNext(e.target.value)} />
                    </div>
                    <div className="forge-field">
                      <span className="forge-field-label">Blockers</span>
                      <input className="forge-input" value={handoffBlockers} onChange={(e) => setHandoffBlockers(e.target.value)} />
                    </div>
                    <div className="forge-row" style={{ justifyContent: 'flex-end' }}>
                      <ForgeSpecularButton variant="primary" size="sm" onClick={() => notify('Session handoff updated')}>
                        Save Handoff
                      </ForgeSpecularButton>
                    </div>
                  </ForgeMagicCard>

                  <div className="forge-surface-card forge-stack">
                    <span className="forge-kicker"><NotebookPen size={11} /> SCRATCH NOTEBOOK</span>
                    <div className="forge-row" style={{ gap: 8 }}>
                      <input
                        className="forge-input"
                        style={{ flex: 1 }}
                        value={scratchTitle}
                        onChange={(e) => setScratchTitle(e.target.value)}
                        placeholder="Quick capture title…"
                        aria-label="Scratch title"
                      />
                      <ForgeSpecularButton
                        variant="secondary"
                        size="sm"
                        icon={<Plus size={13} />}
                        onClick={() => {
                          if (!scratchTitle.trim()) return;
                          setScratchList((prev) => [
                            { id: `s-${Date.now()}`, title: scratchTitle.trim(), body: scratchBody.trim() || 'Captured in Living Hub.' },
                            ...prev,
                          ]);
                          setScratchTitle('');
                          setScratchBody('');
                          notify('Scratch note captured');
                        }}
                      >
                        Capture
                      </ForgeSpecularButton>
                    </div>
                    <ForgeAnimatedList
                      items={scratchList.map((s) => ({
                        id: s.id,
                        content: (
                          <div className="forge-repo-item">
                            <div className="forge-repo-info">
                              <strong>{s.title}</strong>
                              <small>{s.promotedTo ? `Promoted → ${s.promotedTo}` : s.body}</small>
                            </div>
                            {!s.promotedTo ? (
                              <ForgeSpecularButton
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setScratchList((prev) =>
                                    prev.map((x) => (x.id === s.id ? { ...x, promotedTo: `note/${slugify(x.title)}` } : x)),
                                  );
                                  notify(`Promoted "${s.title}" to artifact`);
                                }}
                              >
                                Promote
                              </ForgeSpecularButton>
                            ) : null}
                          </div>
                        ),
                      }))}
                    />
                  </div>

                  <div className="forge-surface-card forge-stack">
                    <span className="forge-kicker"><History size={11} /> CONTEXT GATE TIMELINE</span>
                    <div className="forge-row" style={{ gap: 8 }}>
                      <input
                        className="forge-input"
                        style={{ flex: 1 }}
                        value={gateTitle}
                        onChange={(e) => setGateTitle(e.target.value)}
                        placeholder="Record milestone decision or win…"
                        aria-label="Gate record title"
                      />
                      <div style={{ width: 126 }}>
                        <ForgeGlideSelect
                          ariaLabel="Gate type"
                          value={gateKind}
                          onChange={(v) => setGateKind(v as RecordGate)}
                          options={[
                            { value: 'decision', label: 'decision' },
                            { value: 'win', label: 'win' },
                            { value: 'commitment', label: 'commitment' },
                            { value: 'session', label: 'session' },
                          ]}
                        />
                      </div>
                      <ForgeSpecularButton
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          if (!gateTitle.trim()) return;
                          setGates((prev) => [
                            { id: `g-${Date.now()}`, title: gateTitle.trim(), gate: gateKind, what: 'Recorded from Hub gate bar.', revision: prev.length + 1 },
                            ...prev,
                          ]);
                          setGateTitle('');
                          notify(`Recorded ${gateKind} gate`);
                        }}
                      >
                        Record
                      </ForgeSpecularButton>
                    </div>
                    <ForgeAnimatedList
                      items={gates.map((g) => ({
                        id: g.id,
                        content: (
                          <div className="forge-repo-item" style={{ alignItems: 'flex-start' }}>
                            <div className="forge-repo-info">
                              <div className="forge-row" style={{ gap: 6, marginBottom: 3 }}>
                                <span className={`forge-chip-mini ${g.gate === 'win' ? 'is-success' : g.gate === 'decision' ? 'is-molten' : 'is-info'}`}>
                                  {g.gate}
                                </span>
                                <strong>{g.title}</strong>
                              </div>
                              <small style={{ whiteSpace: 'normal' }}>{g.what}</small>
                            </div>
                            <span className="forge-chip-mini">r{g.revision}</span>
                          </div>
                        ),
                      }))}
                    />
                  </div>
                </div>
              </div>
            ) : (
              /* Context Bridge View */
              <div className="forge-stack">
                <ForgeAnimatedBeam activeScope={bridgeScope} />
                <div className="forge-hub-grid">
                  <div className="forge-surface-card forge-stack">
                    <span className="forge-kicker">SCOPED CONTEXT ASSEMBLY</span>
                    <div className="forge-field">
                      <span className="forge-field-label">Select bundle scope</span>
                      <ForgeGlideSelect
                        ariaLabel="Context scope"
                        value={bridgeScope}
                        onChange={setBridgeScope}
                        options={[
                          { value: 'project', label: 'Entire project', tag: `${artifacts.length} docs` },
                          { value: 'artifact', label: 'Artifact & descendants', tag: 'tree' },
                          { value: 'label', label: 'Label: architecture', tag: 'filtered' },
                          { value: 'node', label: 'Architecture subgraph (1 hop)', tag: 'graph' },
                        ]}
                      />
                    </div>
                    <ForgeSpecularButton
                      variant="primary"
                      icon={<FileCode2 size={14} />}
                      onClick={() => {
                        setBundleGenerated(true);
                        notify('Generated scoped Markdown bundle');
                      }}
                    >
                      Generate Context Bundle
                    </ForgeSpecularButton>
                    <ForgeTerminal
                      title="CLI EQUIVALENT"
                      command={bridgeCli}
                      caption="Token estimates below are heuristic (~4 chars/token); exact count depends on agent tokenizer."
                      onCopied={() => notify('CLI command copied')}
                    />
                  </div>

                  <div className="forge-surface-card forge-stack">
                    <div className="forge-row-between">
                      <div>
                        <span className="forge-kicker">MARKDOWN OUTPUT</span>
                        <p className="forge-muted" style={{ fontSize: 12, marginTop: 2 }}>
                          {sampleBundle.length} chars · ~{Math.ceil(sampleBundle.length / 4)} est. tokens
                        </p>
                      </div>
                      <ForgeSpecularButton
                        variant="secondary"
                        size="sm"
                        icon={<Copy size={12} />}
                        onClick={() => notify('Context bundle copied')}
                      >
                        Copy Bundle
                      </ForgeSpecularButton>
                    </div>
                    {bundleGenerated ? (
                      <pre className="forge-terminal-code" style={{ background: 'var(--forge-obsidian)', borderRadius: 10, border: '1px solid var(--forge-steel)', minHeight: 210 }}>
                        {sampleBundle}
                      </pre>
                    ) : null}
                  </div>
                </div>
              </div>
            )}
          </ForgeAnimatedContent>
        ) : null}

        {/* ═══ TAB 4: DESIGN SYSTEM LAB ═══════════════════════════════════ */}
        {tab === 'lab' ? (
          <ForgeAnimatedContent>
            <ForgeLabTab onNotify={notify} onOpenPalette={() => setPaletteOpen(true)} />
          </ForgeAnimatedContent>
        ) : null}
      </main>

      {/* ═══ MODALS & OVERLAYS ══════════════════════════════════════════ */}

      {/* Morphing Project Quick Inspector */}
      <ForgeMorphDialog
        open={Boolean(inspectedProject)}
        onClose={() => setInspectedProject(null)}
        title={inspectedProject?.title ?? ''}
        kicker={`PROJECT QUICK INSPECT · ${inspectedProject?.id ?? ''}`}
        headerActions={
          inspectedProject ? (
            <ForgeSpecularButton
              variant="primary"
              size="sm"
              onClick={() => openProjectInWorkspace(inspectedProject)}
            >
              Open Workspace
            </ForgeSpecularButton>
          ) : null
        }
      >
        {inspectedProject ? (
          <div className="forge-stack">
            <p style={{ color: 'var(--forge-text-secondary)', fontSize: 13.5 }}>{inspectedProject.description}</p>
            <div className="forge-row">
              <span className="forge-chip-mini is-molten">{inspectedProject.charterStatus}</span>
              <span className="forge-chip-mini">{inspectedProject.artifactCount} artifacts</span>
              {inspectedProject.repoFullName ? (
                <span className="forge-chip-mini is-info"><GitBranch size={11} /> {inspectedProject.repoFullName}</span>
              ) : null}
            </div>
            <div className="forge-stack" style={{ gap: 6 }}>
              <span className="forge-kicker">RECENT ARTIFACTS</span>
              {inspectedProject.recentArtifacts.map((name) => (
                <button
                  key={name}
                  type="button"
                  className="forge-repo-item"
                  onClick={() => openProjectInWorkspace(inspectedProject)}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <FileText size={14} className="forge-text-molten" />
                    <strong>{name}</strong>
                  </span>
                  <ArrowUpRight size={14} className="forge-muted" />
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </ForgeMorphDialog>

      {/* Self-Hosted Tool Inspector Dialog */}
      <ForgeMorphDialog
        open={Boolean(selectedTool)}
        onClose={() => setSelectedTool(null)}
        title={selectedTool?.name ?? ''}
        kicker={`SELF-HOSTED TOOL · ${selectedTool?.group ?? ''}`}
      >
        {selectedTool ? (
          <div className="forge-stack">
            <p style={{ color: 'var(--forge-text-secondary)' }}>{selectedTool.description}</p>
            <div className="forge-row">
              <span className={`forge-chip-mini ${selectedTool.status === 'configured' ? 'is-success' : 'is-warning'}`}>
                {selectedTool.status === 'configured' ? 'Configured locally' : 'Status unknown'}
              </span>
              <code className="forge-chip-mini">{selectedTool.url}</code>
            </div>
            <div className="forge-row" style={{ justifyContent: 'flex-end', marginTop: 6 }}>
              <ForgeSpecularButton
                variant="secondary"
                size="sm"
                icon={<Copy size={12} />}
                onClick={() => notify(`Copied URL: ${selectedTool.url}`)}
              >
                Copy URL
              </ForgeSpecularButton>
              <ForgeSpecularButton
                variant="primary"
                size="sm"
                icon={<ArrowUpRight size={13} />}
                onClick={() => {
                  notify(`Would launch ${selectedTool.name}`);
                  setSelectedTool(null);
                }}
              >
                Launch Tool
              </ForgeSpecularButton>
            </div>
          </div>
        ) : null}
      </ForgeMorphDialog>

      {/* Guided New Project Stepper Modal */}
      <ForgeMorphDialog
        open={newProjOpen}
        onClose={() => setNewProjOpen(false)}
        title="Create New Project"
        kicker="GUIDED PROJECT WIZARD"
        wide
      >
        <ForgeStepper
          activeIndex={projStep}
          onStepChange={setProjStep}
          onComplete={handleCreateProject}
          completeLabel="Create Project"
          steps={[
            {
              id: 'identity',
              title: 'Identity',
              subtitle: 'Name & slug',
              canProceed: projTitle.trim().length > 0,
              content: (
                <div className="forge-stack">
                  <div className="forge-field">
                    <span className="forge-field-label">Project Title <small>required</small></span>
                    <input
                      className="forge-input"
                      autoFocus
                      value={projTitle}
                      onChange={(e) => setProjTitle(e.target.value)}
                      placeholder="e.g. Telemetry Engine"
                    />
                  </div>
                  <div className="forge-field">
                    <span className="forge-field-label">Stable Directory ID</span>
                    <input className="forge-input forge-mono" value={slugify(projTitle) || 'telemetry-engine'} readOnly />
                  </div>
                  <div className="forge-field">
                    <span className="forge-field-label">Description <small>optional</small></span>
                    <textarea
                      className="forge-textarea"
                      rows={2}
                      value={projDesc}
                      onChange={(e) => setProjDesc(e.target.value)}
                      placeholder="What does this project build or track?"
                    />
                  </div>
                </div>
              ),
            },
            {
              id: 'template',
              title: 'Template',
              subtitle: 'Starter docs',
              content: (
                <ForgeJellyRadio
                  ariaLabel="Choose project template"
                  value={projTemplate}
                  onChange={setProjTemplate}
                  options={[
                    { value: 'agent-os', label: 'Agent Operating System', badge: '6 docs', description: 'Charter, phased plan, architecture, handoff & context gates.' },
                    { value: 'architecture', label: 'Architecture & API Spec', badge: '3 docs', description: 'System topology graph, API contract spec, and ADR log.' },
                    { value: 'blank', label: 'Blank Workspace', badge: 'Empty', description: 'Clean directory with Git initialized and zero starter clutter.' },
                  ]}
                />
              ),
            },
            {
              id: 'repo',
              title: 'Forgejo Link',
              subtitle: 'Optional remote',
              content: (
                <div className="forge-stack">
                  <div className="forge-field">
                    <span className="forge-field-label">Link existing Forgejo repository <small>optional</small></span>
                    <ForgeGlideSelect
                      ariaLabel="Select Forgejo repository"
                      value={projRepo}
                      onChange={setProjRepo}
                      options={[
                        { value: '', label: 'None (Local Git only)' },
                        ...repos.map((r) => ({ value: r.fullName, label: r.fullName, tag: r.private ? 'private' : 'public' })),
                      ]}
                    />
                  </div>
                </div>
              ),
            },
            {
              id: 'review',
              title: 'Review',
              subtitle: 'Confirm setup',
              content: (
                <div className="forge-stack" style={{ gap: 8 }}>
                  <div className="forge-row-between">
                    <span className="forge-muted">Project</span>
                    <strong>{projTitle || 'Untitled'} ({slugify(projTitle) || 'untitled'})</strong>
                  </div>
                  <div className="forge-row-between">
                    <span className="forge-muted">Template</span>
                    <span className="forge-chip-mini is-molten">{projTemplate}</span>
                  </div>
                  <div className="forge-row-between">
                    <span className="forge-muted">Forgejo Remote</span>
                    <span className="forge-mono">{projRepo || 'Local Git only'}</span>
                  </div>
                </div>
              ),
            },
          ]}
        />
      </ForgeMorphDialog>

      {/* Redesigned New Artifact Dialog (11-Kind Combobox + TreeSelect + ChipInput) */}
      <ForgeMorphDialog
        open={newArtOpen}
        onClose={() => setNewArtOpen(false)}
        title="New Artifact"
        kicker="ARTIFACT EXPLORER · REDESIGNED FORM"
        wide
      >
        <div className="forge-stack">
          <div className="forge-form-grid-2">
            <div className="forge-field">
              <span className="forge-field-label">Title <small>required</small></span>
              <input
                className="forge-input"
                autoFocus
                value={artTitle}
                onChange={(e) => setArtTitle(e.target.value)}
                placeholder="e.g. WebSocket Event Schema"
              />
            </div>
            <div className="forge-field">
              <span className="forge-field-label">Stable ID <small>immutable on disk</small></span>
              <input className="forge-input forge-mono" value={slugify(artTitle) || 'generated-from-title'} readOnly />
            </div>
          </div>

          <div className="forge-form-grid-2">
            <div className="forge-field">
              <span className="forge-field-label">Artifact Type <small>11 supported kinds</small></span>
              <ForgeCombobox
                value={artKind}
                onChange={(v) => setArtKind(v as Kind)}
                placeholder="Search artifact types…"
                options={artifactKinds.map((k) => ({
                  value: k,
                  label: ARTIFACT_KIND_META[k].label,
                  description: ARTIFACT_KIND_META[k].desc,
                  tag: ARTIFACT_KIND_META[k].tag,
                  icon: KIND_ICONS[k],
                }))}
              />
            </div>

            <div className="forge-field">
              <span className="forge-field-label">Parent Artifact <small>folders &amp; non-folders</small></span>
              <ForgeTreeSelect
                value={artParent}
                onChange={setArtParent}
                nodes={artifacts.map((a) => ({
                  id: a.id,
                  title: a.title,
                  parentId: a.parentId,
                  kindLabel: ARTIFACT_KIND_META[a.kind].label,
                  icon: KIND_ICONS[a.kind],
                }))}
              />
            </div>
          </div>

          <div className="forge-field">
            <span className="forge-field-label">Labels <small>press Enter or comma</small></span>
            <ForgeChipInput
              values={artLabels}
              onChange={setArtLabels}
              suggestions={['architecture', 'backend', 'api', 'planning', 'ops']}
            />
          </div>

          <div className="forge-field">
            <span className="forge-field-label">Summary <small>optional</small></span>
            <textarea
              className="forge-textarea"
              rows={2}
              value={artSummary}
              onChange={(e) => setArtSummary(e.target.value)}
              placeholder="One-line summary surfaced in inspector and context bundles…"
            />
          </div>

          <div className="forge-row" style={{ justifyContent: 'flex-end', marginTop: 4 }}>
            <ForgeSpecularButton variant="secondary" onClick={() => setNewArtOpen(false)}>
              Cancel
            </ForgeSpecularButton>
            <ForgeSpecularButton
              variant="primary"
              icon={<Plus size={14} />}
              disabled={!artTitle.trim()}
              onClick={handleCreateArtifact}
            >
              Create Artifact
            </ForgeSpecularButton>
          </div>
        </div>
      </ForgeMorphDialog>

      {/* Expanded Architecture Canvas Morphing Dialog */}
      <ForgeMorphDialog
        open={topoModalOpen}
        onClose={() => setTopoModalOpen(false)}
        title="Architecture Topology Canvas"
        kicker="EXPANDED GRAPH VIEW · REAL NODE IDENTITY"
        wide
        headerActions={
          <ForgeScrubField label="Zoom" value={canvasZoom} onChange={setCanvasZoom} min={70} max={150} step={5} unit="%" />
        }
      >
        <div className="forge-stack">
          <div className="forge-topo-stage" style={{ height: 240, borderRadius: 12, border: '1px solid var(--forge-steel)', transform: `scale(${canvasZoom / 100})`, transformOrigin: 'center' }}>
            {GRAPH_NODES.map((node) => (
              <button
                key={node.id}
                type="button"
                data-selected={selectedNodeId === node.id ? '' : undefined}
                className="forge-topo-node"
                onClick={() => setSelectedNodeId(node.id)}
              >
                <span className="forge-beam-icon is-molten">
                  {node.kind === 'client' ? <Globe size={15} /> : node.kind === 'service' ? <Server size={15} /> : <Database size={15} />}
                </span>
                <span>
                  <strong style={{ display: 'block', fontSize: 13 }}>{node.title}</strong>
                  <small style={{ color: 'var(--forge-muted)', fontSize: 11 }}>{node.subtitle}</small>
                </span>
              </button>
            ))}
          </div>
          {(() => {
            const sel = GRAPH_NODES.find((n) => n.id === selectedNodeId) ?? GRAPH_NODES[0];
            return (
              <div className="forge-row-between" style={{ padding: '10px 14px', borderRadius: 10, border: '1px solid var(--forge-steel)', background: 'var(--forge-obsidian)' }}>
                <div>
                  <span className="forge-kicker">SELECTED NODE · {sel.kind}</span>
                  <div style={{ fontWeight: 600, marginTop: 2 }}>{sel.title} — <span className="forge-muted">{sel.subtitle}</span></div>
                </div>
                <div className="forge-row">
                  {sel.links.map((id) => (
                    <ForgeSpecularButton
                      key={id}
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setTopoModalOpen(false);
                        openArtifact(id);
                      }}
                    >
                      Open {id}
                    </ForgeSpecularButton>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      </ForgeMorphDialog>

      {/* Global Ctrl+K Command Palette */}
      <ForgeCommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        items={commandItems}
      />

      {/* Toast Notification */}
      <AnimatePresence>
        {toast ? (
          <motion.div
            role="status"
            className="forge-toast"
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
          >
            <Activity size={14} className="forge-text-molten" />
            <span>{toast}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
