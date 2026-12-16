import { z } from 'zod';
import { checked, ident } from './schema.mjs';

export const WIDGET_COMPONENT_KINDS = [
  'header',
  'metric',
  'progress',
  'checklist',
  'kv-list',
  'badge-row',
  'callout',
  'markdown',
  'table',
  'timeline',
  'code',
  'sparkbar',
  'countdown',
  'button-bar',
  'divider',
  'spacer',
];

export const WIDGET_TONES = ['carbon', 'amber', 'molten', 'emerald', 'sky', 'violet'];

export const widgetBlockSchema = z.object({
  id: z.string().trim().min(1).max(60),
  kind: z.enum([
    'header',
    'metric',
    'progress',
    'checklist',
    'kv-list',
    'badge-row',
    'callout',
    'markdown',
    'table',
    'timeline',
    'code',
    'sparkbar',
    'countdown',
    'button-bar',
    'divider',
    'spacer',
  ]),
  label: z.string().max(160).optional(),
  kicker: z.string().max(80).optional(),
  value: z.string().max(120).optional(),
  delta: z.string().max(60).optional(),
  trend: z.enum(['up', 'down', 'flat']).optional(),
  current: z.number().min(0).max(1_000_000).optional(),
  max: z.number().min(1).max(1_000_000).optional(),
  tone: z.enum(['carbon', 'amber', 'molten', 'emerald', 'sky', 'violet']).optional(),
  text: z.string().max(8000).optional(),
  lang: z.string().max(32).optional(),
  targetDate: z.string().max(40).optional(),
  items: z.array(z.any()).max(40).optional(),
  rows: z.array(z.array(z.string().max(300)).max(12)).max(30).optional(),
});

export const widgetBlueprintSchema = z.object({
  id: ident,
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(300).default(''),
  category: z.string().trim().max(40).default('Custom'),
  tone: z.enum(['carbon', 'amber', 'molten', 'emerald', 'sky', 'violet']).default('carbon'),
  defaultWidth: z.number().int().min(220).max(960).default(360),
  defaultHeight: z.number().int().min(140).max(760).default(260),
  mode: z.enum(['composed', 'imported']).default('composed'),
  builtIn: z.boolean().optional(),
  blocks: z.array(widgetBlockSchema).max(32).default([]),
  sourceCode: z.string().max(64000).optional(),
  safeHtml: z.string().max(64000).optional(),
});

export const BUILT_IN_WIDGET_BLUEPRINTS = [
  {
    id: 'kpi-metric-card',
    name: 'KPI Metric Card',
    description: 'Track a primary metric with trend delta, progress bar, and key metadata.',
    category: 'Metrics',
    tone: 'molten',
    defaultWidth: 324,
    defaultHeight: 252,
    mode: 'composed',
    builtIn: true,
    blocks: [
      { id: 'b1', kind: 'header', kicker: 'NORTH STAR', label: 'Activation Rate', value: 'Q1' },
      { id: 'b2', kind: 'metric', label: 'Weekly active workspaces', value: '74.2%', delta: '+8.4%', trend: 'up' },
      { id: 'b3', kind: 'progress', label: 'Target 80%', current: 74, max: 80, tone: 'molten' },
      {
        id: 'b4',
        kind: 'kv-list',
        items: [
          { key: 'Owner', value: 'Product' },
          { key: 'Cadence', value: 'Weekly' },
        ],
      },
    ],
  },
  {
    id: 'sprint-goal-tracker',
    name: 'Sprint Goal Tracker',
    description: 'Focused sprint objective with live completion progress, tasks, and scope tags.',
    category: 'Planning',
    tone: 'carbon',
    defaultWidth: 360,
    defaultHeight: 288,
    mode: 'composed',
    builtIn: true,
    blocks: [
      { id: 'b1', kind: 'header', kicker: 'CURRENT SPRINT', label: 'Ship Canvas & Live Editor', value: 'Active' },
      { id: 'b2', kind: 'progress', label: 'Sprint completion', current: 2, max: 4, tone: 'emerald' },
      {
        id: 'b3',
        kind: 'checklist',
        items: [
          { done: true, text: 'Live WYSIWYG inline formatting' },
          { done: true, text: 'Single-cell interactive tables' },
          { done: false, text: 'Widget Creator & React importer' },
          { done: false, text: 'Desktop repackage & smoke test' },
        ],
      },
      { id: 'b4', kind: 'badge-row', items: ['editor', 'canvas', 'v1'] },
    ],
  },
  {
    id: 'feature-rfc-card',
    name: 'Feature / RFC Card',
    description: 'Compact specification card with metadata, decision callout, and sign-off list.',
    category: 'Specs',
    tone: 'sky',
    defaultWidth: 372,
    defaultHeight: 288,
    mode: 'composed',
    builtIn: true,
    blocks: [
      { id: 'b1', kind: 'header', kicker: 'RFC', label: 'Composable Widget Protocol', value: 'Draft' },
      {
        id: 'b2',
        kind: 'kv-list',
        items: [
          { key: 'Author', value: 'Core Team' },
          { key: 'Storage', value: '.ember/widgets.json' },
          { key: 'Risk', value: 'Low (no eval)' },
        ],
      },
      { id: 'b3', kind: 'callout', tone: 'sky', label: 'Key invariant', text: 'Every widget serializes cleanly inside standard Markdown comments.' },
      {
        id: 'b4',
        kind: 'checklist',
        items: [
          { done: true, text: 'Schema validated with Zod' },
          { done: false, text: 'Agent designer skill verified' },
        ],
      },
    ],
  },
  {
    id: 'release-gate',
    name: 'Release Readiness Gate',
    description: 'Pre-ship verification checklist paired with coverage bars and go/no-go callout.',
    category: 'Delivery',
    tone: 'emerald',
    defaultWidth: 372,
    defaultHeight: 300,
    mode: 'composed',
    builtIn: true,
    blocks: [
      { id: 'b1', kind: 'header', kicker: 'RELEASE GATE', label: 'v1.2 Ship Checklist', value: 'Ready' },
      {
        id: 'b2',
        kind: 'checklist',
        items: [
          { done: true, text: 'Bridge test suite (11/11)' },
          { done: true, text: 'TypeScript & Astro build clean' },
          { done: false, text: 'Desktop .exe smoke verified' },
        ],
      },
      {
        id: 'b3',
        kind: 'sparkbar',
        label: 'Readiness breakdown',
        items: [
          { label: 'Core tests', value: 100 },
          { label: 'UI polish', value: 88 },
          { label: 'Docs', value: 72 },
        ],
      },
    ],
  },
  {
    id: 'tradeoff-matrix',
    name: 'Trade-off Matrix',
    description: 'Editable comparison table with a highlighted decision takeaway.',
    category: 'Decisions',
    tone: 'amber',
    defaultWidth: 420,
    defaultHeight: 276,
    mode: 'composed',
    builtIn: true,
    blocks: [
      { id: 'b1', kind: 'header', kicker: 'ADR MATRIX', label: 'Option Comparison', value: 'Review' },
      {
        id: 'b2',
        kind: 'table',
        rows: [
          ['Option', 'Strength', 'Trade-off'],
          ['Local Markdown', 'Git-friendly, zero lock-in', 'Comment markers'],
          ['External DB', 'Rich queries', 'Needs sync layer'],
        ],
      },
      { id: 'b3', kind: 'callout', tone: 'amber', label: 'Recommendation', text: 'Stay local-first in Markdown so CLI, MCP, and humans read the exact same file.' },
    ],
  },
  {
    id: 'bug-triage-card',
    name: 'Issue / Bug Triage',
    description: 'Severity badges, repro metadata, and a copyable diagnostic snippet.',
    category: 'Engineering',
    tone: 'carbon',
    defaultWidth: 360,
    defaultHeight: 276,
    mode: 'composed',
    builtIn: true,
    blocks: [
      { id: 'b1', kind: 'header', kicker: 'TRIAGE', label: 'Focus Loss on Modal Re-render', value: 'P0' },
      { id: 'b2', kind: 'badge-row', items: ['bug', 'ui', 'verified-fix'] },
      {
        id: 'b3',
        kind: 'kv-list',
        items: [
          { key: 'Root cause', value: 'Unstable onClose dep' },
          { key: 'Status', value: 'Fixed' },
        ],
      },
      { id: 'b4', kind: 'code', lang: 'ts', text: 'useEffect(() => {\n  // depend only on [open]\n}, [open]);' },
    ],
  },
  {
    id: 'roadmap-milestones',
    name: 'Roadmap Milestones',
    description: 'Clickable phase timeline paired with overall milestone progress.',
    category: 'Planning',
    tone: 'violet',
    defaultWidth: 360,
    defaultHeight: 276,
    mode: 'composed',
    builtIn: true,
    blocks: [
      { id: 'b1', kind: 'header', kicker: 'ROADMAP', label: 'Q1–Q2 Delivery Arc', value: '4 Phases' },
      {
        id: 'b2',
        kind: 'timeline',
        items: [
          { status: 'done', title: 'Phase 1 · Bridge & CLI', note: 'Verified 11/11' },
          { status: 'active', title: 'Phase 2 · Live Canvas & Widgets', note: 'In progress' },
          { status: 'pending', title: 'Phase 3 · Agent Automation', note: 'Next up' },
        ],
      },
      { id: 'b3', kind: 'progress', label: 'Overall progress', current: 45, max: 100, tone: 'violet' },
    ],
  },
  {
    id: 'metrics-breakdown',
    name: 'Metrics & Breakdown Bars',
    description: 'Headline stat with horizontal comparison bars and target countdown.',
    category: 'Metrics',
    tone: 'carbon',
    defaultWidth: 348,
    defaultHeight: 276,
    mode: 'composed',
    builtIn: true,
    blocks: [
      { id: 'b1', kind: 'header', kicker: 'TELEMETRY', label: 'Build & Performance', value: 'Healthy' },
      { id: 'b2', kind: 'metric', label: 'Desktop repackage time', value: '52.7s', delta: '-18%', trend: 'up' },
      {
        id: 'b3',
        kind: 'sparkbar',
        label: 'Pipeline breakdown',
        items: [
          { label: 'Install', value: 5 },
          { label: 'Typecheck', value: 15 },
          { label: 'Astro UI', value: 38 },
          { label: 'Electron', value: 55 },
        ],
      },
      { id: 'b4', kind: 'countdown', label: 'Target Release', targetDate: '2026-12-31' },
    ],
  },
];

export function validateWidgetBlueprint(input) {
  return checked(widgetBlueprintSchema, input);
}

export function widgetBlocksToMarkdown(title, blocks = []) {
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
        lines.push(`- [${item?.done ? 'x' : ' '}] ${String(item?.text || '')}`);
      }
    } else if (b.kind === 'kv-list' && Array.isArray(b.items)) {
      for (const item of b.items) {
        lines.push(`- **${String(item?.key || '')}**: ${String(item?.value || '')}`);
      }
    } else if (b.kind === 'badge-row' && Array.isArray(b.items)) {
      lines.push(b.items.map(x => `\`${String(x)}\``).join(' '));
    } else if (b.kind === 'callout') {
      lines.push(`> **${b.label || 'Note'}:** ${b.text || ''}`);
    } else if (b.kind === 'markdown' && b.text) {
      lines.push(b.text);
    } else if (b.kind === 'table' && Array.isArray(b.rows) && b.rows.length) {
      const cols = Math.max(1, ...b.rows.map(r => r.length));
      const pad = r => Array.from({ length: cols }, (_, i) => String(r[i] ?? '').replace(/\|/g, '/'));
      lines.push(`| ${pad(b.rows[0]).join(' | ')} |`);
      lines.push(`| ${Array.from({ length: cols }, () => '---').join(' | ')} |`);
      for (const r of b.rows.slice(1)) lines.push(`| ${pad(r).join(' | ')} |`);
    } else if (b.kind === 'timeline' && Array.isArray(b.items)) {
      for (const item of b.items) {
        lines.push(`- [${String(item?.status || 'pending')}] **${String(item?.title || '')}**${item?.note ? ` — ${item.note}` : ''}`);
      }
    } else if (b.kind === 'code') {
      lines.push(`\`\`\`${b.lang || ''}\n${b.text || ''}\n\`\`\``);
    } else if (b.kind === 'sparkbar' && Array.isArray(b.items)) {
      for (const item of b.items) {
        lines.push(`- ${String(item?.label || '')}: ${Number(item?.value) || 0}%`);
      }
    } else if (b.kind === 'countdown') {
      lines.push(`- ${b.label || 'Target'}: ${b.targetDate || 'TBD'}`);
    } else if (b.kind === 'button-bar' && Array.isArray(b.items)) {
      lines.push(b.items.map(item => `[${String(item?.label || 'Link')}](${String(item?.target || '#')})`).join(' · '));
    } else if (b.kind === 'divider') {
      lines.push('---');
    }
  }
  return lines.join('\n');
}
