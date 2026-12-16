import type { WidgetBlock, WidgetTone } from '../../../packages/core-schema-and-agent-bridge/types';

export interface ImportedWidgetResult {
  name: string;
  tone: WidgetTone;
  defaultWidth: number;
  defaultHeight: number;
  blocks: WidgetBlock[];
  safeHtml: string;
  detectedSummary: string[];
}

export const IMPORT_SAMPLES: Array<{ id: string; label: string; code: string }> = [
  {
    id: 'kpi-card',
    label: 'KPI Stat Card (shadcn)',
    code: `export function RevenueCard() {
  return (
    <div className="rounded-xl border bg-zinc-900 p-4">
      <span className="text-xs uppercase text-amber-400">Monthly Recurring</span>
      <h3 className="text-lg font-semibold">Active Subscriptions</h3>
      <div className="text-3xl font-bold">$48,920</div>
      <span className="badge text-emerald-400">+14.2% vs last month</span>
      <progress value={78} max={100} />
      <p>Enterprise upgrades drove 62% of net new ARR this cycle.</p>
    </div>
  );
}`,
  },
  {
    id: 'sprint-checklist',
    label: 'Sprint Checklist Card',
    code: `export function LaunchChecklist() {
  return (
    <section className="rounded-xl border p-4">
      <h2>Release Readiness</h2>
      <span className="badge">v1.4</span>
      <span className="badge">Desktop</span>
      <ul>
        <li><input type="checkbox" checked /> Run bridge test suite</li>
        <li><input type="checkbox" checked /> Verify Next.js production build</li>
        <li><input type="checkbox" /> Smoke test Electron installer</li>
      </ul>
      <button>Open Release Notes</button>
    </section>
  );
}`,
  },
  {
    id: 'status-table',
    label: 'Service Status Table',
    code: `export function ServiceHealthTable() {
  return (
    <div className="rounded-xl border bg-slate-950 p-4 text-sky-400">
      <h3>Service Health</h3>
      <table>
        <thead>
          <tr><th>Service</th><th>Latency</th><th>Status</th></tr>
        </thead>
        <tbody>
          <tr><td>Workspace API</td><td>14ms</td><td>Healthy</td></tr>
          <tr><td>Agent Runner</td><td>38ms</td><td>Healthy</td></tr>
          <tr><td>MCP Bridge</td><td>9ms</td><td>Ready</td></tr>
        </tbody>
      </table>
    </div>
  );
}`,
  },
];

function stripTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function detectTone(source: string): WidgetTone {
  const lower = source.toLowerCase();
  if (/emerald|green|teal|success/.test(lower)) return 'emerald';
  if (/sky|blue|cyan|info/.test(lower)) return 'sky';
  if (/violet|purple|indigo/.test(lower)) return 'violet';
  if (/orange|molten|flame|red|rose/.test(lower)) return 'molten';
  if (/amber|yellow|gold|warning/.test(lower)) return 'amber';
  return 'carbon';
}

function extractComponentName(source: string): string {
  const fnMatch = source.match(/(?:export\s+default\s+|export\s+)?function\s+([A-Z][A-Za-z0-9_]*)/);
  if (fnMatch) return fnMatch[1].replace(/([a-z])([A-Z])/g, '$1 $2');
  const constMatch = source.match(/(?:export\s+)?const\s+([A-Z][A-Za-z0-9_]*)\s*=/);
  if (constMatch) return constMatch[1].replace(/([a-z])([A-Z])/g, '$1 $2');
  const hMatch = source.match(/<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/i);
  if (hMatch) {
    const clean = stripTags(hMatch[1]);
    if (clean) return clean.slice(0, 60);
  }
  return 'Imported Component';
}

export function sanitizeJsxToSafeHtml(source: string): string {
  let fragment = source;
  const returnMatch = source.match(/return\s*\(([\s\S]*?)\)\s*;?\s*\}?\s*$/);
  if (returnMatch) {
    fragment = returnMatch[1];
  } else {
    const firstTag = source.indexOf('<');
    const lastTag = source.lastIndexOf('>');
    if (firstTag >= 0 && lastTag > firstTag) {
      fragment = source.slice(firstTag, lastTag + 1);
    }
  }

  return fragment
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|\{[^}]*\})/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/\bclassName=/g, 'class=')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\{([^{}]+)\}/g, (_m, expr: string) => {
      const literal = expr.trim().match(/^['"`]([\s\S]*?)['"`]$/);
      return literal ? literal[1] : '';
    })
    .trim();
}

export function importReactSourceToWidget(sourceCode: string): ImportedWidgetResult {
  const source = (sourceCode || '').trim();
  const name = extractComponentName(source);
  const tone = detectTone(source);
  const blocks: WidgetBlock[] = [];
  const detectedSummary: string[] = [];
  let seq = 1;
  const nextId = () => `imp-${seq++}`;

  // 1. Heading / Header
  const headingMatch = source.match(/<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/i);
  const kickerMatch = source.match(/<span[^>]*uppercase[^>]*>([\s\S]*?)<\/span>/i);
  if (headingMatch) {
    const label = stripTags(headingMatch[1]);
    if (label) {
      blocks.push({
        id: nextId(),
        kind: 'header',
        label,
        ...(kickerMatch ? { kicker: stripTags(kickerMatch[1]).slice(0, 60) } : {}),
      });
      detectedSummary.push(`Header ("${label}")`);
    }
  }

  // 2. KPI Metric & delta
  const metricMatch = source.match(
    /<(?:div|p|span|strong)[^>]*text-(?:2xl|3xl|4xl|5xl)[^>]*>([\s\S]*?)<\/(?:div|p|span|strong)>/i,
  );
  const deltaMatch = source.match(/([+-]\d+(?:\.\d+)?%[^<]*)/);
  if (metricMatch) {
    const val = stripTags(metricMatch[1]);
    const delta = deltaMatch ? deltaMatch[1].trim().slice(0, 48) : undefined;
    const trend: 'up' | 'down' | 'flat' = delta?.startsWith('-') ? 'down' : delta?.startsWith('+') ? 'up' : 'flat';
    if (val) {
      blocks.push({
        id: nextId(),
        kind: 'metric',
        label: headingMatch ? stripTags(headingMatch[1]) : 'Primary Metric',
        value: val.slice(0, 48),
        ...(delta ? { delta, trend } : {}),
      });
      detectedSummary.push(`Metric (${val})`);
    }
  }

  // 3. Progress bars
  const progMatch = source.match(/<progress[^>]*value=\{?(\d+)\}?[^>]*max=\{?(\d+)\}?/i);
  if (progMatch) {
    blocks.push({
      id: nextId(),
      kind: 'progress',
      label: 'Progress',
      current: Number(progMatch[1]),
      max: Math.max(1, Number(progMatch[2])),
      tone,
    });
    detectedSummary.push(`Progress (${progMatch[1]}/${progMatch[2]})`);
  }

  // 4. Badges
  const badgeRe = /<(?:span|Badge)[^>]*(?:badge|rounded-full|pill)[^>]*>([\s\S]*?)<\/(?:span|Badge)>/gi;
  const badges: string[] = [];
  let bm: RegExpExecArray | null;
  while ((bm = badgeRe.exec(source)) !== null) {
    const text = stripTags(bm[1]);
    if (text && text.length <= 32 && !badges.includes(text)) badges.push(text);
  }
  if (badges.length > 0) {
    blocks.push({ id: nextId(), kind: 'badge-row', items: badges.slice(0, 10) });
    detectedSummary.push(`${badges.length} Badge${badges.length > 1 ? 's' : ''}`);
  }

  // 5. Checklist / List items
  const liRe = /<li[^>]*>([\s\S]*?)<\/li>/gi;
  const checkItems: Array<{ done: boolean; text: string }> = [];
  let lm: RegExpExecArray | null;
  while ((lm = liRe.exec(source)) !== null) {
    const raw = lm[1];
    const done = /\bchecked\b/i.test(raw);
    const text = stripTags(raw);
    if (text) checkItems.push({ done, text });
  }
  if (checkItems.length > 0) {
    blocks.push({ id: nextId(), kind: 'checklist', items: checkItems.slice(0, 20) });
    detectedSummary.push(`Checklist (${checkItems.length} items)`);
  }

  // 6. Tables
  const tableMatch = source.match(/<table[\s\S]*?<\/table>/i);
  if (tableMatch) {
    const trRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
    const rows: string[][] = [];
    let tm: RegExpExecArray | null;
    while ((tm = trRe.exec(tableMatch[0])) !== null) {
      const cellRe = /<(?:th|td)[^>]*>([\s\S]*?)<\/(?:th|td)>/gi;
      const cells: string[] = [];
      let cm: RegExpExecArray | null;
      while ((cm = cellRe.exec(tm[1])) !== null) {
        cells.push(stripTags(cm[1]));
      }
      if (cells.length > 0) rows.push(cells);
    }
    if (rows.length > 0) {
      blocks.push({ id: nextId(), kind: 'table', rows: rows.slice(0, 15) });
      detectedSummary.push(`Table (${rows.length} rows)`);
    }
  }

  // 7. Code blocks
  const preMatch = source.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
  if (preMatch) {
    const codeText = stripTags(preMatch[1]);
    if (codeText) {
      blocks.push({ id: nextId(), kind: 'code', lang: 'tsx', text: codeText.slice(0, 2000) });
      detectedSummary.push('Code block');
    }
  }

  // 8. Paragraphs
  const pRe = /<p[^>]*>([\s\S]*?)<\/p>/gi;
  const paragraphs: string[] = [];
  let pm: RegExpExecArray | null;
  while ((pm = pRe.exec(source)) !== null) {
    const text = stripTags(pm[1]);
    if (text && text.length > 3) paragraphs.push(text);
  }
  if (paragraphs.length > 0) {
    blocks.push({ id: nextId(), kind: 'markdown', text: paragraphs.slice(0, 3).join('\n\n') });
    detectedSummary.push(`${paragraphs.length} Paragraph${paragraphs.length > 1 ? 's' : ''}`);
  }

  // 9. Buttons / Links
  const btnRe = /<(?:button|Button)[^>]*>([\s\S]*?)<\/(?:button|Button)>/gi;
  const buttons: Array<{ label: string; target: string }> = [];
  let btm: RegExpExecArray | null;
  while ((btm = btnRe.exec(source)) !== null) {
    const label = stripTags(btm[1]);
    if (label && label.length <= 40) buttons.push({ label, target: '' });
  }
  if (buttons.length > 0) {
    blocks.push({ id: nextId(), kind: 'button-bar', items: buttons.slice(0, 4) });
    detectedSummary.push(`${buttons.length} Action button${buttons.length > 1 ? 's' : ''}`);
  }

  if (blocks.length === 0) {
    blocks.push(
      { id: nextId(), kind: 'header', label: name, kicker: 'IMPORTED' },
      {
        id: nextId(),
        kind: 'markdown',
        text: stripTags(source).slice(0, 400) || 'Customize this imported widget in the builder.',
      },
    );
    detectedSummary.push('Fallback header + text');
  }

  const safeHtml = sanitizeJsxToSafeHtml(source);
  const hasTable = blocks.some((b) => b.kind === 'table');

  return {
    name,
    tone,
    defaultWidth: hasTable ? 444 : 360,
    defaultHeight: Math.min(540, Math.max(220, 120 + blocks.length * 64)),
    blocks,
    safeHtml,
    detectedSummary,
  };
}
