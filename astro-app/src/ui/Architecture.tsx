'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  ArrowUpRight,
  Box,
  CircuitBoard,
  Database,
  Globe,
  Layers3,
  Maximize,
  Network,
  Plus,
  Server,
  Workflow,
} from 'lucide-react';
import type {
  Artifact,
  Graph,
  GraphEdge,
  GraphNode,
  NodeKind,
} from '../../../packages/core-schema-and-agent-bridge/types';
import { ForgeGlideSelect, ForgeScrubField, ForgeSpecularButton } from './forge';
import { Blank, IconButton, Modal, filenameId, message, projectApi, request } from './kit';

export type Selection = { kind: 'node' | 'edge'; id: string };
const nodeIcons = {
  client: Globe,
  service: Server,
  queue: Layers3,
  worker: Box,
  storage: Database,
  external: CircuitBoard,
};
const nodeKinds: NodeKind[] = ['client', 'service', 'queue', 'storage', 'worker', 'external'];

export function GraphCanvas({
  graph,
  selection,
  onSelect,
  onOpen,
  onMove,
  large = false,
}: {
  graph: Graph;
  selection?: Selection | null;
  onSelect: (s: Selection) => void;
  onOpen?: () => void;
  onMove?: (id: string, x: number, y: number) => void;
  large?: boolean;
}) {
  const canvas = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(740);
  const [zoomPct, setZoomPct] = useState(100);
  const [moved, setMoved] = useState<{ id: string; x: number; y: number } | null>(null);
  const drag = useRef<{ id: string; px: number; py: number; x: number; y: number; active: boolean } | null>(null);
  const marker = useId().replace(/:/g, '');
  const height = large ? 430 : 216;
  const zoom = zoomPct / 100;

  useEffect(() => {
    if (!canvas.current) return;
    const observer = new ResizeObserver((entries) => setWidth(entries[0].contentRect.width || 740));
    observer.observe(canvas.current);
    return () => observer.disconnect();
  }, []);

  const nodes = graph.nodes.map((n) => (moved?.id === n.id ? { ...n, x: moved.x, y: moved.y } : n));
  const narrow = width < 510 && typeof window !== 'undefined' && window.innerWidth <= 560;
  const nodeWidth = narrow ? 87 : width < 520 ? 110 : width < 640 ? 126 : 154;
  const positions = new Map(nodes.map((n) => [n.id, { x: (n.x * width) / 100, y: (n.y * height) / 100 }]));

  const link = (edge: GraphEdge) => {
    const a = positions.get(edge.source);
    const b = positions.get(edge.target);
    if (!a || !b) return null;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const horizontal = Math.abs(dx) > Math.abs(dy) * 1.06;
    const s = horizontal
      ? { x: a.x + Math.sign(dx) * (nodeWidth / 2), y: a.y }
      : { x: a.x, y: a.y + Math.sign(dy) * (narrow ? 21.5 : 25) };
    const e = horizontal
      ? { x: b.x - Math.sign(dx) * (nodeWidth / 2 + 5), y: b.y }
      : { x: b.x, y: b.y - Math.sign(dy) * (narrow ? 26.5 : 30) };
    const m = { x: (s.x + e.x) / 2, y: (s.y + e.y) / 2 };
    return {
      d: horizontal
        ? `M ${s.x},${s.y} C ${m.x},${s.y} ${m.x},${e.y} ${e.x},${e.y}`
        : `M ${s.x},${s.y} C ${s.x},${m.y} ${e.x},${m.y} ${e.x},${e.y}`,
      x: m.x + (horizontal ? 0 : 38),
      y: m.y + (horizontal ? -15 : 0),
    };
  };

  const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

  return (
    <section className={`graph-frame${large ? ' is-large' : ''}`} aria-label="Service topology diagram">
      <div className="graph-head">
        <span>
          <Network size={15} />
          <strong>Service topology</strong>
          {large ? <span className="metric-chip">r{graph.revision}</span> : null}
        </span>
        {onOpen ? (
          <ForgeSpecularButton variant="ghost" size="sm" trailingIcon={<ArrowUpRight size={13} />} onClick={onOpen}>
            Open canvas
          </ForgeSpecularButton>
        ) : (
          <div className="graph-zoom">
            <ForgeScrubField label="Zoom" value={zoomPct} onChange={setZoomPct} min={65} max={190} step={5} unit="%" />
            <IconButton title="Reset view" onClick={() => setZoomPct(100)}>
              <Maximize size={14} />
            </IconButton>
          </div>
        )}
      </div>

      <div ref={canvas} className="graph-stage" style={{ height }}>
        {nodes.length ? (
          <div className="graph-world" style={{ transform: `scale(${zoom})` }}>
            <svg className="graph-edges" width={width} height={height} aria-hidden="true">
              <defs>
                <marker id={marker} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
                  <path d="M1 1 L6 3.5 L1 6" fill="none" stroke="#686a70" strokeWidth="1.2" />
                </marker>
              </defs>
              {graph.edges.map((edge) => {
                const l = link(edge);
                return (
                  l && (
                    <path
                      className={selection?.kind === 'edge' && selection.id === edge.id ? 'edge-line selected' : 'edge-line'}
                      key={edge.id}
                      d={l.d}
                      markerEnd={`url(#${marker})`}
                    />
                  )
                );
              })}
            </svg>
            {graph.edges.map((edge) => {
              const pos = link(edge);
              return (
                pos && (
                  <button
                    type="button"
                    title={edge.labels.join(', ') || edge.id}
                    key={edge.id}
                    className={`edge-text${selection?.kind === 'edge' && selection.id === edge.id ? ' selected' : ''}`}
                    style={{ left: pos.x, top: pos.y }}
                    onClick={() => onSelect({ kind: 'edge', id: edge.id })}
                  >
                    {edge.label || edge.id}
                  </button>
                )
              );
            })}
            {nodes.map((n) => {
              const Icon = nodeIcons[n.kind];
              const selected = selection?.kind === 'node' && selection.id === n.id;
              return (
                <button
                  type="button"
                  key={n.id}
                  aria-label={`${n.title} node`}
                  aria-pressed={selected}
                  title={n.labels.join(' · ') || n.kind}
                  className={`graph-node ${n.kind}${selected ? ' selected' : ''}${onMove ? ' draggable' : ''}`}
                  style={{ left: `${n.x}%`, top: `${n.y}%`, width: nodeWidth }}
                  onClick={() => onSelect({ kind: 'node', id: n.id })}
                  onPointerDown={(e) => {
                    if (onMove && e.button === 0) {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      drag.current = { id: n.id, px: e.clientX, py: e.clientY, x: n.x, y: n.y, active: false };
                    }
                  }}
                  onPointerMove={(e) => {
                    const d = drag.current;
                    if (!d || d.id !== n.id) return;
                    const dx = e.clientX - d.px;
                    const dy = e.clientY - d.py;
                    if (Math.abs(dx) + Math.abs(dy) < 4 && !d.active) return;
                    d.active = true;
                    setMoved({
                      id: n.id,
                      x: clamp(d.x + (dx / (width * zoom)) * 100, 8, 92),
                      y: clamp(d.y + (dy / (height * zoom)) * 100, 13, 87),
                    });
                  }}
                  onPointerCancel={() => {
                    drag.current = null;
                    setMoved(null);
                  }}
                  onPointerUp={() => {
                    if (drag.current?.active && moved) {
                      onMove?.(n.id, Math.round(moved.x * 10) / 10, Math.round(moved.y * 10) / 10);
                    }
                    drag.current = null;
                    setMoved(null);
                  }}
                >
                  <span className="node-icon">
                    <Icon size={16} />
                  </span>
                  <span>
                    <strong>{n.title}</strong>
                    <small>{n.subtitle || n.kind}</small>
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="graph-empty">
            <Network size={22} /> No nodes in this project yet.
          </div>
        )}
      </div>

      <div className="graph-foot">
        <span>
          <span className="legend-dot" /> {graph.nodes.length} nodes <span className="soft-separator">·</span>{' '}
          {graph.edges.length} connections
        </span>
        <span>
          <span className="mono">{large ? 'DRAG TO ARRANGE' : 'ARCHITECTURE MAP'}</span>
        </span>
      </div>
    </section>
  );
}

type Props = {
  graph: Graph;
  artifacts: Artifact[];
  selection: Selection | null;
  onSelect: (s: Selection | null) => void;
  onSaved: (graph: Graph) => void;
  onReload: () => void;
  onJump: (target: string) => void;
  onScope: (id: string) => void;
  onNotify: (text: string) => void;
};

export function ArchitectureView({
  graph,
  artifacts,
  selection,
  onSelect,
  onSaved,
  onReload,
  onJump,
  onScope,
  onNotify,
}: Props) {
  const [draft, setDraft] = useState(graph);
  const [base, setBase] = useState(graph);
  const [mode, setMode] = useState<'node' | 'edge' | null>(null);
  const [newNodeKind, setNewNodeKind] = useState<NodeKind>('service');
  const [newEdgeSource, setNewEdgeSource] = useState(graph.nodes[0]?.id || '');
  const [newEdgeTarget, setNewEdgeTarget] = useState(graph.nodes[1]?.id || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const dirty = draft !== base;
  useEffect(() => {
    if (!dirty) {
      const raf = requestAnimationFrame(() => {
        setDraft(graph);
        setBase(graph);
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [graph, dirty]);

  const node = selection?.kind === 'node' ? draft.nodes.find((n) => n.id === selection.id) : undefined;
  const edge = selection?.kind === 'edge' ? draft.edges.find((e) => e.id === selection.id) : undefined;

  function change(update: Partial<GraphNode> | Partial<GraphEdge>) {
    if (node) setDraft((v) => ({ ...v, nodes: v.nodes.map((n) => (n.id === node.id ? { ...n, ...update } : n)) }));
    if (edge) setDraft((v) => ({ ...v, edges: v.edges.map((e) => (e.id === edge.id ? { ...e, ...update } : e)) }));
  }

  async function save() {
    if (!dirty || saving) return;
    setError('');
    setSaving(true);
    try {
      const saved = await request<Graph>(`${projectApi(graph.projectId)}/graph`, {
        method: 'PUT',
        data: { nodes: draft.nodes, edges: draft.edges, expectedRevision: base.revision, actor: 'Workspace' },
      });
      setBase(saved);
      setDraft((value) => (value === draft ? saved : { ...value, revision: saved.revision, updatedAt: saved.updatedAt }));
      onSaved(saved);
      onNotify('Architecture saved');
    } catch (e) {
      setError(message(e));
    } finally {
      setSaving(false);
    }
  }

  function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    const data = new FormData(e.currentTarget);
    const title = String(data.get('title') || '').trim();
    const id = filenameId(title);
    if (!id) {
      setError('Enter a name with at least one letter or number.');
      return;
    }
    if (mode === 'node') {
      if (draft.nodes.some((n) => n.id === id)) {
        setError('A node with this ID already exists.');
        return;
      }
      const n: GraphNode = {
        id,
        title,
        kind: newNodeKind,
        subtitle: String(data.get('subtitle') || ''),
        x: clampPosition(22 + (draft.nodes.length % 3) * 27),
        y: 24 + (Math.floor(draft.nodes.length / 3) % 3) * 25,
        labels: [],
        links: [],
      };
      setDraft((v) => ({ ...v, nodes: [...v.nodes, n] }));
      onSelect({ kind: 'node', id });
    } else {
      if (newEdgeSource === newEdgeTarget || draft.edges.some((n) => n.id === id)) {
        setError('Use a unique label and two distinct nodes.');
        return;
      }
      setDraft((v) => ({
        ...v,
        edges: [...v.edges, { id, source: newEdgeSource, target: newEdgeTarget, label: title, labels: [], links: [] }],
      }));
      onSelect({ kind: 'edge', id });
    }
    setMode(null);
  }

  const selected = node || edge;
  const split = (text: string) =>
    text
      .split(/[,\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

  return (
    <div className="view-page architecture-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            <Network size={15} /> PROJECT WORKSPACE
          </span>
          <h1>Architecture</h1>
          <p>Map service boundaries, data flows, and the artifacts behind them.</p>
        </div>
        <div className="row-actions">
          <ForgeSpecularButton
            variant="secondary"
            size="sm"
            disabled={draft.nodes.length < 2}
            icon={<Workflow size={14} />}
            onClick={() => {
              setError('');
              setNewEdgeSource(draft.nodes[0]?.id || '');
              setNewEdgeTarget(draft.nodes[1]?.id || '');
              setMode('edge');
            }}
          >
            Add edge
          </ForgeSpecularButton>
          <ForgeSpecularButton
            variant="secondary"
            size="sm"
            icon={<Plus size={14} />}
            onClick={() => {
              setError('');
              setNewNodeKind('service');
              setMode('node');
            }}
          >
            Add node
          </ForgeSpecularButton>
          <ForgeSpecularButton variant="primary" size="sm" disabled={!dirty} loading={saving} onClick={() => void save()}>
            {saving ? 'Saving…' : 'Save graph'}
          </ForgeSpecularButton>
        </div>
      </div>

      {error && !mode ? (
        <div className="notice error" role="alert">
          {error}{' '}
          <button
            className="text-button"
            onClick={() => {
              setDraft(graph);
              setBase(graph);
              setError('');
              onReload();
            }}
          >
            Reload graph
          </button>
        </div>
      ) : null}

      {dirty && graph.revision !== base.revision ? (
        <div className="notice" role="status">
          A newer graph revision exists on disk. Your local edits have not been discarded.
        </div>
      ) : null}

      <div className="architecture-grid">
        <GraphCanvas
          graph={draft}
          large
          selection={selection}
          onSelect={onSelect}
          onMove={(id, x, y) =>
            setDraft((v) => ({ ...v, nodes: v.nodes.map((n) => (n.id === id ? { ...n, x, y } : n)) }))
          }
        />

        <section className="panel graph-inspector">
          {selected ? (
            <div className="forge-stack" style={{ gap: 10 }}>
              <div>
                <h3>{node ? 'Node' : 'Edge'} inspector</h3>
                <p className="mono muted" style={{ fontSize: 11 }}>{selected.id}</p>
              </div>
              {node ? (
                <>
                  <label>
                    Title
                    <input value={node.title} onChange={(e) => change({ title: e.target.value })} />
                  </label>
                  <div className="forge-field">
                    <span className="forge-field-label">Kind</span>
                    <ForgeGlideSelect
                      ariaLabel="Node kind"
                      value={node.kind}
                      onChange={(v) => change({ kind: v as NodeKind })}
                      options={nodeKinds.map((v) => ({ value: v, label: v }))}
                    />
                  </div>
                  <label>
                    Subtitle
                    <input value={node.subtitle} onChange={(e) => change({ subtitle: e.target.value })} />
                  </label>
                </>
              ) : edge ? (
                <>
                  <label>
                    Label
                    <input value={edge.label} onChange={(e) => change({ label: e.target.value })} />
                  </label>
                  <div className="forge-field">
                    <span className="forge-field-label">From</span>
                    <ForgeGlideSelect
                      ariaLabel="Source node"
                      value={edge.source}
                      onChange={(v) => change({ source: v })}
                      options={draft.nodes.map((n) => ({ value: n.id, label: n.title }))}
                    />
                  </div>
                  <div className="forge-field">
                    <span className="forge-field-label">To</span>
                    <ForgeGlideSelect
                      ariaLabel="Target node"
                      value={edge.target}
                      onChange={(v) => change({ target: v })}
                      options={draft.nodes.map((n) => ({ value: n.id, label: n.title }))}
                    />
                  </div>
                </>
              ) : null}

              <div key={`${selected.id}:${base.revision}`} className="forge-stack" style={{ gap: 8 }}>
                <label>
                  Labels <small>comma separated</small>
                  <input
                    defaultValue={selected.labels.join(', ')}
                    onBlur={(e) => {
                      if (split(e.target.value).join() !== selected.labels.join()) change({ labels: split(e.target.value) });
                    }}
                  />
                </label>
                <label>
                  Links <small>one per line</small>
                  <textarea
                    rows={3}
                    defaultValue={selected.links.join('\n')}
                    onBlur={(e) => {
                      if (split(e.target.value).join() !== selected.links.join()) change({ links: split(e.target.value) });
                    }}
                    placeholder="artifact-id#section"
                  />
                </label>
              </div>

              {selected.links.map((l) => (
                <button key={l} type="button" className="link-list-row" onClick={() => onJump(l)}>
                  <ArrowUpRight size={13} />
                  <span>{artifacts.find((a) => a.id === l.split('#')[0])?.title || l}</span>
                </button>
              ))}

              <div className="row-actions">
                <ForgeSpecularButton
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    setDraft((v) => ({
                      ...v,
                      nodes: node ? v.nodes.filter((n) => n.id !== node.id) : v.nodes,
                      edges: v.edges.filter((e) => (node ? e.source !== node.id && e.target !== node.id : e.id !== edge?.id)),
                    }));
                    onSelect(null);
                  }}
                >
                  Remove
                </ForgeSpecularButton>
                {node ? (
                  <ForgeSpecularButton variant="secondary" size="sm" onClick={() => onScope(node.id)}>
                    Agent scope
                  </ForgeSpecularButton>
                ) : null}
              </div>
            </div>
          ) : (
            <Blank title="Select a node or edge" description="Inspect labels, links, and connections here." icon={<Network size={20} />} />
          )}
        </section>
      </div>

      <section className="panel graph-index">
        <header>
          <h3>Graph inventory</h3>
          <span className="mono muted">
            {draft.nodes.length} nodes / {draft.edges.length} edges
          </span>
        </header>
        <div className="graph-inventory">
          {draft.nodes.map((n) => {
            const Icon = nodeIcons[n.kind];
            return (
              <button key={n.id} className="link-list-row" onClick={() => onSelect({ kind: 'node', id: n.id })}>
                <Icon size={16} />
                <span>
                  {n.title}
                  <small>{n.labels.join(' · ') || n.id}</small>
                </span>
              </button>
            );
          })}
          {draft.edges.map((e) => (
            <button key={`e-${e.id}`} className="link-list-row" onClick={() => onSelect({ kind: 'edge', id: e.id })}>
              <Workflow size={15} />
              <span>
                {e.label || e.id}
                <small>
                  {e.source} → {e.target}
                </small>
              </span>
            </button>
          ))}
        </div>
      </section>

      {mode ? (
        <Modal
          title={`Add ${mode}`}
          kicker="ARCHITECTURE"
          onClose={() => {
            setMode(null);
            setError('');
          }}
        >
          <form onSubmit={add} className="forge-stack">
            {error ? <div className="notice error">{error}</div> : null}
            <div className="forge-field">
              <span className="forge-field-label">{mode === 'node' ? 'Title' : 'Connection label'}</span>
              <input
                className="forge-input"
                name="title"
                autoFocus
                required
                maxLength={mode === 'node' ? 130 : 70}
                placeholder={mode === 'node' ? 'Cache service' : 'replicate'}
              />
            </div>
            {mode === 'node' ? (
              <>
                <div className="forge-field">
                  <span className="forge-field-label">Kind</span>
                  <ForgeGlideSelect
                    ariaLabel="Node kind"
                    value={newNodeKind}
                    onChange={(v) => setNewNodeKind(v as NodeKind)}
                    options={nodeKinds.map((k) => ({ value: k, label: k }))}
                  />
                </div>
                <div className="forge-field">
                  <span className="forge-field-label">Subtitle</span>
                  <input className="forge-input" name="subtitle" maxLength={90} placeholder="Optional description" />
                </div>
              </>
            ) : (
              <div className="forge-form-grid-2">
                <div className="forge-field">
                  <span className="forge-field-label">From</span>
                  <ForgeGlideSelect
                    ariaLabel="Source node"
                    value={newEdgeSource}
                    onChange={setNewEdgeSource}
                    options={draft.nodes.map((n) => ({ value: n.id, label: n.title }))}
                  />
                </div>
                <div className="forge-field">
                  <span className="forge-field-label">To</span>
                  <ForgeGlideSelect
                    ariaLabel="Target node"
                    value={newEdgeTarget}
                    onChange={setNewEdgeTarget}
                    options={draft.nodes.map((n) => ({ value: n.id, label: n.title }))}
                  />
                </div>
              </div>
            )}
            <div className="modal-actions">
              <ForgeSpecularButton variant="secondary" onClick={() => setMode(null)}>
                Cancel
              </ForgeSpecularButton>
              <ForgeSpecularButton type="submit" variant="primary">
                Add {mode}
              </ForgeSpecularButton>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}

function clampPosition(n: number) {
  return Math.min(90, Math.max(10, n));
}
