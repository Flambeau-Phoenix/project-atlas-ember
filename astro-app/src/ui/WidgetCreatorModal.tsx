'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Code2,
  Copy,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import type {
  WidgetBlock,
  WidgetBlueprint,
  WidgetComponentKind,
  WidgetTone,
} from '../../../packages/core-schema-and-agent-bridge/types';
import { api, filenameId, message, Modal, request } from './kit';
import { WidgetBlocksRenderer } from './WidgetBlocksRenderer';
import { IMPORT_SAMPLES, importReactSourceToWidget } from './widgetImporter';

const TONES: WidgetTone[] = ['carbon', 'amber', 'molten', 'emerald', 'sky', 'violet'];

const COMPONENT_GROUPS: Array<{
  group: string;
  items: Array<{ kind: WidgetComponentKind; label: string; hint: string }>;
}> = [
  {
    group: 'Structure',
    items: [
      { kind: 'header', label: 'Header', hint: 'Kicker, title & pill' },
      { kind: 'divider', label: 'Divider', hint: 'Horizontal rule' },
      { kind: 'spacer', label: 'Spacer', hint: 'Vertical breathing room' },
      { kind: 'button-bar', label: 'Action Buttons', hint: 'Jump or external links' },
    ],
  },
  {
    group: 'Metrics & Data',
    items: [
      { kind: 'metric', label: 'KPI Metric', hint: 'Big number & trend delta' },
      { kind: 'progress', label: 'Progress Bar', hint: 'Current / max slider' },
      { kind: 'sparkbar', label: 'Spark Bars', hint: 'Horizontal mini chart' },
      { kind: 'kv-list', label: 'Key-Value List', hint: 'Metadata pairs' },
      { kind: 'table', label: 'Data Table', hint: 'Editable grid cells' },
    ],
  },
  {
    group: 'Planning & Tasks',
    items: [
      { kind: 'checklist', label: 'Checklist', hint: 'Live checkable tasks' },
      { kind: 'timeline', label: 'Timeline', hint: 'Status-cycling phases' },
      { kind: 'countdown', label: 'Countdown', hint: 'Target date tracker' },
      { kind: 'badge-row', label: 'Badge Row', hint: 'Status or scope tags' },
    ],
  },
  {
    group: 'Rich Content',
    items: [
      { kind: 'callout', label: 'Callout', hint: 'Toned alert or decision' },
      { kind: 'markdown', label: 'Text Note', hint: 'Editable prose block' },
      { kind: 'code', label: 'Code Block', hint: 'Monospace snippet' },
    ],
  },
];

function createStarterBlock(kind: WidgetComponentKind): WidgetBlock {
  const id = `blk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  switch (kind) {
    case 'header':
      return { id, kind, kicker: 'SECTION', label: 'Widget Header', value: 'Active' };
    case 'metric':
      return { id, kind, label: 'Key Metric', value: '84%', delta: '+6.2%', trend: 'up' };
    case 'progress':
      return { id, kind, label: 'Completion', current: 3, max: 5, tone: 'molten' };
    case 'checklist':
      return {
        id,
        kind,
        items: [
          { done: true, text: 'Define requirements' },
          { done: false, text: 'Ship first milestone' },
        ],
      };
    case 'kv-list':
      return {
        id,
        kind,
        items: [
          { key: 'Owner', value: 'Core Team' },
          { key: 'Target', value: 'This Sprint' },
        ],
      };
    case 'badge-row':
      return { id, kind, items: ['Priority', 'Active', 'v1.0'] };
    case 'callout':
      return { id, kind, label: 'Key Decision', tone: 'amber', text: 'Document why this approach was chosen.' };
    case 'markdown':
      return { id, kind, text: 'Add concise context, constraints, or links here.' };
    case 'table':
      return {
        id,
        kind,
        rows: [
          ['Item', 'Owner', 'Status'],
          ['Core API', 'Backend', 'Ready'],
          ['Studio UI', 'Frontend', 'Active'],
        ],
      };
    case 'timeline':
      return {
        id,
        kind,
        items: [
          { status: 'done', title: 'Discovery', note: 'Scope locked' },
          { status: 'active', title: 'Implementation', note: 'In progress' },
          { status: 'pending', title: 'Verification', note: 'Final checks' },
        ],
      };
    case 'code':
      return { id, kind, lang: 'ts', text: 'export const status = "ready";' };
    case 'sparkbar':
      return {
        id,
        kind,
        items: [
          { label: 'Design', value: 90 },
          { label: 'Build', value: 65 },
          { label: 'QA', value: 30 },
        ],
      };
    case 'countdown':
      return { id, kind, label: 'Target Ship Date', targetDate: '2026-12-31' };
    case 'button-bar':
      return {
        id,
        kind,
        items: [{ label: 'Open Overview', target: 'project-overview' }],
      };
    case 'divider':
      return { id, kind };
    case 'spacer':
      return { id, kind };
  }
}

export function WidgetCreatorModal({
  onClose,
  onSaved,
  onCreatedAndDrop,
}: {
  onClose: () => void;
  onSaved?: (bp: WidgetBlueprint) => void;
  onCreatedAndDrop?: (bp: WidgetBlueprint) => void;
}) {
  const [tab, setTab] = useState<'builder' | 'import'>('builder');
  const [name, setName] = useState('Goal Progress Card');
  const [description, setDescription] = useState('Track a focused objective with metrics and live tasks.');
  const [category, setCategory] = useState('Custom');
  const [tone, setTone] = useState<WidgetTone>('molten');
  const [width, setWidth] = useState(360);
  const [height, setHeight] = useState(280);
  const [mode, setMode] = useState<'composed' | 'imported'>('composed');
  const [blocks, setBlocks] = useState<WidgetBlock[]>(() => [
    createStarterBlock('header'),
    createStarterBlock('progress'),
    createStarterBlock('checklist'),
  ]);
  const [selectedId, setSelectedId] = useState<string | null>(() => blocks[0]?.id ?? null);

  // Importer state
  const [sourceCode, setSourceCode] = useState(IMPORT_SAMPLES[0].code);
  const [safeHtml, setSafeHtml] = useState('');
  const [detectedSummary, setDetectedSummary] = useState<string[]>([]);
  const [importRenderMode, setImportRenderMode] = useState<'composed' | 'imported'>('composed');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const selectedBlock = useMemo(
    () => blocks.find((b) => b.id === selectedId) ?? null,
    [blocks, selectedId],
  );

  const addBlock = (kind: WidgetComponentKind) => {
    const next = createStarterBlock(kind);
    setBlocks((prev) => [...prev, next]);
    setSelectedId(next.id);
  };

  const updateBlock = (id: string, patch: Partial<WidgetBlock>) => {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const moveBlock = (id: string, dir: -1 | 1) => {
    setBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === id);
      if (idx < 0) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const duplicateBlock = (id: string) => {
    setBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === id);
      if (idx < 0) return prev;
      const clone: WidgetBlock = {
        ...JSON.parse(JSON.stringify(prev[idx])),
        id: `blk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      };
      const copy = [...prev];
      copy.splice(idx + 1, 0, clone);
      setSelectedId(clone.id);
      return copy;
    });
  };

  const removeBlock = (id: string) => {
    setBlocks((prev) => {
      const next = prev.filter((b) => b.id !== id);
      if (selectedId === id) setSelectedId(next[0]?.id ?? null);
      return next;
    });
  };

  const runImportAnalysis = () => {
    setError('');
    if (!sourceCode.trim()) {
      setError('Paste a React/JSX component snippet first.');
      return;
    }
    const result = importReactSourceToWidget(sourceCode);
    setName(result.name);
    setTone(result.tone);
    setWidth(result.defaultWidth);
    setHeight(result.defaultHeight);
    setBlocks(result.blocks);
    setSafeHtml(result.safeHtml);
    setDetectedSummary(result.detectedSummary);
    setMode(importRenderMode);
    setSelectedId(result.blocks[0]?.id ?? null);
  };

  const saveBlueprint = async (dropOnCanvas: boolean) => {
    setError('');
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Give your widget a name.');
      return;
    }
    const id = `${filenameId(cleanName) || 'custom-widget'}-${Date.now().toString(36).slice(-4)}`;
    const payload: WidgetBlueprint = {
      id,
      name: cleanName,
      description: description.trim() || `Custom ${cleanName} widget`,
      category: category.trim() || 'Custom',
      tone,
      defaultWidth: Math.max(220, Math.min(960, Math.round(width || 360))),
      defaultHeight: Math.max(140, Math.min(760, Math.round(height || 260))),
      mode: tab === 'import' ? importRenderMode : mode,
      blocks: tab === 'import' && importRenderMode === 'imported' ? [] : blocks,
      ...(sourceCode.trim() && (tab === 'import' || safeHtml) ? { sourceCode: sourceCode.trim() } : {}),
      ...(safeHtml && (tab === 'import' ? importRenderMode === 'imported' : mode === 'imported')
        ? { safeHtml }
        : {}),
    };

    setSaving(true);
    try {
      const res = await request<{ widget: WidgetBlueprint }>(`${api}/widgets`, {
        method: 'POST',
        data: payload,
      });
      onSaved?.(res.widget);
      if (dropOnCanvas) {
        onCreatedAndDrop?.(res.widget);
      }
      onClose();
    } catch (err) {
      setError(message(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Widget Creator Studio"
      kicker="COMPOSABLE LIBRARY · REACT IMPORTER"
      wide
      onClose={onClose}
    >
      <div className="forge-wc-shell">
        <div className="forge-wc-topbar">
          <div className="forge-wc-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'builder'}
              className={`forge-wc-tab${tab === 'builder' ? ' is-active' : ''}`}
              onClick={() => setTab('builder')}
            >
              <Layers size={13} /> Visual Builder ({blocks.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'import'}
              className={`forge-wc-tab${tab === 'import' ? ' is-active' : ''}`}
              onClick={() => setTab('import')}
            >
              <Code2 size={13} /> Import React / JSX
            </button>
          </div>

          <div className="forge-wc-meta-inline">
            <input
              className="forge-wc-name-input"
              value={name}
              placeholder="Widget name..."
              aria-label="Widget name"
              onChange={(e) => setName(e.target.value)}
            />
            <input
              className="forge-wc-cat-input"
              value={category}
              placeholder="Category"
              aria-label="Widget category"
              onChange={(e) => setCategory(e.target.value)}
            />
            <div className="forge-widget-tones" aria-label="Widget tone">
              {TONES.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`forge-tone-dot tone-${t}${tone === t ? ' is-active' : ''}`}
                  title={`Tone: ${t}`}
                  onClick={() => setTone(t)}
                />
              ))}
            </div>
          </div>
        </div>

        {tab === 'builder' ? (
          <div className="forge-wc-studio">
            {/* Left: 16-component palette */}
            <aside className="forge-wc-palette">
              <div className="forge-wc-pane-head">COMPONENTS (16)</div>
              <div className="forge-wc-palette-scroll">
                {COMPONENT_GROUPS.map((grp) => (
                  <div key={grp.group} className="forge-wc-group">
                    <div className="forge-wc-group-title">{grp.group}</div>
                    {grp.items.map((item) => (
                      <button
                        key={item.kind}
                        type="button"
                        className="forge-wc-comp-btn"
                        onClick={() => addBlock(item.kind)}
                      >
                        <Plus size={12} />
                        <div>
                          <strong>{item.label}</strong>
                          <small>{item.hint}</small>
                        </div>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </aside>

            {/* Center: Live preview & layer order */}
            <section className="forge-wc-stage">
              <div className="forge-wc-pane-head">
                <span>LIVE PREVIEW</span>
                <div className="forge-wc-size-inputs">
                  <label>
                    W
                    <input
                      type="number"
                      min={220}
                      max={960}
                      step={12}
                      value={width}
                      onChange={(e) => setWidth(Number(e.target.value) || 360)}
                    />
                  </label>
                  <label>
                    H
                    <input
                      type="number"
                      min={140}
                      max={760}
                      step={12}
                      value={height}
                      onChange={(e) => setHeight(Number(e.target.value) || 260)}
                    />
                  </label>
                </div>
              </div>

              <div className="forge-wc-preview-canvas">
                <div
                  className={`forge-widget-card is-preview-card tone-${tone} type-custom`}
                  style={{ width: Math.min(460, Math.max(260, width)) }}
                >
                  <header className="forge-widget-head">
                    <span className="forge-widget-title-static">{name || 'Untitled Widget'}</span>
                    <span className="forge-wc-preview-badge">{category || 'Custom'}</span>
                  </header>
                  <div className="forge-widget-body">
                    {blocks.length === 0 ? (
                      <p className="forge-muted small" style={{ padding: 12 }}>
                        Click any component on the left to start composing your widget.
                      </p>
                    ) : (
                      <WidgetBlocksRenderer
                        blocks={blocks}
                        selectedBlockId={selectedId}
                        onSelectBlock={setSelectedId}
                        onChangeBlocks={setBlocks}
                      />
                    )}
                  </div>
                </div>
              </div>

              <div className="forge-wc-layers">
                <div className="forge-wc-pane-head">BLOCK ORDER</div>
                <div className="forge-wc-layer-list">
                  {blocks.map((b, idx) => (
                    <div
                      key={b.id}
                      className={`forge-wc-layer-row${selectedId === b.id ? ' is-active' : ''}`}
                      onClick={() => setSelectedId(b.id)}
                    >
                      <span className="forge-wc-layer-kind">{b.kind}</span>
                      <span className="forge-wc-layer-label">
                        {b.label || b.text?.slice(0, 28) || `${b.kind} #${idx + 1}`}
                      </span>
                      <div className="forge-wc-layer-btns">
                        <button type="button" title="Move up" onClick={(e) => { e.stopPropagation(); moveBlock(b.id, -1); }}>
                          <ArrowUp size={11} />
                        </button>
                        <button type="button" title="Move down" onClick={(e) => { e.stopPropagation(); moveBlock(b.id, 1); }}>
                          <ArrowDown size={11} />
                        </button>
                        <button type="button" title="Duplicate" onClick={(e) => { e.stopPropagation(); duplicateBlock(b.id); }}>
                          <Copy size={11} />
                        </button>
                        <button type="button" title="Remove" onClick={(e) => { e.stopPropagation(); removeBlock(b.id); }}>
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Right: Selected block property inspector */}
            <aside className="forge-wc-inspector">
              <div className="forge-wc-pane-head">INSPECTOR</div>
              {selectedBlock ? (
                <div className="forge-wc-inspector-body">
                  <div className="forge-wc-field">
                    <label>Component Type</label>
                    <div className="forge-wc-static-val">{selectedBlock.kind}</div>
                  </div>

                  {['header', 'metric', 'progress', 'callout', 'countdown'].includes(selectedBlock.kind) && (
                    <div className="forge-wc-field">
                      <label>Label / Title</label>
                      <input
                        value={selectedBlock.label || ''}
                        onChange={(e) => updateBlock(selectedBlock.id, { label: e.target.value })}
                      />
                    </div>
                  )}

                  {selectedBlock.kind === 'header' && (
                    <>
                      <div className="forge-wc-field">
                        <label>Kicker</label>
                        <input
                          value={selectedBlock.kicker || ''}
                          onChange={(e) => updateBlock(selectedBlock.id, { kicker: e.target.value })}
                        />
                      </div>
                      <div className="forge-wc-field">
                        <label>Right Pill</label>
                        <input
                          value={selectedBlock.value || ''}
                          onChange={(e) => updateBlock(selectedBlock.id, { value: e.target.value })}
                        />
                      </div>
                    </>
                  )}

                  {selectedBlock.kind === 'metric' && (
                    <>
                      <div className="forge-wc-field">
                        <label>Value</label>
                        <input
                          value={selectedBlock.value || ''}
                          onChange={(e) => updateBlock(selectedBlock.id, { value: e.target.value })}
                        />
                      </div>
                      <div className="forge-wc-field">
                        <label>Delta</label>
                        <input
                          value={selectedBlock.delta || ''}
                          placeholder="+12.4%"
                          onChange={(e) => updateBlock(selectedBlock.id, { delta: e.target.value })}
                        />
                      </div>
                      <div className="forge-wc-field">
                        <label>Trend</label>
                        <select
                          value={selectedBlock.trend || 'flat'}
                          onChange={(e) =>
                            updateBlock(selectedBlock.id, { trend: e.target.value as 'up' | 'down' | 'flat' })
                          }
                        >
                          <option value="up">Up (Positive)</option>
                          <option value="down">Down (Negative)</option>
                          <option value="flat">Flat (Neutral)</option>
                        </select>
                      </div>
                    </>
                  )}

                  {selectedBlock.kind === 'progress' && (
                    <>
                      <div className="forge-wc-field-row">
                        <div className="forge-wc-field">
                          <label>Current</label>
                          <input
                            type="number"
                            value={selectedBlock.current ?? 0}
                            onChange={(e) => updateBlock(selectedBlock.id, { current: Number(e.target.value) || 0 })}
                          />
                        </div>
                        <div className="forge-wc-field">
                          <label>Max</label>
                          <input
                            type="number"
                            min={1}
                            value={selectedBlock.max ?? 100}
                            onChange={(e) => updateBlock(selectedBlock.id, { max: Math.max(1, Number(e.target.value) || 1) })}
                          />
                        </div>
                      </div>
                      <div className="forge-wc-field">
                        <label>Bar Tone</label>
                        <select
                          value={selectedBlock.tone || 'molten'}
                          onChange={(e) => updateBlock(selectedBlock.id, { tone: e.target.value as WidgetTone })}
                        >
                          {TONES.map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}

                  {selectedBlock.kind === 'callout' && (
                    <div className="forge-wc-field">
                      <label>Callout Tone</label>
                      <select
                        value={selectedBlock.tone || 'amber'}
                        onChange={(e) => updateBlock(selectedBlock.id, { tone: e.target.value as WidgetTone })}
                      >
                        {TONES.map((t) => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {selectedBlock.kind === 'code' && (
                    <div className="forge-wc-field">
                      <label>Language</label>
                      <input
                        value={selectedBlock.lang || 'ts'}
                        onChange={(e) => updateBlock(selectedBlock.id, { lang: e.target.value })}
                      />
                    </div>
                  )}

                  {['callout', 'markdown', 'code'].includes(selectedBlock.kind) && (
                    <div className="forge-wc-field">
                      <label>Content</label>
                      <textarea
                        rows={4}
                        value={selectedBlock.text || ''}
                        onChange={(e) => updateBlock(selectedBlock.id, { text: e.target.value })}
                      />
                    </div>
                  )}

                  {selectedBlock.kind === 'countdown' && (
                    <div className="forge-wc-field">
                      <label>Target Date (YYYY-MM-DD)</label>
                      <input
                        type="date"
                        value={selectedBlock.targetDate || ''}
                        onChange={(e) => updateBlock(selectedBlock.id, { targetDate: e.target.value })}
                      />
                    </div>
                  )}

                  {selectedBlock.kind === 'badge-row' && (
                    <div className="forge-wc-field">
                      <label>Badges (comma-separated)</label>
                      <input
                        value={(Array.isArray(selectedBlock.items) ? selectedBlock.items : []).map(String).join(', ')}
                        onChange={(e) =>
                          updateBlock(selectedBlock.id, {
                            items: e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                      />
                    </div>
                  )}

                  {selectedBlock.kind === 'kv-list' && (
                    <div className="forge-wc-field">
                      <label>Pairs (Key: Value per line)</label>
                      <textarea
                        rows={4}
                        value={(Array.isArray(selectedBlock.items) ? selectedBlock.items : [])
                          .map((it) => {
                            const o = typeof it === 'object' && it ? (it as Record<string, unknown>) : { key: 'Key', value: String(it) };
                            return `${String(o.key || '')}: ${String(o.value || '')}`;
                          })
                          .join('\n')}
                        onChange={(e) =>
                          updateBlock(selectedBlock.id, {
                            items: e.target.value
                              .split('\n')
                              .filter((l) => l.trim())
                              .map((l) => {
                                const idx = l.indexOf(':');
                                return idx >= 0
                                  ? { key: l.slice(0, idx).trim(), value: l.slice(idx + 1).trim() }
                                  : { key: l.trim(), value: '' };
                              }),
                          })
                        }
                      />
                    </div>
                  )}

                  {selectedBlock.kind === 'sparkbar' && (
                    <div className="forge-wc-field">
                      <label>Bars (Label: 0-100 per line)</label>
                      <textarea
                        rows={4}
                        value={(Array.isArray(selectedBlock.items) ? selectedBlock.items : [])
                          .map((it) => {
                            const o = typeof it === 'object' && it ? (it as Record<string, unknown>) : { label: String(it), value: 50 };
                            return `${String(o.label || '')}: ${Number(o.value) || 0}`;
                          })
                          .join('\n')}
                        onChange={(e) =>
                          updateBlock(selectedBlock.id, {
                            items: e.target.value
                              .split('\n')
                              .filter((l) => l.trim())
                              .map((l) => {
                                const [lbl, val] = l.split(':');
                                return { label: (lbl || '').trim(), value: Math.max(0, Math.min(100, Number(val) || 0)) };
                              }),
                          })
                        }
                      />
                    </div>
                  )}

                  {selectedBlock.kind === 'timeline' && (
                    <div className="forge-wc-field">
                      <label>Steps (status | title | note)</label>
                      <textarea
                        rows={4}
                        value={(Array.isArray(selectedBlock.items) ? selectedBlock.items : [])
                          .map((it) => {
                            const o = typeof it === 'object' && it ? (it as Record<string, unknown>) : { status: 'pending', title: String(it), note: '' };
                            return `${String(o.status || 'pending')} | ${String(o.title || '')} | ${String(o.note || '')}`;
                          })
                          .join('\n')}
                        onChange={(e) =>
                          updateBlock(selectedBlock.id, {
                            items: e.target.value
                              .split('\n')
                              .filter((l) => l.trim())
                              .map((l) => {
                                const [status, title, note] = l.split('|').map((s) => s.trim());
                                return {
                                  status: status === 'done' || status === 'active' ? status : 'pending',
                                  title: title || 'Milestone',
                                  note: note || '',
                                };
                              }),
                          })
                        }
                      />
                    </div>
                  )}

                  {selectedBlock.kind === 'button-bar' && (
                    <div className="forge-wc-field">
                      <label>Buttons (Label | artifact-id or URL)</label>
                      <textarea
                        rows={3}
                        value={(Array.isArray(selectedBlock.items) ? selectedBlock.items : [])
                          .map((it) => {
                            const o = typeof it === 'object' && it ? (it as Record<string, unknown>) : { label: String(it), target: '' };
                            return `${String(o.label || '')} | ${String(o.target || '')}`;
                          })
                          .join('\n')}
                        onChange={(e) =>
                          updateBlock(selectedBlock.id, {
                            items: e.target.value
                              .split('\n')
                              .filter((l) => l.trim())
                              .map((l) => {
                                const [label, target] = l.split('|').map((s) => s.trim());
                                return { label: label || 'Action', target: target || '' };
                              }),
                          })
                        }
                      />
                    </div>
                  )}

                  <div className="forge-wc-field" style={{ marginTop: 12 }}>
                    <label>Widget Description</label>
                    <input
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Short hint for the sidebar..."
                    />
                  </div>
                </div>
              ) : (
                <p className="forge-muted small" style={{ padding: 12 }}>
                  Select a block in the preview or block order list to edit its properties.
                </p>
              )}
            </aside>
          </div>
        ) : (
          <div className="forge-wc-import">
            <div className="forge-wc-import-left">
              <div className="forge-wc-pane-head">
                <span>PASTE REACT / JSX / TSX COMPONENT</span>
                <div className="forge-wc-samples">
                  {IMPORT_SAMPLES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className="forge-ed-pill"
                      onClick={() => setSourceCode(s.code)}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                className="forge-wc-code-area"
                value={sourceCode}
                spellCheck={false}
                placeholder="Paste any free React / Tailwind / shadcn / ReUI component JSX here..."
                onChange={(e) => setSourceCode(e.target.value)}
              />
              <div className="forge-wc-import-controls">
                <button type="button" className="forge-btn-primary" onClick={runImportAnalysis}>
                  <Wand2 size={13} /> Analyze & Convert to Widget
                </button>
                <div className="forge-wc-mode-toggle">
                  <button
                    type="button"
                    className={`forge-ed-pill${importRenderMode === 'composed' ? ' is-active' : ''}`}
                    onClick={() => {
                      setImportRenderMode('composed');
                      setMode('composed');
                    }}
                  >
                    Editable Ember Blocks
                  </button>
                  <button
                    type="button"
                    className={`forge-ed-pill${importRenderMode === 'imported' ? ' is-active' : ''}`}
                    onClick={() => {
                      setImportRenderMode('imported');
                      setMode('imported');
                    }}
                  >
                    Sanitized Visual Card
                  </button>
                </div>
              </div>
            </div>

            <div className="forge-wc-import-right">
              <div className="forge-wc-pane-head">
                <span>CONVERTED PREVIEW</span>
                {detectedSummary.length > 0 && (
                  <button
                    type="button"
                    className="forge-ed-pill"
                    onClick={() => setTab('builder')}
                  >
                    <Sparkles size={12} /> Fine-tune in Builder
                  </button>
                )}
              </div>
              {detectedSummary.length > 0 && (
                <div className="forge-wc-detected">
                  {detectedSummary.map((item, idx) => (
                    <span key={idx} className="forge-wb-badge">
                      {item}
                    </span>
                  ))}
                </div>
              )}
              <div className="forge-wc-preview-canvas">
                <div
                  className={`forge-widget-card is-preview-card tone-${tone} type-custom`}
                  style={{ width: Math.min(440, Math.max(280, width)) }}
                >
                  <header className="forge-widget-head">
                    <span className="forge-widget-title-static">{name || 'Imported Widget'}</span>
                    <span className="forge-wc-preview-badge">
                      {importRenderMode === 'imported' ? 'Sandboxed HTML' : 'Ember Blocks'}
                    </span>
                  </header>
                  <div className="forge-widget-body">
                    <WidgetBlocksRenderer
                      blocks={importRenderMode === 'imported' ? [] : blocks}
                      safeHtml={importRenderMode === 'imported' ? safeHtml : undefined}
                      onChangeBlocks={setBlocks}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {error && <div className="forge-wc-error">{error}</div>}

        <footer className="forge-wc-footer">
          <span className="forge-dim small">
            Saved to workspace <code>.ember/widgets.json</code> — reusable across documents &amp; by AI agents.
          </span>
          <div className="forge-row" style={{ gap: 8 }}>
            <button type="button" className="quiet-button" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button
              type="button"
              className="quiet-button"
              disabled={saving}
              onClick={() => void saveBlueprint(false)}
            >
              {saving ? 'Saving…' : 'Save to Library'}
            </button>
            {onCreatedAndDrop && (
              <button
                type="button"
                className="forge-btn-primary"
                disabled={saving}
                onClick={() => void saveBlueprint(true)}
              >
                <Sparkles size={13} /> {saving ? 'Saving…' : 'Save & Drop on Canvas'}
              </button>
            )}
          </div>
        </footer>
      </div>
    </Modal>
  );
}
