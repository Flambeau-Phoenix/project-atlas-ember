'use client';

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  Box,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  CircleCheck,
  FileStack,
  FolderOpen,
  GitBranch,
  ListFilter,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  artifactKinds,
  artifactStatuses,
  type Artifact,
  type Kind,
  type Project,
  type Status,
} from '../../../packages/core-schema-and-agent-bridge/types';
import { ForgeGlideSelect, ForgeSpecularButton } from './forge';
import { IconButton, kindIcons, kindLabels, matchesArtifact, statusLabels } from './kit';
import { ExplorerSuggestionCard, type SuggestedDocPreset } from './SuggestedDocs';

export function Explorer({
  project,
  projects,
  artifacts,
  activeId,
  onProject,
  onArtifact,
  onCreateArtifact,
  onCreatePreset,
  onCreateProject,
  onOpenWorkspace,
  onFiles,
  onAgent,
  onRefresh,
}: {
  project: Project | null;
  projects: Project[];
  artifacts: Artifact[];
  activeId: string;
  onProject: (id: string) => void;
  onArtifact: (id: string) => void;
  onCreateArtifact: (parent?: string) => void;
  onCreatePreset?: (preset: SuggestedDocPreset) => void;
  onCreateProject: () => void;
  onOpenWorkspace: () => void;
  onFiles: () => void;
  onAgent: () => void;
  onRefresh: () => void;
}) {
  const [expanded, setExpanded] = useState(new Set(['overview', 'design', 'api-design']));
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [projectFilter, setProjectFilter] = useState('');
  const [filters, setFilters] = useState(false);
  const [query, setQuery] = useState('');
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<Kind | ''>('');
  const [status, setStatus] = useState<Status | ''>('');
  const [dismissedSuggest, setDismissedSuggest] = useState<Record<string, boolean>>({});
  const activeFilter = Boolean(query || label || kind || status);

  const filtered = useMemo(() => {
    const byId = new Map(artifacts.map((a) => [a.id, a]));
    const matching = artifacts.filter(
      (a) =>
        matchesArtifact(a, query) &&
        (!label || a.labels.includes(label)) &&
        (!kind || a.kind === kind) &&
        (!status || a.status === status),
    );
    const show = new Set(matching.map((a) => a.id));
    const auto = new Set<string>();
    for (const a of artifacts.filter((x) => x.id === activeId || (activeFilter && show.has(x.id)))) {
      let id = a.parentId;
      const visited = new Set([a.id]);
      while (id && !visited.has(id)) {
        visited.add(id);
        auto.add(id);
        if (activeFilter) show.add(id);
        id = byId.get(id)?.parentId || null;
      }
    }
    const forest = new Map<string | null, Artifact[]>();
    for (const a of artifacts) {
      if (!show.has(a.id)) continue;
      const visited = new Set([a.id]);
      let cursor = a.parentId;
      let cycle = false;
      while (cursor && byId.has(cursor)) {
        if (visited.has(cursor)) {
          cycle = true;
          break;
        }
        visited.add(cursor);
        cursor = byId.get(cursor)?.parentId ?? null;
      }
      const p = !cycle && a.parentId && show.has(a.parentId) ? a.parentId : null;
      const list = forest.get(p) || [];
      list.push(a);
      forest.set(p, list);
    }
    return { forest, auto, matched: matching.length };
  }, [artifacts, query, label, kind, status, activeFilter, activeId]);

  useEffect(() => {
    const byId = new Map(artifacts.map((a) => [a.id, a]));
    const visited = new Set([activeId]);
    let id = byId.get(activeId)?.parentId;
    const path: string[] = [];
    while (id && !visited.has(id)) {
      visited.add(id);
      path.push(id);
      id = byId.get(id)?.parentId;
    }
    if (path.length) {
      const raf = requestAnimationFrame(() => {
        setExpanded((v) => (path.every((item) => v.has(item)) ? v : new Set([...v, ...path])));
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [activeId, artifacts]);

  const labels = [...new Set(artifacts.flatMap((a) => a.labels))].sort();
  const visibleProjects = useMemo(() => {
    const q = projectFilter.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter((p) => `${p.title} ${p.id}`.toLowerCase().includes(q));
  }, [projects, projectFilter]);

  const toggle = (id: string) =>
    setExpanded((v) => {
      const next = new Set(v);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  function rows(parent: string | null, level = 0, nextSeen = new Set<string>()) {
    return (filtered.forest.get(parent) || []).map((a) => {
      if (nextSeen.has(a.id)) return null;
      const below = (filtered.forest.get(a.id) || []).length > 0;
      const open = expanded.has(a.id) || (activeFilter && filtered.auto.has(a.id));
      const active = activeId === a.id;
      const Icon = a.kind === 'folder' && open ? FolderOpen : kindIcons[a.kind];
      const seen = new Set(nextSeen).add(a.id);
      return (
        <div key={a.id} className={`tree-group${level ? ' has-level' : ''}`}>
          <div
            className={`tree-item ${a.kind}${active ? ' selected' : ''}`}
            style={{ '--level': Math.min(12, level) } as CSSProperties}
          >
            {below ? (
              <button
                type="button"
                className="tree-caret"
                onClick={() => toggle(a.id)}
                title={`${open ? 'Collapse' : 'Expand'} ${a.title}`}
                aria-expanded={open}
              >
                {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </button>
            ) : (
              <span className="tree-caret" />
            )}
            <button
              type="button"
              className="tree-name"
              title={`${a.title} · ${a.id}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => onArtifact(a.id)}
            >
              <Icon size={15} />
              <span>{a.title}</span>
            </button>
            {active ? <span className="tree-active-dot" /> : null}
            {!active && below ? (
              <button
                type="button"
                className="tree-inline-add"
                aria-label={`Create child of ${a.title}`}
                onClick={() => {
                  setExpanded((v) => new Set(v).add(a.id));
                  onCreateArtifact(a.id);
                }}
              >
                <Plus size={13} />
              </button>
            ) : null}
          </div>
          {below && open ? <div className="tree-children">{rows(a.id, level + 1, seen)}</div> : null}
        </div>
      );
    });
  }

  return (
    <>
      <div className="project-group">
        <div className="eyebrow">PROJECT</div>
        <button
          className="project-picker"
          type="button"
          onClick={() => {
            setProjectFilter('');
            setProjectsOpen((v) => !v);
          }}
          aria-label="Switch project"
          aria-expanded={projectsOpen}
        >
          <span className="project-glyph">
            <Box size={17} />
          </span>
          <span className="project-picker-name">
            <strong>{project?.title || 'Select project'}</strong>
            <small>{project?.id || 'local workspace'}</small>
          </span>
          <ChevronsUpDown className="project-caret" size={15} />
        </button>
        {projectsOpen ? (
          <div className="project-menu popover">
            <div className="eyebrow">PROJECTS</div>
            {projects.length > 4 ? (
              <div className="tree-filter" style={{ margin: '4px 4px 6px' }}>
                <Search size={12} />
                <input
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  placeholder="Switch project…"
                  aria-label="Filter projects"
                />
              </div>
            ) : null}
            {visibleProjects.map((p) => (
              <button
                className="menu-row"
                type="button"
                key={p.id}
                onClick={() => {
                  setProjectsOpen(false);
                  setQuery('');
                  setLabel('');
                  setKind('');
                  setStatus('');
                  onProject(p.id);
                }}
              >
                <Box size={14} />
                <span>{p.title}</span>
                {p.id === project?.id ? <CircleCheck size={14} className="accent" /> : null}
              </button>
            ))}
            <div className="menu-border" />
            <button
              className="menu-row"
              type="button"
              onClick={() => {
                setProjectsOpen(false);
                onCreateProject();
              }}
            >
              <Plus size={15} /> New project
            </button>
            <button
              className="menu-row"
              type="button"
              onClick={() => {
                setProjectsOpen(false);
                onOpenWorkspace();
              }}
            >
              <FolderOpen size={15} /> Open workspace folder
            </button>
          </div>
        ) : null}
      </div>

      <div className="explorer-content">
        <div className="explorer-heading">
          <span className="eyebrow">EXPLORER</span>
          <div>
            <IconButton title="Refresh project files" onClick={onRefresh}>
              <RefreshCw size={14} />
            </IconButton>
            <IconButton
              title="Filter by label, status, or kind"
              active={filters || Boolean(label || status || kind)}
              onClick={() => setFilters((v) => !v)}
            >
              <ListFilter size={15} />
            </IconButton>
            <IconButton title="New artifact" disabled={!project} onClick={() => onCreateArtifact()}>
              <Plus size={16} />
            </IconButton>
          </div>
        </div>

        <div className="tree-filter">
          <Search size={14} />
          <input
            aria-label="Filter artifacts"
            placeholder="Filter artifacts…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query ? (
            <IconButton title="Clear filter" onClick={() => setQuery('')}>
              <X size={13} />
            </IconButton>
          ) : null}
        </div>

        {filters ? (
          <div className="extra-filters" style={{ gap: 6 }}>
            <ForgeGlideSelect
              ariaLabel="Filter label"
              value={label}
              onChange={setLabel}
              options={[
                { value: '', label: 'Any label' },
                ...labels.map((l) => ({ value: l, label: l })),
              ]}
            />
            <ForgeGlideSelect
              ariaLabel="Filter status"
              value={status}
              onChange={(v) => setStatus(v as Status | '')}
              options={[
                { value: '', label: 'Any status' },
                ...artifactStatuses.map((s) => ({ value: s, label: statusLabels[s] })),
              ]}
            />
            <ForgeGlideSelect
              ariaLabel="Filter artifact kind"
              value={kind}
              onChange={(v) => setKind(v as Kind | '')}
              options={[
                { value: '', label: 'Any kind' },
                ...artifactKinds.map((k) => ({ value: k, label: kindLabels[k] })),
              ]}
            />
          </div>
        ) : null}

        <nav className="artifact-tree" aria-label="Project artifacts">
          {filtered.forest.size ? (
            rows(null)
          ) : (
            <p className="tree-empty">{activeFilter ? 'No matching artifacts.' : 'No artifacts yet.'}</p>
          )}
        </nav>

        {project && onCreatePreset ? (
          <ExplorerSuggestionCard
            projectId={project.id}
            artifacts={artifacts}
            dismissed={
              Boolean(dismissedSuggest[project.id]) ||
              (typeof window !== 'undefined' && window.sessionStorage.getItem(`ember:suggest:dismiss:${project.id}`) === '1')
            }
            onDismiss={() => {
              setDismissedSuggest((prev) => ({ ...prev, [project.id]: true }));
              try {
                window.sessionStorage.setItem(`ember:suggest:dismiss:${project.id}`, '1');
              } catch {
                /* ignore */
              }
            }}
            onCreatePreset={onCreatePreset}
          />
        ) : null}

        <div className="quick-access">
          <div className="eyebrow">QUICK ACCESS</div>
          <button type="button" onClick={onFiles}>
            <FileStack size={15} /> Project files <span>{artifacts.flatMap((a) => a.assets || []).length}</span>
          </button>
          <button type="button" onClick={onAgent}>
            <GitBranch size={15} /> Source control
          </button>
        </div>
      </div>

      <footer className="explorer-foot">
        <ForgeSpecularButton
          variant="secondary"
          size="sm"
          disabled={!project}
          icon={<Plus size={15} />}
          style={{ width: '100%', justifyContent: 'space-between' }}
          onClick={() => onCreateArtifact()}
        >
          <span>New artifact</span>
          <kbd className="forge-kbd">Ctrl N</kbd>
        </ForgeSpecularButton>
      </footer>
    </>
  );
}
