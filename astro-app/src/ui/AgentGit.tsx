'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  ArrowUpRight,
  BookOpen,
  Braces,
  Check,
  CircleDot,
  Code2,
  Copy,
  FileCode2,
  FolderGit2,
  GitBranch,
  GitCommitHorizontal,
  HardDrive,
  History,
  RefreshCw,
  SquareTerminal,
} from 'lucide-react';
import type {
  Artifact,
  Event,
  ForgejoRepo,
  GitState,
  Graph,
  Project,
} from '../../../packages/core-schema-and-agent-bridge/types';
import {
  ForgeAnimatedBeam,
  ForgeAnimatedList,
  ForgeGlideSelect,
  ForgeRubberSegment,
  ForgeSpecularButton,
  ForgeSpringCheck,
  ForgeTerminal,
} from './forge';
import {
  api,
  Blank,
  copyText,
  desktop,
  formatDate,
  IconButton,
  message,
  Modal,
  projectApi,
  request,
  saveDownload,
  TextDiff,
} from './kit';

export type AgentScope = { type: 'project' | 'artifact' | 'label' | 'node'; value: string };
type Bundle = { markdown: string; count: number; matched: number; artifactIds: string[]; nodeIds: string[]; truncated: boolean };

export function AgentGitView({
  project,
  artifacts,
  graph,
  current,
  tab,
  onTab,
  scope,
  onScope,
  events,
  onEvent,
  onNotify,
  git,
  onGitReload,
  local,
  forgejoRepos,
  forgejoUrl,
}: {
  project: Project;
  artifacts: Artifact[];
  graph: Graph | null;
  current: string;
  tab: 'agent' | 'git';
  onTab: (value: 'agent' | 'git') => void;
  scope: AgentScope;
  onScope: (value: AgentScope) => void;
  events: Event[];
  onEvent: (event: Event) => void;
  onNotify: (text: string) => void;
  git: GitState | null;
  onGitReload: () => Promise<void>;
  local: boolean;
  forgejoRepos?: ForgejoRepo[];
  forgejoUrl?: string;
}) {
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [depth, setDepth] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [guide, setGuide] = useState(false);

  const labels = [...new Set(artifacts.flatMap((a) => a.labels))].sort();
  const scopeParams = new URLSearchParams();
  if (scope.type !== 'project' && scope.value) {
    scopeParams.set({ artifact: 'artifactId', label: 'label', node: 'nodeId' }[scope.type], scope.value);
  }
  if (scope.type === 'node') scopeParams.set('depth', String(depth));
  const cli = `node packages/core-schema-and-agent-bridge/cli.mjs context ${project.id}${
    scope.type === 'project' || !scope.value
      ? ''
      : ` ${scope.type === 'node' ? '--node' : scope.type === 'artifact' ? '--artifact' : '--label'} "${scope.value.replace(/"/g, '')}"${
          scope.type === 'node' ? ` --depth ${depth}` : ''
        }`
  }`;
  const endpoint = `${projectApi(project.id)}/context${scopeParams.size ? `?${scopeParams}` : ''}`;

  async function generate() {
    if (scope.type !== 'project' && !scope.value) {
      setError('Select a scope before generating the bundle.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      setBundle(await request<Bundle>(endpoint));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  const change = (value: AgentScope) => {
    onScope(value);
    setBundle(null);
    setError('');
  };

  function copy(text: string, description: string) {
    void copyText(text)
      .then(() => onNotify(description))
      .catch((e) => onNotify(message(e)));
  }

  const scopeLabel =
    scope.type === 'project'
      ? 'Entire project'
      : scope.type === 'artifact'
        ? `Artifact: ${scope.value || 'unset'}`
        : scope.type === 'label'
          ? `Label: ${scope.value || 'unset'}`
          : `Subgraph: ${scope.value || 'unset'} (${depth} hop)`;

  return (
    <div className="view-page">
      <div className="page-heading">
        <div>
          <span className="forge-kicker">
            <SquareTerminal size={13} /> PROJECT WORKSPACE
          </span>
          <h1>Agent &amp; Git</h1>
          <p>Give coding agents the right context and manage Git &amp; Forgejo on disk.</p>
        </div>
        <ForgeSpecularButton variant="secondary" size="sm" icon={<BookOpen size={14} />} onClick={() => setGuide(true)}>
          Bridge reference
        </ForgeSpecularButton>
      </div>

      <div style={{ marginBottom: 16 }}>
        <ForgeRubberSegment<'agent' | 'git'>
          ariaLabel="Agent and Git section"
          value={tab}
          onChange={onTab}
          options={[
            { value: 'agent', label: 'Context Bridge', icon: <SquareTerminal size={13} /> },
            { value: 'git', label: 'Git & Forgejo', icon: <GitBranch size={13} /> },
          ]}
        />
      </div>

      {tab === 'agent' ? (
        <div className="forge-stack">
          <ForgeAnimatedBeam activeScope={scopeLabel} />

          <div className="agent-grid">
            <section className="panel agent-scope">
              <header>
                <div className="heading-inline">
                  <span className="list-glyph">
                    <Braces size={17} />
                  </span>
                  <div>
                    <h3>Scoped context</h3>
                    <p>Select only what your agent needs.</p>
                  </div>
                </div>
                <span className="metric-chip">
                  <i className="green-dot" /> {local ? 'Loopback' : 'Preview'}
                </span>
              </header>

              <form
                className="forge-stack"
                style={{ padding: 14 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  void generate();
                }}
              >
                <div className="forge-field">
                  <span className="forge-field-label">Scope</span>
                  <ForgeGlideSelect
                    ariaLabel="Context scope"
                    value={scope.type}
                    onChange={(v) => {
                      const type = v as AgentScope['type'];
                      change({
                        type,
                        value:
                          type === 'artifact'
                            ? current || artifacts[0]?.id || ''
                            : type === 'label'
                              ? labels[0] || ''
                              : type === 'node'
                                ? graph?.nodes[0]?.id || ''
                                : '',
                      });
                    }}
                    options={[
                      { value: 'project', label: 'Entire project', tag: `${artifacts.length} docs` },
                      { value: 'artifact', label: 'Artifact and descendants', tag: 'tree' },
                      { value: 'label', label: 'Label', tag: `${labels.length} tags` },
                      { value: 'node', label: 'Architecture subgraph', tag: 'graph' },
                    ]}
                  />
                </div>

                {scope.type === 'artifact' ? (
                  <div className="forge-field">
                    <span className="forge-field-label">Artifact</span>
                    <ForgeGlideSelect
                      ariaLabel="Select artifact"
                      value={scope.value}
                      onChange={(v) => change({ type: 'artifact', value: v })}
                      placeholder="Select artifact"
                      options={artifacts.map((a) => ({ value: a.id, label: a.title }))}
                    />
                  </div>
                ) : null}

                {scope.type === 'label' ? (
                  <div className="forge-field">
                    <span className="forge-field-label">Label</span>
                    <ForgeGlideSelect
                      ariaLabel="Select label"
                      value={scope.value}
                      onChange={(v) => change({ type: 'label', value: v })}
                      placeholder="Select label"
                      options={labels.map((l) => ({ value: l, label: l }))}
                    />
                  </div>
                ) : null}

                {scope.type === 'node' ? (
                  <div className="forge-form-grid-2">
                    <div className="forge-field">
                      <span className="forge-field-label">Root node</span>
                      <ForgeGlideSelect
                        ariaLabel="Select root node"
                        value={scope.value}
                        onChange={(v) => change({ type: 'node', value: v })}
                        placeholder="Select node"
                        options={(graph?.nodes || []).map((n) => ({ value: n.id, label: n.title }))}
                      />
                    </div>
                    <div className="forge-field">
                      <span className="forge-field-label">Hops</span>
                      <ForgeGlideSelect
                        ariaLabel="Graph hops"
                        value={String(depth)}
                        onChange={(v) => {
                          setDepth(Number(v));
                          setBundle(null);
                        }}
                        options={[0, 1, 2, 3, 4].map((n) => ({ value: String(n), label: `${n} hop${n === 1 ? '' : 's'}` }))}
                      />
                    </div>
                  </div>
                ) : null}

                {error ? (
                  <div className="notice error" role="alert">
                    {error}
                  </div>
                ) : null}

                <ForgeSpecularButton type="submit" variant="primary" loading={busy} icon={<Code2 size={14} />}>
                  {busy ? 'Generating…' : 'Generate bundle'}
                </ForgeSpecularButton>
              </form>

              <div style={{ padding: '0 14px 14px' }}>
                <ForgeTerminal
                  title="CLI EQUIVALENT"
                  command={cli}
                  onCopied={() => onNotify('CLI command copied')}
                />
              </div>
            </section>

            <section className="panel bundle-panel">
              <header>
                <div>
                  <h3>Context output</h3>
                  <p>
                    {bundle
                      ? `${bundle.count} included artifact${bundle.count === 1 ? '' : 's'}${
                          bundle.nodeIds.length ? ` · ${bundle.nodeIds.length} nodes` : ''
                        } · ${bundle.markdown.length.toLocaleString()} chars (~${Math.ceil(bundle.markdown.length / 4)} est. tokens · 4-char heuristic)${
                          bundle.truncated ? ' · bounded excerpt' : ''
                        }`
                      : 'A plain Markdown bundle, ready to share.'}
                  </p>
                </div>
                {bundle ? (
                  <div className="row-actions">
                    <IconButton title="Copy context" onClick={() => copy(bundle.markdown, 'Context copied')}>
                      <Copy size={16} />
                    </IconButton>
                    <IconButton
                      title="Download context Markdown"
                      onClick={() => saveDownload(`${project.id}-context.md`, bundle.markdown, 'text/markdown')}
                    >
                      <ArrowDownToLine size={16} />
                    </IconButton>
                  </div>
                ) : null}
              </header>
              {bundle ? (
                <pre className="bundle-output">{bundle.markdown}</pre>
              ) : (
                <Blank
                  title="No bundle generated"
                  description="A bundle includes only the selected artifact scope and relevant graph links. Attachments stay referenced by name."
                  icon={<FileCode2 size={22} />}
                />
              )}
            </section>
          </div>

          <section className="panel change-panel">
            <header>
              <div className="heading-inline">
                <span className="list-glyph">
                  <Activity size={17} />
                </span>
                <div>
                  <h3>Workspace activity</h3>
                  <p>Inspect diffs from UI saves and agent writes.</p>
                </div>
              </div>
              <span className="metric-chip">{events.length} events</span>
            </header>
            <div className="change-rows">
              <ForgeAnimatedList
                empty={<p className="small muted">No activity yet. The next save or agent mutation will appear here.</p>}
                items={events.map((event) => ({
                  id: event.id,
                  content: (
                    <button className="link-list-row" type="button" onClick={() => onEvent(event)}>
                      <span className="list-glyph">
                        <History size={14} />
                      </span>
                      <span>
                        {event.title}
                        <small>
                          {event.actor} · {event.action} · {formatDate(event.at)}
                        </small>
                      </span>
                      <span className="metric-chip mono">r{event.revision}</span>
                      <ArrowRight size={15} />
                    </button>
                  ),
                }))}
              />
            </div>
          </section>
        </div>
      ) : (
        <GitPanel
          key={project.id}
          project={project}
          git={git}
          onReload={onGitReload}
          onNotify={onNotify}
          local={local}
          forgejoRepos={forgejoRepos || []}
          forgejoUrl={forgejoUrl || 'http://192.168.1.230:8105'}
        />
      )}

      {guide ? (
        <Modal title="Local agent bridge" kicker="CLI / LOOPBACK HTTP" onClose={() => setGuide(false)} wide>
          <p className="muted" style={{ marginBottom: 12 }}>
            Run the Astro web service or Electron app first. The CLI reads the short-lived token from{' '}
            <code>.ember/agent.json</code> under the selected workspace. This UI never exposes raw host bearer tokens.
          </p>
          <div className="guide-list">
            <div>
              <code>GET {api}/projects</code>
              <span>List project manifests and artifact counts.</span>
            </div>
            <div>
              <code>GET {api}/projects/:project/artifacts</code>
              <span>Filter by label, status, kind, or search.</span>
            </div>
            <div>
              <code>PUT {api}/projects/:project/artifacts/:id</code>
              <span>Send expectedRevision, expectedEtag, and optional dryRun for a diff.</span>
            </div>
            <div>
              <code>GET {api}/projects/:project/context</code>
              <span>Generate an artifact, label, or graph-scoped Markdown bundle.</span>
            </div>
            <div>
              <code>PUT {api}/projects/:project/graph</code>
              <span>Replace nodes and edges with revision checks.</span>
            </div>
          </div>
          <ForgeTerminal
            title="CLI HELP"
            command="node packages/core-schema-and-agent-bridge/cli.mjs --help"
            onCopied={() => onNotify('CLI help command copied')}
          />
        </Modal>
      ) : null}
    </div>
  );
}

function GitPanel({
  project,
  git,
  onReload,
  onNotify,
  local,
  forgejoRepos,
  forgejoUrl,
}: {
  project: Project;
  git: GitState | null;
  onReload: () => Promise<void>;
  onNotify: (text: string) => void;
  local: boolean;
  forgejoRepos: ForgejoRepo[];
  forgejoUrl: string;
}) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<{ title: string; diff: string } | null>(null);
  const [settings, setSettings] = useState(false);
  const [remoteInput, setRemoteInput] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [commitMessage, setCommitMessage] = useState('');
  const [author, setAuthor] = useState('');
  const [email, setEmail] = useState('');
  const [showAuthor, setShowAuthor] = useState(false);

  const base = `${projectApi(project.id)}/git`;
  const changes = git?.changes || [];
  const staged = changes.filter((f) => ![' ', '?', '!'].includes(f.index)).length;
  const possible = changes.filter((f) => /^(?:artifacts\/[^/]+|files\/[^/]+|graph\.json|project\.json)$/.test(f.path));

  useEffect(() => {
    if (!git) void onReload();
  }, [git, onReload]);

  async function run(action: string, data: Record<string, unknown> = {}, title = '') {
    if (busy) return;
    setBusy(action);
    setError('');
    try {
      const result = await request<{ diagnostic?: string; diff?: string }>(base, {
        method: 'POST',
        data: { action, ...data },
      });
      if (action === 'diff') setDetail({ title, diff: result.diff || '' });
      else {
        await onReload();
        if (result.diagnostic) onNotify(result.diagnostic);
      }
      if (action === 'stage') setSelected(new Set());
      if (action === 'commit') setCommitMessage('');
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy('');
    }
  }

  async function configure(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setError('');
    setBusy('settings');
    try {
      const fUrl = String(data.get('forgejoUrl') || '').trim();
      if (local && fUrl) await request(`${api}/settings`, { method: 'PATCH', data: { forgejoUrl: fUrl } });
      const remote = remoteInput.trim();
      if (remote) await request(base, { method: 'POST', data: { action: 'remote', remote } });
      await onReload();
      setSettings(false);
      onNotify('Git & Forgejo settings saved');
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy('');
    }
  }

  const linkedRepo = forgejoRepos.find((r) => git?.remote && (r.sshUrl === git.remote || r.cloneUrl === git.remote));

  return (
    <>
      <section className="panel git-status">
        <header>
          <div className="heading-inline">
            <span className="list-glyph">
              <GitBranch size={19} />
            </span>
            <div>
              <h3>{git?.initialized ? git.branch : 'Local Git repository'}</h3>
              <p>{git?.diagnostic || 'Checking Git…'}</p>
            </div>
          </div>
          <div className="row-actions">
            {local && git?.initialized && git.remote ? (
              <>
                <ForgeSpecularButton
                  variant="secondary"
                  size="sm"
                  disabled={Boolean(busy)}
                  loading={busy === 'pull'}
                  icon={<ArrowDownToLine size={13} />}
                  onClick={() => void run('pull')}
                >
                  Pull
                </ForgeSpecularButton>
                <ForgeSpecularButton
                  variant="primary"
                  size="sm"
                  disabled={Boolean(busy)}
                  loading={busy === 'push'}
                  icon={<ArrowUpFromLine size={13} />}
                  onClick={() => void run('push')}
                >
                  Push
                </ForgeSpecularButton>
              </>
            ) : null}
            {linkedRepo ? (
              <a
                href={linkedRepo.htmlUrl}
                target="_blank"
                rel="noreferrer"
                className="forge-btn"
                data-variant="secondary"
                data-size="sm"
              >
                <span className="forge-btn-content">
                  Forgejo <ArrowUpRight size={13} />
                </span>
              </a>
            ) : null}
            <ForgeSpecularButton
              variant="secondary"
              size="sm"
              onClick={() => {
                setError('');
                setRemoteInput(git?.remote || '');
                setSettings(true);
              }}
            >
              Git &amp; Forgejo
            </ForgeSpecularButton>
            <IconButton title="Refresh Git status" onClick={() => void onReload().catch((e) => setError(message(e)))}>
              <RefreshCw size={16} />
            </IconButton>
          </div>
        </header>
        {git?.version ? (
          <div className="metric-row">
            <span className="metric-chip mono">{git.version}</span>
            {git.initialized ? (
              <span className="metric-chip">
                <i className={changes.length ? 'amber-dot' : 'green-dot'} />{' '}
                {changes.length ? `${changes.length} changed` : 'Working tree clean'}
              </span>
            ) : null}
            {git.remote ? (
              <span className="metric-chip mono" title={git.remote}>
                origin · {linkedRepo ? linkedRepo.fullName : git.remote}
              </span>
            ) : null}
          </div>
        ) : null}
      </section>

      {error && !settings ? (
        <div className="notice error" role="alert">
          {error}
        </div>
      ) : null}

      {git?.initialized ? (
        <div className="git-grid">
          <section className="panel git-changes">
            <header>
              <h3>
                Working tree <span className="count-badge">{changes.length}</span>
              </h3>
              <div className="row-actions">
                <button
                  className="text-button"
                  disabled={!possible.length}
                  type="button"
                  onClick={() =>
                    setSelected((s) =>
                      s.size === possible.length ? new Set() : new Set(possible.map((f) => f.path)),
                    )
                  }
                >
                  {selected.size === possible.length && possible.length ? 'Unselect all' : 'Select all'}
                </button>
                <ForgeSpecularButton
                  variant="secondary"
                  size="sm"
                  disabled={!selected.size || Boolean(busy)}
                  onClick={() => void run('stage', { paths: [...selected] })}
                >
                  Stage selected
                </ForgeSpecularButton>
              </div>
            </header>

            {changes.length ? (
              <div className="git-file-list">
                {changes.map((row) => (
                  <div className="git-file" key={row.path}>
                    <ForgeSpringCheck
                      checked={selected.has(row.path)}
                      disabled={!possible.includes(row)}
                      onChange={() =>
                        setSelected((s) => {
                          const next = new Set(s);
                          if (next.has(row.path)) next.delete(row.path);
                          else next.add(row.path);
                          return next;
                        })
                      }
                    />
                    <span className="mono git-code">
                      {row.index}
                      {row.worktree}
                    </span>
                    <button
                      className="text-button mono"
                      type="button"
                      onClick={() => void run('diff', { path: row.path }, row.path)}
                      disabled={Boolean(busy) || !possible.includes(row)}
                    >
                      {row.path}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="small muted padded">No staged or unstaged files.</p>
            )}

            <form
              className="stack-form commit-form"
              onSubmit={(e) => {
                e.preventDefault();
                void run('commit', { message: commitMessage, author, email });
              }}
            >
              <label>
                Commit message
                <input
                  value={commitMessage}
                  onChange={(e) => setCommitMessage(e.target.value)}
                  maxLength={500}
                  placeholder="Describe the staged changes"
                />
              </label>
              {showAuthor ? (
                <div className="fields-two">
                  <label>
                    Name
                    <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Ember Workspace" />
                  </label>
                  <label>
                    Email
                    <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="workspace@localhost" />
                  </label>
                </div>
              ) : null}
              <div className="row-actions">
                <button type="button" className="text-button" onClick={() => setShowAuthor(!showAuthor)}>
                  Author
                </button>
                <ForgeSpecularButton
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={!staged || !commitMessage.trim() || Boolean(busy)}
                  icon={<GitCommitHorizontal size={14} />}
                >
                  Commit {staged ? `(${staged})` : ''}
                </ForgeSpecularButton>
              </div>
            </form>
          </section>

          <section className="panel git-history">
            <header>
              <h3>Commit history</h3>
              {Boolean(git.branches?.length) ? (
                <span className="metric-chip mono" title={git.branches?.join(', ')}>
                  {git.branches?.length} local branch{git.branches?.length === 1 ? '' : 'es'}
                </span>
              ) : null}
            </header>
            <div className="branch-list">
              {git.branches?.map((branch) => (
                <span key={branch} className="metric-chip mono">
                  <GitBranch size={12} /> {branch}
                  {git.branch === branch ? <Check size={12} className="accent" /> : null}
                </span>
              ))}
            </div>
            {git.commits?.map((commit) => (
              <button
                className="link-list-row"
                key={commit.id}
                type="button"
                onClick={() => void run('diff', { commit: commit.id }, commit.title)}
                disabled={Boolean(busy)}
              >
                <span className="list-glyph">
                  <GitCommitHorizontal size={16} />
                </span>
                <span>
                  {commit.title}
                  <small>
                    {commit.author} · {formatDate(commit.date)}
                  </small>
                </span>
                <span className="metric-chip mono">{commit.short}</span>
              </button>
            ))}
            {!git.commits?.length ? <p className="small muted padded">No commits in this repository.</p> : null}
          </section>
        </div>
      ) : (
        <section className="panel">
          <Blank
            title="No repository initialized"
            description="Initialize Git inside this project to track document, graph, and attachment changes."
          >
            <ForgeSpecularButton
              variant="primary"
              disabled={!git?.available || Boolean(busy)}
              icon={<FolderGit2 size={15} />}
              onClick={() => void run('init')}
            >
              Initialize repository
            </ForgeSpecularButton>
          </Blank>
        </section>
      )}

      {detail ? (
        <Modal title={detail.title} kicker="GIT DIFF" wide onClose={() => setDetail(null)}>
          <TextDiff text={detail.diff} />
        </Modal>
      ) : null}

      {settings ? (
        <Modal
          title="Git & Forgejo settings"
          kicker="STANDARD GIT · ORIGIN REMOTE"
          onClose={() => {
            setSettings(false);
            setError('');
          }}
        >
          <form className="forge-stack" onSubmit={configure}>
            {error ? (
              <div className="notice error" role="alert">
                {error}
              </div>
            ) : null}
            <div className="client-setting">
              <div>
                <HardDrive size={15} /> <strong>Git executable</strong>
                <code>{git?.binary || 'git (PATH / EMBER_GIT_BINARY)'}</code>
              </div>
              {local && desktop() ? (
                <ForgeSpecularButton
                  variant="secondary"
                  size="sm"
                  disabled={Boolean(busy)}
                  onClick={async () => {
                    try {
                      const value = await desktop()?.chooseGit();
                      if (value) {
                        await onReload();
                        onNotify('Git executable selected');
                      }
                    } catch (e) {
                      setError(message(e));
                    }
                  }}
                >
                  Choose binary…
                </ForgeSpecularButton>
              ) : null}
            </div>
            <div className="forge-field">
              <span className="forge-field-label">Forgejo server URL</span>
              <input
                className="forge-input"
                name="forgejoUrl"
                placeholder="http://192.168.1.230:8105"
                defaultValue={git?.endpoint || forgejoUrl}
                disabled={!local}
              />
            </div>
            {forgejoRepos.length > 0 && git?.initialized ? (
              <div className="forge-field">
                <span className="forge-field-label">
                  Quick-link a Forgejo repo <small>sets origin to SSH URL</small>
                </span>
                <ForgeGlideSelect
                  ariaLabel="Quick-link Forgejo repository"
                  value=""
                  placeholder="Select a repo from Forgejo…"
                  onChange={(v) => {
                    if (v) setRemoteInput(v);
                  }}
                  options={forgejoRepos.map((r) => ({ value: r.sshUrl || r.cloneUrl, label: r.fullName }))}
                />
              </div>
            ) : null}
            <div className="forge-field">
              <span className="forge-field-label">
                Origin remote URL <small>HTTPS or SSH</small>
              </span>
              <input
                className="forge-input forge-mono"
                name="remote"
                value={remoteInput}
                onChange={(e) => setRemoteInput(e.target.value)}
                placeholder="ssh://git@forge.local:2222/org/project.git"
                disabled={!git?.initialized}
              />
            </div>
            {local && git?.initialized && git.remote ? (
              <ForgeSpecularButton
                variant="secondary"
                size="sm"
                disabled={Boolean(busy)}
                icon={<CircleDot size={14} />}
                onClick={() => void run('test-remote')}
              >
                Test origin connection
              </ForgeSpecularButton>
            ) : null}
            <div className="modal-actions">
              <ForgeSpecularButton variant="secondary" onClick={() => setSettings(false)}>
                Close
              </ForgeSpecularButton>
              <ForgeSpecularButton type="submit" variant="primary" loading={busy === 'settings'}>
                Save settings
              </ForgeSpecularButton>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}
