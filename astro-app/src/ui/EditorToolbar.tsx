'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  Code,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  LayoutGrid,
  Link2,
  List,
  ListOrdered,
  ListTodo,
  Minus,
  Network,
  Quote,
  Search,
  Strikethrough,
  Table2,
  Type,
} from 'lucide-react';
import { ForgeGlideSelect, ForgeWarmTooltip } from './forge';
import { FONT_FAMILIES, FONT_SIZES, type DocFont, type DocFontSize, type DocStyle } from './canvasCodec';

export interface ReferenceItem {
  id: string;
  title: string;
  type: string;
}

export type FormatCommand =
  | { kind: 'wrap'; before: string; after: string; placeholder: string }
  | { kind: 'line'; prefix: string }
  | { kind: 'insert'; snippet: string };

export function applyFormatToTextarea(
  el: HTMLTextAreaElement | null,
  currentValue: string,
  cmd: FormatCommand,
  onChange: (next: string) => void,
) {
  if (!el) {
    if (cmd.kind === 'insert') {
      const sep = !currentValue || currentValue.endsWith('\n') ? '' : '\n';
      onChange(`${currentValue}${sep}${cmd.snippet}`);
    } else if (cmd.kind === 'line') {
      const sep = !currentValue || currentValue.endsWith('\n') ? '' : '\n';
      onChange(`${currentValue}${sep}${cmd.prefix}`);
    } else {
      onChange(`${currentValue}${cmd.before}${cmd.placeholder}${cmd.after}`);
    }
    return;
  }

  const start = el.selectionStart ?? currentValue.length;
  const end = el.selectionEnd ?? start;
  const selected = currentValue.slice(start, end);

  let next = currentValue;
  let selStart = start;
  let selEnd = end;

  if (cmd.kind === 'wrap') {
    const inner = selected || cmd.placeholder;
    const replacement = `${cmd.before}${inner}${cmd.after}`;
    next = currentValue.slice(0, start) + replacement + currentValue.slice(end);
    selStart = start + cmd.before.length;
    selEnd = selStart + inner.length;
  } else if (cmd.kind === 'line') {
    const lineStart = currentValue.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const beforeLine = currentValue.slice(0, lineStart);
    const rest = currentValue.slice(lineStart);
    const cleaned = rest.replace(/^(#{1,6}\s+|>\s+|-\s+\[[ xX]\]\s+|-\s+|\d+\.\s+)/, '');
    next = beforeLine + cmd.prefix + cleaned;
    selStart = lineStart + cmd.prefix.length;
    selEnd = selStart;
  } else {
    next = currentValue.slice(0, start) + cmd.snippet + currentValue.slice(end);
    selStart = start + cmd.snippet.length;
    selEnd = selStart;
  }

  onChange(next);
  requestAnimationFrame(() => {
    el.focus({ preventScroll: true });
    el.setSelectionRange(selStart, selEnd);
  });
}

export function EditorToolbar({
  style,
  onStyleChange,
  onFormat,
  references,
  showWidgetsToggle = false,
  widgetsOpen = false,
  onToggleWidgets,
}: {
  style: DocStyle;
  onStyleChange: (next: DocStyle) => void;
  onFormat: (cmd: FormatCommand) => void;
  references: ReferenceItem[];
  showWidgetsToggle?: boolean;
  widgetsOpen?: boolean;
  onToggleWidgets?: () => void;
}) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkQuery, setLinkQuery] = useState('');
  const linkWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!linkOpen) return;
    const onDown = (e: PointerEvent) => {
      if (linkWrapRef.current && !linkWrapRef.current.contains(e.target as Node)) setLinkOpen(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [linkOpen]);

  const filteredRefs = useMemo(() => {
    const q = linkQuery.trim().toLowerCase();
    const list = q
      ? references.filter((r) => `${r.title} ${r.id} ${r.type}`.toLowerCase().includes(q))
      : references;
    return list.slice(0, 8);
  }, [references, linkQuery]);

  const btn = (label: string, icon: React.ReactNode, onClick: () => void, shortcut?: string, active?: boolean) => (
    <ForgeWarmTooltip label={label} shortcut={shortcut} side="bottom">
      <button
        type="button"
        className={`forge-ed-btn${active ? ' is-active' : ''}`}
        aria-label={label}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onClick}
      >
        {icon}
      </button>
    </ForgeWarmTooltip>
  );

  return (
    <div className="forge-editor-topbar" role="toolbar" aria-label="Document formatting toolbar">
      {showWidgetsToggle && onToggleWidgets ? (
        <>
          <button
            type="button"
            className={`forge-ed-pill${widgetsOpen ? ' is-active' : ''}`}
            onClick={onToggleWidgets}
          >
            <LayoutGrid size={13} />
            <span>Widgets</span>
          </button>
          <span className="forge-ed-sep" aria-hidden="true" />
        </>
      ) : null}

      <div className="forge-ed-select-wrap" style={{ width: 132 }}>
        <ForgeGlideSelect
          ariaLabel="Document font"
          value={style.font}
          onChange={(v) => onStyleChange({ ...style, font: v as DocFont })}
          options={(Object.keys(FONT_FAMILIES) as DocFont[]).map((f) => ({
            value: f,
            label: FONT_FAMILIES[f].label,
          }))}
        />
      </div>

      <div className="forge-ed-select-wrap" style={{ width: 82 }}>
        <ForgeGlideSelect
          ariaLabel="Text size"
          value={String(style.size)}
          onChange={(v) => onStyleChange({ ...style, size: Number(v) as DocFontSize })}
          options={FONT_SIZES.map((sz) => ({ value: String(sz), label: `${sz}px` }))}
        />
      </div>

      <span className="forge-ed-sep" aria-hidden="true" />

      <div className="forge-ed-group">
        {btn('Paragraph', <Type size={14} />, () => onFormat({ kind: 'line', prefix: '' }))}
        {btn('Heading 1', <Heading1 size={14} />, () => onFormat({ kind: 'line', prefix: '# ' }))}
        {btn('Heading 2', <Heading2 size={14} />, () => onFormat({ kind: 'line', prefix: '## ' }))}
        {btn('Heading 3', <Heading3 size={14} />, () => onFormat({ kind: 'line', prefix: '### ' }))}
      </div>

      <span className="forge-ed-sep" aria-hidden="true" />

      <div className="forge-ed-group">
        {btn('Bold', <Bold size={14} />, () => onFormat({ kind: 'wrap', before: '**', after: '**', placeholder: 'bold text' }), 'Ctrl+B')}
        {btn('Italic', <Italic size={14} />, () => onFormat({ kind: 'wrap', before: '*', after: '*', placeholder: 'italic text' }), 'Ctrl+I')}
        {btn('Strikethrough', <Strikethrough size={14} />, () => onFormat({ kind: 'wrap', before: '~~', after: '~~', placeholder: 'strikethrough' }))}
        {btn('Inline code', <Code size={14} />, () => onFormat({ kind: 'wrap', before: '`', after: '`', placeholder: 'code' }))}
      </div>

      <span className="forge-ed-sep" aria-hidden="true" />

      <div className="forge-ed-group">
        {btn('Bullet list', <List size={14} />, () => onFormat({ kind: 'line', prefix: '- ' }))}
        {btn('Numbered list', <ListOrdered size={14} />, () => onFormat({ kind: 'line', prefix: '1. ' }))}
        {btn('Checklist', <ListTodo size={14} />, () => onFormat({ kind: 'line', prefix: '- [ ] ' }))}
        {btn('Quote', <Quote size={14} />, () => onFormat({ kind: 'line', prefix: '> ' }))}
      </div>

      <span className="forge-ed-sep" aria-hidden="true" />

      <div className="forge-ed-group">
        {btn('Code block', <Code2 size={14} />, () => onFormat({ kind: 'insert', snippet: '\n```ts\n\n```\n' }))}
        {btn('Table', <Table2 size={14} />, () =>
          onFormat({ kind: 'insert', snippet: '\n| Column | Value |\n| --- | --- |\n| Item | Detail |\n' }),
        )}
        {btn('Divider', <Minus size={14} />, () => onFormat({ kind: 'insert', snippet: '\n---\n' }))}
        {btn('Embed Architecture Map', <Network size={14} />, () =>
          onFormat({ kind: 'insert', snippet: '\n<!-- ember:architecture -->\n' }),
        )}
      </div>

      <div ref={linkWrapRef} className="forge-ed-link-wrap">
        <button
          type="button"
          className={`forge-ed-pill${linkOpen ? ' is-active' : ''}`}
          onClick={() => {
            setLinkQuery('');
            setLinkOpen((v) => !v);
          }}
        >
          <Link2 size={13} />
          <span>Link</span>
        </button>
        {linkOpen ? (
          <div className="forge-ed-link-popover">
            <div className="forge-combobox-search">
              <Search size={13} />
              <input
                autoFocus
                value={linkQuery}
                onChange={(e) => setLinkQuery(e.target.value)}
                placeholder="Search artifacts or nodes…"
                aria-label="Search link targets"
              />
            </div>
            <div className="forge-ed-link-list">
              {filteredRefs.map((refItem) => (
                <button
                  key={refItem.id}
                  type="button"
                  onClick={() => {
                    onFormat({ kind: 'insert', snippet: `[[${refItem.id}]]` });
                    setLinkOpen(false);
                  }}
                >
                  <strong>{refItem.title}</strong>
                  <small className="forge-mono">
                    {refItem.type} · {refItem.id}
                  </small>
                </button>
              ))}
              {!filteredRefs.length ? <p className="forge-select-empty">No matching targets.</p> : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
