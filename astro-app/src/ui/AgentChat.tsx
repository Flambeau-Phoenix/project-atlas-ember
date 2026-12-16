import { createContext, useContext, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import ListSubheader from '@mui/material/ListSubheader';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Popover from '@mui/material/Popover';
import Select from '@mui/material/Select';
import Tooltip from '@mui/material/Tooltip';
import Switch from '@mui/material/Switch';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import { ChatBox } from '@mui/x-chat';
import { ChatLayout, markChatLayoutPane, type ChatAdapter, type ChatMessage, type ChatMessageChunk } from '@mui/x-chat/headless';
import { useStreamingIndicatorVisibility, type StreamingIndicatorMode } from '@mui/x-chat-headless';
import { Bot, Brain, Cable, ChevronUp, Pin, Plus, Settings, Sparkles, Trash2 } from 'lucide-react';
import type { ChatDock, LlmProvider, LlmRoute, Project, WorkspaceSettings } from '../../../packages/core-schema-and-agent-bridge/types';
import { message, projectApi, request } from './kit';
import CallChip, { type CallChipIcon, type CallChipStatus } from './bits/CallChip';
import StatusMark, { type StatusMarkStatus } from './bits/StatusMark';
import LatticeLoader from './bits/LatticeLoader';

const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: '#ff7b35' },
    background: { default: '#10151c', paper: '#171d27' },
    text: { primary: '#e8edf4', secondary: '#8f9bad' },
    divider: '#303846',
  },
  shape: { borderRadius: 8 },
  typography: { fontFamily: 'inherit' },
});

const ConversationsPane = markChatLayoutPane((props: ComponentProps<'aside'>) => <aside {...props} />, 'conversations');
const ThreadPane = markChatLayoutPane((props: ComponentProps<'div'>) => <div {...props} />, 'thread');

type ToolCall = { name: string; summary: string; ok: boolean };
type StoredMessage = { id: string; role: 'user' | 'assistant'; content: string; createdAt?: string; toolCalls?: ToolCall[] };
type Toggles = { skills: boolean; mcp: boolean; memory: boolean; skillIds: string[] };
export type AgentThread = { id: string; title: string; updatedAt: string; preview: string; pinned?: boolean; toggles?: Toggles; createdAt?: string; messages?: StoredMessage[] };
type Skill = { id: string; slug: string; title: string; description: string; body: string; allowedTools: string[]; source: string };
type Fact = { id: string; text: string; category: string; at: string };
type McpServer = { id: string; name: string; transport: string; url: string; command: string; enabled: boolean; hasEnv: boolean; hasHeaders: boolean; status: string; error: string; toolCount: number };
type HeaderRow = { name: string; value: string };
type ProviderDraft = { id: string; name: string; baseUrl: string; apiKey: string; sendSessionHeader: boolean; headers: HeaderRow[]; models: string[] };

const defaultToggles: Toggles = { skills: true, mcp: false, memory: true, skillIds: [] };

function plain(item: ChatMessage) {
  return item.parts.filter(part => part.type === 'text').map(part => ('text' in part ? part.text : '')).join('\n').trim();
}

function toChat(threadId: string, messages: StoredMessage[]): ChatMessage[] {
  return messages.filter(item => item.content.trim()).map(item => ({
    id: item.id,
    conversationId: threadId,
    role: item.role,
    status: 'sent' as const,
    createdAt: item.createdAt,
    parts: [{ type: 'text' as const, text: item.content }],
  }));
}

function fromChat(messages: ChatMessage[]): StoredMessage[] {
  return messages.filter(item => item.role === 'user' || item.role === 'assistant').map(item => ({
    id: item.id,
    role: item.role as 'user' | 'assistant',
    content: plain(item),
    createdAt: item.createdAt,
  })).filter(item => item.content);
}

function chipIcon(name: string): CallChipIcon {
  if (name.includes('search') || name.includes('read') || name.includes('brief')) return 'search';
  if (name.includes('update') || name.includes('create') || name.includes('scratch') || name.includes('record')) return 'edit';
  return 'terminal';
}

function ToolTrail({ ownerState }: { ownerState?: { toolName?: string; state?: string } }) {
  const state = ownerState?.state || 'output-available';
  const running = state === 'input-streaming' || state === 'input-available';
  const failed = state === 'output-error' || state === 'output-denied';
  const chip: CallChipStatus = running ? 'running' : failed ? 'error' : 'done';
  const mark: StatusMarkStatus = running ? 'running' : failed ? 'failed' : 'done';
  return (
    <span className="tool-trail">
      <CallChip name={ownerState?.toolName || 'tool'} argument="" icon={chipIcon(ownerState?.toolName || '')} status={chip} showTimer={running} size={28} />
      <StatusMark status={mark} size={18} label="" />
    </span>
  );
}

function WaitingRow({ className, mode }: { className?: string; mode?: StreamingIndicatorMode }) {
  const { waiting } = useStreamingIndicatorVisibility(mode);
  if (!waiting) return null;
  return <div className={className}><LatticeLoader label="Working through the project" status="working" cellSize={8} gap={3} /></div>;
}

function togglesOf(thread?: AgentThread): Toggles {
  return {
    skills: thread?.toggles?.skills !== false,
    mcp: thread?.toggles?.mcp === true,
    memory: thread?.toggles?.memory !== false,
    skillIds: thread?.toggles?.skillIds || [],
  };
}

function groups(threads: AgentThread[]) {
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

export function ThreadGrid({ project, onOpen }: { project: Project; onOpen: (thread: AgentThread) => void }) {
  const [threads, setThreads] = useState<AgentThread[]>([]);
  const [error, setError] = useState('');
  const base = `${projectApi(project.id)}/threads`;

  async function load() {
    setThreads(await request<AgentThread[]>(base));
  }

  useEffect(() => { void load().catch(err => setError(message(err))); }, [project.id]);

  async function create() {
    setError('');
    try {
      const thread = await request<AgentThread>(base, { method: 'POST', data: { title: 'New thread' } });
      onOpen(thread);
    } catch (err) { setError(message(err)); }
  }

  return (
    <div className="view-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow"><Bot size={15} /> AGENT</span>
          <h1>Threads</h1>
          <p>Each thread is a work session. Open one when the agent should build a template, sort the workspace, or carry a change through.</p>
        </div>
        <button type="button" className="button primary" onClick={() => void create()}><Plus size={15} /> New thread</button>
      </div>
      {error && <div className="notice error" role="alert">{error}</div>}
      <div className="thread-grid">
        {threads.map(thread => (
          <button type="button" className="thread-card" key={thread.id} onClick={() => onOpen(thread)}>
            <strong>{thread.pinned ? 'Pinned · ' : ''}{thread.title}</strong>
            <small>{thread.preview}</small>
          </button>
        ))}
        {!threads.length && <p className="small muted">No threads yet. Start one for the work in front of you.</p>}
      </div>
    </div>
  );
}

function SettingsDialog({
  open, project, settings, local, onClose, onSettings,
}: {
  open: boolean;
  project: Project;
  settings: WorkspaceSettings;
  local: boolean;
  onClose: () => void;
  onSettings: (next: WorkspaceSettings) => void;
}) {
  const [tab, setTab] = useState(0);
  const [error, setError] = useState('');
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
    setDrafts((settings.llmProviders || []).map(item => ({
      id: item.id,
      name: item.name,
      baseUrl: item.baseUrl,
      apiKey: '',
      sendSessionHeader: item.sendSessionHeader,
      headers: (item.headerNames || []).map(name => ({ name, value: '' })),
      models: item.models || [],
    })));
    setProviderId(settings.llmProviders?.find(item => item.isDefault)?.id || settings.llmProviders?.[0]?.id || '');
    void request<Skill[]>(`${projectApi(project.id)}/skills`).then(setSkills).catch(err => setError(message(err)));
    void request<{ facts: Fact[] }>(`${projectApi(project.id)}/memory`).then(data => setFacts(data.facts)).catch(err => setError(message(err)));
    void request<{ servers: McpServer[] }>('/api/workspace/mcp').then(data => setServers(data.servers)).catch(err => setError(message(err)));
  }, [open, project.id, settings]);

  async function patch(data: Record<string, unknown>) {
    const next = await request<WorkspaceSettings>('/api/workspace/settings', { method: 'PATCH', data });
    onSettings(next);
    return next;
  }

  function updateDraft(id: string, patchDraft: Partial<ProviderDraft>) {
    setDrafts(rows => rows.map(row => row.id === id ? { ...row, ...patchDraft } : row));
  }

  async function saveProviders() {
    setError('');
    const llmProviders = drafts.map(item => ({
      id: item.id,
      name: item.name.trim(),
      baseUrl: item.baseUrl.trim(),
      ...(item.apiKey.trim() ? { apiKey: item.apiKey.trim() } : {}),
      sendSessionHeader: item.sendSessionHeader,
      headers: item.headers.filter(row => row.name.trim()).map(row => ({ name: row.name.trim(), value: row.value })),
    }));
    const llmRoutes = drafts.flatMap(item => item.models.map(model => {
      const existing = (settings.llmRoutes || []).find(route => route.providerId === item.id && route.model === model);
      return existing ? { id: existing.id, label: existing.label, providerId: item.id, model } : { label: model, providerId: item.id, model };
    }));
    const active = llmRoutes.find(route => route.id && route.id === settings.activeRouteId) ? settings.activeRouteId : undefined;
    const next = await patch({ llmProviders, llmRoutes, ...(active ? { activeRouteId: active } : {}) });
    return next;
  }

  async function fetchModels() {
    setError('');
    try {
      const next = await saveProviders();
      const id = next.llmProviders?.find(item => item.id === providerId)?.id || next.llmProviders?.[0]?.id;
      if (!id) return;
      const result = await request<{ models: string[] }>('/api/workspace/llm/models', { method: 'POST', data: { providerId: id } });
      setResolved(result.models);
      if (!result.models.length) setError('That provider returned no model ids.');
    } catch (err) { setError(message(err)); }
  }

  const skill = skills.find(item => item.id === skillId) || skills[0];

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>Agent settings</DialogTitle>
      <Tabs value={tab} onChange={(_, value) => setTab(value)} variant="scrollable">
        <Tab label="Providers" />
        <Tab label="Skills" />
        <Tab label="MCP" />
        <Tab label="Memory" />
      </Tabs>
      <DialogContent>
        {error && <div className="notice error" role="alert">{error}</div>}
        {tab === 0 && (
          <Box sx={{ display: 'grid', gap: 2, pt: 1 }}>
            {drafts.map(item => (
              <Box key={item.id} sx={{ display: 'grid', gap: 1, p: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
                <TextField label="Name" size="small" value={item.name} onChange={event => updateDraft(item.id, { name: event.target.value })} />
                <TextField label="Base URL" size="small" value={item.baseUrl} onChange={event => updateDraft(item.id, { baseUrl: event.target.value })} />
                <TextField label="API key" size="small" type="password" value={item.apiKey} placeholder="Leave blank to keep the saved key" onChange={event => updateDraft(item.id, { apiKey: event.target.value })} />
                <FormControlLabel control={<Checkbox checked={item.sendSessionHeader} onChange={event => updateDraft(item.id, { sendSessionHeader: event.target.checked })} />} label="Send x-opencode-session thread ID" />
                {item.headers.map((row, index) => (
                  <Box key={`${item.id}-${index}`} sx={{ display: 'flex', gap: 1 }}>
                    <TextField label="Header" size="small" value={row.name} onChange={event => updateDraft(item.id, { headers: item.headers.map((header, headerIndex) => headerIndex === index ? { ...header, name: event.target.value } : header) })} />
                    <TextField label="Value" size="small" type="password" value={row.value} placeholder="Blank keeps the saved value" onChange={event => updateDraft(item.id, { headers: item.headers.map((header, headerIndex) => headerIndex === index ? { ...header, value: event.target.value } : header) })} />
                    <Button onClick={() => updateDraft(item.id, { headers: item.headers.filter((_, headerIndex) => headerIndex !== index) })}>Remove</Button>
                  </Box>
                ))}
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  <Button onClick={() => updateDraft(item.id, { headers: [...item.headers, { name: '', value: '' }] })}>Add header</Button>
                  <Button onClick={() => { setDrafts(rows => rows.filter(row => row.id !== item.id)); }}>Delete provider</Button>
                </Box>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  {item.models.map(model => <Chip key={model} label={model} onDelete={() => updateDraft(item.id, { models: item.models.filter(entry => entry !== model) })} />)}
                </Box>
              </Box>
            ))}
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              <Button onClick={() => setDrafts(rows => [...rows, { id: `provider-${rows.length + 1}`, name: 'Provider', baseUrl: 'http://127.0.0.1:11434/v1', apiKey: '', sendSessionHeader: false, headers: [], models: [] }])}>Add provider</Button>
              <Button disabled={!local} onClick={() => void saveProviders().catch(err => setError(message(err)))}>Save</Button>
              <Select size="small" value={providerId} onChange={event => setProviderId(event.target.value)} displayEmpty>
                {drafts.map(item => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
              </Select>
              <Button disabled={!local || !providerId} onClick={() => void fetchModels()}>Fetch models</Button>
              <Select size="small" value="" displayEmpty onChange={event => {
                const model = event.target.value;
                if (!model || !providerId) return;
                setDrafts(rows => rows.map(row => row.id === providerId && !row.models.includes(model) ? { ...row, models: [...row.models, model] } : row));
              }}>
                <MenuItem value="">Add a fetched model</MenuItem>
                {resolved.map(model => <MenuItem key={model} value={model}>{model}</MenuItem>)}
              </Select>
            </Box>
          </Box>
        )}
        {tab === 1 && (
          <Box sx={{ display: 'grid', gap: 1.5, pt: 1 }}>
            <Select size="small" value={skill?.id || ''} onChange={event => setSkillId(event.target.value)}>
              {skills.map(item => <MenuItem key={item.id} value={item.id}>{item.title} · {item.source}</MenuItem>)}
            </Select>
            {skill && (
              <>
                <TextField label="Description" size="small" value={skill.description} onChange={event => setSkills(rows => rows.map(item => item.id === skill.id ? { ...item, description: event.target.value } : item))} />
                <TextField label="Allowed tools" size="small" value={skill.allowedTools.join(', ')} onChange={event => setSkills(rows => rows.map(item => item.id === skill.id ? { ...item, allowedTools: event.target.value.split(',').map(name => name.trim()).filter(Boolean) } : item))} />
                <TextField label="Instructions" size="small" multiline minRows={8} value={skill.body} onChange={event => setSkills(rows => rows.map(item => item.id === skill.id ? { ...item, body: event.target.value } : item))} />
                <Button disabled={!local} onClick={() => void request(`${projectApi(project.id)}/skills/${skill.id}`, { method: 'PUT', data: skill }).then(saved => setSkills(rows => rows.map(item => item.id === skill.id ? saved as Skill : item))).catch(err => setError(message(err)))}>Save skill</Button>
              </>
            )}
            <Button component="label">Import markdown
              <input hidden type="file" accept=".md,text/markdown" onChange={event => {
                const file = event.target.files?.[0];
                if (!file) return;
                void file.text().then(body => request<Skill>(`${projectApi(project.id)}/skills/${file.name.replace(/\.md$/i, '')}`, { method: 'PUT', data: { title: file.name.replace(/\.md$/i, ''), description: 'Imported project skill.', body, allowedTools: [] } })).then(saved => setSkills(rows => [saved, ...rows.filter(item => item.id !== saved.id)]));
              }} />
            </Button>
          </Box>
        )}
        {tab === 2 && (
          <Box sx={{ display: 'grid', gap: 1.5, pt: 1 }}>
            {servers.map(server => (
              <Box key={server.id} sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                <strong>{server.name}</strong>
                <span>{server.status}{server.toolCount ? ` · ${server.toolCount} tools` : ''}</span>
                {server.error && <span>{server.error}</span>}
                <Switch checked={server.enabled} onChange={event => {
                  const next = servers.map(item => item.id === server.id ? { ...item, enabled: event.target.checked } : item);
                  setServers(next);
                  void request('/api/workspace/mcp', { method: 'PUT', data: { servers: next } }).then(data => setServers((data as { servers: McpServer[] }).servers)).catch(err => setError(message(err)));
                }} />
              </Box>
            ))}
            <TextField label="Name" size="small" value={mcpName} onChange={event => setMcpName(event.target.value)} />
            <Select size="small" value={mcpTransport} onChange={event => setMcpTransport(event.target.value)}>
              <MenuItem value="streamable-http">Streamable HTTP</MenuItem>
              <MenuItem value="sse">SSE</MenuItem>
              <MenuItem value="stdio">stdio</MenuItem>
            </Select>
            <TextField label={mcpTransport === 'stdio' ? 'Command' : 'URL'} size="small" value={mcpUrl} onChange={event => setMcpUrl(event.target.value)} />
            <Button disabled={!local || !mcpName.trim()} onClick={() => void request('/api/workspace/mcp', { method: 'PUT', data: { servers: [...servers, { name: mcpName.trim(), transport: mcpTransport, url: mcpTransport === 'stdio' ? '' : mcpUrl.trim(), command: mcpTransport === 'stdio' ? mcpUrl.trim() : '', enabled: true }] } }).then(data => { setServers((data as { servers: McpServer[] }).servers); setMcpName(''); setMcpUrl(''); }).catch(err => setError(message(err)))}>Add server</Button>
          </Box>
        )}
        {tab === 3 && (
          <MemoryList projectId={project.id} facts={facts} query={factQuery} text={factText} category={factCategory} onQuery={setFactQuery} onText={setFactText} onCategory={setFactCategory} onChange={setFacts} onError={setError} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function MemoryList({
  projectId, facts, query, text, category, onQuery, onText, onCategory, onChange, onError,
}: {
  projectId: string;
  facts: Fact[];
  query: string;
  text: string;
  category: string;
  onQuery: (value: string) => void;
  onText: (value: string) => void;
  onCategory: (value: string) => void;
  onChange: (facts: Fact[]) => void;
  onError: (value: string) => void;
}) {
  const shown = facts.filter(fact => `${fact.text} ${fact.category}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <Box sx={{ display: 'grid', gap: 1, pt: 1 }}>
      <TextField label="Search memory" size="small" value={query} onChange={event => onQuery(event.target.value)} />
      {shown.map(fact => (
        <Box key={fact.id} sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <Chip label={fact.category} size="small" />
          <span>{fact.text}</span>
          <Button onClick={() => void request(`${projectApi(projectId)}/memory`, { method: 'POST', data: { forget: fact.id } }).then(data => onChange((data as { facts: Fact[] }).facts)).catch(err => onError(message(err)))}>Delete</Button>
        </Box>
      ))}
      <TextField label="Fact" size="small" value={text} onChange={event => onText(event.target.value)} />
      <Select size="small" value={category} onChange={event => onCategory(event.target.value)}>
        {['context', 'decision', 'preference', 'convention'].map(item => <MenuItem key={item} value={item}>{item}</MenuItem>)}
      </Select>
      <Button onClick={() => void request(`${projectApi(projectId)}/memory`, { method: 'POST', data: { text, category } }).then(data => { onChange((data as { facts: Fact[] }).facts); onText(''); }).catch(err => onError(message(err)))}>Add fact</Button>
    </Box>
  );
}

type ComposerState = {
  routes: LlmRoute[];
  providers: LlmProvider[];
  active: string;
  local: boolean;
  skills: Skill[];
  toggles: Toggles;
  onRoute: (id: string) => void;
  onToggles: (next: Toggles) => void;
  onMemory: (anchor: HTMLElement | null) => void;
};
const ComposerContext = createContext<ComposerState | null>(null);

function ComposerBar({ children, className }: { children?: ReactNode; className?: string }) {
  const state = useContext(ComposerContext);
  const [modelAnchor, setModelAnchor] = useState<HTMLElement | null>(null);
  const [skillAnchor, setSkillAnchor] = useState<HTMLElement | null>(null);
  if (!state) return <div className={className}>{children}</div>;
  const { routes, providers, active, local, skills, toggles, onRoute, onToggles, onMemory } = state;
  const current = routes.find(route => route.id === active);
  const chosen = skills.filter(skill => toggles.skillIds.includes(skill.slug));
  const skillLabel = chosen.length === 1 ? chosen[0].title : chosen.length > 1 ? `${chosen.length} skills` : 'Skills';
  const upward = { anchorOrigin: { vertical: 'top' as const, horizontal: 'left' as const }, transformOrigin: { vertical: 'bottom' as const, horizontal: 'left' as const } };
  function mark(on: boolean) {
    return { color: on ? 'primary' as const : 'default' as const, sx: { color: on ? 'primary.main' : 'text.secondary' } };
  }
  return (
    <div className={`chat-composer-bar ${className || ''}`}>
      <div className="chat-composer-tools">
        <Button className="composer-menu" size="small" endIcon={<ChevronUp size={14} />} disabled={!local || !routes.length} onClick={event => setModelAnchor(event.currentTarget)} aria-label="Model">
          {current?.model || 'Model'}
        </Button>
        <Menu anchorEl={modelAnchor} open={Boolean(modelAnchor)} onClose={() => setModelAnchor(null)} {...upward}>
          {providers.flatMap(provider => {
            const models = routes.filter(route => route.providerId === provider.id);
            if (!models.length) return [];
            return [
              <ListSubheader key={`${provider.id}-title`} disableSticky sx={{ bgcolor: 'transparent', color: 'text.secondary', lineHeight: '32px', fontSize: 11, letterSpacing: '0.06em' }}>{provider.name}</ListSubheader>,
              ...models.map(route => (
                <MenuItem key={route.id} selected={route.id === active} sx={{ pl: 3 }} onClick={() => { setModelAnchor(null); onRoute(route.id); }}>
                  {route.model}
                </MenuItem>
              )),
            ];
          })}
        </Menu>
        <Button className="composer-menu" size="small" endIcon={<ChevronUp size={14} />} onClick={event => setSkillAnchor(event.currentTarget)} aria-label="Skills menu">
          {skillLabel}
        </Button>
        <Menu anchorEl={skillAnchor} open={Boolean(skillAnchor)} onClose={() => setSkillAnchor(null)} {...upward}>
          {skills.map(skill => (
            <MenuItem key={skill.id} selected={toggles.skillIds.includes(skill.slug)} onClick={() => {
              const skillIds = toggles.skillIds.includes(skill.slug) ? toggles.skillIds.filter(id => id !== skill.slug) : [...toggles.skillIds, skill.slug];
              onToggles({ ...toggles, skills: true, skillIds });
            }}>
              {skill.title}
            </MenuItem>
          ))}
        </Menu>
        <Tooltip title="Skills">
          <IconButton aria-label="Skills" aria-pressed={toggles.skills} {...mark(toggles.skills)} onClick={() => onToggles({ ...toggles, skills: !toggles.skills })}><Sparkles size={16} /></IconButton>
        </Tooltip>
        <Tooltip title="MCP">
          <IconButton aria-label="MCP" aria-pressed={toggles.mcp} {...mark(toggles.mcp)} onClick={() => onToggles({ ...toggles, mcp: !toggles.mcp })}><Cable size={16} /></IconButton>
        </Tooltip>
        <Tooltip title="Memory">
          <IconButton aria-label="Memory" aria-pressed={toggles.memory} {...mark(toggles.memory)} onClick={event => {
            const next = !toggles.memory;
            onToggles({ ...toggles, memory: next });
            onMemory(next ? event.currentTarget : null);
          }}><Brain size={16} /></IconButton>
        </Tooltip>
      </div>
      {children}
    </div>
  );
}

export function EmberChat({
  project, threadId, settings, local, onSettings, onMutated, onDock, onThread,
}: {
  project: Project;
  threadId: string;
  settings: WorkspaceSettings;
  local: boolean;
  onSettings: (next: WorkspaceSettings) => void;
  onMutated: () => void;
  onDock: (dock: ChatDock) => void;
  onThread: (id: string) => void;
}) {
  const routes = settings.llmRoutes || [];
  const providers = settings.llmProviders || [];
  const active = settings.activeRouteId || routes[0]?.id || '';
  const routeRef = useRef(active);
  routeRef.current = active;
  const mutatedRef = useRef(onMutated);
  mutatedRef.current = onMutated;
  const threadRef = useRef(threadId);
  threadRef.current = threadId;
  const [threads, setThreads] = useState<AgentThread[]>([]);
  const [loaded, setLoaded] = useState<StoredMessage[] | null>(null);
  const [toggles, setToggles] = useState<Toggles>(defaultToggles);
  const togglesRef = useRef(toggles);
  togglesRef.current = toggles;
  const [skills, setSkills] = useState<Skill[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [memoryAnchor, setMemoryAnchor] = useState<HTMLElement | null>(null);
  const [query, setQuery] = useState('');
  const [slash, setSlash] = useState<string | null>(null);
  const [rename, setRename] = useState('');
  const [error, setError] = useState('');
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const titleRef = useRef('New thread');
  const base = `${projectApi(project.id)}/threads`;

  useEffect(() => {
    let cancel = false;
    setLoaded(null);
    void request<AgentThread[]>(base).then(list => { if (!cancel) setThreads(list); }).catch(err => { if (!cancel) setError(message(err)); });
    void request<Skill[]>(`${projectApi(project.id)}/skills`).then(list => { if (!cancel) setSkills(list); }).catch(() => undefined);
    if (!threadId) return () => { cancel = true; };
    void request<AgentThread & { messages: StoredMessage[] }>(`${base}/${threadId}`).then(thread => {
      if (cancel) return;
      titleRef.current = thread.title;
      setToggles(togglesOf(thread));
      setLoaded(thread.messages || []);
    }).catch(err => { if (!cancel) setError(message(err)); });
    return () => { cancel = true; if (saveTimer.current) clearTimeout(saveTimer.current); };
  }, [base, project.id, threadId]);

  useEffect(() => {
    function onInput(event: Event) {
      const target = event.target;
      if (!(target instanceof HTMLTextAreaElement) || !target.closest('.ember-chat')) return;
      const match = target.value.match(/(?:^|\s)\/([a-z0-9-]*)$/);
      setSlash(match ? match[1] : null);
    }
    document.addEventListener('input', onInput);
    return () => document.removeEventListener('input', onInput);
  }, []);

  async function patch(data: Record<string, unknown>) {
    const next = await request<WorkspaceSettings>('/api/workspace/settings', { method: 'PATCH', data });
    onSettings(next);
    return next;
  }

  function remember(messages: ChatMessage[]) {
    const stored = fromChat(messages);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      const first = stored.find(item => item.role === 'user');
      const title = titleRef.current === 'New thread' && first ? first.content.replace(/\s+/g, ' ').slice(0, 80) : titleRef.current;
      titleRef.current = title;
      void request(`${base}/${threadRef.current}`, { method: 'PUT', data: { title, messages: stored } })
        .then(() => request<AgentThread[]>(base).then(setThreads))
        .catch(err => setError(message(err)));
    }, 350);
  }

  const adapter = useMemo<ChatAdapter>(() => ({
    async sendMessage({ messages, signal }) {
      const history = messages
        .filter(item => item.role === 'user' || item.role === 'assistant')
        .map(item => ({ role: item.role, content: plain(item) }))
        .filter(item => item.content);
      const response = await fetch(`${projectApi(project.id)}/chat`, {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history, routeId: routeRef.current, threadId: threadRef.current, toggles: togglesRef.current }),
      });
      if (!response.ok || !response.body) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data?.error || `Chat failed (${response.status}).`);
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      const messageId = `reply-${Date.now()}`;
      return new ReadableStream<ChatMessageChunk>({
        async start(controller) {
          controller.enqueue({ type: 'start', messageId });
          const take = async (): Promise<void> => {
            const step = await reader.read();
            buffer += decoder.decode(step.value || new Uint8Array(), { stream: !step.done });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';
            for (const line of lines) {
              if (!line.trim()) continue;
              const event = JSON.parse(line) as { type: string; message?: string; mutated?: boolean; delta?: string; id?: string };
              if (event.type === 'error') throw new Error(event.message || 'Chat failed');
              if (event.type === 'done') {
                if (event.mutated) mutatedRef.current();
                continue;
              }
              controller.enqueue(event as ChatMessageChunk);
            }
            if (!step.done) await take();
          };
          await take();
          controller.enqueue({ type: 'finish', messageId });
          controller.close();
        },
      });
    },
  }), [project.id]);

  async function createThread() {
    setError('');
    try {
      const thread = await request<AgentThread>(base, { method: 'POST', data: { title: 'New thread' } });
      onThread(thread.id);
    } catch (err) { setError(message(err)); }
  }

  async function removeThread(id: string) {
    setError('');
    try {
      await request(`${base}/${id}`, { method: 'DELETE' });
      const list = await request<AgentThread[]>(base);
      setThreads(list);
      if (id === threadId) onThread(list[0]?.id || '');
    } catch (err) { setError(message(err)); }
  }

  async function saveThread(id: string, data: Record<string, unknown>) {
    const saved = await request<AgentThread>(`${base}/${id}`, { method: 'PUT', data });
    setThreads(await request<AgentThread[]>(base));
    if (saved.title) titleRef.current = saved.title;
    return saved;
  }

  async function saveToggles(next: Toggles) {
    setToggles(next);
    togglesRef.current = next;
    if (!threadId) return;
    try { await saveThread(threadId, { toggles: next }); }
    catch (err) { setError(message(err)); }
  }

  function insertSkill(slug: string) {
    const area = document.querySelector('.ember-chat textarea');
    if (area instanceof HTMLTextAreaElement) {
      const next = area.value.replace(/\/[a-z0-9-]*$/, `/${slug} `);
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(area, next);
      area.dispatchEvent(new Event('input', { bubbles: true }));
    }
    setSlash(null);
    const skillIds = togglesRef.current.skillIds.includes(slug) ? togglesRef.current.skillIds : [...togglesRef.current.skillIds, slug];
    void saveToggles({ ...togglesRef.current, skills: true, skillIds });
  }

  const filtered = threads.filter(thread => `${thread.title} ${thread.preview}`.toLowerCase().includes(query.trim().toLowerCase()));
  const pinned = filtered.filter(thread => thread.pinned);
  const recent = groups(filtered.filter(thread => !thread.pinned));
  const slashHits = skills.filter(skill => !slash || skill.slug.includes(slash));

  const dock = settings.chatDock || 'bubble';
  return (
    <ComposerContext.Provider value={{
      routes, providers, active, local, skills, toggles,
      onRoute: id => { void patch({ activeRouteId: id }).catch(err => setError(message(err))); },
      onToggles: next => { void saveToggles(next); },
      onMemory: setMemoryAnchor,
    }}>
    <ThemeProvider theme={theme}>
      <div className="ember-chat ember-chat-threads">
        <ChatLayout className="ember-chat-layout" slotProps={{ conversationsPane: { style: { width: 280, flex: 'none', borderRight: '1px solid #28313d' } }, root: { style: { flex: 1, minHeight: 0 } } }}>
          <ConversationsPane className="thread-rail">
            <button type="button" className="button secondary" onClick={() => void createThread()}><Plus size={14} /> New thread</button>
            <input className="thread-search" value={query} placeholder="Search threads" aria-label="Search threads" onChange={event => setQuery(event.target.value)} />
            <div className="thread-rail-list">
              {pinned.length > 0 && <div className="thread-group"><h3>Pinned</h3>{pinned.map(thread => <ThreadRow key={thread.id} thread={thread} active={thread.id === threadId} rename={rename} onRename={setRename} onOpen={onThread} onSave={saveThread} onDelete={removeThread} onError={setError} />)}</div>}
              {recent.map(([label, rows]) => (
                <div className="thread-group" key={label}>
                  <h3>{label}</h3>
                  {rows.map(thread => <ThreadRow key={thread.id} thread={thread} active={thread.id === threadId} rename={rename} onRename={setRename} onOpen={onThread} onSave={saveThread} onDelete={removeThread} onError={setError} />)}
                </div>
              ))}
            </div>
            <div className="thread-rail-foot">
              <label className="follow-switch"><input type="checkbox" checked={dock !== 'hidden'} onChange={event => onDock(event.target.checked ? 'bubble' : 'hidden')} /> Follow</label>
              <button type="button" className="icon-button" aria-label="Agent settings" onClick={() => setSettingsOpen(true)}><Settings size={16} /></button>
            </div>
          </ConversationsPane>
          <ThreadPane className="thread-work">
            {error && <div className="notice error" role="alert">{error}</div>}
            {!threadId && <p className="small muted padded">Choose a thread, or start a new one.</p>}
            {threadId && loaded && (
              <ChatBox
                key={threadId}
                adapter={adapter}
                initialConversations={[{ id: threadId, title: titleRef.current }]}
                initialActiveConversationId={threadId}
                initialMessages={toChat(threadId, loaded)}
                onMessagesChange={remember}
                features={{ attachments: false, conversationList: false, typingSignal: false, helperText: false, suggestions: false, conversationHeader: false }}
                slots={{ streamingIndicator: WaitingRow, composerToolbar: ComposerBar }}
                slotProps={{ messageContent: { partProps: { tool: { slots: { root: ToolTrail } }, 'dynamic-tool': { slots: { root: ToolTrail } } } } }}
                sx={{ flex: 1, minHeight: 0, height: '100%', bgcolor: 'transparent' }}
              />
            )}
            {slash !== null && (
              <div className="slash-menu" role="listbox" aria-label="Skills">
                {slashHits.map(skill => <button type="button" key={skill.id} onClick={() => insertSkill(skill.slug)}>{skill.slug} — {skill.description}</button>)}
                {!slashHits.length && <span>No matching skill</span>}
              </div>
            )}
          </ThreadPane>
        </ChatLayout>
        <Popover open={Boolean(memoryAnchor)} anchorEl={memoryAnchor} onClose={() => setMemoryAnchor(null)} anchorOrigin={{ vertical: 'top', horizontal: 'center' }} transformOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
          <Box sx={{ p: 2, width: 360 }}>
            {memoryAnchor && <MemoryPopover projectId={project.id} onError={setError} />}
          </Box>
        </Popover>
        <SettingsDialog open={settingsOpen} project={project} settings={settings} local={local} onClose={() => setSettingsOpen(false)} onSettings={onSettings} />
      </div>
    </ThemeProvider>
    </ComposerContext.Provider>
  );
}

function MemoryPopover({ projectId, onError }: { projectId: string; onError: (value: string) => void }) {
  const [facts, setFacts] = useState<Fact[]>([]);
  const [query, setQuery] = useState('');
  const [text, setText] = useState('');
  const [category, setCategory] = useState('context');
  useEffect(() => { void request<{ facts: Fact[] }>(`${projectApi(projectId)}/memory`).then(data => setFacts(data.facts)).catch(err => onError(message(err))); }, [projectId, onError]);
  return <MemoryList projectId={projectId} facts={facts} query={query} text={text} category={category} onQuery={setQuery} onText={setText} onCategory={setCategory} onChange={setFacts} onError={onError} />;
}

function ThreadRow({
  thread, active, rename, onRename, onOpen, onSave, onDelete, onError,
}: {
  thread: AgentThread;
  active: boolean;
  rename: string;
  onRename: (id: string) => void;
  onOpen: (id: string) => void;
  onSave: (id: string, data: Record<string, unknown>) => Promise<AgentThread>;
  onDelete: (id: string) => void;
  onError: (value: string) => void;
}) {
  const [title, setTitle] = useState(thread.title);
  useEffect(() => setTitle(thread.title), [thread.title]);
  return (
    <div className={`thread-object${active ? ' active' : ''}`}>
      {rename === thread.id ? (
        <input value={title} aria-label={`Rename ${thread.title}`} onChange={event => setTitle(event.target.value)} onBlur={() => { onRename(''); void onSave(thread.id, { title }).catch(err => onError(message(err))); }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
      ) : (
        <button type="button" onClick={() => onOpen(thread.id)} onDoubleClick={() => onRename(thread.id)}>
          <strong>{thread.title}</strong>
          <small>{thread.preview}</small>
        </button>
      )}
      <button type="button" className="icon-button" aria-label={thread.pinned ? `Unpin ${thread.title}` : `Pin ${thread.title}`} onClick={() => void onSave(thread.id, { pinned: !thread.pinned }).catch(err => onError(message(err)))}><Pin size={13} /></button>
      <button type="button" className="icon-button" aria-label={`Remove ${thread.title}`} onClick={() => onDelete(thread.id)}><Trash2 size={13} /></button>
    </div>
  );
}
