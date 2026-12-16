'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Box,
  Brain,
  ChevronRight,
  Compass,
  Copy,
  Eye,
  FolderGit2,
  FolderPlus,
  GitBranch,
  Layers,
  LayoutGrid,
  List,
  Maximize2,
  MoreHorizontal,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  ForgejoRepo,
  ForgejoReposResult,
  Project,
  WorkspaceSettings,
} from '../../../packages/core-schema-and-agent-bridge/types';
import {
  ElectricEmberReveal,
  ForgeAnimatedContent,
  ForgeAnimatedList,
  ForgeBranchedMenu,
  ForgeDitherBackdrop,
  ForgeDock,
  ForgeIconButton,
  ForgeMagicBento,
  ForgeMagicCard,
  ForgeMorphDialog,
  ForgeRubberSegment,
  ForgeSpecularButton,
  ForgeWarmTooltip,
  useForgeEffects,
  type ForgeEffectsMode,
} from './forge';
import { copyText, formatDate } from './kit';

type Props = {
  projects: Project[];
  settings: WorkspaceSettings;
  forgejo: ForgejoReposResult | null;
  forgejoLoading: boolean;
  local: boolean;
  onOpenProject: (id: string) => void;
  onNewProject: () => void;
  onOpenTemplates: () => void;
  onOpenSettings: (tab?: 'general' | 'homelab' | 'agent') => void;
  onOpenHindsight: () => void;
  onTogglePin: (projectId: string) => void;
  onRefreshForgejo: () => void;
  onImportRepo: (repo: ForgejoRepo) => Promise<void>;
  onLoadExamples: () => Promise<void>;
};

type EmbedTool = { name: string; tag: string; url: string; embeddable?: boolean };

function buildEmbedTools(settings: WorkspaceSettings): EmbedTool[] {
  let host = '192.168.1.230';
  try {
    host = new URL(settings.hubUrl || 'http://192.168.1.230:8100').hostname;
  } catch {
    /* fallback */
  }
  return [
    { name: 'Mission Control Hub', tag: 'Control', url: settings.hubUrl || `http://${host}:8100/`, embeddable: true },
    { name: 'SearXNG', tag: 'Search', url: `http://${host}:8122/`, embeddable: true },
    { name: 'Crawl4AI', tag: 'Crawler', url: `http://${host}:11235/`, embeddable: true },
    { name: 'Mira Reviewer', tag: 'PR AI', url: `http://${host}:8106/`, embeddable: true },
    { name: 'IT-Tools', tag: 'Utils', url: `http://${host}:8101/`, embeddable: true },
    { name: 'CyberChef', tag: 'Data', url: `http://${host}:8102/`, embeddable: true },
    { name: 'Hoppscotch', tag: 'API', url: `http://${host}:8103/`, embeddable: true },
    { name: 'Excalidraw', tag: 'Canvas', url: 'https://webgameuniverse.com/games/apps/excalidraw/', embeddable: true },
    { name: 'Mermaid Live', tag: 'Diagrams', url: 'https://webgameuniverse.com/games/apps/mermaid/edit/', embeddable: true },
    { name: 'drawDB', tag: 'ERD', url: 'https://webgameuniverse.com/games/apps/drawdb/editor/', embeddable: true },
  ];
}

export function HomeLanding({
  projects,
  settings,
  forgejo,
  forgejoLoading,
  local,
  onOpenProject,
  onNewProject,
  onOpenTemplates,
  onOpenSettings,
  onOpenHindsight,
  onTogglePin,
  onRefreshForgejo,
  onImportRepo,
  onLoadExamples,
}: Props) {
  const { effects, setEffects } = useForgeEffects();
  const [query, setQuery] = useState('');
  const [repoQuery, setRepoQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState<'all' | 'pinned'>('all');
  const [layoutMode, setLayoutMode] = useState<'bento' | 'auto' | 'list'>('bento');
  const [importingId, setImportingId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [embedTool, setEmbedTool] = useState<EmbedTool | null>(null);
  const [embedIframeOpen, setEmbedIframeOpen] = useState(false);
  const [inspectedProject, setInspectedProject] = useState<Project | null>(null);
  const [reposCollapsed, setReposCollapsed] = useState(false);
  const [heroReplay, setHeroReplay] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'Escape' && document.activeElement === searchRef.current) {
        setQuery('');
        searchRef.current?.blur();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pinnedSet = useMemo(() => new Set(settings.pinnedProjects || []), [settings.pinnedProjects]);
  const existingProjectIds = useMemo(() => new Set(projects.map((p) => p.id.toLowerCase())), [projects]);
  const repoBySlug = useMemo(() => {
    const map = new Map<string, ForgejoRepo>();
    for (const r of forgejo?.repos || []) {
      const slug = r.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      map.set(slug, r);
    }
    return map;
  }, [forgejo?.repos]);

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects
      .filter((p) => {
        if (projectFilter === 'pinned' && !pinnedSet.has(p.id)) return false;
        if (!q) return true;
        return `${p.title} ${p.id} ${p.description}`.toLowerCase().includes(q);
      })
      .sort((a, b) => Number(pinnedSet.has(b.id)) - Number(pinnedSet.has(a.id)));
  }, [projects, query, projectFilter, pinnedSet]);

  const filteredRepos = useMemo(() => {
    const list = forgejo?.repos || [];
    const q = repoQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((r) => `${r.fullName} ${r.name} ${r.description}`.toLowerCase().includes(q));
  }, [forgejo?.repos, repoQuery]);

  const embedTools = useMemo(() => buildEmbedTools(settings), [settings]);
  const hasExamples = projects.some((p) => p.id === 'atlas-platform' || p.id === 'tide-toolkit');

  async function handleImport(repo: ForgejoRepo) {
    const normalized = repo.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    if (existingProjectIds.has(normalized)) {
      onOpenProject(normalized);
      return;
    }
    setImportingId(repo.id);
    try {
      await onImportRepo(repo);
    } finally {
      setImportingId(null);
    }
  }

  async function handleExamples() {
    setSeeding(true);
    try {
      await onLoadExamples();
    } finally {
      setSeeding(false);
    }
  }

  return (
    <div className="home-canvas-forge">
      <div className="forge-pg-main">
        <ForgeAnimatedContent>
          {/* Bounded Hero Forge Strip */}
          <section className="forge-hero" aria-label="Ember Workspace">
            <ForgeDitherBackdrop />
            <div className="forge-hero-left">
              <button
                type="button"
                title="Replay Ember brand reveal"
                aria-label="Replay Ember brand reveal"
                onClick={() => setHeroReplay((k) => k + 1)}
              >
                <ElectricEmberReveal size={56} replayKey={heroReplay} />
              </button>
              <div className="forge-hero-copy">
                <span className="forge-kicker">EMBER WORKSPACE · LOCAL-FIRST COMMAND CENTER</span>
                <h1>Where projects take shape.</h1>
                <p>Your projects, your tools, and your persistent development context.</p>
                <div className="forge-hero-meta">
                  <span className="forge-chip-mini is-success">
                    <span className="forge-status-dot" />
                    {local ? 'Local Workspace' : 'Preview'} · {projects.length} project{projects.length === 1 ? '' : 's'}
                  </span>
                  {forgejo?.connected ? (
                    <span className="forge-chip-mini">
                      <FolderGit2 size={11} /> {forgejo.repos.length} Forgejo repos
                    </span>
                  ) : null}
                  <button type="button" className="forge-chip-mini is-molten" onClick={() => onOpenSettings('agent')}>
                    <BookOpen size={11} /> Agent Onboarding &amp; API
                  </button>
                </div>
              </div>
            </div>

            <div className="forge-hero-actions">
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
              <ForgeSpecularButton variant="secondary" size="sm" icon={<Brain size={14} />} onClick={onOpenHindsight}>
                Hindsight
              </ForgeSpecularButton>
              <ForgeSpecularButton variant="secondary" size="sm" icon={<Layers size={14} />} onClick={onOpenTemplates}>
                Templates
              </ForgeSpecularButton>
              <ForgeWarmTooltip label="Workspace Settings & Homelab">
                <ForgeIconButton label="Workspace Settings" onClick={() => onOpenSettings('general')}>
                  <Settings size={16} />
                </ForgeIconButton>
              </ForgeWarmTooltip>
              <ForgeSpecularButton variant="primary" icon={<Plus size={15} />} onClick={onNewProject}>
                New Project
              </ForgeSpecularButton>
            </div>
          </section>

          {/* Primary Projects Stage + Collapsible Forgejo Panel */}
          <div className="forge-landing-layout" data-repos-collapsed={reposCollapsed ? '' : undefined}>
            <section aria-label="Projects">
              <div className="forge-stage-controls">
                <label className="forge-search-bar">
                  <Search size={15} aria-hidden="true" />
                  <input
                    ref={searchRef}
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search projects… (press /)"
                    aria-label="Search all projects"
                  />
                  {query ? (
                    <ForgeIconButton label="Clear search" size="sm" onClick={() => setQuery('')}>
                      <X size={13} />
                    </ForgeIconButton>
                  ) : null}
                </label>

                <div className="forge-row">
                  <ForgeRubberSegment<'all' | 'pinned'>
                    ariaLabel="Filter projects"
                    size="sm"
                    value={projectFilter}
                    onChange={setProjectFilter}
                    options={[
                      { value: 'all', label: `All (${projects.length})` },
                      { value: 'pinned', label: `Pinned (${projects.filter((p) => pinnedSet.has(p.id)).length})` },
                    ]}
                  />
                  <ForgeRubberSegment<'bento' | 'auto' | 'list'>
                    ariaLabel="Project layout"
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

              {filteredProjects.length ? (
                <ForgeMagicBento columns={layoutMode}>
                  {filteredProjects.map((proj) => {
                    const isPinned = pinnedSet.has(proj.id);
                    const linkedRepo = repoBySlug.get(proj.id.toLowerCase());
                    const isList = layoutMode === 'list';

                    return (
                      <ForgeMagicCard key={proj.id} featured={isPinned && layoutMode === 'bento'}>
                        {isList ? (
                          <div className="forge-project-list-row">
                            <div className="forge-project-card-id">
                              <span className="forge-project-glyph">
                                <Box size={15} />
                              </span>
                              <div>
                                <h3>{proj.title}</h3>
                                <small>
                                  {proj.id}
                                  {typeof proj.artifactCount === 'number' ? ` · ${proj.artifactCount} artifacts` : ''}
                                </small>
                              </div>
                            </div>
                            <div className="forge-row">
                              {proj.charter?.status ? (
                                <span className="forge-chip-mini is-molten">{proj.charter.status}</span>
                              ) : null}
                              <ForgeSpecularButton variant="secondary" size="sm" onClick={() => setInspectedProject(proj)}>
                                Inspect
                              </ForgeSpecularButton>
                              <ForgeSpecularButton variant="primary" size="sm" onClick={() => onOpenProject(proj.id)}>
                                Open
                              </ForgeSpecularButton>
                            </div>
                          </div>
                        ) : (
                          <div className="forge-project-card-inner">
                            <div className="forge-project-card-head">
                              <div className="forge-project-card-id">
                                <span className="forge-project-glyph">
                                  <Box size={16} />
                                </span>
                                <div>
                                  <h3 title={proj.title}>{proj.title}</h3>
                                  <small>{proj.id}</small>
                                </div>
                              </div>
                              <div className="forge-row" style={{ gap: 4 }}>
                                <ForgeWarmTooltip label={isPinned ? 'Unpin project' : 'Pin project'}>
                                  <ForgeIconButton
                                    label={isPinned ? `Unpin ${proj.title}` : `Pin ${proj.title}`}
                                    size="sm"
                                    active={isPinned}
                                    onClick={() => onTogglePin(proj.id)}
                                  >
                                    {isPinned ? <PinOff size={13} /> : <Pin size={13} />}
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
                                    {
                                      id: 'open',
                                      label: 'Open Workspace',
                                      icon: <ArrowUpRight size={13} />,
                                      onSelect: () => onOpenProject(proj.id),
                                    },
                                    {
                                      id: 'inspect',
                                      label: 'Quick Inspect',
                                      icon: <Eye size={13} />,
                                      onSelect: () => setInspectedProject(proj),
                                    },
                                    {
                                      id: 'copy-id',
                                      label: 'Copy Project ID',
                                      icon: <Copy size={13} />,
                                      onSelect: () => void copyText(proj.id),
                                    },
                                    {
                                      id: 'pin',
                                      label: isPinned ? 'Unpin project' : 'Pin project',
                                      icon: isPinned ? <PinOff size={13} /> : <Pin size={13} />,
                                      onSelect: () => onTogglePin(proj.id),
                                    },
                                  ]}
                                />
                              </div>
                            </div>

                            <p className="forge-project-desc">
                              {proj.description || 'Open project workspace, Markdown artifacts, and architecture.'}
                            </p>

                            <div className="forge-project-meta-row">
                              {proj.charter?.status ? (
                                <span className="forge-chip-mini is-molten">{proj.charter.status}</span>
                              ) : null}
                              {typeof proj.artifactCount === 'number' ? (
                                <span className="forge-chip-mini">
                                  {proj.artifactCount} artifact{proj.artifactCount === 1 ? '' : 's'}
                                </span>
                              ) : null}
                              {linkedRepo ? (
                                <span className="forge-chip-mini is-info">
                                  <GitBranch size={10} /> {linkedRepo.fullName}
                                </span>
                              ) : null}
                            </div>

                            <div className="forge-project-foot">
                              <span className="forge-dim" style={{ fontSize: 11.5 }}>
                                {proj.createdAt ? `Created ${formatDate(proj.createdAt)}` : proj.id}
                              </span>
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
                                  onClick={() => onOpenProject(proj.id)}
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
              ) : (
                <div className="forge-surface-card" style={{ textAlign: 'center', padding: '36px 20px' }}>
                  <p className="forge-muted" style={{ marginBottom: 14 }}>
                    {query ? 'No projects match that search.' : 'No projects in this workspace yet.'}
                  </p>
                  <div className="forge-row" style={{ justifyContent: 'center' }}>
                    <ForgeSpecularButton variant="primary" icon={<FolderPlus size={14} />} onClick={onNewProject}>
                      Create Project
                    </ForgeSpecularButton>
                    {!hasExamples ? (
                      <ForgeSpecularButton
                        variant="secondary"
                        loading={seeding}
                        icon={<Sparkles size={14} />}
                        onClick={() => void handleExamples()}
                      >
                        Load Example Projects
                      </ForgeSpecularButton>
                    ) : null}
                  </div>
                </div>
              )}

              {!hasExamples && filteredProjects.length > 0 ? (
                <div style={{ marginTop: 12 }}>
                  <ForgeSpecularButton
                    variant="ghost"
                    size="sm"
                    loading={seeding}
                    icon={<Sparkles size={13} />}
                    onClick={() => void handleExamples()}
                  >
                    {seeding ? 'Loading examples…' : 'Load example projects'}
                  </ForgeSpecularButton>
                </div>
              ) : null}
            </section>

            {/* Collapsible Forgejo Repositories Panel */}
            <aside className="forge-repo-panel" aria-label="Forgejo repositories">
              <header className="forge-panel-head">
                <h2>
                  <FolderGit2 size={15} className="forge-text-molten" />
                  {!reposCollapsed ? 'Forgejo Repos' : null}
                </h2>
                <div className="forge-row" style={{ gap: 4 }}>
                  {!reposCollapsed && forgejo?.baseUrl ? (
                    <a
                      href={forgejo.baseUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="forge-icon-btn"
                      data-size="sm"
                      title={`Open Forgejo (${forgejo.baseUrl})`}
                    >
                      <ArrowUpRight size={14} />
                    </a>
                  ) : null}
                  {!reposCollapsed ? (
                    <ForgeIconButton
                      label="Refresh Forgejo repositories"
                      size="sm"
                      disabled={forgejoLoading}
                      onClick={onRefreshForgejo}
                    >
                      <RefreshCw size={13} className={forgejoLoading ? 'forge-spin' : ''} />
                    </ForgeIconButton>
                  ) : null}
                  <ForgeIconButton
                    label={reposCollapsed ? 'Expand repositories' : 'Collapse repositories'}
                    size="sm"
                    onClick={() => setReposCollapsed((v) => !v)}
                  >
                    <ChevronRight
                      size={14}
                      style={{
                        transform: reposCollapsed ? 'rotate(180deg)' : 'none',
                        transition: 'transform 160ms',
                      }}
                    />
                  </ForgeIconButton>
                </div>
              </header>

              {!reposCollapsed ? (
                <>
                  <div style={{ padding: '10px 10px 0' }}>
                    <label className="forge-search-bar" style={{ height: 32, minWidth: 0 }}>
                      <Search size={13} />
                      <input
                        type="search"
                        value={repoQuery}
                        onChange={(e) => setRepoQuery(e.target.value)}
                        placeholder="Filter Forgejo repos…"
                        aria-label="Filter Forgejo repositories"
                      />
                    </label>
                  </div>

                  <div className="forge-repo-list">
                    {forgejoLoading && !forgejo ? (
                      <div style={{ padding: 16, textAlign: 'center', color: 'var(--forge-muted)', fontSize: 12 }}>
                        Connecting to Forgejo…
                      </div>
                    ) : forgejo && !forgejo.connected ? (
                      <div style={{ padding: 14, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
                        <p className="forge-muted" style={{ fontSize: 12 }}>
                          {forgejo.error || 'Forgejo is unreachable.'}
                        </p>
                        <ForgeSpecularButton variant="secondary" size="sm" onClick={() => onOpenSettings('general')}>
                          Configure Forgejo
                        </ForgeSpecularButton>
                      </div>
                    ) : filteredRepos.length ? (
                      <ForgeAnimatedList
                        items={filteredRepos.map((repo) => {
                          const slug = repo.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
                          const linked = existingProjectIds.has(slug);
                          const busy = importingId === repo.id;
                          return {
                            id: String(repo.id),
                            content: (
                              <div className="forge-repo-item">
                                <div className="forge-repo-info">
                                  <strong>{repo.name}</strong>
                                  <small>{repo.fullName}</small>
                                </div>
                                <div className="forge-row" style={{ gap: 4 }}>
                                  <ForgeSpecularButton
                                    variant={linked ? 'secondary' : 'primary'}
                                    size="sm"
                                    disabled={busy}
                                    onClick={() => void handleImport(repo)}
                                  >
                                    {busy ? '…' : linked ? 'Open' : 'Link'}
                                  </ForgeSpecularButton>
                                  {(repo.sshUrl || repo.cloneUrl) ? (
                                    <ForgeIconButton
                                      label={copiedId === repo.id ? 'Copied clone URL' : 'Copy clone URL'}
                                      size="sm"
                                      active={copiedId === repo.id}
                                      onClick={() => {
                                        void copyText(repo.sshUrl || repo.cloneUrl).then(() => {
                                          setCopiedId(repo.id);
                                          setTimeout(() => setCopiedId((c) => (c === repo.id ? null : c)), 1800);
                                        });
                                      }}
                                    >
                                      <Copy size={12} />
                                    </ForgeIconButton>
                                  ) : null}
                                  <a
                                    href={repo.htmlUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="forge-icon-btn"
                                    data-size="sm"
                                    title="Open in Forgejo"
                                  >
                                    <ArrowUpRight size={13} />
                                  </a>
                                </div>
                              </div>
                            ),
                          };
                        })}
                      />
                    ) : (
                      <div style={{ padding: 14, textAlign: 'center', color: 'var(--forge-muted)', fontSize: 12 }}>
                        {repoQuery ? 'No repositories match.' : 'No repositories found.'}
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </aside>
          </div>
        </ForgeAnimatedContent>
      </div>

      {/* Centered Collapsible Self-Hosted Tools Dock */}
      <div className="forge-dock-fixed">
        <ForgeDock
          label="Self-Hosted Tools"
          items={[
            {
              id: 'hindsight',
              label: 'Quick Hindsight Bank',
              tag: 'Memory',
              icon: <Brain size={16} />,
              onSelect: onOpenHindsight,
            },
            ...embedTools.map((tool) => ({
              id: tool.name,
              label: tool.name,
              tag: tool.tag,
              active: embedTool?.name === tool.name,
              icon: tool.tag === 'Search' ? <Search size={16} /> : <Compass size={16} />,
              onSelect: () => {
                setEmbedTool(tool);
                setEmbedIframeOpen(false);
              },
            })),
          ]}
        />
      </div>

      {/* Project Quick Inspector Morphing Dialog */}
      <ForgeMorphDialog
        open={Boolean(inspectedProject)}
        onClose={() => setInspectedProject(null)}
        title={inspectedProject?.title ?? ''}
        kicker={`PROJECT INSPECTOR · ${inspectedProject?.id ?? ''}`}
        headerActions={
          inspectedProject ? (
            <ForgeSpecularButton
              variant="primary"
              size="sm"
              onClick={() => {
                const target = inspectedProject.id;
                setInspectedProject(null);
                onOpenProject(target);
              }}
            >
              Open Workspace
            </ForgeSpecularButton>
          ) : null
        }
      >
        {inspectedProject ? (
          <div className="forge-stack">
            <p style={{ color: 'var(--forge-text-secondary)', fontSize: 13.5 }}>
              {inspectedProject.description || 'No project description set yet.'}
            </p>
            <div className="forge-row">
              {inspectedProject.charter?.status ? (
                <span className="forge-chip-mini is-molten">{inspectedProject.charter.status}</span>
              ) : null}
              <span className="forge-chip-mini">
                {typeof inspectedProject.artifactCount === 'number'
                  ? `${inspectedProject.artifactCount} artifacts`
                  : 'Artifact count unavailable'}
              </span>
              {inspectedProject.createdAt ? (
                <span className="forge-chip-mini">Created {formatDate(inspectedProject.createdAt)}</span>
              ) : null}
            </div>
            {inspectedProject.charter?.purpose ? (
              <div className="forge-surface-card" style={{ padding: 12 }}>
                <span className="forge-kicker">CHARTER PURPOSE</span>
                <p style={{ marginTop: 4, fontSize: 13, color: 'var(--forge-text-secondary)' }}>
                  {inspectedProject.charter.purpose}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </ForgeMorphDialog>

      {/* Self-Hosted Tool Inspector / Embedded Modal */}
      <ForgeMorphDialog
        open={Boolean(embedTool)}
        onClose={() => {
          setEmbedTool(null);
          setEmbedIframeOpen(false);
        }}
        title={embedTool?.name ?? ''}
        kicker={`SELF-HOSTED TOOL · ${embedTool?.tag ?? ''}`}
        wide={embedIframeOpen}
      >
        {embedTool ? (
          <div className="forge-stack">
            <div className="forge-row-between">
              <code className="forge-chip-mini">{embedTool.url}</code>
              <div className="forge-row">
                <ForgeSpecularButton
                  variant="secondary"
                  size="sm"
                  icon={<Copy size={12} />}
                  onClick={() => void copyText(embedTool.url)}
                >
                  Copy URL
                </ForgeSpecularButton>
                {!embedIframeOpen ? (
                  <ForgeSpecularButton
                    variant="secondary"
                    size="sm"
                    icon={<Maximize2 size={12} />}
                    onClick={() => setEmbedIframeOpen(true)}
                  >
                    Open Embedded
                  </ForgeSpecularButton>
                ) : null}
                <a
                  href={embedTool.url}
                  target="_blank"
                  rel="noreferrer"
                  className="forge-btn"
                  data-variant="primary"
                  data-size="sm"
                >
                  <span className="forge-btn-content">
                    Open in Browser <ArrowUpRight size={13} />
                  </span>
                </a>
              </div>
            </div>
            {embedIframeOpen ? (
              <iframe className="embed-iframe" src={embedTool.url} title={embedTool.name} />
            ) : null}
          </div>
        ) : null}
      </ForgeMorphDialog>
    </div>
  );
}
