import { z } from 'zod';
import { parseDocument, stringify } from 'yaml';
import { createHash } from 'node:crypto';

const PROBLEM = Symbol.for('ember.workspace.problem');
export class Problem extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
    this[PROBLEM] = true;
  }
}
export const isProblem = error =>
  error instanceof Problem ||
  Boolean(error && typeof error === 'object' && error[PROBLEM] === true && Number.isInteger(error.status));
export const digest = value => createHash('sha256').update(value).digest('hex');
export const stamp = () => new Date().toISOString();
export const kinds = ['folder', 'note', 'design', 'spec', 'task', 'visual', 'office', 'plan', 'decision', 'handoff', 'record'];
export const statuses = ['draft', 'in-review', 'approved', 'done', 'archived'];
export const phaseStatuses = ['pending', 'active', 'done', 'dropped'];
export const charterStatuses = ['exploring', 'active', 'paused', 'shipped'];
export const recordGates = ['win', 'decision', 'commitment', 'session'];
export const ident = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use a lowercase, hyphen-separated ID.').max(80).refine(id => !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i.test(id), 'Reserved filename on Windows.');
const title = z.string().trim().min(1).max(130);
const label = z.string().trim().min(1).max(40).regex(/^[\p{L}\p{N}][\p{L}\p{N} ._/-]*$/u, 'Labels must start with a letter or number.');
const labels = z.array(label).max(24).transform(list => [...new Set(list)]);
const updated = z.string().datetime({ offset: true });
const revision = z.number().int().min(1).max(2_147_483_647);
export function targetOf(value) {
  if (typeof value !== 'string') return null;
  if (/^https?:\/\//i.test(value)) {
    try { const url = new URL(value); if (!url.username && !url.password) return { type:'external', href: url.href }; } catch { /* Invalid URL */ }
    return null;
  }
  const [path, ...rest] = value.split('#');
  const anchor = rest.join('#');
  if (anchor && !/^[\p{L}\p{N}._%-]+$/u.test(anchor)) return null;
  if (!path && anchor) return { type:'anchor', anchor };
  if (path.startsWith('node:') || path.startsWith('edge:')) {
    const [type, id] = path.split(':');
    return ident.safeParse(id).success && path === `${type}:${id}` ? { type, id, anchor } : null;
  }
  const id = path.split('/').at(-1)?.replace(/\.mdx?$/i, '');
  if (!ident.safeParse(id).success || !/^[a-z0-9./-]+$/i.test(path)) return null;
  return { type:'artifact', id, anchor };
}
const links = z.array(z.string().trim().max(512).refine(value => targetOf(value) !== null, 'Use an artifact ID, node:ID, edge:ID, a section anchor, or an HTTP(S) URL.')).max(80).transform(list => [...new Set(list)]);
export const assetSchema = z.object({ id: z.string().regex(/^[0-9a-f]{16,40}$/), name: z.string().min(1).max(180).regex(/^[^/\\:\u0000-\u001f]+$/), file: z.string().regex(/^[0-9a-f]{16,40}\.[a-z0-9]+$/), size: z.number().int().positive().max(12 * 1024 * 1024), type: z.string().min(1).max(160) }).strict().refine(a => a.file.startsWith(`${a.id}.`), 'File ID must match asset ID.');
export const phaseSchema = z.object({
  id: ident,
  title: z.string().trim().min(1).max(130),
  status: z.enum(phaseStatuses),
  summary: z.string().max(400).default(''),
}).strict();
export const charterSchema = z.object({
  purpose: z.string().max(2000).default(''),
  function: z.string().max(2000).default(''),
  strategy: z.string().max(4000).default(''),
  repoPath: z.string().max(500).default(''),
  status: z.enum(charterStatuses).default('exploring'),
}).strict();
const taskOwner = z.string().trim().min(1).max(80);
export const artifactSchema = z.object({
  id: ident, projectId: ident, parentId: ident.nullable(), kind: z.enum(kinds), title,
  labels, status: z.enum(statuses), revision, links, updatedAt: updated,
  summary: z.string().max(500).optional(), order: z.number().int().min(0).max(100000).optional(),
  assets: z.array(assetSchema).max(64).optional(),
  phases: z.array(phaseSchema).max(24).optional(),
  gate: z.enum(recordGates).optional(),
  next: z.string().max(500).optional(),
  blockers: z.string().max(500).optional(),
  planId: ident.nullable().optional(),
  phaseId: ident.nullable().optional(),
  owner: taskOwner.optional(),
  dependsOn: z.array(ident).max(24).optional(),
}).strict().superRefine((meta, ctx) => {
  if (meta.parentId === meta.id) ctx.addIssue({ code: 'custom', message: 'An artifact cannot be its own parent.' });
  if (meta.kind !== 'plan' && meta.phases) ctx.addIssue({ code: 'custom', path: ['phases'], message: 'Phases belong on a plan.' });
  if (meta.kind === 'plan' && meta.phases && new Set(meta.phases.map(phase => phase.id)).size !== meta.phases.length) ctx.addIssue({ code: 'custom', path: ['phases'], message: 'Phase IDs must be unique.' });
  if (meta.kind !== 'record' && meta.gate) ctx.addIssue({ code: 'custom', path: ['gate'], message: 'A gate belongs on a context record.' });
  if (meta.kind !== 'handoff' && (meta.next !== undefined || meta.blockers !== undefined)) ctx.addIssue({ code: 'custom', path: ['next'], message: 'Next and blockers belong on a handoff.' });
  if (meta.kind !== 'task' && (meta.planId !== undefined || meta.phaseId !== undefined || meta.owner !== undefined || meta.dependsOn !== undefined)) ctx.addIssue({ code: 'custom', path: ['planId'], message: 'Plan, phase, owner, and dependencies belong on a task.' });
  if (meta.kind === 'task' && meta.dependsOn?.includes(meta.id)) ctx.addIssue({ code: 'custom', path: ['dependsOn'], message: 'A task cannot depend on itself.' });
});
export const projectSchema = z.object({
  id: ident, title, description: z.string().max(500), createdAt: updated,
  charter: charterSchema.optional(),
  activePlanId: ident.nullable().optional(),
}).strict();
export const scratchSchema = z.object({
  id: ident,
  projectId: ident,
  title: z.string().trim().min(1).max(130),
  updatedAt: updated,
  promotedTo: ident.nullable().default(null),
}).strict();
export function forKind(meta) {
  const next = { ...meta };
  if (next.kind !== 'plan') delete next.phases;
  if (next.kind !== 'record') delete next.gate;
  if (next.kind !== 'handoff') { delete next.next; delete next.blockers; }
  if (next.kind !== 'task') { delete next.planId; delete next.phaseId; delete next.owner; delete next.dependsOn; }
  return next;
}
export function presentProject(project, artifactCount) {
  return {
    ...project,
    charter: checked(charterSchema, project.charter ?? {}),
    activePlanId: project.activePlanId ?? null,
    ...(artifactCount === undefined ? {} : { artifactCount }),
  };
}
export const nodeSchema = z.object({ id: ident, title, kind: z.enum(['client','service','queue','worker','storage','external']), subtitle: z.string().max(90), x: z.number().min(6).max(94), y: z.number().min(10).max(90), labels, links }).strict();
export const edgeSchema = z.object({ id: ident, source: ident, target: ident, label: z.string().max(70), labels, links }).strict();
export const graphSchema = z.object({ projectId: ident, revision, updatedAt: updated, nodes: z.array(nodeSchema).max(120), edges: z.array(edgeSchema).max(300) }).strict().superRefine(({ nodes, edges }, ctx) => {
  const nodeIds = new Set(nodes.map(n => n.id));
  if (nodeIds.size !== nodes.length) ctx.addIssue({ code:'custom', path:['nodes'], message:'Node IDs must be unique.' });
  if (new Set(edges.map(e => e.id)).size !== edges.length) ctx.addIssue({ code:'custom', path:['edges'], message:'Edge IDs must be unique.' });
  for (let i = 0; i < edges.length; i++) if (!nodeIds.has(edges[i].source) || !nodeIds.has(edges[i].target) || edges[i].source === edges[i].target) ctx.addIssue({ code:'custom', path:['edges',i], message:'An edge must connect two distinct existing nodes.' });
});
export function checked(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) throw new Problem(422, result.error.issues.slice(0, 6).map(i => `${i.path.length ? `${i.path.join('.')}: ` : ''}${i.message}`).join(' '));
  return result.data;
}
export function decodeFrontmatter(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 48_000) throw new Problem(422, 'Frontmatter is empty or exceeds 48 KB.');
  const doc = parseDocument(value, { schema:'core', uniqueKeys: true, strict: true });
  if (doc.errors.length || doc.warnings.length) throw new Problem(422, `Invalid frontmatter: ${(doc.errors[0] || doc.warnings[0]).message}`);
  try { return checked(artifactSchema, doc.toJS({ maxAliasCount: 0 })); }
  catch (error) { if (isProblem(error)) throw error; throw new Problem(422, 'Frontmatter aliases and custom values are not supported.'); }
}
export function unpack(source) {
  const normalized = source.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const match = normalized.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  if (!match) throw new Problem(422, 'An artifact needs a frontmatter block delimited by --- lines.');
  return { meta: decodeFrontmatter(match[1]), frontmatter: match[1], body: normalized.slice(match[0].length).replace(/^\n/, ''), etag: digest(source) };
}
export function pack(meta, body) {
  return `---\n${stringify(checked(artifactSchema, meta), { lineWidth: 0 })}---\n\n${body.replace(/\r\n/g, '\n').trimEnd()}\n`;
}
export function unpackScratch(source) {
  const normalized = String(source || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const match = normalized.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  if (!match) throw new Problem(422, 'A scratch note needs a frontmatter block delimited by --- lines.');
  const doc = parseDocument(match[1], { schema: 'core', uniqueKeys: true, strict: true });
  if (doc.errors.length || doc.warnings.length) throw new Problem(422, `Invalid scratch note: ${(doc.errors[0] || doc.warnings[0]).message}`);
  const meta = checked(scratchSchema, doc.toJS({ maxAliasCount: 0 }));
  return { meta, body: normalized.slice(match[0].length).replace(/^\n/, '') };
}
export function packScratch(meta, body) {
  const text = String(body ?? '').replace(/\r\n/g, '\n');
  if (text.includes('\0')) throw new Problem(422, 'Scratch notes cannot contain null bytes.');
  const raw = `---\n${stringify(checked(scratchSchema, meta), { lineWidth: 0 })}---\n\n${text.trimEnd()}\n`;
  if (Buffer.byteLength(raw) > 32 * 1024) throw new Problem(422, 'Scratch notes are limited to 32 KB.');
  return raw;
}
export function mentions(body) {
  const clean = body.replace(/(^|\n)[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n[ \t]*(?:`{3,}|~{3,})[^\n]*/g, '$1').replace(/`[^`\n]*`/g, '');
  return [...new Set([...clean.matchAll(/\[\[([^\]|\n]+)(?:\|[^\]\n]+)?\]\]|(?<!!)\[[^\]\n]+\]\(([^\s)]+)\)/g)].map(m => (m[1] || m[2]).trim()).filter(value => targetOf(value)))];
}
export const json = value => `${JSON.stringify(value, null, 2)}\n`;
export const designBody = (name) => `# ${name}\n\n## Context\n\nWhat problem is this design solving?\n\n## Goals / Non-Goals\n\n- **Goal:** Define the intended outcome.\n- **Non-goal:** Set a clear boundary.\n\n## Architecture\n\nDescribe the major components and their relationships.\n\n<!-- ember:architecture -->\n\n## Trade-offs\n\n| Decision | Reason |\n| --- | --- |\n| | |\n\n## Open Questions\n\n- [ ] Record unresolved decisions.\n\n## Verification\n\n- [ ] Define how this design will be validated.\n`;
