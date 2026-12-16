'use client';

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { Code2, Plus, Trash2 } from 'lucide-react';
import type { Graph } from '../../../packages/core-schema-and-agent-bridge/types';
import { GraphCanvas, type Selection } from './Architecture';
import type { FormatCommand, ReferenceItem } from './EditorToolbar';

export type LiveBlock =
  | { id: string; type: 'paragraph'; text: string }
  | { id: string; type: 'heading'; level: 1 | 2 | 3; text: string }
  | { id: string; type: 'checklist'; checked: boolean; text: string }
  | { id: string; type: 'bullet'; text: string }
  | { id: string; type: 'numbered'; index: number; text: string }
  | { id: string; type: 'quote'; text: string }
  | { id: string; type: 'code'; lang: string; text: string }
  | { id: string; type: 'table'; rows: string[][] }
  | { id: string; type: 'divider' }
  | { id: string; type: 'architecture' };

export interface LiveEditorHandle {
  applyFormat: (cmd: FormatCommand) => void;
}

let blockSeq = 1;
const nextBlockId = () => `lb-${blockSeq++}`;

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function inlineMdToHtml(md: string, refTitleMap?: Map<string, string>): string {
  let out = escHtml(md || '');
  out = out.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
  out = out.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
  out = out.replace(/\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/g, (_m, target: string, label?: string) => {
    const clean = target.trim();
    const shown = (label?.trim() || refTitleMap?.get(clean) || clean);
    return `<a class="cross-link" data-ember-ref="${escHtml(clean)}" contenteditable="false" href="#${encodeURIComponent(clean)}">${escHtml(shown)}</a>`;
  });
  return out;
}

export function domToInlineMd(root: HTMLElement): string {
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return (node.textContent || '').replace(/\u200B/g, '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === 'br') return '';
    if (tag === 'a' && el.dataset.emberRef) {
      return `[[${el.dataset.emberRef}]]`;
    }
    const inner = Array.from(el.childNodes).map(walk).join('');
    if (!inner) return '';
    if (tag === 'strong' || tag === 'b') return `**${inner}**`;
    if (tag === 'em' || tag === 'i') return `*${inner}*`;
    if (tag === 'code') return `\`${inner}\``;
    if (tag === 'del' || tag === 's' || tag === 'strike') return `~~${inner}~~`;
    return inner;
  };
  return Array.from(root.childNodes).map(walk).join('').replace(/\u200B/g, '');
}

export function parseMarkdownBlocks(md: string): LiveBlock[] {
  const lines = (md || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: LiveBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (/^\s*```/.test(line)) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ id: nextBlockId(), type: 'code', lang, text: codeLines.join('\n') });
      continue;
    }

    if (/^\s*<!--\s*ember:architecture\s*-->\s*$/.test(line)) {
      blocks.push({ id: nextBlockId(), type: 'architecture' });
      i++;
      continue;
    }

    if (/^\s*---\s*$/.test(line)) {
      blocks.push({ id: nextBlockId(), type: 'divider' });
      i++;
      continue;
    }

    if (
      line.trim().startsWith('|') &&
      i + 1 < lines.length &&
      /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])
    ) {
      const parseRow = (r: string) =>
        r
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const rows: string[][] = [parseRow(line)];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      blocks.push({ id: nextBlockId(), type: 'table', rows });
      continue;
    }

    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (heading) {
      blocks.push({
        id: nextBlockId(),
        type: 'heading',
        level: heading[1].length as 1 | 2 | 3,
        text: heading[2],
      });
      i++;
      continue;
    }

    const check = line.match(/^\s*-\s+\[([ xX])\]\s*(.*)$/);
    if (check) {
      blocks.push({
        id: nextBlockId(),
        type: 'checklist',
        checked: check[1].toLowerCase() === 'x',
        text: check[2],
      });
      i++;
      continue;
    }

    const bullet = line.match(/^\s*[-*]\s+(.*)$/);
    if (bullet) {
      blocks.push({ id: nextBlockId(), type: 'bullet', text: bullet[1] });
      i++;
      continue;
    }

    const num = line.match(/^\s*(\d+)\.\s+(.*)$/);
    if (num) {
      blocks.push({ id: nextBlockId(), type: 'numbered', index: Number(num[1]) || 1, text: num[2] });
      i++;
      continue;
    }

    const quote = line.match(/^\s*>\s?(.*)$/);
    if (quote) {
      blocks.push({ id: nextBlockId(), type: 'quote', text: quote[1] });
      i++;
      continue;
    }

    if (!line.trim()) {
      i++;
      continue;
    }

    blocks.push({ id: nextBlockId(), type: 'paragraph', text: line });
    i++;
  }

  return blocks.length ? blocks : [{ id: nextBlockId(), type: 'paragraph', text: '' }];
}

export function serializeMarkdownBlocks(blocks: LiveBlock[]): string {
  const out: string[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const prev = blocks[i - 1];
    const isList = (t?: LiveBlock['type']) => t === 'checklist' || t === 'bullet' || t === 'numbered';
    if (i > 0 && !(isList(b.type) && prev?.type === b.type)) {
      out.push('');
    }
    if (b.type === 'paragraph') out.push(b.text);
    else if (b.type === 'heading') out.push(`${'#'.repeat(b.level)} ${b.text}`);
    else if (b.type === 'checklist') out.push(`- [${b.checked ? 'x' : ' '}] ${b.text}`);
    else if (b.type === 'bullet') out.push(`- ${b.text}`);
    else if (b.type === 'numbered') out.push(`${b.index}. ${b.text}`);
    else if (b.type === 'quote') out.push(`> ${b.text}`);
    else if (b.type === 'divider') out.push('---');
    else if (b.type === 'architecture') out.push('<!-- ember:architecture -->');
    else if (b.type === 'code') out.push(`\`\`\`${b.lang}\n${b.text}\n\`\`\``);
    else if (b.type === 'table') {
      const cols = Math.max(1, ...b.rows.map((r) => r.length));
      const pad = (r: string[]) => Array.from({ length: cols }, (_, idx) => (r[idx] ?? '').replace(/\|/g, '/'));
      const header = b.rows[0] || Array(cols).fill('');
      out.push(`| ${pad(header).join(' | ')} |`);
      out.push(`| ${Array.from({ length: cols }, () => '---').join(' | ')} |`);
      for (const row of b.rows.slice(1)) {
        out.push(`| ${pad(row).join(' | ')} |`);
      }
    }
  }
  return out.join('\n').trimEnd();
}

function tryLiveInlineTransform(el: HTMLElement, refTitleMap: Map<string, string>): boolean {
  const sel = window.getSelection();
  if (!sel || !sel.isCollapsed || sel.rangeCount === 0) return false;
  const node = sel.anchorNode;
  if (!node || node.nodeType !== Node.TEXT_NODE || !el.contains(node)) return false;

  const text = node.textContent || '';
  const offset = sel.anchorOffset;
  const before = text.slice(0, offset);

  const rules: Array<{
    re: RegExp;
    build: (m: RegExpMatchArray) => HTMLElement;
  }> = [
    {
      re: /\*\*([^*\n]+)\*\*$/,
      build: (m) => {
        const tag = document.createElement('strong');
        tag.textContent = m[1];
        return tag;
      },
    },
    {
      re: /~~([^~\n]+)~~$/,
      build: (m) => {
        const tag = document.createElement('del');
        tag.textContent = m[1];
        return tag;
      },
    },
    {
      re: /`([^`\n]+)`$/,
      build: (m) => {
        const tag = document.createElement('code');
        tag.textContent = m[1];
        return tag;
      },
    },
    {
      re: /(?:^|[^*])\*([^*\n]+)\*$/,
      build: (m) => {
        const tag = document.createElement('em');
        tag.textContent = m[1];
        return tag;
      },
    },
    {
      re: /\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]$/,
      build: (m) => {
        const clean = m[1].trim();
        const a = document.createElement('a');
        a.className = 'cross-link';
        a.dataset.emberRef = clean;
        a.contentEditable = 'false';
        a.href = `#${encodeURIComponent(clean)}`;
        a.textContent = m[2]?.trim() || refTitleMap.get(clean) || clean;
        return a;
      },
    },
  ];

  for (const rule of rules) {
    const match = before.match(rule.re);
    if (!match) continue;
    let matchLen = match[0].length;
    if (rule.re.source.startsWith('(?:^|[^*])') && !match[0].startsWith('*')) {
      matchLen -= 1;
    }
    const startIdx = offset - matchLen;
    const prefix = text.slice(0, startIdx);
    const suffix = text.slice(offset);
    const parent = node.parentNode;
    if (!parent) return false;

    const inserted = rule.build(match);
    const afterNode = document.createTextNode(suffix.startsWith(' ') ? suffix : `\u200B${suffix}`);
    if (prefix) parent.insertBefore(document.createTextNode(prefix), node);
    parent.insertBefore(inserted, node);
    parent.insertBefore(afterNode, node);
    parent.removeChild(node);

    const range = document.createRange();
    range.setStart(afterNode, suffix.startsWith(' ') ? 0 : 1);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
    return true;
  }
  return false;
}

function RichInlineEditable({
  blockId,
  value,
  placeholder,
  className,
  refTitleMap,
  registerEl,
  onFocusBlock,
  onChange,
  onBlockShortcut,
  onEnter,
  onBackspaceEmpty,
  onJump,
}: {
  blockId: string;
  value: string;
  placeholder?: string;
  className?: string;
  refTitleMap: Map<string, string>;
  registerEl: (id: string, el: HTMLElement | null) => void;
  onFocusBlock: () => void;
  onChange: (md: string) => void;
  onBlockShortcut?: (rawText: string) => boolean;
  onEnter: () => void;
  onBackspaceEmpty: () => void;
  onJump: (target: string) => void;
}) {
  const elRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    registerEl(blockId, elRef.current);
    return () => registerEl(blockId, null);
  }, [blockId, registerEl]);

  useEffect(() => {
    const el = elRef.current;
    if (!el || document.activeElement === el) return;
    const nextHtml = inlineMdToHtml(value, refTitleMap);
    if (el.innerHTML !== nextHtml) el.innerHTML = nextHtml;
  }, [value, refTitleMap]);

  function handleInput() {
    const el = elRef.current;
    if (!el) return;
    const plain = (el.textContent || '').replace(/\u200B/g, '');
    if (onBlockShortcut && onBlockShortcut(plain)) return;
    tryLiveInlineTransform(el, refTitleMap);
    onChange(domToInlineMd(el));
  }

  function handleKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onEnter();
      return;
    }
    if (e.key === 'Backspace') {
      const el = elRef.current;
      const plain = (el?.textContent || '').replace(/\u200B/g, '');
      if (!plain) {
        e.preventDefault();
        onBackspaceEmpty();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'b' || e.key.toLowerCase() === 'i')) {
      e.preventDefault();
      wrapSelectionWithTag(elRef.current, e.key.toLowerCase() === 'b' ? 'strong' : 'em');
      if (elRef.current) onChange(domToInlineMd(elRef.current));
    }
  }

  return (
    <div
      ref={elRef}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      data-placeholder={placeholder}
      className={`forge-live-inline${className ? ` ${className}` : ''}`}
      onFocus={onFocusBlock}
      onInput={handleInput}
      onKeyDown={handleKeyDown}
      onClick={(e) => {
        const link = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[data-ember-ref]');
        if (link?.dataset.emberRef) {
          e.preventDefault();
          onJump(link.dataset.emberRef);
        }
      }}
    />
  );
}

function wrapSelectionWithTag(container: HTMLElement | null, tagName: 'strong' | 'em' | 'code' | 'del') {
  if (!container) return;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return;
  const range = sel.getRangeAt(0);
  if (!container.contains(range.commonAncestorContainer)) return;

  const text = range.toString() || (tagName === 'strong' ? 'bold' : tagName === 'em' ? 'italic' : tagName === 'code' ? 'code' : 'text');
  const el = document.createElement(tagName);
  el.textContent = text;
  range.deleteContents();
  range.insertNode(el);

  const after = document.createTextNode('\u200B');
  el.after(after);
  const nextRange = document.createRange();
  nextRange.setStart(after, 1);
  nextRange.collapse(true);
  sel.removeAllRanges();
  sel.addRange(nextRange);
}

export const LiveMarkdownEditor = forwardRef<
  LiveEditorHandle,
  {
    value: string;
    style?: CSSProperties;
    references: ReferenceItem[];
    graph: Graph | null;
    selection: Selection | null;
    onChange: (next: string) => void;
    onJump: (target: string) => void;
    onOpenCanvas: () => void;
    onSelectCanvas: (s: Selection) => void;
    onFocusEditor?: () => void;
  }
>(function LiveMarkdownEditor(
  { value, style, references, graph, selection, onChange, onJump, onOpenCanvas, onSelectCanvas, onFocusEditor },
  ref,
) {
  const [blocks, setBlocks] = useState<LiveBlock[]>(() => parseMarkdownBlocks(value));
  const [activeBlockId, setActiveBlockId] = useState<string>(() => blocks[0]?.id || '');
  const lastSerializedRef = useRef(value);
  const elMapRef = useRef<Map<string, HTMLElement>>(new Map());

  const refTitleMap = useMemo(() => new Map(references.map((r) => [r.id, r.title])), [references]);

  useEffect(() => {
    if (value !== lastSerializedRef.current) {
      lastSerializedRef.current = value;
      const next = parseMarkdownBlocks(value);
      setBlocks(next);
      setActiveBlockId(next[0]?.id || '');
    }
  }, [value]);

  const registerEl = useMemo(
    () => (id: string, el: HTMLElement | null) => {
      if (el) elMapRef.current.set(id, el);
      else elMapRef.current.delete(id);
    },
    [],
  );

  function commitBlocks(next: LiveBlock[], focusId?: string) {
    const safe = next.length ? next : [{ id: nextBlockId(), type: 'paragraph' as const, text: '' }];
    const md = serializeMarkdownBlocks(safe);
    lastSerializedRef.current = md;
    setBlocks(safe);
    onChange(md);
    if (focusId) {
      setActiveBlockId(focusId);
      requestAnimationFrame(() => {
        const target = elMapRef.current.get(focusId);
        if (target) {
          target.focus();
          const range = document.createRange();
          range.selectNodeContents(target);
          range.collapse(false);
          const sel = window.getSelection();
          sel?.removeAllRanges();
          sel?.addRange(range);
        }
      });
    }
  }

  function updateBlock(id: string, updater: (b: LiveBlock) => LiveBlock) {
    commitBlocks(blocks.map((b) => (b.id === id ? updater(b) : b)));
  }

  function insertAfter(afterId: string, created: LiveBlock, focus = true) {
    const idx = blocks.findIndex((b) => b.id === afterId);
    const pos = idx >= 0 ? idx + 1 : blocks.length;
    const next = [...blocks.slice(0, pos), created, ...blocks.slice(pos)];
    commitBlocks(next, focus ? created.id : undefined);
  }

  function removeBlock(id: string) {
    const idx = blocks.findIndex((b) => b.id === id);
    if (idx < 0) return;
    const prevId = blocks[Math.max(0, idx - 1)]?.id;
    const next = blocks.filter((b) => b.id !== id);
    commitBlocks(next, prevId !== id ? prevId : undefined);
  }

  function handleBlockShortcut(blockId: string, raw: string): boolean {
    const checkEmpty = raw.match(/^(?:-\s+)?\[\s?\]\s$/);
    if (checkEmpty) {
      commitBlocks(
        blocks.map((b) => (b.id === blockId ? { id: b.id, type: 'checklist', checked: false, text: '' } : b)),
        blockId,
      );
      return true;
    }
    const checkDone = raw.match(/^(?:-\s+)?\[[xX]\]\s$/);
    if (checkDone) {
      commitBlocks(
        blocks.map((b) => (b.id === blockId ? { id: b.id, type: 'checklist', checked: true, text: '' } : b)),
        blockId,
      );
      return true;
    }
    const h = raw.match(/^(#{1,3})\s$/);
    if (h) {
      commitBlocks(
        blocks.map((b) =>
          b.id === blockId ? { id: b.id, type: 'heading', level: h[1].length as 1 | 2 | 3, text: '' } : b,
        ),
        blockId,
      );
      return true;
    }
    if (raw === '- ' || raw === '* ') {
      commitBlocks(
        blocks.map((b) => (b.id === blockId ? { id: b.id, type: 'bullet', text: '' } : b)),
        blockId,
      );
      return true;
    }
    const num = raw.match(/^(\d+)\.\s$/);
    if (num) {
      commitBlocks(
        blocks.map((b) =>
          b.id === blockId ? { id: b.id, type: 'numbered', index: Number(num[1]) || 1, text: '' } : b,
        ),
        blockId,
      );
      return true;
    }
    if (raw === '> ') {
      commitBlocks(
        blocks.map((b) => (b.id === blockId ? { id: b.id, type: 'quote', text: '' } : b)),
        blockId,
      );
      return true;
    }
    if (raw === '---') {
      const fresh: LiveBlock = { id: nextBlockId(), type: 'paragraph', text: '' };
      const idx = blocks.findIndex((b) => b.id === blockId);
      const next = [...blocks.slice(0, idx), { id: blockId, type: 'divider' as const }, fresh, ...blocks.slice(idx + 1)];
      commitBlocks(next, fresh.id);
      return true;
    }
    const fence = raw.match(/^```([a-z0-9]*)\s$/i);
    if (fence) {
      commitBlocks(
        blocks.map((b) => (b.id === blockId ? { id: b.id, type: 'code', lang: fence[1] || 'ts', text: '' } : b)),
      );
      return true;
    }
    const tbl = raw.match(/^\|([^|]+)\|([^|]+)\|$/);
    if (tbl) {
      commitBlocks(
        blocks.map((b) =>
          b.id === blockId
            ? {
                id: b.id,
                type: 'table',
                rows: [
                  [tbl[1].trim() || 'Column 1', tbl[2].trim() || 'Column 2'],
                  ['', ''],
                ],
              }
            : b,
        ),
      );
      return true;
    }
    return false;
  }

  useImperativeHandle(ref, () => ({
    applyFormat(cmd: FormatCommand) {
      const targetId = activeBlockId || blocks[blocks.length - 1]?.id || '';
      const activeEl = elMapRef.current.get(targetId) || null;

      if (cmd.kind === 'wrap') {
        const tag: 'strong' | 'em' | 'code' | 'del' =
          cmd.before === '**' ? 'strong' : cmd.before === '*' ? 'em' : cmd.before === '`' ? 'code' : 'del';
        if (activeEl) {
          activeEl.focus();
          wrapSelectionWithTag(activeEl, tag);
          const md = domToInlineMd(activeEl);
          updateBlock(targetId, (b) => ('text' in b ? { ...b, text: md } : b));
        }
        return;
      }

      if (cmd.kind === 'line') {
        const p = cmd.prefix;
        commitBlocks(
          blocks.map((b) => {
            if (b.id !== targetId) return b;
            const text = 'text' in b ? b.text : '';
            if (p === '# ') return { id: b.id, type: 'heading', level: 1, text };
            if (p === '## ') return { id: b.id, type: 'heading', level: 2, text };
            if (p === '### ') return { id: b.id, type: 'heading', level: 3, text };
            if (p === '- ') return { id: b.id, type: 'bullet', text };
            if (p === '1. ') return { id: b.id, type: 'numbered', index: 1, text };
            if (p === '- [ ] ') return { id: b.id, type: 'checklist', checked: false, text };
            if (p === '> ') return { id: b.id, type: 'quote', text };
            return { id: b.id, type: 'paragraph', text };
          }),
          targetId,
        );
        return;
      }

      if (cmd.kind === 'insert') {
        const s = cmd.snippet.trim();
        if (s.startsWith('|')) {
          insertAfter(
            targetId,
            {
              id: nextBlockId(),
              type: 'table',
              rows: [
                ['Column', 'Value'],
                ['Item', 'Detail'],
              ],
            },
            false,
          );
        } else if (s.startsWith('```')) {
          insertAfter(targetId, { id: nextBlockId(), type: 'code', lang: 'ts', text: '' }, false);
        } else if (s === '---') {
          insertAfter(targetId, { id: nextBlockId(), type: 'divider' }, false);
        } else if (s.includes('ember:architecture')) {
          insertAfter(targetId, { id: nextBlockId(), type: 'architecture' }, false);
        } else if (activeEl) {
          const current = blocks.find((b) => b.id === targetId);
          if (current && 'text' in current) {
            const nextText = `${current.text}${current.text && !current.text.endsWith(' ') ? ' ' : ''}${s}`;
            updateBlock(targetId, (b) => ('text' in b ? { ...b, text: nextText } : b));
            activeEl.innerHTML = inlineMdToHtml(nextText, refTitleMap);
          }
        }
      }
    },
  }));

  return (
    <div className="forge-live-editor" style={style}>
      {blocks.map((block) => {
        const isActive = block.id === activeBlockId;

        if (block.type === 'divider') {
          return (
            <div key={block.id} className="forge-live-row is-divider">
              <hr />
              <button type="button" className="forge-live-del" title="Remove divider" onClick={() => removeBlock(block.id)}>
                <Trash2 size={12} />
              </button>
            </div>
          );
        }

        if (block.type === 'architecture') {
          return (
            <div key={block.id} className="forge-live-row is-embed">
              {graph ? (
                <GraphCanvas graph={graph} selection={selection} onSelect={onSelectCanvas} onOpen={onOpenCanvas} />
              ) : (
                <p className="forge-muted small">Architecture map embed</p>
              )}
              <button type="button" className="forge-live-del" title="Remove architecture map" onClick={() => removeBlock(block.id)}>
                <Trash2 size={12} />
              </button>
            </div>
          );
        }

        if (block.type === 'code') {
          return (
            <div key={block.id} className="forge-live-code-block">
              <div className="forge-live-code-head">
                <span className="forge-kicker">
                  <Code2 size={11} /> CODE
                </span>
                <input
                  className="forge-live-lang-input"
                  value={block.lang}
                  placeholder="lang"
                  aria-label="Code block language"
                  onChange={(e) => updateBlock(block.id, (b) => (b.type === 'code' ? { ...b, lang: e.target.value } : b))}
                />
                <button type="button" className="forge-live-del" title="Remove code block" onClick={() => removeBlock(block.id)}>
                  <Trash2 size={12} />
                </button>
              </div>
              <textarea
                value={block.text}
                spellCheck={false}
                rows={Math.max(3, block.text.split('\n').length)}
                aria-label="Code block"
                onFocus={() => {
                  setActiveBlockId(block.id);
                  onFocusEditor?.();
                }}
                onChange={(e) => updateBlock(block.id, (b) => (b.type === 'code' ? { ...b, text: e.target.value } : b))}
              />
            </div>
          );
        }

        if (block.type === 'table') {
          return (
            <div key={block.id} className="forge-live-table-block">
              <div className="forge-live-table-scroll">
                <table className="forge-live-table">
                  <tbody>
                    {block.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className={rIdx === 0 ? 'is-head' : ''}>
                            <input
                              value={cell}
                              aria-label={`Table row ${rIdx + 1} column ${cIdx + 1}`}
                              onFocus={() => {
                                setActiveBlockId(block.id);
                                onFocusEditor?.();
                              }}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateBlock(block.id, (b) =>
                                  b.type === 'table'
                                    ? {
                                        ...b,
                                        rows: b.rows.map((r, ri) =>
                                          ri === rIdx ? r.map((c, ci) => (ci === cIdx ? val : c)) : r,
                                        ),
                                      }
                                    : b,
                                );
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Tab' && !e.shiftKey && rIdx === block.rows.length - 1 && cIdx === row.length - 1) {
                                  e.preventDefault();
                                  updateBlock(block.id, (b) =>
                                    b.type === 'table'
                                      ? { ...b, rows: [...b.rows, Array(b.rows[0]?.length || 2).fill('')] }
                                      : b,
                                  );
                                }
                              }}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="forge-live-table-foot">
                <button
                  type="button"
                  onClick={() =>
                    updateBlock(block.id, (b) =>
                      b.type === 'table' ? { ...b, rows: [...b.rows, Array(b.rows[0]?.length || 2).fill('')] } : b,
                    )
                  }
                >
                  <Plus size={11} /> Row
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateBlock(block.id, (b) =>
                      b.type === 'table'
                        ? { ...b, rows: b.rows.map((r, ri) => [...r, ri === 0 ? `Col ${r.length + 1}` : '']) }
                        : b,
                    )
                  }
                >
                  <Plus size={11} /> Column
                </button>
                <button type="button" className="is-danger" onClick={() => removeBlock(block.id)}>
                  <Trash2 size={11} /> Remove table
                </button>
              </div>
            </div>
          );
        }

        const blockClass =
          block.type === 'heading'
            ? `is-h${block.level}`
            : block.type === 'quote'
              ? 'is-quote'
              : block.type === 'checklist' && block.checked
                ? 'is-checked'
                : '';

        return (
          <div key={block.id} className={`forge-live-row type-${block.type}${isActive ? ' is-active' : ''}`}>
            {block.type === 'checklist' ? (
              <input
                type="checkbox"
                className="forge-live-checkbox"
                checked={block.checked}
                aria-label="Toggle task item"
                onChange={() =>
                  updateBlock(block.id, (b) => (b.type === 'checklist' ? { ...b, checked: !b.checked } : b))
                }
              />
            ) : block.type === 'bullet' ? (
              <span className="forge-live-marker" aria-hidden="true">
                •
              </span>
            ) : block.type === 'numbered' ? (
              <span className="forge-live-marker is-num" aria-hidden="true">
                {block.index}.
              </span>
            ) : null}

            <RichInlineEditable
              blockId={block.id}
              value={block.text}
              placeholder={
                block.type === 'heading'
                  ? `Heading ${block.level}`
                  : block.type === 'checklist'
                    ? 'Task item…'
                    : block.type === 'quote'
                      ? 'Quote…'
                      : 'Write here… (type # , - [ ] , **bold**, `code`, or | a | b |)'
              }
              className={blockClass}
              refTitleMap={refTitleMap}
              registerEl={registerEl}
              onFocusBlock={() => {
                setActiveBlockId(block.id);
                onFocusEditor?.();
              }}
              onChange={(md) => updateBlock(block.id, (b) => ('text' in b ? { ...b, text: md } : b))}
              onBlockShortcut={block.type === 'paragraph' ? (raw) => handleBlockShortcut(block.id, raw) : undefined}
              onEnter={() => {
                if (block.type === 'checklist') {
                  if (!block.text.trim()) {
                    commitBlocks(
                      blocks.map((b) => (b.id === block.id ? { id: b.id, type: 'paragraph', text: '' } : b)),
                      block.id,
                    );
                  } else {
                    insertAfter(block.id, { id: nextBlockId(), type: 'checklist', checked: false, text: '' });
                  }
                } else if (block.type === 'bullet') {
                  if (!block.text.trim()) {
                    commitBlocks(
                      blocks.map((b) => (b.id === block.id ? { id: b.id, type: 'paragraph', text: '' } : b)),
                      block.id,
                    );
                  } else {
                    insertAfter(block.id, { id: nextBlockId(), type: 'bullet', text: '' });
                  }
                } else if (block.type === 'numbered') {
                  if (!block.text.trim()) {
                    commitBlocks(
                      blocks.map((b) => (b.id === block.id ? { id: b.id, type: 'paragraph', text: '' } : b)),
                      block.id,
                    );
                  } else {
                    insertAfter(block.id, { id: nextBlockId(), type: 'numbered', index: block.index + 1, text: '' });
                  }
                } else {
                  insertAfter(block.id, { id: nextBlockId(), type: 'paragraph', text: '' });
                }
              }}
              onBackspaceEmpty={() => {
                if (block.type !== 'paragraph') {
                  commitBlocks(
                    blocks.map((b) => (b.id === block.id ? { id: b.id, type: 'paragraph', text: '' } : b)),
                    block.id,
                  );
                } else if (blocks.length > 1) {
                  removeBlock(block.id);
                }
              }}
              onJump={onJump}
            />
          </div>
        );
      })}
    </div>
  );
});
