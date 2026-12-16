'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertCircle,
  Check,
  Code2,
  Copy,
  Eye,
  FileText,
  GripHorizontal,
  Layers,
  LayoutGrid,
  ListTodo,
  Network,
  PanelTopClose,
  PanelTopOpen,
  Pencil,
  Plus,
  Sparkles,
  StickyNote,
  Table2,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { DocumentRecord, Graph, WidgetBlueprint } from '../../../packages/core-schema-and-agent-bridge/types';
import { GraphCanvas, type Selection } from './Architecture';
import {
  createWidget,
  createWidgetFromBlueprint,
  FONT_FAMILIES,
  parseCanvasDocument,
  serializeCanvasDocument,
  type CanvasWidget,
  type DocStyle,
  type WidgetTone,
  type WidgetType,
} from './canvasCodec';
import { applyFormatToTextarea, EditorToolbar, type FormatCommand, type ReferenceItem } from './EditorToolbar';
import { api, copyText, kindLabels, LabelTag, Pill, request } from './kit';
import { LiveMarkdownEditor, type LiveEditorHandle } from './LiveMarkdownEditor';
import { WidgetBlocksRenderer } from './WidgetBlocksRenderer';
import { WidgetCreatorModal } from './WidgetCreatorModal';

const WIDGET_PALETTE: Array<{
  type: WidgetType;
  label: string;
  hint: string;
  icon: typeof FileText;
}> = [
  { type: 'note', label: 'Text Block', hint: 'Formatted writing card', icon: FileText },
  { type: 'sticky', label: 'Sticky Note', hint: 'Warm brainstorming note', icon: StickyNote },
  { type: 'checklist', label: 'Checklist', hint: 'Interactive task items', icon: ListTodo },
  { type: 'callout', label: 'Decision / Callout', hint: 'Highlighted insight box', icon: AlertCircle },
  { type: 'code', label: 'Code Snippet', hint: 'Monospace code block', icon: Code2 },
  { type: 'table', label: 'Data Table', hint: 'Editable rows & columns', icon: Table2 },
  { type: 'milestone', label: 'Roadmap Card', hint: 'Phased progress tracker', icon: Layers },
  { type: 'architecture', label: 'Architecture Map', hint: 'Live topology embed', icon: Network },
];

const TONES: WidgetTone[] = ['carbon', 'amber', 'molten', 'emerald', 'sky', 'violet'];

function WidgetMiniPreview({ type }: { type: WidgetType }) {
  switch (type) {
    case 'sticky':
      return (
        <div className="forge-wprev is-sticky">
          <span className="forge-wprev-line is-title" />
          <span className="forge-wprev-line" />
          <span className="forge-wprev-line is-short" />
        </div>
      );
    case 'checklist':
      return (
        <div className="forge-wprev is-checklist">
          <div><i className="is-done" /><span className="forge-wprev-line" /></div>
          <div><i /><span className="forge-wprev-line is-short" /></div>
          <div><i /><span className="forge-wprev-line" /></div>
        </div>
      );
    case 'callout':
      return (
        <div className="forge-wprev is-callout">
          <span className="forge-wprev-bar" />
          <div style={{ flex: 1, display: 'grid', gap: 4 }}>
            <span className="forge-wprev-line is-title" />
            <span className="forge-wprev-line is-short" />
          </div>
        </div>
      );
    case 'code':
      return (
        <div className="forge-wprev is-code">
          <div className="forge-wprev-dots"><i /><i /><i /></div>
          <span className="forge-wprev-line is-accent" />
          <span className="forge-wprev-line is-short" />
        </div>
      );
    case 'table':
      return (
        <div className="forge-wprev is-table">
          <span /><span /><span />
          <span /><span /><span />
        </div>
      );
    case 'milestone':
      return (
        <div className="forge-wprev is-milestone">
          <div><em className="is-on" /><span className="forge-wprev-line" /></div>
          <div><em /><span className="forge-wprev-line is-short" /></div>
        </div>
      );
    case 'architecture':
      return (
        <div className="forge-wprev is-arch">
          <b /><i /><b />
        </div>
      );
    case 'note':
    default:
      return (
        <div className="forge-wprev is-note">
          <span className="forge-wprev-line is-title" />
          <span className="forge-wprev-line" />
          <span className="forge-wprev-line is-short" />
        </div>
      );
  }
}

function parseChecklist(body: string): Array<{ done: boolean; text: string }> {
  const rows = body
    .split('\n')
    .filter((l) => l.trim())
    .map((line) => {
      const m = line.match(/^\s*-\s+\[([ xX])\]\s*(.*)$/);
      if (m) return { done: m[1].toLowerCase() === 'x', text: m[2] };
      return { done: false, text: line.replace(/^\s*-\s+/, '') };
    });
  return rows.length ? rows : [{ done: false, text: '' }];
}

function serializeChecklist(rows: Array<{ done: boolean; text: string }>): string {
  return rows.map((r) => `- [${r.done ? 'x' : ' '}] ${r.text}`).join('\n');
}

function parseTable(body: string): string[][] {
  const lines = body
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('|'));
  const dataLines = lines.filter((l) => !/^\|[\s:-]+\|$/.test(l.replace(/\|/g, (m) => m)));
  const rows = dataLines.map((line) =>
    line
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim()),
  );
  if (rows.length >= 2) return rows;
  return [
    ['Column 1', 'Column 2'],
    ['Item', 'Detail'],
  ];
}

function serializeTable(rows: string[][]): string {
  if (!rows.length) return '';
  const cols = Math.max(1, ...rows.map((r) => r.length));
  const pad = (r: string[]) => Array.from({ length: cols }, (_, i) => (r[i] ?? '').replace(/\|/g, '/'));
  const head = `| ${pad(rows[0]).join(' | ')} |`;
  const sep = `| ${Array.from({ length: cols }, () => '---').join(' | ')} |`;
  const body = rows.slice(1).map((r) => `| ${pad(r).join(' | ')} |`);
  return [head, sep, ...body].join('\n');
}

function parseMilestones(body: string): Array<{ status: 'pending' | 'active' | 'done'; text: string }> {
  const rows = body
    .split('\n')
    .filter((l) => l.trim())
    .map((line) => {
      const m = line.match(/^\s*\[(pending|active|done)\]\s*(.*)$/i);
      if (m) return { status: m[1].toLowerCase() as 'pending' | 'active' | 'done', text: m[2] };
      return { status: 'pending' as const, text: line.trim() };
    });
  return rows.length ? rows : [{ status: 'active', text: 'Phase 1' }];
}

function serializeMilestones(rows: Array<{ status: 'pending' | 'active' | 'done'; text: string }>): string {
  return rows.map((r) => `[${r.status}] ${r.text}`).join('\n');
}

export function CanvasEditor({
  doc,
  body,
  references,
  graph,
  selection,
  onEdit,
  onJump,
  onOpenCanvas,
  onSelectCanvas,
  widgetVersion = 0,
}: {
  doc: DocumentRecord;
  body: string;
  references: ReferenceItem[];
  graph: Graph | null;
  selection: Selection | null;
  onEdit: (next: string) => void;
  onJump?: (target: string) => void;
  onOpenCanvas: () => void;
  onSelectCanvas: (s: Selection) => void;
  widgetVersion?: number;
}) {
  const parsed = useMemo(() => parseCanvasDocument(body), [body]);
  const [sidebarOpen, setSidebarOpen] = useState(() => parsed.widgets.length > 0 || !parsed.narrative.trim());
  const [narrativeOpen, setNarrativeOpen] = useState(true);
  const [narrativePreview, setNarrativePreview] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [activeWidgetId, setActiveWidgetId] = useState<string | null>(null);
  const [zOrder, setZOrder] = useState<string[]>([]);
  const [previewWidgets, setPreviewWidgets] = useState<Record<string, boolean>>({});
  const [copiedWidget, setCopiedWidget] = useState<string | null>(null);
  const [dragOverBoard, setDragOverBoard] = useState(false);
  const [blueprints, setBlueprints] = useState<WidgetBlueprint[]>([]);
  const [creatorOpen, setCreatorOpen] = useState(false);

  const boardRef = useRef<HTMLDivElement>(null);
  const liveEditorRef = useRef<LiveEditorHandle>(null);
  const widgetAreaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const focusedTargetRef = useRef<'narrative' | string>('narrative');

  useEffect(() => {
    let active = true;
    void request<{ widgets: WidgetBlueprint[] }>(`${api}/widgets`)
      .then((res) => {
        if (active && Array.isArray(res.widgets)) setBlueprints(res.widgets);
      })
      .catch(() => {
        /* library optional if offline */
      });
    return () => {
      active = false;
    };
  }, [widgetVersion]);

  function refreshBlueprints() {
    void request<{ widgets: WidgetBlueprint[] }>(`${api}/widgets`)
      .then((res) => {
        if (Array.isArray(res.widgets)) setBlueprints(res.widgets);
      })
      .catch(() => {});
  }

  function spawnBlueprint(bp: WidgetBlueprint, x?: number, y?: number) {
    const count = parsed.widgets.length;
    const defaultX = 24 + (count % 3) * 348;
    const defaultY = 24 + Math.floor(count / 3) * 252;
    const widget = createWidgetFromBlueprint(bp, x ?? defaultX, y ?? defaultY);
    commit({ widgets: [...parsed.widgets, widget] });
    bringToFront(widget.id);
  }

  function deleteCustomBlueprint(id: string) {
    void request(`${api}/widgets/${encodeURIComponent(id)}`, { method: 'DELETE' })
      .then(() => {
        setBlueprints((prev) => prev.filter((b) => b.id !== id));
      })
      .catch(() => {});
  }

  const docFontCss = FONT_FAMILIES[parsed.style.font].css;
  const docTypographyStyle: CSSProperties = {
    fontFamily: docFontCss,
    fontSize: `${parsed.style.size}px`,
  };

  function commit(next: { style?: DocStyle; narrative?: string; widgets?: CanvasWidget[] }) {
    onEdit(
      serializeCanvasDocument({
        style: next.style ?? parsed.style,
        narrative: next.narrative ?? parsed.narrative,
        widgets: next.widgets ?? parsed.widgets,
      }),
    );
  }

  function bringToFront(id: string) {
    setActiveWidgetId(id);
    setZOrder((prev) => [...prev.filter((x) => x !== id), id]);
  }

  function updateWidget(id: string, patch: Partial<CanvasWidget>) {
    commit({
      widgets: parsed.widgets.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    });
  }

  function spawnWidget(type: WidgetType, x?: number, y?: number) {
    const count = parsed.widgets.length;
    const defaultX = 24 + (count % 3) * 348;
    const defaultY = 24 + Math.floor(count / 3) * 252;
    const widget = createWidget(type, x ?? defaultX, y ?? defaultY);
    commit({ widgets: [...parsed.widgets, widget] });
    bringToFront(widget.id);
  }

  function duplicateWidget(w: CanvasWidget) {
    const copy: CanvasWidget = {
      ...w,
      id: `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      x: w.x + 24,
      y: w.y + 24,
    };
    commit({ widgets: [...parsed.widgets, copy] });
    bringToFront(copy.id);
  }

  function removeWidget(id: string) {
    commit({ widgets: parsed.widgets.filter((w) => w.id !== id) });
    if (activeWidgetId === id) setActiveWidgetId(null);
  }

  function autoArrange() {
    let x = 24;
    let y = 24;
    let rowH = 0;
    const maxRowW = Math.max(780, (boardRef.current?.clientWidth || 980) - 48);
    const arranged = parsed.widgets.map((w) => {
      if (x + w.w > maxRowW && x > 24) {
        x = 24;
        y += rowH + 20;
        rowH = 0;
      }
      const placed = { ...w, x, y };
      x += w.w + 20;
      rowH = Math.max(rowH, w.h);
      return placed;
    });
    commit({ widgets: arranged });
  }

  function handleFormat(cmd: FormatCommand) {
    const target = focusedTargetRef.current;
    if (target !== 'narrative') {
      const w = parsed.widgets.find((item) => item.id === target);
      if (w) {
        applyFormatToTextarea(widgetAreaRefs.current[w.id] ?? null, w.body, cmd, (nextBody) =>
          updateWidget(w.id, { body: nextBody }),
        );
        return;
      }
    }
    setNarrativeOpen(true);
    setNarrativePreview(false);
    liveEditorRef.current?.applyFormat(cmd);
  }

  function startDragWidget(e: ReactPointerEvent<HTMLElement>, w: CanvasWidget) {
    if (e.button !== 0 || (e.target as HTMLElement).closest('input, button')) return;
    e.preventDefault();
    bringToFront(w.id);
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = w.x;
    const origY = w.y;
    const scale = zoom / 100;

    const onMove = (ev: PointerEvent) => {
      const nx = Math.max(12, Math.round((origX + (ev.clientX - startX) / scale) / 12) * 12);
      const ny = Math.max(12, Math.round((origY + (ev.clientY - startY) / scale) / 12) * 12);
      updateWidget(w.id, { x: nx, y: ny });
    };
    const onUp = () => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  }

  function startResizeWidget(e: ReactPointerEvent<HTMLDivElement>, w: CanvasWidget) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    bringToFront(w.id);
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const startY = e.clientY;
    const origW = w.w;
    const origH = w.h;
    const scale = zoom / 100;

    const onMove = (ev: PointerEvent) => {
      const nw = Math.max(220, Math.round((origW + (ev.clientX - startX) / scale) / 12) * 12);
      const nh = Math.max(120, Math.round((origH + (ev.clientY - startY) / scale) / 12) * 12);
      updateWidget(w.id, { w: nw, h: nh });
    };
    const onUp = () => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  }

  function handleBoardDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOverBoard(false);
    if (!boardRef.current) return;
    const rect = boardRef.current.getBoundingClientRect();
    const scale = zoom / 100;
    const x = Math.max(12, (e.clientX - rect.left + boardRef.current.scrollLeft) / scale - 140);
    const y = Math.max(12, (e.clientY - rect.top + boardRef.current.scrollTop) / scale - 32);

    const bpId = e.dataTransfer.getData('application/x-ember-blueprint');
    if (bpId) {
      const bp = blueprints.find((b) => b.id === bpId);
      if (bp) {
        spawnBlueprint(bp, x, y);
        return;
      }
    }

    const type = e.dataTransfer.getData('application/x-ember-widget') as WidgetType;
    if (!type) return;
    spawnWidget(type, x, y);
  }

  const boardMinHeight = useMemo(() => {
    const lowest = parsed.widgets.reduce((max, w) => Math.max(max, w.y + w.h + 80), 420);
    return Math.max(420, lowest);
  }, [parsed.widgets]);

  return (
    <div className="forge-canvas-root">
      <EditorToolbar
        style={parsed.style}
        onStyleChange={(style) => commit({ style })}
        onFormat={handleFormat}
        references={references}
        showWidgetsToggle
        widgetsOpen={sidebarOpen}
        onToggleWidgets={() => setSidebarOpen((v) => !v)}
      />

      <div className="forge-canvas-workspace">
        {sidebarOpen ? (
          <aside className="forge-widget-sidebar" aria-label="Widgets library">
            <div className="forge-widget-sidebar-head">
              <span className="forge-kicker">
                <LayoutGrid size={12} /> WIDGETS
              </span>
              <small className="forge-dim">Click or drag onto canvas</small>
              <button
                type="button"
                className="forge-wc-open-btn"
                onClick={() => setCreatorOpen(true)}
              >
                <Sparkles size={13} /> Create Widget
              </button>
            </div>
            <div className="forge-widget-palette">
              {blueprints.length > 0 && (
                <>
                  <div className="forge-widget-section-label">STUDIO BLUEPRINTS</div>
                  {blueprints.map((bp) => (
                    <div key={bp.id} className="forge-widget-bp-wrap">
                      <button
                        type="button"
                        draggable
                        className={`forge-widget-tile is-blueprint tone-${bp.tone}`}
                        onDragStart={(e) => {
                          e.dataTransfer.setData('application/x-ember-blueprint', bp.id);
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        onClick={() => spawnBlueprint(bp)}
                      >
                        <div className="forge-widget-tile-meta">
                          <strong>
                            <Sparkles size={11} /> {bp.name}
                          </strong>
                          <small>{bp.description || `${bp.category} · ${bp.blocks.length} blocks`}</small>
                        </div>
                      </button>
                      {!bp.builtIn && (
                        <button
                          type="button"
                          className="forge-widget-bp-del"
                          title="Delete custom widget blueprint"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteCustomBlueprint(bp.id);
                          }}
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </div>
                  ))}
                  <div className="forge-widget-section-label">CLASSIC BLOCKS</div>
                </>
              )}
              {WIDGET_PALETTE.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.type}
                    type="button"
                    draggable
                    className="forge-widget-tile"
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-ember-widget', item.type);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    onClick={() => spawnWidget(item.type)}
                  >
                    <WidgetMiniPreview type={item.type} />
                    <div className="forge-widget-tile-meta">
                      <strong>
                        <Icon size={12} /> {item.label}
                      </strong>
                      <small>{item.hint}</small>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        ) : null}

        <div className="forge-canvas-main">
          <div className="forge-canvas-doc-header">
            <div className="forge-canvas-doc-title">
              <span className="forge-kicker">{kindLabels[doc.meta.kind].toUpperCase()}</span>
              <h1>{doc.meta.title}</h1>
              <div className="forge-row" style={{ gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                <Pill status={doc.meta.status} />
                {doc.meta.labels.map((l) => (
                  <LabelTag key={l} label={l} />
                ))}
              </div>
            </div>
            <div className="forge-canvas-controls">
              <button
                type="button"
                className={`forge-ed-pill${narrativeOpen ? ' is-active' : ''}`}
                onClick={() => setNarrativeOpen((v) => !v)}
                title={narrativeOpen ? 'Collapse document text block' : 'Show document text block'}
              >
                {narrativeOpen ? <PanelTopClose size={13} /> : <PanelTopOpen size={13} />}
                <span>{narrativeOpen ? 'Hide Text' : 'Show Text'}</span>
              </button>
              {parsed.widgets.length > 1 ? (
                <button type="button" className="forge-ed-pill" onClick={autoArrange}>
                  <LayoutGrid size={13} /> Auto-arrange
                </button>
              ) : null}
              <div className="forge-canvas-zoom">
                <button type="button" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(75, z - 10))}>
                  <ZoomOut size={13} />
                </button>
                <span className="forge-mono">{zoom}%</span>
                <button type="button" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(140, z + 10))}>
                  <ZoomIn size={13} />
                </button>
              </div>
            </div>
          </div>

          {narrativeOpen ? (
            <section className="forge-canvas-narrative">
              <div className="forge-canvas-narrative-bar">
                <span className="forge-kicker">LIVE DOCUMENT EDITOR</span>
                <button
                  type="button"
                  className="forge-ed-pill"
                  onClick={() => setNarrativePreview((v) => !v)}
                >
                  {narrativePreview ? <Pencil size={12} /> : <Eye size={12} />}
                  <span>{narrativePreview ? 'Live Edit' : 'Read View'}</span>
                </button>
              </div>
              {narrativePreview ? (
                <div className="markdown-body forge-canvas-md" style={docTypographyStyle}>
                  {parsed.narrative.trim() ? (
                    <Markdown remarkPlugins={[remarkGfm]} skipHtml>
                      {parsed.narrative}
                    </Markdown>
                  ) : (
                    <p className="forge-muted">No document text yet. Switch to Live Edit or drop widgets below.</p>
                  )}
                </div>
              ) : (
                <LiveMarkdownEditor
                  ref={liveEditorRef}
                  value={parsed.narrative}
                  style={docTypographyStyle}
                  references={references}
                  graph={graph}
                  selection={selection}
                  onChange={(nextNarrative) => commit({ narrative: nextNarrative })}
                  onJump={onJump ?? (() => {})}
                  onOpenCanvas={onOpenCanvas}
                  onSelectCanvas={onSelectCanvas}
                  onFocusEditor={() => {
                    focusedTargetRef.current = 'narrative';
                  }}
                />
              )}
            </section>
          ) : null}

          <div
            ref={boardRef}
            className={`forge-whiteboard${dragOverBoard ? ' is-drag-over' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
              setDragOverBoard(true);
            }}
            onDragLeave={() => setDragOverBoard(false)}
            onDrop={handleBoardDrop}
          >
            {parsed.widgets.length === 0 ? (
              <div className="forge-whiteboard-empty">
                <LayoutGrid size={22} />
                <strong>Widget Canvas</strong>
                <p>Drag any widget from the sidebar — or click a quick block below — to place resizable cards side-by-side.</p>
                <div className="forge-row" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button type="button" className="forge-ed-pill" onClick={() => spawnWidget('sticky')}>
                    <Plus size={12} /> Sticky Note
                  </button>
                  <button type="button" className="forge-ed-pill" onClick={() => spawnWidget('checklist')}>
                    <Plus size={12} /> Checklist
                  </button>
                  <button type="button" className="forge-ed-pill" onClick={() => spawnWidget('callout')}>
                    <Plus size={12} /> Decision Callout
                  </button>
                  <button type="button" className="forge-ed-pill" onClick={() => spawnWidget('table')}>
                    <Plus size={12} /> Table
                  </button>
                </div>
              </div>
            ) : (
              <div
                className="forge-whiteboard-stage"
                style={{
                  minHeight: boardMinHeight,
                  transform: `scale(${zoom / 100})`,
                  transformOrigin: 'top left',
                }}
              >
                {parsed.widgets.map((w) => {
                  const zIdx = Math.max(1, zOrder.indexOf(w.id) + 2);
                  const isPreview = Boolean(previewWidgets[w.id]);
                  return (
                    <article
                      key={w.id}
                      className={`forge-widget-card tone-${w.tone} type-${w.type}${activeWidgetId === w.id ? ' is-selected' : ''}`}
                      style={{ left: w.x, top: w.y, width: w.w, height: w.h, zIndex: zIdx }}
                      onMouseDown={() => bringToFront(w.id)}
                    >
                      <header className="forge-widget-head" onPointerDown={(e) => startDragWidget(e, w)}>
                        <GripHorizontal size={14} className="forge-widget-grip" aria-hidden="true" />
                        <input
                          className="forge-widget-title-input"
                          value={w.title}
                          aria-label="Widget title"
                          onChange={(e) => updateWidget(w.id, { title: e.target.value })}
                        />
                        <div className="forge-widget-actions">
                          {w.type === 'sticky' || w.type === 'callout' || w.type === 'note' || w.type === 'custom' ? (
                            <div className="forge-widget-tones" aria-label="Widget color">
                              {TONES.map((t) => (
                                <button
                                  key={t}
                                  type="button"
                                  className={`forge-tone-dot tone-${t}${w.tone === t ? ' is-active' : ''}`}
                                  title={`Color: ${t}`}
                                  onClick={() => updateWidget(w.id, { tone: t })}
                                />
                              ))}
                            </div>
                          ) : null}
                          {w.type === 'note' || w.type === 'sticky' || w.type === 'callout' ? (
                            <button
                              type="button"
                              title={isPreview ? 'Edit' : 'Preview Markdown'}
                              onClick={() => setPreviewWidgets((p) => ({ ...p, [w.id]: !p[w.id] }))}
                            >
                              {isPreview ? <Pencil size={12} /> : <Eye size={12} />}
                            </button>
                          ) : null}
                          {w.type === 'code' ? (
                            <button
                              type="button"
                              title="Copy code"
                              onClick={() => {
                                void copyText(w.body).then(() => {
                                  setCopiedWidget(w.id);
                                  setTimeout(() => setCopiedWidget(null), 1400);
                                });
                              }}
                            >
                              {copiedWidget === w.id ? <Check size={12} /> : <Copy size={12} />}
                            </button>
                          ) : null}
                          <button type="button" title="Duplicate widget" onClick={() => duplicateWidget(w)}>
                            <Copy size={12} />
                          </button>
                          <button type="button" title="Delete widget" onClick={() => removeWidget(w.id)}>
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </header>

                      <div className="forge-widget-body">
                        {w.type === 'custom' ? (
                          <WidgetBlocksRenderer
                            blocks={w.blocks || []}
                            safeHtml={w.safeHtml}
                            onChangeBlocks={(nextBlocks) => updateWidget(w.id, { blocks: nextBlocks })}
                            onJump={onJump}
                          />
                        ) : w.type === 'checklist' ? (
                          <div className="forge-widget-checklist" style={docTypographyStyle}>
                            {parseChecklist(w.body).map((row, idx, arr) => (
                              <div key={idx} className="forge-widget-check-row">
                                <input
                                  type="checkbox"
                                  checked={row.done}
                                  onChange={() => {
                                    const next = arr.map((r, i) => (i === idx ? { ...r, done: !r.done } : r));
                                    updateWidget(w.id, { body: serializeChecklist(next) });
                                  }}
                                />
                                <input
                                  className={row.done ? 'is-done' : ''}
                                  value={row.text}
                                  placeholder="Task item…"
                                  onChange={(e) => {
                                    const next = arr.map((r, i) => (i === idx ? { ...r, text: e.target.value } : r));
                                    updateWidget(w.id, { body: serializeChecklist(next) });
                                  }}
                                />
                                <button
                                  type="button"
                                  aria-label="Remove item"
                                  onClick={() => {
                                    const next = arr.filter((_, i) => i !== idx);
                                    updateWidget(w.id, { body: serializeChecklist(next) });
                                  }}
                                >
                                  <Trash2 size={11} />
                                </button>
                              </div>
                            ))}
                            <button
                              type="button"
                              className="forge-widget-add-row"
                              onClick={() => {
                                const rows = [...parseChecklist(w.body), { done: false, text: '' }];
                                updateWidget(w.id, { body: serializeChecklist(rows) });
                              }}
                            >
                              <Plus size={12} /> Add item
                            </button>
                          </div>
                        ) : w.type === 'table' ? (
                          <div className="forge-widget-table-wrap">
                            {(() => {
                              const rows = parseTable(w.body);
                              return (
                                <>
                                  <table className="forge-widget-table">
                                    <tbody>
                                      {rows.map((row, rIdx) => (
                                        <tr key={rIdx}>
                                          {row.map((cell, cIdx) => (
                                            <td key={cIdx} className={rIdx === 0 ? 'is-head' : ''}>
                                              <input
                                                value={cell}
                                                onChange={(e) => {
                                                  const next = rows.map((r, ri) =>
                                                    ri === rIdx ? r.map((c, ci) => (ci === cIdx ? e.target.value : c)) : r,
                                                  );
                                                  updateWidget(w.id, { body: serializeTable(next) });
                                                }}
                                              />
                                            </td>
                                          ))}
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                  <div className="forge-row" style={{ gap: 6, marginTop: 6 }}>
                                    <button
                                      type="button"
                                      className="forge-widget-add-row"
                                      onClick={() => {
                                        const cols = rows[0]?.length || 2;
                                        updateWidget(w.id, { body: serializeTable([...rows, Array(cols).fill('')]) });
                                      }}
                                    >
                                      <Plus size={11} /> Row
                                    </button>
                                    <button
                                      type="button"
                                      className="forge-widget-add-row"
                                      onClick={() => {
                                        const next = rows.map((r, ri) => [...r, ri === 0 ? `Col ${r.length + 1}` : '']);
                                        updateWidget(w.id, { body: serializeTable(next) });
                                      }}
                                    >
                                      <Plus size={11} /> Column
                                    </button>
                                  </div>
                                </>
                              );
                            })()}
                          </div>
                        ) : w.type === 'milestone' ? (
                          <div className="forge-widget-checklist" style={docTypographyStyle}>
                            {parseMilestones(w.body).map((row, idx, arr) => (
                              <div key={idx} className="forge-widget-check-row">
                                <button
                                  type="button"
                                  className={`forge-milestone-pill is-${row.status}`}
                                  title="Cycle status"
                                  onClick={() => {
                                    const order: Array<'pending' | 'active' | 'done'> = ['pending', 'active', 'done'];
                                    const nextStatus = order[(order.indexOf(row.status) + 1) % order.length];
                                    const next = arr.map((r, i) => (i === idx ? { ...r, status: nextStatus } : r));
                                    updateWidget(w.id, { body: serializeMilestones(next) });
                                  }}
                                >
                                  {row.status}
                                </button>
                                <input
                                  value={row.text}
                                  placeholder="Milestone…"
                                  onChange={(e) => {
                                    const next = arr.map((r, i) => (i === idx ? { ...r, text: e.target.value } : r));
                                    updateWidget(w.id, { body: serializeMilestones(next) });
                                  }}
                                />
                              </div>
                            ))}
                            <button
                              type="button"
                              className="forge-widget-add-row"
                              onClick={() => {
                                const rows = [...parseMilestones(w.body), { status: 'pending' as const, text: 'Next milestone' }];
                                updateWidget(w.id, { body: serializeMilestones(rows) });
                              }}
                            >
                              <Plus size={12} /> Add milestone
                            </button>
                          </div>
                        ) : w.type === 'architecture' ? (
                          graph ? (
                            <GraphCanvas graph={graph} selection={selection} onSelect={onSelectCanvas} onOpen={onOpenCanvas} />
                          ) : (
                            <p className="forge-muted small" style={{ padding: 12 }}>
                              No architecture graph loaded for this project.
                            </p>
                          )
                        ) : w.type === 'code' ? (
                          <div className="forge-widget-code">
                            <input
                              className="forge-widget-lang"
                              value={w.lang || 'ts'}
                              aria-label="Code language"
                              onChange={(e) => updateWidget(w.id, { lang: e.target.value })}
                            />
                            <textarea
                              ref={(el) => {
                                widgetAreaRefs.current[w.id] = el;
                              }}
                              value={w.body}
                              spellCheck={false}
                              aria-label={`${w.title} code`}
                              onFocus={() => {
                                focusedTargetRef.current = w.id;
                              }}
                              onChange={(e) => updateWidget(w.id, { body: e.target.value })}
                            />
                          </div>
                        ) : isPreview ? (
                          <div className="markdown-body forge-widget-md" style={docTypographyStyle}>
                            <Markdown remarkPlugins={[remarkGfm]} skipHtml>
                              {w.body}
                            </Markdown>
                          </div>
                        ) : (
                          <textarea
                            ref={(el) => {
                              widgetAreaRefs.current[w.id] = el;
                            }}
                            className="forge-widget-textarea"
                            style={docTypographyStyle}
                            value={w.body}
                            aria-label={`${w.title} content`}
                            placeholder="Write here…"
                            onFocus={() => {
                              focusedTargetRef.current = w.id;
                            }}
                            onChange={(e) => updateWidget(w.id, { body: e.target.value })}
                          />
                        )}
                      </div>

                      <div
                        className="forge-widget-resize"
                        title="Drag to resize"
                        onPointerDown={(e) => startResizeWidget(e, w)}
                      />
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {creatorOpen && (
        <WidgetCreatorModal
          onClose={() => setCreatorOpen(false)}
          onSaved={() => refreshBlueprints()}
          onCreatedAndDrop={(bp) => {
            refreshBlueprints();
            spawnBlueprint(bp);
          }}
        />
      )}
    </div>
  );
}
