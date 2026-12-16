'use client';

import { useState, type FormEvent } from 'react';
import { ArrowUpRight, BookOpen, Compass, FolderOpen, Settings2, Terminal } from 'lucide-react';
import type { Project, WorkspaceSettings } from '../../../packages/core-schema-and-agent-bridge/types';
import {
  ForgeMagicCard,
  ForgeRubberSegment,
  ForgeSpecularButton,
  ForgeSquishSwitch,
  ForgeTerminal,
  useForgeEffects,
  type ForgeEffectsMode,
} from './forge';
import { api, message, Modal, request } from './kit';

type Tab = 'general' | 'homelab' | 'agent';

type Props = {
  initialTab?: Tab;
  settings: WorkspaceSettings;
  layout: { tree: boolean; inspector: boolean; side: 'left' | 'right'; treeSize: number; dockSize: number };
  project: Project | null;
  local: boolean;
  onClose: () => void;
  onLayoutChange: (next: { tree: boolean; inspector: boolean; side: 'left' | 'right'; treeSize: number; dockSize: number }) => void;
  onResetLayout: () => void;
  onChooseWorkspace: () => void;
  onSettingsSaved: (next: WorkspaceSettings) => void;
  onNotify: (text: string) => void;
};

type ToolItem = { name: string; desc: string; url: string; group: string };

function homelabTools(hubUrl: string, forgejoUrl: string): ToolItem[] {
  let host = '192.168.1.230';
  try {
    host = new URL(hubUrl || 'http://192.168.1.230:8100').hostname;
  } catch {
    /* fallback */
  }
  const fUrl = forgejoUrl || `http://${host}:8105`;
  return [
    { group: 'Control & Research', name: 'Mission Control Hub', desc: 'Central service monitor, MCP & Skill installer', url: hubUrl || `http://${host}:8100/` },
    { group: 'Control & Research', name: 'SearXNG Search', desc: 'Private metasearch engine for research & agents', url: `http://${host}:8122/` },
    { group: 'Control & Research', name: 'Crawl4AI', desc: 'Self-hosted web crawler & Markdown extractor API', url: `http://${host}:11235/` },
    { group: 'Control & Research', name: 'Hindsight Control Plane', desc: 'Persistent engineering memory banks & recall', url: `http://${host}:9999/` },
    { group: 'Git & Review', name: 'Forgejo Git Forge', desc: 'Self-hosted repos, PRs, issues, SSH port 2222', url: fUrl },
    { group: 'Git & Review', name: 'Mira Code Reviewer', desc: 'AI PR reviewer (@Flambeau review / @Flambeau ask)', url: `http://${host}:8106/` },
    { group: 'Dev & API Tools', name: 'Hoppscotch Studio', desc: 'REST, GraphQL, SSE & WebSocket API client', url: `http://${host}:8103/` },
    { group: 'Dev & API Tools', name: 'IT-Tools', desc: '80+ developer utilities (JWT, regex, JSON, hash)', url: `http://${host}:8101/` },
    { group: 'Dev & API Tools', name: 'CyberChef', desc: 'Encoding, ciphers, hex & data recipes', url: `http://${host}:8102/` },
    { group: 'Diagrams & Visuals', name: 'Excalidraw (WGU)', desc: 'Hand-drawn architecture whiteboards', url: 'https://webgameuniverse.com/games/apps/excalidraw/' },
    { group: 'Diagrams & Visuals', name: 'Mermaid Live (WGU)', desc: 'Flowcharts, sequence & state diagrams', url: 'https://webgameuniverse.com/games/apps/mermaid/edit/' },
    { group: 'Diagrams & Visuals', name: 'drawDB (WGU)', desc: 'Relational database schema & SQL DDL designer', url: 'https://webgameuniverse.com/games/apps/drawdb/editor/' },
  ];
}

function buildOnboardingPrompt(project: Project | null, forgejoUrl: string): string {
  const pid = project?.id || '<project-id>';
  return `You are working inside an Ember Workspace project (${project ? `${project.title} [${pid}]` : 'local workspace'}).

## 1. Local Agent Bridge (CLI & Loopback HTTP)
Ember writes a local descriptor at \`.ember/agent.json\` in the active workspace root with \`url\` and a bearer \`token\`.

Use the CLI:
\`\`\`bash
CLI="packages/core-schema-and-agent-bridge/cli.mjs"
node "$CLI" projects
node "$CLI" artifacts ${pid}
node "$CLI" read ${pid} <artifact-id>
node "$CLI" context ${pid}
node "$CLI" write ${pid} <artifact-id> --input changes.md --expected-revision <rev> --etag <etag> --dry-run
\`\`\`

## 2. Write Safety Rules
- Always read the latest revision and ETag before writing (\`PUT /api/workspace/projects/${pid}/artifacts/:id\`).
- Pass \`expectedRevision\` and \`expectedEtag\`; use \`dryRun: true\` first to preview diffs.
- On HTTP 409 conflict, re-read and merge instead of overwriting.

## 3. Git & Forgejo Workflow
- Standard Git remote is \`origin\` (Forgejo at ${forgejoUrl}).
- Open a PR on Forgejo and comment \`@Flambeau review\` for an automated Mira AI code review.`;
}

const API_ENDPOINTS = [
  { method: 'GET', path: `${api}/projects`, desc: 'List projects & artifact counts.' },
  { method: 'POST', path: `${api}/projects`, desc: 'Create a project (supports templateId and forgejoRemote).' },
  { method: 'GET', path: `${api}/projects/:project/artifacts`, desc: 'Filter artifacts by label, status, kind, or query.' },
  { method: 'PUT', path: `${api}/projects/:project/artifacts/:id`, desc: 'Revision-guarded write with expectedRevision, expectedEtag, dryRun.' },
  { method: 'GET', path: `${api}/projects/:project/context`, desc: 'Scoped Markdown context bundle for agents.' },
  { method: 'GET', path: `${api}/forgejo/repos`, desc: 'Live repository list from configured Forgejo server.' },
  { method: 'GET/POST', path: `${api}/templates`, desc: 'List or save custom project templates.' },
];

export function HomelabSettingsModal({
  initialTab = 'general',
  settings,
  layout,
  project,
  local,
  onClose,
  onLayoutChange,
  onResetLayout,
  onChooseWorkspace,
  onSettingsSaved,
  onNotify,
}: Props) {
  const { effects, setEffects } = useForgeEffects();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [forgejoUrl, setForgejoUrl] = useState(settings.forgejoUrl || 'http://192.168.1.230:8105');
  const [forgejoToken, setForgejoToken] = useState('');
  const [hubUrl, setHubUrl] = useState(settings.hubUrl || 'http://192.168.1.230:8100');
  const [hindsightUrl, setHindsightUrl] = useState(settings.hindsightUrl || 'http://192.168.1.230:8888');
  const [hindsightToken, setHindsightToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const tools = homelabTools(settings.hubUrl, settings.forgejoUrl);
  const groups = [...new Set(tools.map((t) => t.group))];
  const onboardingPrompt = buildOnboardingPrompt(project, settings.forgejoUrl);

  async function saveRemoteSettings(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const payload: Record<string, unknown> = { forgejoUrl, hubUrl, hindsightUrl };
      if (forgejoToken.trim()) payload.forgejoToken = forgejoToken.trim();
      if (hindsightToken.trim()) payload.hindsightToken = hindsightToken.trim();
      const updated = await request<WorkspaceSettings>(`${api}/settings`, { method: 'PATCH', data: payload });
      setForgejoToken('');
      setHindsightToken('');
      onSettingsSaved(updated);
      onNotify('Workspace, Forgejo, and Hindsight settings saved');
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function clearToken() {
    setBusy(true);
    try {
      const updated = await request<WorkspaceSettings>(`${api}/settings`, { method: 'PATCH', data: { forgejoToken: '' } });
      onSettingsSaved(updated);
      onNotify('Forgejo token cleared');
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Workspace Settings & Tools" kicker="EMBER CONTROL PANEL" wide onClose={onClose}>
      <div className="forge-stack">
        <ForgeRubberSegment<Tab>
          ariaLabel="Settings section"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'general', label: 'General & Forgejo', icon: <Settings2 size={13} /> },
            { value: 'homelab', label: 'Homelab Tools', icon: <Compass size={13} /> },
            { value: 'agent', label: 'Onboarding & API', icon: <Terminal size={13} /> },
          ]}
        />

        {error ? (
          <div className="notice error" role="alert">
            {error}
          </div>
        ) : null}

        {tab === 'general' ? (
          <div className="forge-stack">
            <form className="forge-stack" onSubmit={saveRemoteSettings}>
              <div className="forge-form-grid-2">
                <div className="forge-field">
                  <span className="forge-field-label">Forgejo URL</span>
                  <input
                    className="forge-input"
                    value={forgejoUrl}
                    onChange={(e) => setForgejoUrl(e.target.value)}
                    disabled={!local}
                  />
                </div>
                <div className="forge-field">
                  <span className="forge-field-label">Mission Control Hub URL</span>
                  <input
                    className="forge-input"
                    value={hubUrl}
                    onChange={(e) => setHubUrl(e.target.value)}
                    disabled={!local}
                  />
                </div>
              </div>

              <div className="forge-field">
                <span className="forge-field-label">
                  Forgejo API Token{' '}
                  <small>{settings.hasForgejoToken ? 'Saved locally · leave blank to keep' : 'Optional · private repos'}</small>
                </span>
                <input
                  className="forge-input"
                  type="password"
                  value={forgejoToken}
                  onChange={(e) => setForgejoToken(e.target.value)}
                  placeholder={settings.hasForgejoToken ? '••••••••••••••••' : 'Paste Forgejo personal access token'}
                  disabled={!local}
                />
              </div>

              <div className="forge-form-grid-2">
                <div className="forge-field">
                  <span className="forge-field-label">Hindsight API URL</span>
                  <input
                    className="forge-input"
                    value={hindsightUrl}
                    onChange={(e) => setHindsightUrl(e.target.value)}
                    disabled={!local}
                  />
                </div>
                <div className="forge-field">
                  <span className="forge-field-label">
                    Hindsight API Key{' '}
                    <small>{settings.hasHindsightToken ? 'Saved · leave blank to keep' : 'Optional'}</small>
                  </span>
                  <input
                    className="forge-input"
                    type="password"
                    value={hindsightToken}
                    onChange={(e) => setHindsightToken(e.target.value)}
                    placeholder={settings.hasHindsightToken ? '••••••••••••••••' : 'Bearer token'}
                    disabled={!local}
                  />
                </div>
              </div>

              {local ? (
                <div className="forge-row" style={{ justifyContent: 'flex-end' }}>
                  {settings.hasForgejoToken ? (
                    <ForgeSpecularButton variant="ghost" size="sm" disabled={busy} onClick={() => void clearToken()}>
                      Clear saved token
                    </ForgeSpecularButton>
                  ) : null}
                  <ForgeSpecularButton type="submit" variant="primary" size="sm" loading={busy}>
                    Save Forgejo &amp; Hub
                  </ForgeSpecularButton>
                </div>
              ) : null}
            </form>

            <div className="forge-surface-card forge-stack" style={{ gap: 12 }}>
              <div className="forge-row-between">
                <div>
                  <strong style={{ display: 'block', fontSize: 13 }}>Workspace folder</strong>
                  <small className="forge-muted">
                    {local ? 'Files and agent bridge are on this computer.' : 'Preview workspace on host.'}
                  </small>
                </div>
                <ForgeSpecularButton variant="secondary" size="sm" icon={<FolderOpen size={14} />} onClick={onChooseWorkspace}>
                  Open…
                </ForgeSpecularButton>
              </div>

              <ForgeSquishSwitch
                checked={layout.tree}
                onChange={(checked) => onLayoutChange({ ...layout, tree: checked })}
                label="Project explorer sidebar"
                description="Shown when inside a project area."
              />

              <ForgeSquishSwitch
                checked={layout.inspector}
                onChange={(checked) => onLayoutChange({ ...layout, inspector: checked })}
                label="Artifact inspector sidebar"
                description="Properties, labels, backlinks, and activity."
              />

              <div className="forge-row-between">
                <div>
                  <strong style={{ display: 'block', fontSize: 13 }}>Ember Forge motion effects</strong>
                  <small className="forge-muted">Persisted locally; respects OS reduced-motion.</small>
                </div>
                <ForgeRubberSegment<ForgeEffectsMode>
                  ariaLabel="Motion effects preference"
                  size="sm"
                  value={effects}
                  onChange={setEffects}
                  options={[
                    { value: 'off', label: 'Off' },
                    { value: 'subtle', label: 'Subtle' },
                    { value: 'expressive', label: 'Expressive' },
                  ]}
                />
              </div>
            </div>

            <div className="modal-actions">
              <ForgeSpecularButton variant="secondary" onClick={onResetLayout}>
                Reset layout
              </ForgeSpecularButton>
              <ForgeSpecularButton variant="primary" onClick={onClose}>
                Done
              </ForgeSpecularButton>
            </div>
          </div>
        ) : null}

        {tab === 'homelab' ? (
          <div className="homelab-groups">
            {groups.map((group) => (
              <div key={group} className="homelab-group">
                <span className="forge-kicker">{group}</span>
                <div className="homelab-grid">
                  {tools
                    .filter((t) => t.group === group)
                    .map((tool) => (
                      <ForgeMagicCard key={tool.name}>
                        <a
                          href={tool.url}
                          target="_blank"
                          rel="noreferrer"
                          style={{ display: 'flex', flexDirection: 'column', gap: 5, padding: '11px 12px' }}
                        >
                          <div className="homelab-card-head">
                            <strong>{tool.name}</strong>
                            <ArrowUpRight size={14} />
                          </div>
                          <p style={{ fontSize: 11.5, color: 'var(--forge-muted)' }}>{tool.desc}</p>
                          <small className="forge-mono forge-dim" style={{ fontSize: 10, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {tool.url}
                          </small>
                        </a>
                      </ForgeMagicCard>
                    ))}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {tab === 'agent' ? (
          <div className="forge-stack">
            <ForgeTerminal
              title="AGENT ONBOARDING PROMPT"
              command={onboardingPrompt}
              caption="Paste into Claude Code, Antigravity, Codex, or OpenCode to orient an agent in this workspace."
              onCopied={() => onNotify('Agent onboarding prompt copied')}
            />

            <span className="forge-kicker">
              <BookOpen size={12} /> LOOPBACK API REFERENCE
            </span>
            <div className="forge-stack" style={{ gap: 6 }}>
              {API_ENDPOINTS.map((ep) => (
                <div key={ep.method + ep.path} className="forge-repo-item">
                  <div className="forge-repo-info">
                    <div className="forge-row" style={{ gap: 8 }}>
                      <span
                        className={`forge-chip-mini ${
                          ep.method.startsWith('GET') ? 'is-info' : ep.method.startsWith('POST') ? 'is-success' : 'is-molten'
                        }`}
                      >
                        {ep.method}
                      </span>
                      <code className="forge-mono" style={{ fontSize: 12 }}>{ep.path}</code>
                    </div>
                    <small style={{ marginTop: 3 }}>{ep.desc}</small>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
