'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowUpRight,
  Bot,
  Brain,
  Cable,
  Check,
  CheckCircle2,
  ChevronUp,
  Copy,
  Maximize2,
  PanelLeft,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  Sparkles,
  Square,
  Trash2,
  Upload,
  User,
  Wrench,
  X,
} from 'lucide-react';
import type {
  ChatDock,
  LlmProvider,
  LlmRoute,
  Project,
  WorkspaceSettings,
} from '../../../packages/core-schema-and-agent-bridge/types';
import {
  EmberMark,
  ForgeGlideSelect,
  ForgeRubberSegment,
  ForgeSpecularButton,
  ForgeSpringCheck,
  ForgeSquishSwitch,
} from './forge';
import { copyText, IconButton, message, Modal, projectApi, request } from './kit';
import CallChip, { type CallChipIcon, type CallChipStatus } from './bits/CallChip';
import StatusMark, { type StatusMarkStatus } from './bits/StatusMark';
import LatticeLoader from './bits/LatticeLoader';

type ToolCall = { id?: string; name: string; summary: string; ok: boolean; status?: 'running' | 'done' | 'error' };
type StoredMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt?: string;
  toolCalls?: ToolCall[];
};
type Toggles = { skills: boolean; mcp: boolean; memory: boolean; skillIds: string[] };
export type AgentThread = {
  id: string;
  title: string;
  updatedAt: string;
  preview: string;
  pinned?: boolean;
  toggles?: Toggles;
  createdAt?: string;
  messages?: StoredMessage[];
};
type Skill = {
  id: string;
  slug: string;
  title: string;
  description: string;
  body: string;
  allowedTools: string[];
  source: string;
};
type Fact = { id: string; text: string; category: string; at: string };
type McpServer = {
  id: string;
  name: string;
  transport: string;
  url: string;
  command: string;
  enabled: boolean;
  hasEnv: boolean;
  hasHeaders: boolean;
  status: string;
  error: string;
  toolCount: number;
};
type HeaderRow = { name: string; value: string };
type ProviderDraft = {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  sendSessionHeader: boolean;
  headers: HeaderRow[];
  models: string[];
  resolvedModels: string[];
};

const defaultToggles: Toggles = { skills: true, mcp: false, memory: true, skillIds: [] };

const STARTER_PROMPTS = [
  {
    title: 'Project brief & status',
    prompt: 'Summarize this project charter, active plan, open tasks, and what should happen next.',
  },
  {
    title: 'Draft a Design Doc',
    prompt: 'Review the existing artifacts and draft a concise Design Doc covering goals, architecture, and trade-offs.',
  },
  {
    title: 'Design a custom widget',
    prompt: "Use /widget-designer to design and place a custom widget tailored to this project's active goal or roadmap phase.",
  },
  {
    title: 'Write a session handoff',
    prompt: 'Prepare a clean checkpoint handoff summarizing current state, blockers, and the exact next step.',
  },
];

function chipIcon(name: string): CallChipIcon {
  if (name.includes('search') || name.includes('read') || name.includes('brief')) return 'search';
  if (name.includes('update') || name.includes('create') || name.includes('scratch') || name.includes('record')) return 'edit';
  return 'terminal';
}

function togglesOf(thread?: AgentThread): Toggles {
  return {
    skills: thread?.toggles?.skills !== false,
    mcp: thread?.toggles?.mcp === true,
    memory: thread?.toggles?.memory !== false,
    skillIds: thread?.toggles?.skillIds || [],
  };
}

function shortHost(baseUrl: string): string {
  try {
    return new URL(baseUrl).host;
  } catch {
    return baseUrl.slice(0, 28);
  }
}

function formatTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.valueOf())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function groupThreads(threads: AgentThread[]) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const buckets: Record<string, AgentThread[]> = { Today: [], Yesterday: [], 'Previous 7 days': [], Older: [] };
  for (const thread of threads) {
    const when = new Date(thread.updatedAt).getTime();
    if (when >= today) buckets.Today.push(thread);
    else if (when >= today - 86400000) buckets.Yesterday.push(thread);
    else if (when >= today - 6 * 86400000) buckets['Previous 7 days'].push(thread);
    else buckets.Older.push(thread);
  }
  return Object.entries(buckets).filter(([, rows]) => rows.length);
}

function AgentCodeBlock({ children }: { children?: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  const extract = (node: React.ReactNode): string =>
    Array.isArray(node)
      ? node.map(extract).join('')
      : typeof node === 'string' || typeof node === 'number'
        ? String(node)
        : node && typeof node === 'object' && 'props' in node
          ? extract((node as { props?: { children?: React.ReactNode } }).props?.children)
          : '';
  const text = extract(children);
  return (
    <div className="forge-agent-code-wrap">
      <button
        type="button"
        className="forge-agent-code-copy"
        onClick={() => {
          void copyText(text).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
      >
        {copied ? <Check size={12} /> : <Copy size={12} />}
        <span>{copied ? 'Copied' : 'Copy'}</span>
      </button>
      <pre>{children}</pre>
    </div>
  );
}

/* Kept for backwards compatibility with any external import */
export function ThreadGrid({ project, onOpen }: { project: Project; onOpen: (thread: AgentThread) => void }) {
  const [threads, setThreads] = useState<AgentThread[]>([]);
  const [error, setError] = useState('');
  const base = `${projectApi(project.id)}/threads`;

  useEffect(() => {
    void request<AgentThread[]>(base)
      .then(setThreads)
      .catch((err) => setError(message(err)));
  }, [base]);

  async function create() {
    setError('');
    try {
      const thread = await request<AgentThread>(base, { method: 'POST', data: { title: 'New thread' } });
      onOpen(thread);
    } catch (err) {
      setError(message(err));
    }
  }

  return (
    <div className="view-page">
      <div className="page-heading">
        <div>
          <span className="forge-kicker">
            <Bot size={13} /> AGENT STUDIO
          </span>
          <h1>Threads</h1>
          <p>Start a working session with your local model, skills, MCP servers, and project memory.</p>
        </div>
        <ForgeSpecularButton variant="primary" icon={<Plus size={14} />} onClick={() => void create()}>
          New thread
        </ForgeSpecularButton>
      </div>
      {error ? (
        <div className="notice error" role="alert">
          {error}
        </div>
      ) : null}
      <div className="thread-grid">
        {threads.map((thread) => (
          <button type="button" className="thread-card" key={thread.id} onClick={() => onOpen(thread)}>
            <strong>
              {thread.pinned ? 'Pinned · ' : ''}
              {thread.title}
            </strong>
            <small>{thread.preview || 'Empty thread'}</small>
          </button>
        ))}
        {!threads.length ? <p className="small muted">No threads yet. Start one for the work in front of you.</p> : null}
      </div>
    </div>
  );
}

function ProviderModelMenu({
  providers,
  routes,
  activeRouteId,
  local,
  onSelectModel,
  onVerifyProvider,
  onManageProviders,
}: {
  providers: LlmProvider[];
  routes: LlmRoute[];
  activeRouteId: string;
  local: boolean;
  onSelectModel: (providerId: string, model: string) => Promise<void>;
  onVerifyProvider: (providerId: string) => Promise<void>;
  onManageProviders: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [verifyingId, setVerifyingId] = useState('');
  const [filter, setFilter] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [open]);

  const activeRoute = routes.find((r) => r.id === activeRouteId);
  const activeProvider = providers.find((p) => p.id === activeRoute?.providerId);
  const isVerifiedActive = Boolean(
    activeRoute && activeProvider?.resolvedModels?.includes(activeRoute.model),
  );
  const q = filter.trim().toLowerCase();

  return (
    <div ref={wrapRef} className="forge-provider-menu-wrap">
      <button
        type="button"
        className={`forge-provider-trigger${open ? ' is-open' : ''}`}
        onClick={() => {
          setFilter('');
          setOpen((v) => !v);
        }}
        title="Choose saved provider & verified model"
      >
        <span className={`forge-verified-dot${isVerifiedActive ? ' is-verified' : ''}`} />
        <span className="forge-provider-trigger-label">
          {activeProvider ? `${activeProvider.name} · ` : ''}
          <strong>{activeRoute?.model || 'Select model'}</strong>
        </span>
        <ChevronUp size={13} className={open ? 'is-flipped' : ''} />
      </button>

      {open ? (
        <div className="forge-provider-popover" role="dialog" aria-label="Saved providers and verified models">
          <div className="forge-provider-pop-head">
            <span className="forge-kicker">SAVED PROVIDERS &amp; VERIFIED MODELS</span>
            <div className="forge-search-bar" style={{ height: 30, marginTop: 6 }}>
              <Search size={12} />
              <input
                autoFocus
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter providers or models…"
                aria-label="Filter models"
              />
            </div>
          </div>

          <div className="forge-provider-pop-list">
            {providers.map((provider) => {
              const verified = provider.resolvedModels || [];
              const savedRoutes = routes.filter((r) => r.providerId === provider.id);
              const unverifiedCustom = savedRoutes
                .map((r) => r.model)
                .filter((m) => !verified.includes(m));

              const visibleVerified = verified.filter(
                (m) => !q || `${provider.name} ${m}`.toLowerCase().includes(q),
              );
              const visibleCustom = unverifiedCustom.filter(
                (m) => !q || `${provider.name} ${m}`.toLowerCase().includes(q),
              );
              const providerMatches = !q || provider.name.toLowerCase().includes(q);
              if (!providerMatches && !visibleVerified.length && !visibleCustom.length) return null;

              const isBusy = verifyingId === provider.id;
              return (
                <div key={provider.id} className="forge-provider-section">
                  <div className="forge-provider-section-head">
                    <div className="forge-provider-section-info">
                      <strong>{provider.name}</strong>
                      <small className="forge-mono">
                        {shortHost(provider.baseUrl)} · {verified.length} verified
                      </small>
                    </div>
                    <button
                      type="button"
                      className="forge-provider-verify-btn"
                      disabled={!local || isBusy}
                      title="Resolve & verify available models from this provider"
                      onClick={() => {
                        setVerifyingId(provider.id);
                        void onVerifyProvider(provider.id).finally(() => setVerifyingId(''));
                      }}
                    >
                      <RefreshCw size={11} className={isBusy ? 'forge-spin' : ''} />
                      <span>{isBusy ? 'Checking…' : 'Verify'}</span>
                    </button>
                  </div>

                  {visibleVerified.length > 0 ? (
                    <div className="forge-provider-models">
                      {visibleVerified.map((model) => {
                        const selected =
                          activeRoute?.providerId === provider.id && activeRoute?.model === model;
                        return (
                          <button
                            key={`v-${provider.id}-${model}`}
                            type="button"
                            className={`forge-provider-model-row${selected ? ' is-selected' : ''}`}
                            onClick={() => {
                              void onSelectModel(provider.id, model);
                              setOpen(false);
                            }}
                          >
                            <CheckCircle2 size={13} className="forge-verified-icon" />
                            <span className="forge-mono">{model}</span>
                            {selected ? <Check size={13} className="forge-text-molten" /> : null}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}

                  {visibleCustom.length > 0 ? (
                    <div className="forge-provider-models">
                      {visibleCustom.map((model) => {
                        const selected =
                          activeRoute?.providerId === provider.id && activeRoute?.model === model;
                        return (
                          <button
                            key={`c-${provider.id}-${model}`}
                            type="button"
                            className={`forge-provider-model-row${selected ? ' is-selected' : ''}`}
                            onClick={() => {
                              void onSelectModel(provider.id, model);
                              setOpen(false);
                            }}
                          >
                            <span className="forge-unverified-dot" />
                            <span className="forge-mono">{model}</span>
                            <em className="forge-chip-mini">saved</em>
                            {selected ? <Check size={13} className="forge-text-molten" /> : null}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}

                  {!visibleVerified.length && !visibleCustom.length ? (
                    <p className="forge-provider-empty">
                      No models verified yet — click <strong>Verify</strong> to resolve models from this endpoint.
                    </p>
                  ) : null}
                </div>
              );
            })}
            {!providers.length ? (
              <p className="forge-provider-empty">No providers saved yet.</p>
            ) : null}
          </div>

          <div className="forge-provider-pop-foot">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onManageProviders();
              }}
            >
              <Settings size={13} /> Manage providers &amp; keys…
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function AgentSettingsModal({
  open,
  project,
  settings,
  local,
  initialTab = 'providers',
  onClose,
  onSettings,
  onDock,
}: {
  open: boolean;
  project: Project;
  settings: WorkspaceSettings;
  local: boolean;
  initialTab?: 'providers' | 'skills' | 'mcp' | 'memory';
  onClose: () => void;
  onSettings: (next: WorkspaceSettings) => void;
  onDock: (dock: ChatDock) => void;
}) {
  const [tab, setTab] = useState<'providers' | 'skills' | 'mcp' | 'memory'>(initialTab);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [drafts, setDrafts] = useState<ProviderDraft[]>([]);
  const [resolved, setResolved] = useState<string[]>([]);
  const [providerId, setProviderId] = useState('');
  const [skills, setSkills] = useState<Skill[]>([]);
  const [skillId, setSkillId] = useState('');
  const [facts, setFacts] = useState<Fact[]>([]);
  const [factQuery, setFactQuery] = useState('');
  const [factText, setFactText] = useState('');
  const [factCategory, setFactCategory] = useState('context');
  const [servers, setServers] = useState<McpServer[]>([]);
  const [mcpName, setMcpName] = useState('');
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpTransport, setMcpTransport] = useState('streamable-http');

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setError('');
    setNotice('');
    setDrafts(
      (settings.llmProviders || []).map((item) => ({
        id: item.id,
        name: item.name,
        baseUrl: item.baseUrl,
        apiKey: '',
        sendSessionHeader: item.sendSessionHeader,
        headers: (item.headerNames || []).map((name) => ({ name, value: '' })),
        models: item.models || [],
        resolvedModels: item.resolvedModels || [],
      })),
    );
    setProviderId(settings.llmProviders?.find((item) => item.isDefault)?.id || settings.llmProviders?.[0]?.id || '');
    void request<Skill[]>(`${projectApi(project.id)}/skills`)
      .then((list) => {
        setSkills(list);
        if (list[0]) setSkillId((prev) => prev || list[0].id);
      })
      .catch((err) => setError(message(err)));
    void request<{ facts: Fact[] }>(`${projectApi(project.id)}/memory`)
      .then((data) => setFacts(data.facts))
      .catch((err) => setError(message(err)));
    void request<{ servers: McpServer[] }>('/api/workspace/mcp')
      .then((data) => setServers(data.servers))
      .catch((err) => setError(message(err)));
  }, [open, project.id, settings, initialTab]);

  if (!open) return null;

  async function patch(data: Record<string, unknown>) {
    const next = await request<WorkspaceSettings>('/api/workspace/settings', { method: 'PATCH', data });
    onSettings(next);
    return next;
  }

  function updateDraft(id: string, patchDraft: Partial<ProviderDraft>) {
    setDrafts((rows) => rows.map((row) => (row.id === id ? { ...row, ...patchDraft } : row)));
  }

  async function saveProviders() {
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const llmProviders = drafts.map((item) => ({
        id: item.id,
        name: item.name.trim(),
        baseUrl: item.baseUrl.trim(),
        ...(item.apiKey.trim() ? { apiKey: item.apiKey.trim() } : {}),
        sendSessionHeader: item.sendSessionHeader,
        headers: item.headers
          .filter((row) => row.name.trim())
          .map((row) => ({ name: row.name.trim(), value: row.value })),
      }));
      const llmRoutes = drafts.flatMap((item) =>
        item.models.map((model) => {
          const existing = (settings.llmRoutes || []).find((route) => route.providerId === item.id && route.model === model);
          return existing
            ? { id: existing.id, label: existing.label, providerId: item.id, model }
            : { label: model, providerId: item.id, model };
        }),
      );
      const active = llmRoutes.find((route) => route.id && route.id === settings.activeRouteId)
        ? settings.activeRouteId
        : undefined;
      const next = await patch({ llmProviders, llmRoutes, ...(active ? { activeRouteId: active } : {}) });
      setNotice('Provider configuration saved.');
      return next;
    } catch (err) {
      setError(message(err));
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function fetchModels() {
    setError('');
    setNotice('');
    try {
      const next = await saveProviders();
      if (!next) return;
      const id = next.llmProviders?.find((item) => item.id === providerId)?.id || next.llmProviders?.[0]?.id;
      if (!id) return;
      const result = await request<{ models: string[] }>('/api/workspace/llm/models', {
        method: 'POST',
        data: { providerId: id },
      });
      setResolved(result.models);
      const refreshed = await request<WorkspaceSettings>('/api/workspace/settings');
      onSettings(refreshed);
      if (!result.models.length) setError('That provider returned no model IDs.');
      else setNotice(`Verified ${result.models.length} model(s). They are now available in the chat provider menu.`);
    } catch (err) {
      setError(message(err));
    }
  }

  const skill = skills.find((item) => item.id === skillId) || skills[0];
  const shownFacts = facts.filter((fact) =>
    `${fact.text} ${fact.category}`.toLowerCase().includes(factQuery.trim().toLowerCase()),
  );
  const dock = settings.chatDock || 'bubble';

  return (
    <Modal title="Agent settings" kicker="PROVIDERS · SKILLS · MCP · MEMORY" wide onClose={onClose}>
      <div className="forge-stack" style={{ gap: 16 }}>
        <div className="forge-surface-card" style={{ padding: '10px 14px' }}>
          <ForgeSquishSwitch
            checked={dock !== 'hidden'}
            onChange={(checked) => onDock(checked ? 'bubble' : 'hidden')}
            label="Show floating quick-launcher button"
            description="Keep the right-side Agent drawer launcher visible while browsing Workspace, Architecture, Files, or Hub."
          />
        </div>

        <ForgeRubberSegment<'providers' | 'skills' | 'mcp' | 'memory'>
          ariaLabel="Agent settings sections"
          value={tab}
          onChange={(next) => {
            setTab(next);
            setError('');
            setNotice('');
          }}
          options={[
            { value: 'providers', label: 'Providers', icon: <Bot size={13} /> },
            { value: 'skills', label: 'Skills', icon: <Sparkles size={13} /> },
            { value: 'mcp', label: 'MCP Servers', icon: <Cable size={13} /> },
            { value: 'memory', label: 'Project Memory', icon: <Brain size={13} /> },
          ]}
        />

        {error ? (
          <div className="notice error" role="alert">
            {error}
          </div>
        ) : null}
        {notice ? <div className="notice">{notice}</div> : null}

        {tab === 'providers' ? (
          <div className="forge-stack" style={{ gap: 14 }}>
            {!drafts.length ? (
              <div className="forge-surface-card">
                <p className="forge-muted">
                  No LLM providers configured yet. Add an OpenAI-compatible endpoint (Ollama, LM Studio, OpenRouter, vLLM, or OpenAI) to start chatting.
                </p>
              </div>
            ) : null}
            {drafts.map((item) => (
              <div key={item.id} className="forge-surface-card forge-stack" style={{ gap: 10 }}>
                <div className="forge-form-grid-2">
                  <div className="forge-field">
                    <span className="forge-field-label">Provider name</span>
                    <input
                      className="forge-input"
                      value={item.name}
                      onChange={(e) => updateDraft(item.id, { name: e.target.value })}
                      placeholder="Ollama Local"
                    />
                  </div>
                  <div className="forge-field">
                    <span className="forge-field-label">Base URL</span>
                    <input
                      className="forge-input forge-mono"
                      value={item.baseUrl}
                      onChange={(e) => updateDraft(item.id, { baseUrl: e.target.value })}
                      placeholder="http://127.0.0.1:11434/v1"
                    />
                  </div>
                </div>
                <div className="forge-field">
                  <span className="forge-field-label">
                    API Key <small>leave blank to keep saved key</small>
                  </span>
                  <input
                    className="forge-input forge-mono"
                    type="password"
                    value={item.apiKey}
                    onChange={(e) => updateDraft(item.id, { apiKey: e.target.value })}
                    placeholder="sk-..."
                  />
                </div>
                <ForgeSpringCheck
                  checked={item.sendSessionHeader}
                  onChange={(checked) => updateDraft(item.id, { sendSessionHeader: checked })}
                  label="Send x-opencode-session thread ID header"
                />
                {item.headers.map((row, index) => (
                  <div key={`${item.id}-${index}`} className="forge-row" style={{ gap: 8 }}>
                    <input
                      className="forge-input"
                      style={{ flex: 1 }}
                      placeholder="Header name"
                      value={row.name}
                      onChange={(e) =>
                        updateDraft(item.id, {
                          headers: item.headers.map((h, i) => (i === index ? { ...h, name: e.target.value } : h)),
                        })
                      }
                    />
                    <input
                      className="forge-input"
                      style={{ flex: 1 }}
                      type="password"
                      placeholder="Value (blank keeps saved)"
                      value={row.value}
                      onChange={(e) =>
                        updateDraft(item.id, {
                          headers: item.headers.map((h, i) => (i === index ? { ...h, value: e.target.value } : h)),
                        })
                      }
                    />
                    <ForgeSpecularButton
                      variant="ghost"
                      size="sm"
                      onClick={() => updateDraft(item.id, { headers: item.headers.filter((_, i) => i !== index) })}
                    >
                      Remove
                    </ForgeSpecularButton>
                  </div>
                ))}
                <div className="forge-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  {item.models.map((model) => (
                    <span key={model} className="forge-chip-token">
                      <span
                        className="forge-chip-dot"
                        style={
                          item.resolvedModels.includes(model)
                            ? { background: 'var(--forge-success)' }
                            : undefined
                        }
                      />
                      <span>{model}</span>
                      <button
                        type="button"
                        className="forge-chip-remove"
                        aria-label={`Remove ${model}`}
                        onClick={() => updateDraft(item.id, { models: item.models.filter((m) => m !== model) })}
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                  {item.resolvedModels.length > 0 ? (
                    <span className="forge-chip-mini is-success">{item.resolvedModels.length} verified</span>
                  ) : null}
                </div>
                <div className="forge-row" style={{ gap: 8, justifyContent: 'space-between', flexWrap: 'wrap' }}>
                  <div className="forge-row" style={{ gap: 8 }}>
                    <ForgeSpecularButton
                      variant="secondary"
                      size="sm"
                      onClick={() => updateDraft(item.id, { headers: [...item.headers, { name: '', value: '' }] })}
                    >
                      + Header
                    </ForgeSpecularButton>
                    <ForgeSpecularButton
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const manual = window.prompt('Add model ID (e.g. qwen2.5-coder:14b or gpt-4o):');
                        if (manual?.trim() && !item.models.includes(manual.trim())) {
                          updateDraft(item.id, { models: [...item.models, manual.trim()] });
                        }
                      }}
                    >
                      + Manual Model
                    </ForgeSpecularButton>
                  </div>
                  <ForgeSpecularButton
                    variant="danger"
                    size="sm"
                    onClick={() => setDrafts((rows) => rows.filter((row) => row.id !== item.id))}
                  >
                    Delete provider
                  </ForgeSpecularButton>
                </div>
              </div>
            ))}

            <div className="forge-row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <ForgeSpecularButton
                variant="secondary"
                size="sm"
                icon={<Plus size={13} />}
                onClick={() => {
                  const nextId = `provider-${Date.now().toString(36)}`;
                  setDrafts((rows) => [
                    ...rows,
                    {
                      id: nextId,
                      name: 'Local LLM',
                      baseUrl: 'http://127.0.0.1:11434/v1',
                      apiKey: '',
                      sendSessionHeader: false,
                      headers: [],
                      models: [],
                      resolvedModels: [],
                    },
                  ]);
                  setProviderId(nextId);
                }}
              >
                Add provider
              </ForgeSpecularButton>
              {drafts.length > 0 ? (
                <>
                  <div style={{ minWidth: 180 }}>
                    <ForgeGlideSelect
                      ariaLabel="Provider to fetch models from"
                      value={providerId}
                      onChange={setProviderId}
                      options={drafts.map((d) => ({ value: d.id, label: d.name || d.id }))}
                    />
                  </div>
                  <ForgeSpecularButton variant="secondary" size="sm" disabled={!local || !providerId} onClick={() => void fetchModels()}>
                    Verify &amp; fetch models
                  </ForgeSpecularButton>
                </>
              ) : null}
              {resolved.length > 0 ? (
                <div style={{ minWidth: 210 }}>
                  <ForgeGlideSelect
                    ariaLabel="Add fetched model"
                    value=""
                    placeholder="Pin a verified model…"
                    onChange={(model) => {
                      if (!model || !providerId) return;
                      setDrafts((rows) =>
                        rows.map((row) =>
                          row.id === providerId && !row.models.includes(model)
                            ? { ...row, models: [...row.models, model] }
                            : row,
                        ),
                      );
                    }}
                    options={resolved.map((m) => ({ value: m, label: m }))}
                  />
                </div>
              ) : null}
              <div style={{ marginLeft: 'auto' }}>
                <ForgeSpecularButton variant="primary" size="sm" loading={saving} disabled={!local} onClick={() => void saveProviders()}>
                  Save providers
                </ForgeSpecularButton>
              </div>
            </div>
          </div>
        ) : null}

        {tab === 'skills' ? (
          <div className="forge-stack" style={{ gap: 12 }}>
            <div className="forge-row" style={{ gap: 8, alignItems: 'center' }}>
              <div style={{ flex: 1 }}>
                <ForgeGlideSelect
                  ariaLabel="Select skill"
                  value={skill?.id || ''}
                  placeholder="No skills in project"
                  onChange={setSkillId}
                  options={skills.map((s) => ({ value: s.id, label: s.title, tag: s.source }))}
                />
              </div>
              <label className="forge-btn" data-variant="secondary" data-size="sm" style={{ cursor: 'pointer' }}>
                <span className="forge-btn-content">
                  <Upload size={13} /> Import .md
                </span>
                <input
                  hidden
                  type="file"
                  accept=".md,text/markdown"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const slug = file.name.replace(/\.md$/i, '');
                    void file
                      .text()
                      .then((body) =>
                        request<Skill>(`${projectApi(project.id)}/skills/${slug}`, {
                          method: 'PUT',
                          data: { title: slug, description: 'Imported project skill.', body, allowedTools: [] },
                        }),
                      )
                      .then((saved) => {
                        setSkills((rows) => [saved, ...rows.filter((item) => item.id !== saved.id)]);
                        setSkillId(saved.id);
                        setNotice(`Imported skill ${saved.title}.`);
                      })
                      .catch((err) => setError(message(err)));
                  }}
                />
              </label>
            </div>
            {skill ? (
              <>
                <div className="forge-form-grid-2">
                  <div className="forge-field">
                    <span className="forge-field-label">Description</span>
                    <input
                      className="forge-input"
                      value={skill.description}
                      onChange={(e) =>
                        setSkills((rows) =>
                          rows.map((item) => (item.id === skill.id ? { ...item, description: e.target.value } : item)),
                        )
                      }
                    />
                  </div>
                  <div className="forge-field">
                    <span className="forge-field-label">Allowed tools (comma-separated)</span>
                    <input
                      className="forge-input forge-mono"
                      value={skill.allowedTools.join(', ')}
                      onChange={(e) =>
                        setSkills((rows) =>
                          rows.map((item) =>
                            item.id === skill.id
                              ? {
                                  ...item,
                                  allowedTools: e.target.value
                                    .split(',')
                                    .map((name) => name.trim())
                                    .filter(Boolean),
                                }
                              : item,
                          ),
                        )
                      }
                    />
                  </div>
                </div>
                <div className="forge-field">
                  <span className="forge-field-label">Instructions</span>
                  <textarea
                    className="forge-textarea forge-mono"
                    rows={8}
                    value={skill.body}
                    onChange={(e) =>
                      setSkills((rows) => rows.map((item) => (item.id === skill.id ? { ...item, body: e.target.value } : item)))
                    }
                  />
                </div>
                <div className="forge-row" style={{ justifyContent: 'flex-end' }}>
                  <ForgeSpecularButton
                    variant="primary"
                    size="sm"
                    disabled={!local}
                    onClick={() =>
                      void request<Skill>(`${projectApi(project.id)}/skills/${skill.id}`, { method: 'PUT', data: skill })
                        .then((saved) => {
                          setSkills((rows) => rows.map((item) => (item.id === skill.id ? saved : item)));
                          setNotice('Skill saved.');
                        })
                        .catch((err) => setError(message(err)))
                    }
                  >
                    Save skill
                  </ForgeSpecularButton>
                </div>
              </>
            ) : null}
          </div>
        ) : null}

        {tab === 'mcp' ? (
          <div className="forge-stack" style={{ gap: 12 }}>
            {servers.map((server) => (
              <div key={server.id} className="forge-repo-item">
                <div className="forge-repo-info">
                  <strong>{server.name}</strong>
                  <small>
                    {server.transport} · {server.status}
                    {server.toolCount ? ` · ${server.toolCount} tools` : ''}
                    {server.error ? ` · ${server.error}` : ''}
                  </small>
                </div>
                <ForgeSquishSwitch
                  checked={server.enabled}
                  disabled={!local}
                  onChange={(checked) => {
                    const next = servers.map((item) => (item.id === server.id ? { ...item, enabled: checked } : item));
                    setServers(next);
                    void request<{ servers: McpServer[] }>('/api/workspace/mcp', { method: 'PUT', data: { servers: next } })
                      .then((data) => setServers(data.servers))
                      .catch((err) => setError(message(err)));
                  }}
                />
              </div>
            ))}
            <div className="forge-surface-card forge-stack" style={{ gap: 10 }}>
              <span className="forge-kicker">ADD MCP SERVER</span>
              <div className="forge-form-grid-2">
                <div className="forge-field">
                  <span className="forge-field-label">Name</span>
                  <input className="forge-input" value={mcpName} onChange={(e) => setMcpName(e.target.value)} placeholder="my-mcp" />
                </div>
                <div className="forge-field">
                  <span className="forge-field-label">Transport</span>
                  <ForgeGlideSelect
                    ariaLabel="MCP transport"
                    value={mcpTransport}
                    onChange={setMcpTransport}
                    options={[
                      { value: 'streamable-http', label: 'Streamable HTTP' },
                      { value: 'sse', label: 'SSE' },
                      { value: 'stdio', label: 'stdio (local command)' },
                    ]}
                  />
                </div>
              </div>
              <div className="forge-field">
                <span className="forge-field-label">{mcpTransport === 'stdio' ? 'Command' : 'Server URL'}</span>
                <input
                  className="forge-input forge-mono"
                  value={mcpUrl}
                  onChange={(e) => setMcpUrl(e.target.value)}
                  placeholder={mcpTransport === 'stdio' ? 'npx -y @modelcontextprotocol/server-filesystem .' : 'http://127.0.0.1:8080/mcp'}
                />
              </div>
              <div className="forge-row" style={{ justifyContent: 'flex-end' }}>
                <ForgeSpecularButton
                  variant="primary"
                  size="sm"
                  disabled={!local || !mcpName.trim()}
                  onClick={() =>
                    void request<{ servers: McpServer[] }>('/api/workspace/mcp', {
                      method: 'PUT',
                      data: {
                        servers: [
                          ...servers,
                          {
                            name: mcpName.trim(),
                            transport: mcpTransport,
                            url: mcpTransport === 'stdio' ? '' : mcpUrl.trim(),
                            command: mcpTransport === 'stdio' ? mcpUrl.trim() : '',
                            enabled: true,
                          },
                        ],
                      },
                    })
                      .then((data) => {
                        setServers(data.servers);
                        setMcpName('');
                        setMcpUrl('');
                        setNotice('MCP server added.');
                      })
                      .catch((err) => setError(message(err)))
                  }
                >
                  Add server
                </ForgeSpecularButton>
              </div>
            </div>
          </div>
        ) : null}

        {tab === 'memory' ? (
          <div className="forge-stack" style={{ gap: 10 }}>
            <div className="forge-search-bar" style={{ height: 36 }}>
              <Search size={14} />
              <input value={factQuery} onChange={(e) => setFactQuery(e.target.value)} placeholder="Filter project memory…" />
            </div>
            <div className="forge-stack" style={{ gap: 6, maxHeight: 220, overflow: 'auto' }}>
              {shownFacts.map((fact) => (
                <div key={fact.id} className="forge-repo-item">
                  <div className="forge-repo-info">
                    <span className="forge-chip-mini" style={{ marginBottom: 4 }}>
                      {fact.category}
                    </span>
                    <p style={{ fontSize: 12.5, color: 'var(--forge-text-secondary)' }}>{fact.text}</p>
                  </div>
                  <ForgeSpecularButton
                    variant="ghost"
                    size="sm"
                    disabled={!local}
                    onClick={() =>
                      void request<{ facts: Fact[] }>(`${projectApi(project.id)}/memory`, {
                        method: 'POST',
                        data: { forget: fact.id },
                      })
                        .then((data) => setFacts(data.facts))
                        .catch((err) => setError(message(err)))
                    }
                  >
                    <Trash2 size={13} />
                  </ForgeSpecularButton>
                </div>
              ))}
              {!shownFacts.length ? <p className="forge-muted small">No saved facts match.</p> : null}
            </div>
            <div className="forge-row" style={{ gap: 8 }}>
              <input
                className="forge-input"
                style={{ flex: 1 }}
                value={factText}
                onChange={(e) => setFactText(e.target.value)}
                placeholder="Remember a project convention, preference, or decision…"
              />
              <div style={{ width: 145 }}>
                <ForgeGlideSelect
                  ariaLabel="Fact category"
                  value={factCategory}
                  onChange={setFactCategory}
                  options={['context', 'decision', 'preference', 'convention'].map((c) => ({ value: c, label: c }))}
                />
              </div>
              <ForgeSpecularButton
                variant="primary"
                size="sm"
                disabled={!local || !factText.trim()}
                onClick={() =>
                  void request<{ facts: Fact[] }>(`${projectApi(project.id)}/memory`, {
                    method: 'POST',
                    data: { text: factText.trim(), category: factCategory },
                  })
                    .then((data) => {
                      setFacts(data.facts);
                      setFactText('');
                    })
                    .catch((err) => setError(message(err)))
                }
              >
                Add fact
              </ForgeSpecularButton>
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

export function EmberChat({
  project,
  threadId,
  settings,
  local,
  variant = 'full',
  onSettings,
  onMutated,
  onDock,
  onThread,
  onExpand,
  onClose,
}: {
  project: Project;
  threadId: string;
  settings: WorkspaceSettings;
  local: boolean;
  variant?: 'full' | 'drawer';
  onSettings: (next: WorkspaceSettings) => void;
  onMutated: () => void;
  onDock: (dock: ChatDock) => void;
  onThread: (id: string) => void;
  onExpand?: () => void;
  onClose?: () => void;
}) {
  const routes = settings.llmRoutes || [];
  const providers = settings.llmProviders || [];
  const activeRouteId = settings.activeRouteId || routes[0]?.id || '';
  const activeRoute = routes.find((r) => r.id === activeRouteId);
  const activeProvider = providers.find((p) => p.id === activeRoute?.providerId);
  const isVerifiedActive = Boolean(
    activeRoute && activeProvider?.resolvedModels?.includes(activeRoute.model),
  );

  const [threads, setThreads] = useState<AgentThread[]>([]);
  const [messages, setMessages] = useState<StoredMessage[]>([]);
  const [toggles, setToggles] = useState<Toggles>(defaultToggles);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [inputText, setInputText] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'providers' | 'skills' | 'mcp' | 'memory'>('providers');
  const [skillsMenuOpen, setSkillsMenuOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [renameId, setRenameId] = useState('');
  const [error, setError] = useState('');
  const [showRail, setShowRail] = useState(variant === 'full');

  const abortRef = useRef<AbortController | null>(null);
  const feedEndRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef('New thread');
  const base = `${projectApi(project.id)}/threads`;

  useEffect(() => {
    setShowRail(variant === 'full');
  }, [variant]);

  useEffect(() => {
    let cancel = false;
    setError('');
    void request<AgentThread[]>(base)
      .then((list) => {
        if (cancel) return;
        setThreads(list);
        if (!threadId && list[0]) onThread(list[0].id);
      })
      .catch((err) => {
        if (!cancel) setError(message(err));
      });
    void request<Skill[]>(`${projectApi(project.id)}/skills`)
      .then((list) => {
        if (!cancel) setSkills(list);
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [base, project.id, threadId, onThread]);

  useEffect(() => {
    if (!threadId) {
      setMessages([]);
      setToggles(defaultToggles);
      titleRef.current = 'New thread';
      return;
    }
    let cancel = false;
    void request<AgentThread & { messages: StoredMessage[] }>(`${base}/${threadId}`)
      .then((thread) => {
        if (cancel) return;
        titleRef.current = thread.title;
        setToggles(togglesOf(thread));
        setMessages(thread.messages || []);
      })
      .catch((err) => {
        if (!cancel) setError(message(err));
      });
    return () => {
      cancel = true;
    };
  }, [base, threadId]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, streaming]);

  const slashMatch = inputText.match(/(?:^|\s)\/([a-z0-9-]*)$/);
  const slashQuery = slashMatch ? slashMatch[1] : null;
  const slashHits = useMemo(
    () => (slashQuery === null ? [] : skills.filter((s) => !slashQuery || s.slug.includes(slashQuery))),
    [skills, slashQuery],
  );

  async function patchSettings(data: Record<string, unknown>) {
    const next = await request<WorkspaceSettings>('/api/workspace/settings', { method: 'PATCH', data });
    onSettings(next);
    return next;
  }

  async function selectProviderModel(providerId: string, model: string) {
    setError('');
    try {
      const existing = routes.find((r) => r.providerId === providerId && r.model === model);
      if (existing) {
        await patchSettings({ activeRouteId: existing.id });
        return;
      }
      const nextId = `route-${Date.now().toString(36)}`;
      const nextRoutes = [...routes, { id: nextId, label: model, providerId, model }];
      await patchSettings({ llmRoutes: nextRoutes, activeRouteId: nextId });
    } catch (err) {
      setError(message(err));
    }
  }

  async function verifyProviderModels(providerId: string) {
    setError('');
    try {
      await request<{ models: string[] }>('/api/workspace/llm/models', {
        method: 'POST',
        data: { providerId },
      });
      const refreshed = await request<WorkspaceSettings>('/api/workspace/settings');
      onSettings(refreshed);
    } catch (err) {
      setError(message(err));
    }
  }

  async function createThread(title = 'New thread'): Promise<AgentThread | null> {
    setError('');
    try {
      const created = await request<AgentThread>(base, { method: 'POST', data: { title } });
      setThreads((prev) => [created, ...prev.filter((t) => t.id !== created.id)]);
      onThread(created.id);
      setMessages([]);
      titleRef.current = created.title;
      return created;
    } catch (err) {
      setError(message(err));
      return null;
    }
  }

  async function removeThread(id: string) {
    setError('');
    try {
      await request(`${base}/${id}`, { method: 'DELETE' });
      const list = await request<AgentThread[]>(base);
      setThreads(list);
      if (id === threadId) onThread(list[0]?.id || '');
    } catch (err) {
      setError(message(err));
    }
  }

  async function saveThread(id: string, data: Record<string, unknown>) {
    const saved = await request<AgentThread>(`${base}/${id}`, { method: 'PUT', data });
    setThreads(await request<AgentThread[]>(base));
    if (saved.title) titleRef.current = saved.title;
    return saved;
  }

  async function updateToggles(next: Toggles) {
    setToggles(next);
    if (!threadId) return;
    try {
      await saveThread(threadId, { toggles: next });
    } catch (err) {
      setError(message(err));
    }
  }

  function insertSkill(slug: string) {
    setInputText((prev) => prev.replace(/\/[a-z0-9-]*$/, `/${slug} `));
    const skillIds = toggles.skillIds.includes(slug) ? toggles.skillIds : [...toggles.skillIds, slug];
    void updateToggles({ ...toggles, skills: true, skillIds });
    composerRef.current?.focus();
  }

  async function sendPrompt(overrideText?: string) {
    const text = (overrideText ?? inputText).trim();
    if (!text || streaming) return;
    setError('');

    let activeId = threadId;
    if (!activeId) {
      const created = await createThread(text.replace(/\s+/g, ' ').slice(0, 72));
      if (!created) return;
      activeId = created.id;
    }

    const userMsg: StoredMessage = {
      id: `user-${Date.now().toString(36)}`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };
    const assistantId = `reply-${Date.now().toString(36)}`;
    const assistantStub: StoredMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      createdAt: new Date().toISOString(),
      toolCalls: [],
    };

    const nextHistory = [...messages, userMsg];
    setMessages([...nextHistory, assistantStub]);
    setInputText('');
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    let accText = '';
    let accTools: ToolCall[] = [];
    let mutated = false;

    try {
      const response = await fetch(`${projectApi(project.id)}/chat`, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
          routeId: activeRouteId,
          threadId: activeId,
          toggles,
        }),
      });
      if (!response.ok || !response.body) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data?.error || `Chat failed (${response.status}).`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const step = await reader.read();
        buffer += decoder.decode(step.value || new Uint8Array(), { stream: !step.done });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line) as {
            type: string;
            delta?: string;
            message?: string;
            mutated?: boolean;
            toolCallId?: string;
            toolName?: string;
            output?: { summary?: string };
            errorText?: string;
          };
          if (ev.type === 'error') throw new Error(ev.message || 'Chat failed');
          if (ev.type === 'text-delta' && ev.delta) {
            accText += ev.delta;
          } else if (ev.type === 'tool-input-available') {
            accTools = [
              ...accTools,
              { id: ev.toolCallId, name: ev.toolName || 'tool', summary: 'Running…', ok: true, status: 'running' },
            ];
          } else if (ev.type === 'tool-output-available') {
            accTools = accTools.map((t) =>
              t.id === ev.toolCallId ? { ...t, summary: ev.output?.summary || 'Done', ok: true, status: 'done' } : t,
            );
          } else if (ev.type === 'tool-output-error') {
            accTools = accTools.map((t) =>
              t.id === ev.toolCallId ? { ...t, summary: ev.errorText || 'Failed', ok: false, status: 'error' } : t,
            );
          } else if (ev.type === 'done') {
            if (ev.mutated) mutated = true;
          }
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: accText, toolCalls: accTools } : m)),
          );
        }
        if (step.done) break;
      }

      const finalMessages: StoredMessage[] = [
        ...nextHistory,
        {
          id: assistantId,
          role: 'assistant',
          content: accText || '(No reply)',
          createdAt: new Date().toISOString(),
          toolCalls: accTools,
        },
      ];
      setMessages(finalMessages);
      const nextTitle =
        titleRef.current === 'New thread' ? text.replace(/\s+/g, ' ').slice(0, 76) : titleRef.current;
      titleRef.current = nextTitle;
      await saveThread(activeId, { title: nextTitle, messages: finalMessages });
      if (mutated) onMutated();
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setError(message(err));
      }
      setMessages((prev) =>
        prev.filter((m) => m.id !== assistantId || m.content.trim() || (m.toolCalls?.length ?? 0) > 0),
      );
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  }

  const filtered = threads.filter((t) =>
    `${t.title} ${t.preview}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const pinned = filtered.filter((t) => t.pinned);
  const recent = groupThreads(filtered.filter((t) => !t.pinned));
  const currentThread = threads.find((t) => t.id === threadId);

  return (
    <div className={`forge-agent-studio is-${variant}`}>
      {showRail ? (
        <aside className="forge-agent-rail" aria-label="Agent threads">
          <div className="forge-agent-rail-head">
            <ForgeSpecularButton
              variant="primary"
              size="sm"
              icon={<Plus size={14} />}
              disabled={!local}
              style={{ width: '100%' }}
              onClick={() => void createThread()}
            >
              New thread
            </ForgeSpecularButton>
            <div className="forge-search-bar" style={{ height: 32 }}>
              <Search size={13} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search threads…"
                aria-label="Search threads"
              />
            </div>
          </div>

          <div className="forge-agent-rail-list">
            {pinned.length > 0 ? (
              <div className="forge-agent-group">
                <span className="forge-kicker">PINNED</span>
                {pinned.map((thread) => (
                  <ThreadRow
                    key={thread.id}
                    thread={thread}
                    active={thread.id === threadId}
                    renameId={renameId}
                    onRename={setRenameId}
                    onOpen={onThread}
                    onSave={saveThread}
                    onDelete={removeThread}
                    onError={setError}
                  />
                ))}
              </div>
            ) : null}
            {recent.map(([label, rows]) => (
              <div className="forge-agent-group" key={label}>
                <span className="forge-kicker">{label.toUpperCase()}</span>
                {rows.map((thread) => (
                  <ThreadRow
                    key={thread.id}
                    thread={thread}
                    active={thread.id === threadId}
                    renameId={renameId}
                    onRename={setRenameId}
                    onOpen={onThread}
                    onSave={saveThread}
                    onDelete={removeThread}
                    onError={setError}
                  />
                ))}
              </div>
            ))}
            {!filtered.length ? (
              <p className="forge-muted small" style={{ padding: '12px 6px' }}>
                {threads.length ? 'No threads match your search.' : 'Start a thread to work with the project agent.'}
              </p>
            ) : null}
          </div>

          <footer className="forge-agent-rail-foot">
            <ForgeSpecularButton
              variant="secondary"
              size="md"
              icon={<Settings size={15} />}
              style={{ width: '100%', justifyContent: 'space-between' }}
              onClick={() => {
                setSettingsTab('providers');
                setSettingsOpen(true);
              }}
            >
              <span>Agent Settings</span>
              <span className={`forge-verified-dot${isVerifiedActive ? ' is-verified' : ''}`} />
            </ForgeSpecularButton>
          </footer>
        </aside>
      ) : null}

      <section className="forge-agent-stage">
        <header className="forge-agent-topbar">
          <div className="forge-agent-topbar-left">
            <IconButton
              title={showRail ? 'Hide threads' : 'Show threads'}
              active={showRail}
              onClick={() => setShowRail((v) => !v)}
            >
              <PanelLeft size={16} />
            </IconButton>
            <span className="forge-agent-brand-badge" aria-hidden="true">
              <EmberMark size={20} />
            </span>
            <div className="forge-agent-heading-block">
              <h2 className="forge-agent-heading">
                {currentThread?.title || `${project.title} Agent`}
              </h2>
              <div className="forge-agent-subline">
                <span className={`forge-verified-dot${isVerifiedActive ? ' is-verified' : ''}`} />
                <span>{activeProvider?.name || 'No provider'}</span>
                {activeRoute ? (
                  <>
                    <span>·</span>
                    <code className="forge-mono">{activeRoute.model}</code>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <div className="forge-row" style={{ gap: 6, flexShrink: 0 }}>
            <ForgeSpecularButton
              variant="secondary"
              size="sm"
              icon={<Settings size={14} />}
              onClick={() => {
                setSettingsTab('providers');
                setSettingsOpen(true);
              }}
            >
              Settings
            </ForgeSpecularButton>
            {variant === 'drawer' && onExpand ? (
              <IconButton title="Open full Agent studio" onClick={onExpand}>
                <Maximize2 size={15} />
              </IconButton>
            ) : null}
            {variant === 'drawer' && onClose ? (
              <IconButton title="Close Agent drawer" onClick={onClose}>
                <X size={16} />
              </IconButton>
            ) : null}
          </div>
        </header>

        {!local ? (
          <div className="notice" style={{ margin: '12px 18px 0' }}>
            Public preview mode is active (`EMBER_PUBLIC_PREVIEW=1`). Run Ember locally without that flag to create threads and run live agent turns.
          </div>
        ) : null}

        {error ? (
          <div className="notice error" role="alert" style={{ margin: '12px 18px 0' }}>
            {error}
          </div>
        ) : null}

        <div className="forge-agent-feed">
          {messages.length === 0 ? (
            <div className="forge-agent-empty">
              <div className="forge-agent-empty-badge">
                <EmberMark size={28} />
              </div>
              <h3>Ember Agent · {project.title}</h3>
              <p>
                Reads your charter, artifacts, architecture graph, and memory. Pick a starter or type below.
              </p>
              {!routes.length ? (
                <ForgeSpecularButton
                  variant="secondary"
                  size="sm"
                  icon={<Wrench size={14} />}
                  onClick={() => {
                    setSettingsTab('providers');
                    setSettingsOpen(true);
                  }}
                >
                  Connect an LLM provider
                </ForgeSpecularButton>
              ) : null}
              <div className="forge-agent-starters">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    className="forge-agent-starter"
                    disabled={!local || streaming}
                    onClick={() => void sendPrompt(item.prompt)}
                  >
                    <strong>{item.title}</strong>
                    <small>{item.prompt}</small>
                    <ArrowUpRight size={13} className="forge-agent-starter-arrow" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="forge-agent-messages">
              {messages.map((msg) => {
                const time = formatTime(msg.createdAt);
                return (
                  <article key={msg.id} className={`forge-agent-msg is-${msg.role}`}>
                    <div
                      className={`forge-agent-avatar ${msg.role === 'assistant' ? 'is-agent' : 'is-user'}`}
                      aria-hidden="true"
                    >
                      {msg.role === 'assistant' ? <EmberMark size={18} /> : <User size={15} />}
                    </div>
                    <div className="forge-agent-bubble">
                      <div className="forge-agent-msg-meta">
                        <strong>{msg.role === 'assistant' ? 'Ember Agent' : 'You'}</strong>
                        {time ? <span>{time}</span> : null}
                      </div>
                      {msg.toolCalls && msg.toolCalls.length > 0 ? (
                        <div className="forge-agent-tools">
                          {msg.toolCalls.map((tool, i) => {
                            const chipStatus: CallChipStatus =
                              tool.status === 'running' ? 'running' : tool.ok ? 'done' : 'error';
                            const markStatus: StatusMarkStatus =
                              tool.status === 'running' ? 'running' : tool.ok ? 'done' : 'failed';
                            return (
                              <span key={`${tool.id || tool.name}-${i}`} className="tool-trail">
                                <CallChip
                                  name={tool.name}
                                  argument={tool.summary}
                                  icon={chipIcon(tool.name)}
                                  status={chipStatus}
                                  showTimer={tool.status === 'running'}
                                  size={25}
                                />
                                <StatusMark status={markStatus} size={15} label="" />
                              </span>
                            );
                          })}
                        </div>
                      ) : null}
                      {msg.role === 'assistant' ? (
                        msg.content ? (
                          <div className="markdown-body forge-agent-md">
                            <Markdown
                              remarkPlugins={[remarkGfm]}
                              components={{ pre: ({ children }) => <AgentCodeBlock>{children}</AgentCodeBlock> }}
                            >
                              {msg.content}
                            </Markdown>
                          </div>
                        ) : streaming ? (
                          <LatticeLoader label="Working through the project" status="working" cellSize={7} gap={3} />
                        ) : null
                      ) : (
                        <p className="forge-agent-user-text">{msg.content}</p>
                      )}
                    </div>
                  </article>
                );
              })}
              <div ref={feedEndRef} />
            </div>
          )}
        </div>

        <div className="forge-agent-composer-wrap">
          {slashQuery !== null ? (
            <div className="forge-agent-slash" role="listbox" aria-label="Skills">
              {slashHits.length ? (
                slashHits.map((skill) => (
                  <button key={skill.id} type="button" onClick={() => insertSkill(skill.slug)}>
                    <strong>/{skill.slug}</strong>
                    <small>{skill.description}</small>
                  </button>
                ))
              ) : (
                <span className="forge-muted small" style={{ padding: '6px 10px' }}>
                  No matching skill
                </span>
              )}
            </div>
          ) : null}

          <div className="forge-agent-composer">
            <textarea
              ref={composerRef}
              value={inputText}
              rows={2}
              disabled={!local}
              placeholder={
                local
                  ? 'Ask Ember Agent anything about this project, or type / for skills…'
                  : 'Run Ember in local mode to chat with the agent.'
              }
              aria-label="Message Ember Agent"
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendPrompt();
                }
              }}
            />

            <div className="forge-agent-composer-foot">
              <span className="forge-agent-composer-hint">
                <kbd className="forge-kbd">/</kbd> skills
              </span>

              <div className="forge-agent-right-controls">
                <ProviderModelMenu
                  providers={providers}
                  routes={routes}
                  activeRouteId={activeRouteId}
                  local={local}
                  onSelectModel={selectProviderModel}
                  onVerifyProvider={verifyProviderModels}
                  onManageProviders={() => {
                    setSettingsTab('providers');
                    setSettingsOpen(true);
                  }}
                />

                <div style={{ position: 'relative', display: 'inline-flex', gap: 4 }}>
                  <button
                    type="button"
                    className={`forge-agent-toggle${toggles.skills ? ' is-on' : ''}`}
                    onClick={() => void updateToggles({ ...toggles, skills: !toggles.skills })}
                    title="Toggle project skills"
                  >
                    <Sparkles size={13} />
                    <span>Skills</span>
                  </button>
                  {skills.length > 0 ? (
                    <button
                      type="button"
                      className="forge-agent-toggle"
                      onClick={() => setSkillsMenuOpen((v) => !v)}
                      title="Pick specific skills"
                    >
                      {toggles.skillIds.length ? `${toggles.skillIds.length}` : '▾'}
                    </button>
                  ) : null}

                  {skillsMenuOpen ? (
                    <div className="forge-agent-skill-popover">
                      {skills.map((skill) => {
                        const on = toggles.skillIds.includes(skill.slug);
                        return (
                          <button
                            key={skill.id}
                            type="button"
                            className={on ? 'is-on' : ''}
                            onClick={() => {
                              const skillIds = on
                                ? toggles.skillIds.filter((id) => id !== skill.slug)
                                : [...toggles.skillIds, skill.slug];
                              void updateToggles({ ...toggles, skills: true, skillIds });
                            }}
                          >
                            <span>{skill.title}</span>
                            {on ? <Check size={13} /> : null}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>

                <button
                  type="button"
                  className={`forge-agent-toggle${toggles.mcp ? ' is-on' : ''}`}
                  onClick={() => void updateToggles({ ...toggles, mcp: !toggles.mcp })}
                  title="Toggle MCP tools"
                >
                  <Cable size={13} />
                  <span>MCP</span>
                </button>

                <button
                  type="button"
                  className={`forge-agent-toggle${toggles.memory ? ' is-on' : ''}`}
                  onClick={() => void updateToggles({ ...toggles, memory: !toggles.memory })}
                  title="Toggle project memory"
                >
                  <Brain size={13} />
                  <span>Memory</span>
                </button>

                {streaming ? (
                  <ForgeSpecularButton
                    variant="danger"
                    size="sm"
                    icon={<Square size={12} />}
                    onClick={() => abortRef.current?.abort()}
                  >
                    Stop
                  </ForgeSpecularButton>
                ) : (
                  <ForgeSpecularButton
                    variant="primary"
                    size="sm"
                    icon={<Send size={13} />}
                    disabled={!local || !inputText.trim()}
                    onClick={() => void sendPrompt()}
                  >
                    Send
                  </ForgeSpecularButton>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <AgentSettingsModal
        open={settingsOpen}
        project={project}
        settings={settings}
        local={local}
        initialTab={settingsTab}
        onClose={() => setSettingsOpen(false)}
        onSettings={onSettings}
        onDock={onDock}
      />
    </div>
  );
}

function ThreadRow({
  thread,
  active,
  renameId,
  onRename,
  onOpen,
  onSave,
  onDelete,
  onError,
}: {
  thread: AgentThread;
  active: boolean;
  renameId: string;
  onRename: (id: string) => void;
  onOpen: (id: string) => void;
  onSave: (id: string, data: Record<string, unknown>) => Promise<AgentThread>;
  onDelete: (id: string) => void;
  onError: (value: string) => void;
}) {
  const [title, setTitle] = useState(thread.title);
  useEffect(() => setTitle(thread.title), [thread.title]);

  return (
    <div className={`forge-agent-thread${active ? ' is-active' : ''}`}>
      {renameId === thread.id ? (
        <input
          className="forge-input"
          autoFocus
          value={title}
          aria-label={`Rename ${thread.title}`}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => {
            onRename('');
            if (title.trim() && title.trim() !== thread.title) {
              void onSave(thread.id, { title: title.trim() }).catch((err) => onError(message(err)));
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') {
              setTitle(thread.title);
              onRename('');
            }
          }}
        />
      ) : (
        <button
          type="button"
          className="forge-agent-thread-main"
          onClick={() => onOpen(thread.id)}
          onDoubleClick={() => onRename(thread.id)}
        >
          <strong>{thread.title}</strong>
          <small>{thread.preview || 'New conversation'}</small>
        </button>
      )}
      <div className="forge-agent-thread-actions">
        <button type="button" aria-label={`Rename ${thread.title}`} onClick={() => onRename(thread.id)}>
          <Pencil size={12} />
        </button>
        <button
          type="button"
          className={thread.pinned ? 'is-pinned' : ''}
          aria-label={thread.pinned ? `Unpin ${thread.title}` : `Pin ${thread.title}`}
          onClick={() => void onSave(thread.id, { pinned: !thread.pinned }).catch((err) => onError(message(err)))}
        >
          <Pin size={12} />
        </button>
        <button type="button" aria-label={`Delete ${thread.title}`} onClick={() => onDelete(thread.id)}>
          <Trash2 size={12} />
        </button>
      </div>
    </div>
  );
}
