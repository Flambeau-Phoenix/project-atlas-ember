'use client';

import React, { useMemo } from 'react';
import type { WidgetBlock } from '../../../packages/core-schema-and-agent-bridge/types';

function daysUntil(targetDate?: string): { text: string; urgent: boolean } {
  if (!targetDate) return { text: 'Set date', urgent: false };
  const parsed = Date.parse(targetDate);
  if (!Number.isFinite(parsed)) return { text: targetDate, urgent: false };
  const diffDays = Math.ceil((parsed - Date.now()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { text: `${Math.abs(diffDays)}d overdue`, urgent: true };
  if (diffDays === 0) return { text: 'Due today', urgent: true };
  if (diffDays === 1) return { text: '1 day left', urgent: true };
  return { text: `${diffDays} days left`, urgent: diffDays <= 7 };
}

function buildSandboxedSrcDoc(safeHtml: string): string {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 8px;
    background: transparent;
    color: #e4e4e7;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 13px;
    line-height: 1.5;
  }
  h1, h2, h3, h4 { margin: 0 0 6px; color: #fafafa; font-weight: 600; }
  p { margin: 0 0 8px; color: #a1a1aa; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border: 1px solid rgba(255,255,255,0.1); padding: 6px 8px; text-align: left; }
  th { background: rgba(255,255,255,0.04); color: #fafafa; }
  button, a {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 10px;
    border-radius: 6px;
    border: 1px solid rgba(255,255,255,0.14);
    background: rgba(255,255,255,0.06);
    color: #fafafa;
    font-size: 12px;
    text-decoration: none;
  }
  code, pre {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    background: rgba(0,0,0,0.35);
    border-radius: 5px;
  }
  code { padding: 1px 5px; }
  pre { padding: 8px; overflow-x: auto; }
  ul, ol { margin: 0 0 8px; padding-left: 18px; }
</style>
</head>
<body>${safeHtml}</body>
</html>`;
}

export function WidgetBlocksRenderer({
  blocks,
  safeHtml,
  readOnly,
  selectedBlockId,
  onSelectBlock,
  onChangeBlocks,
  onJump,
}: {
  blocks: WidgetBlock[];
  safeHtml?: string;
  readOnly?: boolean;
  selectedBlockId?: string | null;
  onSelectBlock?: (id: string) => void;
  onChangeBlocks?: (next: WidgetBlock[]) => void;
  onJump?: (id: string) => void;
}) {
  const srcDoc = useMemo(() => (safeHtml ? buildSandboxedSrcDoc(safeHtml) : ''), [safeHtml]);

  const updateBlock = (id: string, patch: Partial<WidgetBlock>) => {
    if (!onChangeBlocks) return;
    onChangeBlocks(blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  if (safeHtml && blocks.length === 0) {
    return (
      <div className="forge-wb-sandbox-wrap">
        <iframe
          className="forge-wb-sandbox-frame"
          sandbox=""
          title="Imported Widget Preview"
          srcDoc={srcDoc}
        />
      </div>
    );
  }

  return (
    <div className="forge-wb-stack">
      {blocks.map((block) => {
        const isSelected = selectedBlockId === block.id;
        return (
          <div
            key={block.id}
            className={`forge-wb-item forge-wb-kind-${block.kind}${isSelected ? ' is-selected' : ''}`}
            onClick={(e) => {
              if (onSelectBlock) {
                e.stopPropagation();
                onSelectBlock(block.id);
              }
            }}
          >
            {block.kind === 'header' && (
              <div className="forge-wb-header">
                <div className="forge-wb-header-copy">
                  {block.kicker && <span className="forge-wb-kicker">{block.kicker}</span>}
                  {readOnly ? (
                    <div className="forge-wb-title">{block.label || 'Untitled'}</div>
                  ) : (
                    <input
                      className="forge-wb-title-input"
                      value={block.label || ''}
                      placeholder="Section title"
                      onChange={(e) => updateBlock(block.id, { label: e.target.value })}
                    />
                  )}
                </div>
                {block.value && <span className="forge-wb-pill">{block.value}</span>}
              </div>
            )}

            {block.kind === 'metric' && (
              <div className="forge-wb-metric">
                <div className="forge-wb-metric-label">{block.label || 'Metric'}</div>
                <div className="forge-wb-metric-row">
                  {readOnly ? (
                    <span className="forge-wb-metric-value">{block.value || '0'}</span>
                  ) : (
                    <input
                      className="forge-wb-metric-input"
                      value={block.value || ''}
                      placeholder="0"
                      onChange={(e) => updateBlock(block.id, { value: e.target.value })}
                    />
                  )}
                  {block.delta && (
                    <span className={`forge-wb-delta is-${block.trend || 'flat'}`}>
                      {block.trend === 'up' ? '▲ ' : block.trend === 'down' ? '▼ ' : ''}
                      {block.delta}
                    </span>
                  )}
                </div>
              </div>
            )}

            {block.kind === 'progress' && (() => {
              const current = Number(block.current) || 0;
              const max = Math.max(1, Number(block.max) || 100);
              const pct = Math.max(0, Math.min(100, Math.round((current / max) * 100)));
              return (
                <div className="forge-wb-progress">
                  <div className="forge-wb-progress-head">
                    <span>{block.label || 'Progress'}</span>
                    <span className="forge-wb-progress-pct">
                      {current}/{max} ({pct}%)
                    </span>
                  </div>
                  <div className="forge-wb-progress-track">
                    <div
                      className={`forge-wb-progress-fill is-${block.tone || 'molten'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  {!readOnly && (
                    <input
                      type="range"
                      min={0}
                      max={max}
                      value={current}
                      className="forge-wb-progress-slider"
                      onChange={(e) => updateBlock(block.id, { current: Number(e.target.value) })}
                    />
                  )}
                </div>
              );
            })()}

            {block.kind === 'checklist' && (() => {
              const items = (Array.isArray(block.items) ? block.items : []).map((it) =>
                typeof it === 'object' && it
                  ? { done: Boolean((it as Record<string, unknown>).done), text: String((it as Record<string, unknown>).text || '') }
                  : { done: false, text: String(it) },
              );
              const setItems = (next: Array<{ done: boolean; text: string }>) =>
                updateBlock(block.id, { items: next });
              return (
                <div className="forge-wb-checklist">
                  {items.map((item, idx) => (
                    <div key={idx} className={`forge-wb-check-row${item.done ? ' is-done' : ''}`}>
                      <input
                        type="checkbox"
                        checked={item.done}
                        disabled={readOnly}
                        onChange={() => {
                          const next = items.map((it, i) => (i === idx ? { ...it, done: !it.done } : it));
                          setItems(next);
                        }}
                      />
                      {readOnly ? (
                        <span>{item.text}</span>
                      ) : (
                        <input
                          className="forge-wb-check-input"
                          value={item.text}
                          placeholder="Task item..."
                          onChange={(e) => {
                            const next = items.map((it, i) => (i === idx ? { ...it, text: e.target.value } : it));
                            setItems(next);
                          }}
                        />
                      )}
                    </div>
                  ))}
                  {!readOnly && (
                    <button
                      type="button"
                      className="forge-wb-inline-add"
                      onClick={() => setItems([...items, { done: false, text: 'New task' }])}
                    >
                      + Add item
                    </button>
                  )}
                </div>
              );
            })()}

            {block.kind === 'kv-list' && (() => {
              const items = (Array.isArray(block.items) ? block.items : []).map((it) =>
                typeof it === 'object' && it
                  ? { key: String((it as Record<string, unknown>).key || ''), value: String((it as Record<string, unknown>).value || '') }
                  : { key: 'Field', value: String(it) },
              );
              return (
                <div className="forge-wb-kv">
                  {items.map((item, idx) => (
                    <div key={idx} className="forge-wb-kv-row">
                      <span className="forge-wb-kv-key">{item.key}</span>
                      {readOnly ? (
                        <span className="forge-wb-kv-val">{item.value}</span>
                      ) : (
                        <input
                          className="forge-wb-kv-input"
                          value={item.value}
                          onChange={(e) => {
                            const next = items.map((it, i) => (i === idx ? { ...it, value: e.target.value } : it));
                            updateBlock(block.id, { items: next });
                          }}
                        />
                      )}
                    </div>
                  ))}
                </div>
              );
            })()}

            {block.kind === 'badge-row' && (() => {
              const tags = (Array.isArray(block.items) ? block.items : []).map((it) => String(it));
              return (
                <div className="forge-wb-badges">
                  {tags.map((tag, idx) => (
                    <span key={idx} className="forge-wb-badge">
                      {tag}
                    </span>
                  ))}
                </div>
              );
            })()}

            {block.kind === 'callout' && (
              <div className={`forge-wb-callout is-${block.tone || 'amber'}`}>
                {block.label && <div className="forge-wb-callout-label">{block.label}</div>}
                {readOnly ? (
                  <div className="forge-wb-callout-text">{block.text || ''}</div>
                ) : (
                  <textarea
                    className="forge-wb-textarea"
                    rows={2}
                    value={block.text || ''}
                    placeholder="Callout message..."
                    onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                  />
                )}
              </div>
            )}

            {block.kind === 'markdown' && (
              <div className="forge-wb-markdown">
                {readOnly ? (
                  <p>{block.text || ''}</p>
                ) : (
                  <textarea
                    className="forge-wb-textarea"
                    rows={3}
                    value={block.text || ''}
                    placeholder="Write notes..."
                    onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                  />
                )}
              </div>
            )}

            {block.kind === 'table' && (() => {
              const rows = Array.isArray(block.rows) && block.rows.length > 0
                ? block.rows
                : [
                    ['Column A', 'Column B'],
                    ['Value 1', 'Value 2'],
                  ];
              const setCell = (rIdx: number, cIdx: number, val: string) => {
                const next = rows.map((r, ri) =>
                  ri === rIdx ? r.map((c, ci) => (ci === cIdx ? val : c)) : r,
                );
                updateBlock(block.id, { rows: next });
              };
              return (
                <div className="forge-wb-table-wrap">
                  <table className="forge-wb-table">
                    <thead>
                      <tr>
                        {rows[0].map((cell, ci) => (
                          <th key={ci}>
                            {readOnly ? (
                              cell
                            ) : (
                              <input
                                className="forge-wb-cell-input is-head"
                                value={cell}
                                onChange={(e) => setCell(0, ci, e.target.value)}
                              />
                            )}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(1).map((row, rOffset) => {
                        const ri = rOffset + 1;
                        return (
                          <tr key={ri}>
                            {row.map((cell, ci) => (
                              <td key={ci}>
                                {readOnly ? (
                                  cell
                                ) : (
                                  <input
                                    className="forge-wb-cell-input"
                                    value={cell}
                                    onChange={(e) => setCell(ri, ci, e.target.value)}
                                  />
                                )}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {!readOnly && (
                    <div className="forge-wb-table-actions">
                      <button
                        type="button"
                        className="forge-wb-inline-add"
                        onClick={() => updateBlock(block.id, { rows: [...rows, rows[0].map(() => '')] })}
                      >
                        + Row
                      </button>
                      <button
                        type="button"
                        className="forge-wb-inline-add"
                        onClick={() =>
                          updateBlock(block.id, {
                            rows: rows.map((r, idx) => [...r, idx === 0 ? `Col ${r.length + 1}` : '']),
                          })
                        }
                      >
                        + Col
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}

            {block.kind === 'timeline' && (() => {
              const items = (Array.isArray(block.items) ? block.items : []).map((it) =>
                typeof it === 'object' && it
                  ? {
                      status: String((it as Record<string, unknown>).status || 'pending'),
                      title: String((it as Record<string, unknown>).title || ''),
                      note: String((it as Record<string, unknown>).note || ''),
                    }
                  : { status: 'pending', title: String(it), note: '' },
              );
              const cycleStatus = (cur: string) =>
                cur === 'pending' ? 'active' : cur === 'active' ? 'done' : 'pending';
              return (
                <div className="forge-wb-timeline">
                  {items.map((item, idx) => (
                    <div key={idx} className={`forge-wb-tl-row is-${item.status}`}>
                      <button
                        type="button"
                        className={`forge-wb-tl-dot is-${item.status}`}
                        disabled={readOnly}
                        title="Click to cycle status (pending → active → done)"
                        onClick={() => {
                          const next = items.map((it, i) =>
                            i === idx ? { ...it, status: cycleStatus(it.status) } : it,
                          );
                          updateBlock(block.id, { items: next });
                        }}
                      />
                      <div className="forge-wb-tl-body">
                        <div className="forge-wb-tl-title">{item.title}</div>
                        {item.note && <div className="forge-wb-tl-note">{item.note}</div>}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}

            {block.kind === 'code' && (
              <div className="forge-wb-code">
                {block.lang && <div className="forge-wb-code-lang">{block.lang}</div>}
                {readOnly ? (
                  <pre>{block.text || ''}</pre>
                ) : (
                  <textarea
                    className="forge-wb-code-input"
                    rows={4}
                    value={block.text || ''}
                    spellCheck={false}
                    onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                  />
                )}
              </div>
            )}

            {block.kind === 'sparkbar' && (() => {
              const items = (Array.isArray(block.items) ? block.items : []).map((it) =>
                typeof it === 'object' && it
                  ? {
                      label: String((it as Record<string, unknown>).label || ''),
                      value: Math.max(0, Math.min(100, Number((it as Record<string, unknown>).value) || 0)),
                    }
                  : { label: String(it), value: 50 },
              );
              return (
                <div className="forge-wb-sparkbars">
                  {items.map((item, idx) => (
                    <div key={idx} className="forge-wb-spark-row">
                      <span className="forge-wb-spark-label">{item.label}</span>
                      <div className="forge-wb-spark-track">
                        <div className="forge-wb-spark-fill" style={{ width: `${item.value}%` }} />
                      </div>
                      <span className="forge-wb-spark-val">{item.value}%</span>
                    </div>
                  ))}
                </div>
              );
            })()}

            {block.kind === 'countdown' && (() => {
              const info = daysUntil(block.targetDate);
              return (
                <div className={`forge-wb-countdown${info.urgent ? ' is-urgent' : ''}`}>
                  <span className="forge-wb-countdown-label">{block.label || 'Target Date'}</span>
                  <div className="forge-wb-countdown-right">
                    <span className="forge-wb-countdown-badge">{info.text}</span>
                    {!readOnly && (
                      <input
                        type="date"
                        className="forge-wb-date-input"
                        value={block.targetDate || ''}
                        onChange={(e) => updateBlock(block.id, { targetDate: e.target.value })}
                      />
                    )}
                  </div>
                </div>
              );
            })()}

            {block.kind === 'button-bar' && (() => {
              const items = (Array.isArray(block.items) ? block.items : []).map((it) =>
                typeof it === 'object' && it
                  ? {
                      label: String((it as Record<string, unknown>).label || 'Action'),
                      target: String((it as Record<string, unknown>).target || ''),
                    }
                  : { label: String(it), target: '' },
              );
              return (
                <div className="forge-wb-btnbar">
                  {items.map((item, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="forge-wb-action-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!item.target) return;
                        if (/^https?:\/\//i.test(item.target)) {
                          window.open(item.target, '_blank', 'noopener,noreferrer');
                        } else if (onJump) {
                          onJump(item.target.replace(/^\[\[|\]\]$/g, ''));
                        }
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              );
            })()}

            {block.kind === 'divider' && <hr className="forge-wb-divider" />}

            {block.kind === 'spacer' && <div className="forge-wb-spacer" />}
          </div>
        );
      })}

      {safeHtml && blocks.length > 0 && (
        <div className="forge-wb-sandbox-wrap is-compact">
          <iframe
            className="forge-wb-sandbox-frame"
            sandbox=""
            title="Imported Visual Preview"
            srcDoc={srcDoc}
          />
        </div>
      )}
    </div>
  );
}
