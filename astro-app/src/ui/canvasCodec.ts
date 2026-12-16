import type {
  WidgetBlock,
  WidgetBlueprint,
  WidgetTone as SharedWidgetTone,
} from '../../../packages/core-schema-and-agent-bridge/types';

export type DocFont = 'sans' | 'display' | 'mono' | 'serif';
export type DocFontSize = 13 | 14 | 15 | 16 | 18 | 20;

export interface DocStyle {
  font: DocFont;
  size: DocFontSize;
}

export type WidgetType =
  | 'note'
  | 'sticky'
  | 'checklist'
  | 'callout'
  | 'code'
  | 'table'
  | 'milestone'
  | 'architecture'
  | 'custom';

export type WidgetTone = SharedWidgetTone;

export interface CanvasWidget {
  id: string;
  type: WidgetType;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  tone: WidgetTone;
  body: string;
  lang?: string;
  blueprintId?: string;
  blocks?: WidgetBlock[];
  safeHtml?: string;
}

export interface ParsedCanvasDoc {
  style: DocStyle;
  narrative: string;
  widgets: CanvasWidget[];
  hasExplicitStyle: boolean;
}

export const DEFAULT_DOC_STYLE: DocStyle = { font: 'sans', size: 14 };

export const FONT_FAMILIES: Record<DocFont, { label: string; css: string }> = {
  sans: { label: 'Geist Sans', css: 'var(--forge-font-ui)' },
  display: { label: 'Space Grotesk', css: 'var(--forge-font-display)' },
  mono: { label: 'JetBrains Mono', css: 'var(--forge-font-code)' },
  serif: { label: 'Editorial Serif', css: 'Georgia, "Times New Roman", serif' },
};

export const FONT_SIZES: DocFontSize[] = [13, 14, 15, 16, 18, 20];

const STYLE_RE = /^<!--\s*ember:style\s+(\{[\s\S]*?\})\s*-->\r?\n*/;
const WIDGET_RE = /<!--\s*ember:widget\s+(\{[\s\S]*?\})\s*-->\r?\n?([\s\S]*?)<!--\s*\/ember:widget\s*-->\r?\n?/g;

function normalizeStyle(raw: unknown): DocStyle {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_DOC_STYLE };
  const obj = raw as Record<string, unknown>;
  const font: DocFont =
    obj.font === 'sans' || obj.font === 'display' || obj.font === 'mono' || obj.font === 'serif'
      ? obj.font
      : DEFAULT_DOC_STYLE.font;
  const num = Number(obj.size);
  const size: DocFontSize = FONT_SIZES.includes(num as DocFontSize)
    ? (num as DocFontSize)
    : DEFAULT_DOC_STYLE.size;
  return { font, size };
}

function normalizeWidget(metaRaw: unknown, body: string, fallbackIdx: number): CanvasWidget {
  const m = (metaRaw && typeof metaRaw === 'object' ? metaRaw : {}) as Record<string, unknown>;
  const validTypes: WidgetType[] = [
    'note',
    'sticky',
    'checklist',
    'callout',
    'code',
    'table',
    'milestone',
    'architecture',
    'custom',
  ];
  const validTones: WidgetTone[] = ['carbon', 'amber', 'molten', 'emerald', 'sky', 'violet'];
  const type: WidgetType = validTypes.includes(m.type as WidgetType) ? (m.type as WidgetType) : 'note';
  const tone: WidgetTone = validTones.includes(m.tone as WidgetTone) ? (m.tone as WidgetTone) : 'carbon';
  const blocks = Array.isArray(m.blocks) ? (m.blocks as WidgetBlock[]) : undefined;
  return {
    id: typeof m.id === 'string' && m.id ? m.id : `w-${fallbackIdx + 1}`,
    type,
    title: typeof m.title === 'string' && m.title ? m.title : 'Widget',
    x: Number.isFinite(Number(m.x)) ? Math.max(0, Math.round(Number(m.x))) : 24 + (fallbackIdx % 3) * 320,
    y: Number.isFinite(Number(m.y)) ? Math.max(0, Math.round(Number(m.y))) : 24 + Math.floor(fallbackIdx / 3) * 240,
    w: Number.isFinite(Number(m.w)) ? Math.max(220, Math.round(Number(m.w))) : 320,
    h: Number.isFinite(Number(m.h)) ? Math.max(120, Math.round(Number(m.h))) : 210,
    tone,
    body: body.replace(/\r\n/g, '\n').replace(/\n+$/, ''),
    ...(typeof m.lang === 'string' && m.lang ? { lang: m.lang } : {}),
    ...(typeof m.blueprintId === 'string' && m.blueprintId ? { blueprintId: m.blueprintId } : {}),
    ...(blocks ? { blocks } : {}),
    ...(typeof m.safeHtml === 'string' && m.safeHtml ? { safeHtml: m.safeHtml } : {}),
  };
}

export function widgetBlocksToMarkdownFallback(title: string, blocks: WidgetBlock[] = []): string {
  const lines = [`### ${title}`];
  for (const b of blocks) {
    if (b.kind === 'header' && b.label) {
      lines.push(`**${b.label}**${b.value ? ` (${b.value})` : ''}`);
    } else if (b.kind === 'metric') {
      lines.push(`- ${b.label || 'Metric'}: **${b.value || '0'}**${b.delta ? ` (${b.delta})` : ''}`);
    } else if (b.kind === 'progress') {
      const pct = Math.round(((Number(b.current) || 0) / Math.max(1, Number(b.max) || 100)) * 100);
      lines.push(`- ${b.label || 'Progress'}: ${b.current ?? 0}/${b.max ?? 100} (${pct}%)`);
    } else if (b.kind === 'checklist' && Array.isArray(b.items)) {
      for (const item of b.items) {
        const obj = typeof item === 'object' && item ? (item as Record<string, unknown>) : { text: String(item) };
        lines.push(`- [${obj.done ? 'x' : ' '}] ${String(obj.text || '')}`);
      }
    } else if (b.kind === 'kv-list' && Array.isArray(b.items)) {
      for (const item of b.items) {
        const obj = typeof item === 'object' && item ? (item as Record<string, unknown>) : { key: 'Item', value: String(item) };
        lines.push(`- **${String(obj.key || '')}**: ${String(obj.value || '')}`);
      }
    } else if (b.kind === 'badge-row' && Array.isArray(b.items)) {
      lines.push(b.items.map((x) => `\`${String(x)}\``).join(' '));
    } else if (b.kind === 'callout') {
      lines.push(`> **${b.label || 'Note'}:** ${b.text || ''}`);
    } else if (b.kind === 'markdown' && b.text) {
      lines.push(b.text);
    } else if (b.kind === 'table' && Array.isArray(b.rows) && b.rows.length) {
      const cols = Math.max(1, ...b.rows.map((r) => r.length));
      const pad = (r: string[]) =>
        Array.from({ length: cols }, (_, i) => String(r[i] ?? '').replace(/\|/g, '/'));
      lines.push(`| ${pad(b.rows[0]).join(' | ')} |`);
      lines.push(`| ${Array.from({ length: cols }, () => '---').join(' | ')} |`);
      for (const r of b.rows.slice(1)) lines.push(`| ${pad(r).join(' | ')} |`);
    } else if (b.kind === 'timeline' && Array.isArray(b.items)) {
      for (const item of b.items) {
        const obj = typeof item === 'object' && item ? (item as Record<string, unknown>) : { title: String(item) };
        lines.push(
          `- [${String(obj.status || 'pending')}] **${String(obj.title || '')}**${obj.note ? ` — ${String(obj.note)}` : ''}`,
        );
      }
    } else if (b.kind === 'code') {
      lines.push(`\`\`\`${b.lang || ''}\n${b.text || ''}\n\`\`\``);
    } else if (b.kind === 'sparkbar' && Array.isArray(b.items)) {
      for (const item of b.items) {
        const obj = typeof item === 'object' && item ? (item as Record<string, unknown>) : { label: String(item), value: 0 };
        lines.push(`- ${String(obj.label || '')}: ${Number(obj.value) || 0}%`);
      }
    } else if (b.kind === 'countdown') {
      lines.push(`- ${b.label || 'Target'}: ${b.targetDate || 'TBD'}`);
    } else if (b.kind === 'button-bar' && Array.isArray(b.items)) {
      lines.push(
        b.items
          .map((item) => {
            const obj = typeof item === 'object' && item ? (item as Record<string, unknown>) : { label: String(item), target: '#' };
            return `[${String(obj.label || 'Link')}](${String(obj.target || '#')})`;
          })
          .join(' · '),
      );
    } else if (b.kind === 'divider') {
      lines.push('---');
    }
  }
  return lines.join('\n');
}

export function parseCanvasDocument(markdown: string): ParsedCanvasDoc {
  const text = (markdown || '').replace(/\r\n/g, '\n');
  let rest = text;
  let style: DocStyle = { ...DEFAULT_DOC_STYLE };
  let hasExplicitStyle = false;

  const styleMatch = rest.match(STYLE_RE);
  if (styleMatch) {
    try {
      style = normalizeStyle(JSON.parse(styleMatch[1]));
      hasExplicitStyle = true;
      rest = rest.slice(styleMatch[0].length);
    } catch {
      /* ignore malformed style header */
    }
  }

  const widgets: CanvasWidget[] = [];
  let idx = 0;
  const narrative = rest
    .replace(WIDGET_RE, (_full, jsonStr: string, innerBody: string) => {
      try {
        widgets.push(normalizeWidget(JSON.parse(jsonStr), innerBody, idx++));
        return '';
      } catch {
        return _full;
      }
    })
    .replace(/\n{3,}$/g, '\n')
    .trimEnd();

  return { style, narrative, widgets, hasExplicitStyle };
}

export function serializeCanvasDocument(doc: {
  style: DocStyle;
  narrative: string;
  widgets: CanvasWidget[];
}): string {
  const isDefaultStyle =
    doc.style.font === DEFAULT_DOC_STYLE.font && doc.style.size === DEFAULT_DOC_STYLE.size;

  if (isDefaultStyle && doc.widgets.length === 0) {
    return doc.narrative;
  }

  const parts: string[] = [];
  if (!isDefaultStyle) {
    parts.push(`<!-- ember:style ${JSON.stringify({ font: doc.style.font, size: doc.style.size })} -->`);
  }

  if (doc.narrative.trim().length > 0) {
    parts.push(doc.narrative.replace(/\r\n/g, '\n').trimEnd());
  }

  for (const w of doc.widgets) {
    const meta: Record<string, unknown> = {
      id: w.id,
      type: w.type,
      title: w.title,
      x: Math.round(w.x),
      y: Math.round(w.y),
      w: Math.round(w.w),
      h: Math.round(w.h),
      tone: w.tone,
    };
    if (w.lang) meta.lang = w.lang;
    if (w.blueprintId) meta.blueprintId = w.blueprintId;
    if (w.blocks) meta.blocks = w.blocks;
    if (w.safeHtml) meta.safeHtml = w.safeHtml;
    const rawBody =
      w.type === 'custom' && w.blocks && w.blocks.length > 0
        ? widgetBlocksToMarkdownFallback(w.title, w.blocks)
        : w.body;
    const cleanBody = rawBody.replace(/\r\n/g, '\n').trimEnd();
    parts.push(
      `<!-- ember:widget ${JSON.stringify(meta)} -->\n${cleanBody}${cleanBody ? '\n' : ''}<!-- /ember:widget -->`,
    );
  }

  return `${parts.join('\n\n')}\n`;
}

export function createWidget(type: WidgetType, x: number, y: number): CanvasWidget {
  const id = `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const snap = (n: number) => Math.max(12, Math.round(n / 12) * 12);

  switch (type) {
    case 'sticky':
      return {
        id,
        type,
        title: 'Quick Note',
        x: snap(x),
        y: snap(y),
        w: 276,
        h: 204,
        tone: 'amber',
        body: 'Capture a rough idea, constraint, or open question here.',
      };
    case 'checklist':
      return {
        id,
        type,
        title: 'Action Items',
        x: snap(x),
        y: snap(y),
        w: 312,
        h: 228,
        tone: 'carbon',
        body: '- [ ] Define core scope\n- [ ] Confirm acceptance criteria\n- [ ] Share checkpoint handoff',
      };
    case 'callout':
      return {
        id,
        type,
        title: 'Key Decision',
        x: snap(x),
        y: snap(y),
        w: 336,
        h: 180,
        tone: 'molten',
        body: '**Decision:** State what was chosen and why it matters for the next person.',
      };
    case 'code':
      return {
        id,
        type,
        title: 'Code Snippet',
        x: snap(x),
        y: snap(y),
        w: 384,
        h: 228,
        tone: 'carbon',
        lang: 'ts',
        body: 'export function example() {\n  return "ready";\n}',
      };
    case 'table':
      return {
        id,
        type,
        title: 'Comparison Matrix',
        x: snap(x),
        y: snap(y),
        w: 420,
        h: 228,
        tone: 'carbon',
        body: '| Component | Owner | Status |\n| --- | --- | --- |\n| API | Core | Active |\n| UI | Studio | Draft |',
      };
    case 'milestone':
      return {
        id,
        type,
        title: 'Roadmap Phases',
        x: snap(x),
        y: snap(y),
        w: 348,
        h: 240,
        tone: 'emerald',
        body: '[active] Phase 1: Discovery & constraints\n[pending] Phase 2: Architecture & prototype\n[pending] Phase 3: Verification & launch',
      };
    case 'architecture':
      return {
        id,
        type,
        title: 'Architecture Map',
        x: snap(x),
        y: snap(y),
        w: 540,
        h: 300,
        tone: 'carbon',
        body: '<!-- ember:architecture -->',
      };
    case 'note':
    default:
      return {
        id,
        type: 'note',
        title: 'Text Block',
        x: snap(x),
        y: snap(y),
        w: 360,
        h: 228,
        tone: 'carbon',
        body: 'Write structured notes, specs, or narrative copy here.',
      };
  }
}

export function createWidgetFromBlueprint(bp: WidgetBlueprint, x: number, y: number): CanvasWidget {
  const id = `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const snap = (n: number) => Math.max(12, Math.round(n / 12) * 12);
  const blocks: WidgetBlock[] = JSON.parse(JSON.stringify(bp.blocks || []));
  return {
    id,
    type: 'custom',
    blueprintId: bp.id,
    title: bp.name,
    x: snap(x),
    y: snap(y),
    w: Math.max(220, Math.round(bp.defaultWidth || 360)),
    h: Math.max(140, Math.round(bp.defaultHeight || 260)),
    tone: bp.tone || 'carbon',
    blocks,
    ...(bp.safeHtml ? { safeHtml: bp.safeHtml } : {}),
    body: widgetBlocksToMarkdownFallback(bp.name, blocks),
  };
}
