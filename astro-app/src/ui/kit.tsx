'use client';

import { BookOpen, Braces, Clipboard, FileText, Folder, Image, Layers, ListTodo, NotebookPen, Scale, Send } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Artifact, Asset, DocumentRecord, Kind, Status } from '../../../packages/core-schema-and-agent-bridge/types';
import { EmberMark, ForgeIconButton, ForgeMorphDialog } from './forge';

export const api = '/api/workspace';
export const projectApi = (id: string) => `${api}/projects/${id}`;
export const docApi = (p: string, id: string) => `${projectApi(p)}/artifacts/${id}`;
export const assetApi = (p: string, a: Asset, mode = 'preview') => `${projectApi(p)}/assets/${a.file}?mode=${mode}`;
export const kindLabels: Record<Kind, string> = {
  folder: 'Folder',
  note: 'Markdown note',
  design: 'Design doc',
  spec: 'Specification',
  task: 'Task',
  visual: 'Visual asset',
  office: 'Office document',
  plan: 'Plan',
  decision: 'Decision',
  handoff: 'Handoff',
  record: 'Context record',
};
export const kindDescriptions: Record<Kind, string> = {
  folder: 'Group related specifications, plans, and notes',
  note: 'General engineering documentation & working notes',
  design: 'System architecture, trade-offs, and topology',
  spec: 'API contracts, schemas, and protocol invariants',
  task: 'Actionable engineering work item tied to a phase',
  visual: 'Diagrams, mockups, and attached imagery',
  office: 'Spreadsheets, decks, and PDF reference files',
  plan: 'Phased execution roadmap read by humans & agents',
  decision: 'Architecture Decision Record (ADR) with rationale',
  handoff: 'Session continuation state, next steps, and blockers',
  record: 'Milestone gate entry (win, decision, commitment)',
};
export const statusLabels: Record<Status, string> = {
  draft: 'Draft',
  'in-review': 'In review',
  approved: 'Approved',
  done: 'Done',
  archived: 'Archived',
};
export const kindIcons = {
  folder: Folder,
  note: FileText,
  design: FileText,
  spec: Braces,
  task: ListTodo,
  visual: Image,
  office: Clipboard,
  plan: Layers,
  decision: Scale,
  handoff: Send,
  record: NotebookPen,
};

export class ApiError extends Error {
  constructor(message: string, public status: number, public details: Record<string, unknown>) {
    super(message);
  }
}

export async function request<T>(
  url: string,
  options?: { method?: string; data?: unknown; signal?: AbortSignal },
): Promise<T> {
  const response = await fetch(url, {
    method: options?.method || 'GET',
    signal: options?.signal,
    cache: 'no-store',
    ...(options?.data !== undefined
      ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(options.data) }
      : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new ApiError(data?.error || `Workspace request failed (${response.status}).`, response.status, data ?? {});
  }
  return data as T;
}

export function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export function filenameId(text: string) {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 75)
    .replace(/-$/, '');
}

export function formatDate(date: string) {
  const value = new Date(date);
  return Number.isNaN(value.valueOf())
    ? '—'
    : new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(value);
}

export function formatSize(size: number) {
  return size < 1024
    ? `${size} B`
    : size < 1024 * 1024
      ? `${(size / 1024).toFixed(1)} KB`
      : `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export function matchesArtifact(a: Artifact, query: string) {
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((q) =>
      `${a.title} ${a.id} ${a.labels.join(' ')} ${a.status} ${statusLabels[a.status]} ${a.kind} ${kindLabels[a.kind]}`
        .toLowerCase()
        .includes(q),
    );
}

export function statusColor(status: Status) {
  return status === 'in-review'
    ? 'amber'
    : status === 'done' || status === 'approved'
      ? 'green'
      : status === 'archived'
        ? 'dim'
        : 'blue';
}

export function Pill({ status }: { status: Status }) {
  return (
    <span className={`pill status ${statusColor(status)}`}>
      <i />
      {statusLabels[status]}
    </span>
  );
}

export function LabelTag({ label, onClick }: { label: string; onClick?: () => void }) {
  const tone: Record<string, string> = {
    architecture: 'lavender',
    backend: 'blue',
    v1: 'green',
    planning: 'amber',
    ops: 'green',
    api: 'orange',
  };
  const cls = `label-tag ${tone[label] || 'neutral'}`;
  return onClick ? (
    <button className={cls} onClick={onClick} type="button">
      <i />
      {label}
    </button>
  ) : (
    <span className={cls}>
      <i />
      {label}
    </span>
  );
}

export function IconButton({
  title,
  children,
  onClick,
  active,
  disabled,
}: {
  title: string;
  children: ReactNode;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <ForgeIconButton label={title} title={title} active={active} disabled={disabled} onClick={onClick}>
      {children}
    </ForgeIconButton>
  );
}

export function Modal({
  title,
  kicker,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  kicker?: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  return (
    <ForgeMorphDialog open onClose={onClose} title={title} kicker={kicker} wide={wide}>
      {children}
    </ForgeMorphDialog>
  );
}

export function Blank({
  title,
  description,
  children,
  icon,
}: {
  title: string;
  description: string;
  children?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="blank">
      <span className="blank-icon">{icon || <Layers size={23} />}</span>
      <h3>{title}</h3>
      <p>{description}</p>
      {children}
    </div>
  );
}

export function TextDiff({ text, empty = 'No file changes to show.' }: { text: string; empty?: string }) {
  return (
    <pre className="diff-view">
      {text
        ? text
            .replace(/\n$/, '')
            .split('\n')
            .map((line, i) => (
              <span
                key={i}
                className={
                  line.startsWith('@@')
                    ? 'hunk'
                    : line.startsWith('+')
                      ? 'add'
                      : line.startsWith('-')
                        ? 'remove'
                        : ''
                }
              >
                {line || ' '}
                {'\n'}
              </span>
            ))
        : empty}
    </pre>
  );
}

export function saveDownload(name: string, text: string, type = 'text/plain') {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}

export async function copyText(text: string) {
  if (navigator.clipboard) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const el = document.createElement('textarea');
  el.value = text;
  el.style.position = 'fixed';
  el.style.opacity = '0';
  document.body.append(el);
  el.select();
  const ok = document.execCommand('copy');
  el.remove();
  if (!ok) throw Error('Clipboard is unavailable.');
}

export function Logo({ size = 34 }: { size?: number }) {
  return <EmberMark size={size} />;
}

export function Shortcuts({ onSearch }: { onSearch: () => void }) {
  return (
    <button type="button" className="quiet-button shortcut-hint" onClick={onSearch}>
      <BookOpen size={13} /> Quick open <kbd>Ctrl K</kbd>
    </button>
  );
}

export interface NativeBridge {
  chooseWorkspace: () => Promise<{ root: string } | null>;
  attach: (args: {
    projectId: string;
    artifactId: string;
    expectedRevision: number;
    expectedEtag: string;
  }) => Promise<{ asset: Asset; document: DocumentRecord } | null>;
  chooseGit: () => Promise<{ binary: string } | null>;
}

export const desktop = () =>
  typeof window === 'undefined' ? undefined : (window as Window & { ember?: NativeBridge }).ember;
