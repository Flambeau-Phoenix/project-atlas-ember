#!/usr/bin/env node
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { linkRepo, unlinkRepo } from './staple.mjs';
import { harnessBrief } from './hub.mjs';

const cliPath = fileURLToPath(import.meta.url);
const help = `Ember CLI — local-first project workbench and agent hub
(The loopback service starts on its own when a command needs it)

Usage: ember <command> [project] [id] [options]
       node packages/core-schema-and-agent-bridge/cli.mjs <command> ...

Workspace & Projects:
  projects                          List all projects and doc counts
  project-create --title NAME       Create a project (--id, --template, --remote, --description)
  templates                         List built-in and custom templates
  template-save --input FILE        Create/update a custom template from JSON
  widgets                           List built-in and custom widget blueprints
  widget-save --input FILE          Create/update a custom widget blueprint from JSON
  forgejo [--q QUERY]               List live Forgejo repositories
  hindsight                         List Hindsight memory banks

Agent hub:
  brief <project>                   Charter, active plan, latest handoff (--format json, --harness antigravity|cursor|claude)
  charter <project>                 Update purpose, function, strategy, repo path, status, or active plan
  scratch <project>                 List scratch notes, or save one with --title and --body
  scratch-promote <project> <id>    Copy a scratch note into an artifact (--kind)
  record <project> --title --gate   Record a gate: win, decision, commitment, or session
  handoff <project>                 Leave the next agent's handoff (--next, --blockers, --body)
  plan <project> <plan-id>          Read a plan, or set --phase and --status with --expected-revision
  link <project> --repo DIR         Staple Ember into AGENTS.md (--harness antigravity|cursor|claude|codex|generic|all)
  unlink --repo DIR                 Remove the Ember staple (--project, --harness)

Artifacts & Architecture:
  artifacts <project>               List artifacts (--label, --status, --kind, --q)
  read <project> <id>               Read artifact (--format markdown)
  create <project> --input FILE     Create artifact from JSON
  write <project> <id> --input FILE --expected-revision N [--etag HASH] [--dry-run]
  graph <project>                   Read architecture graph
  graph-write <project> --input FILE --expected-revision N [--dry-run]
  context <project>                 Print Markdown context (--artifact|--label|--node, --depth, --max-chars)
  events <project> [event-id]       List activity or read one event diff
  restore <project> <event-id> --expected-revision N [--etag HASH]

Context Mapper & Git:
  scan <project> [--source DIR]     Scan folders and file types
  ignore <project> [--source DIR] [--ignore-dirs a,b] [--ignore-exts .log,.lock] [--file .emberignore]
  context-graph <project> [--source DIR] [--ignore-dirs a,b] [--apply merge|replace]
  git <project> [status|init|push|pull|test-remote]

Common options: --workspace DIR, --actor NAME, --dry-run, --format json|markdown
Reads DIR/.ember/agent.json (EMBER_WORKSPACE, cwd, or ~/EmberWorkspace).`;

const option = { type: 'string' };
const localPath = fileURLToPath(new URL('../../electron/local.mjs', import.meta.url));

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch { return false; }
}

async function healthOk(info) {
  try {
    const origin = new URL(info.url).origin;
    const res = await fetch(`${origin}/healthz`, { signal: AbortSignal.timeout(1200) });
    return res.ok;
  } catch { return false; }
}

async function readDescriptor(root) {
  try { return JSON.parse(await readFile(path.join(root, '.ember', 'agent.json'), 'utf8')); }
  catch { return null; }
}

export async function ensureService(root) {
  let info = await readDescriptor(root);
  if (info && pidAlive(info.pid) && await healthOk(info)) return info;
  const child = spawn(process.execPath, [localPath, '--workspace', root, '--port', '0'], {
    detached: true, stdio: 'ignore', windowsHide: true,
  });
  child.unref();
  for (let attempt = 0; attempt < 40; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 250));
    info = await readDescriptor(root);
    if (info && pidAlive(info.pid) && await healthOk(info)) return info;
  }
  throw Error(`Could not start the Ember service for ${root}.`);
}

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      workspace: option, actor: option, input: option, 'expected-revision': option,
      etag: option, format: option, label: option, status: option, kind: option,
      q: option, artifact: option, node: option, depth: option, 'max-chars': option,
      title: option, id: option, template: option, remote: option, description: option,
      source: option, 'ignore-dirs': option, 'ignore-exts': option, file: option, apply: option,
      body: option, gate: option, next: option, blockers: option, purpose: option,
      function: option, strategy: option, 'repo-path': option, plan: option, phase: option,
      harness: option, repo: option, what: option, evidence: option, rejected: option,
      project: option, portable: { type: 'boolean' },
      'dry-run': { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
    },
  });
  const [cmd, project, id] = positionals;
  if (values.help || !cmd) { console.log(help); process.exit(0); }
  if (values.harness) { process.stdin.resume(); process.stdin.on('data', () => {}); }

  const commands = [
    'projects', 'project-create', 'templates', 'template-save', 'widgets', 'widget-save', 'forgejo', 'hindsight',
    'brief', 'charter', 'scratch', 'scratch-promote', 'record', 'handoff', 'plan', 'link', 'unlink',
    'artifacts', 'read', 'create', 'write', 'graph', 'graph-write', 'context', 'events', 'restore',
    'scan', 'ignore', 'context-graph', 'git',
  ];
  if (!commands.includes(cmd)) throw Error(`Unknown command: ${cmd}. Run with --help.`);

  const fallback = path.join(os.homedir(), 'EmberWorkspace');
  const inCwd = await stat(path.join(process.cwd(), '.ember', 'agent.json')).then(x => x.isFile()).catch(() => false);
  const root = path.resolve(values.workspace || process.env.EMBER_WORKSPACE || (inCwd ? process.cwd() : fallback));

  if (cmd === 'link' || cmd === 'unlink') {
    if (!values.repo) throw Error('Pass --repo with the code repository to staple.');
    const projectId = cmd === 'link' ? project : (project || values.project);
    if (cmd === 'link' && !projectId) throw Error('Pass the Ember project id to link.');
    const harness = values.harness || (cmd === 'unlink' ? 'all' : 'generic');
    if (!['cursor', 'claude', 'codex', 'antigravity', 'generic', 'all'].includes(harness)) throw Error('Harness must be antigravity, cursor, claude, codex, generic, or all.');
    const repo = path.resolve(values.repo);
    if (cmd === 'unlink') {
      console.log(JSON.stringify(await unlinkRepo({ repo, projectId, harness: harness === 'generic' || harness === 'codex' ? 'all' : harness }), null, 2));
      process.exit(0);
    }
    const shown = values.portable ? path.relative(repo, root) || '.' : root;
    const linkedCli = values.portable ? path.relative(repo, cliPath) || 'cli.mjs' : cliPath;
    const result = await linkRepo({
      repo, projectId, workspace: root, workspaceLabel: shown,
      harness: harness === 'codex' ? 'generic' : harness,
      cliPath: linkedCli, nodeBin: 'node',
    });
    console.log(JSON.stringify(result, null, 2));
    process.exit(0);
  }

  const projectless = ['projects', 'project-create', 'templates', 'template-save', 'widgets', 'widget-save', 'forgejo', 'hindsight'];
  if (!projectless.includes(cmd) && !project) throw Error(`Command '${cmd}' requires a project ID.`);
  if (['read', 'write', 'restore', 'scratch-promote'].includes(cmd) && !id) throw Error(`Command '${cmd}' requires an artifact, scratch, or event ID.`);
  if (cmd === 'plan' && !id) throw Error('Pass the plan artifact id.');

  const info = await ensureService(root);
  const endpoint = new URL(info.url);
  if (endpoint.protocol !== 'http:' || endpoint.hostname !== '127.0.0.1' || endpoint.pathname !== '/api/workspace' || !(/^[a-f0-9]{64}$/.test(info.token))) {
    throw Error('Invalid loopback descriptor. Restart Ember.');
  }

  const segment = v => encodeURIComponent(v);
  const base = project ? `/projects/${segment(project)}` : '/projects';
  const scope = new URLSearchParams();
  const actor = values.actor || 'Ember CLI';
  const revision = values['expected-revision'] === undefined ? undefined : Number(values['expected-revision']);
  const requiredRevision = () => {
    if (!Number.isSafeInteger(revision) || revision < 1) throw Error('Pass --expected-revision with the current positive integer revision.');
    return revision;
  };
  async function source() {
    if (!values.input) throw Error('Specify a local file with --input.');
    const st = await stat(values.input);
    if (!st.isFile() || st.size > 780000) throw Error('Input must be a regular file under 780 KB.');
    return readFile(values.input, 'utf8');
  }
  const csv = v => (v ? String(v).split(',').map(s => s.trim()).filter(Boolean) : []);

  let route = base, method = 'GET', data, rawText = false;
  if (cmd === 'projects') {
    route = '/projects';
  } else if (cmd === 'project-create') {
    if (!values.title) throw Error('Pass --title "Project Name".');
    route = '/projects'; method = 'POST';
    data = {
      title: values.title,
      ...(values.id ? { id: values.id } : {}),
      ...(values.description ? { description: values.description } : {}),
      ...(values.template ? { templateId: values.template } : {}),
      ...(values.remote ? { forgejoRemote: values.remote } : {}),
      initGit: true,
      actor,
    };
  } else if (cmd === 'templates') {
    route = '/templates';
  } else if (cmd === 'template-save') {
    route = '/templates'; method = 'POST';
    data = JSON.parse(await source());
  } else if (cmd === 'widgets') {
    route = '/widgets';
  } else if (cmd === 'widget-save') {
    route = '/widgets'; method = 'POST';
    data = JSON.parse(await source());
  } else if (cmd === 'forgejo') {
    route = '/forgejo/repos';
    if (values.q) scope.set('q', values.q);
  } else if (cmd === 'hindsight') {
    route = '/hindsight/banks';
  } else if (cmd === 'brief') {
    route += '/brief';
    rawText = !values.harness && values.format !== 'json';
    if (rawText) scope.set('format', 'markdown');
  } else if (cmd === 'charter') {
    route += '/charter'; method = 'PUT';
    data = { actor };
    for (const [flag, key] of [['purpose', 'purpose'], ['function', 'function'], ['strategy', 'strategy'], ['repo-path', 'repoPath'], ['status', 'status'], ['plan', 'activePlanId']]) {
      if (values[flag] !== undefined) data[key] = values[flag];
    }
  } else if (cmd === 'scratch') {
    route += '/scratch';
    if (values.title) { method = 'POST'; data = { title: values.title, body: values.body || '', ...(values.id ? { id: values.id } : {}), actor }; }
  } else if (cmd === 'scratch-promote') {
    route += `/scratch/${segment(id)}/promote`; method = 'POST';
    data = { ...(values.kind ? { kind: values.kind } : {}), actor };
  } else if (cmd === 'record') {
    if (!values.title || !values.gate) throw Error('Pass --title and --gate win|decision|commitment|session.');
    route += '/records'; method = 'POST';
    data = { title: values.title, gate: values.gate, what: values.what, evidence: values.evidence, rejected: values.rejected, next: values.next, body: values.body, actor };
  } else if (cmd === 'handoff') {
    route += '/handoffs'; method = 'POST';
    data = { title: values.title, next: values.next, blockers: values.blockers, body: values.body, actor };
  } else if (cmd === 'plan') {
    route += `/plans/${segment(id)}`;
    if (values.phase || values.status) {
      if (!values.phase || !values.status) throw Error('Pass both --phase and --status to update a plan.');
      method = 'PATCH';
      data = { expectedRevision: requiredRevision(), phases: [{ id: values.phase, status: values.status }], actor, dryRun: !!values['dry-run'] };
    }
  } else if (cmd === 'artifacts') {
    route += '/artifacts';
    for (const name of ['label', 'status', 'kind', 'q']) if (values[name]) scope.set(name, values[name]);
  } else if (cmd === 'read') {
    route += `/artifacts/${segment(id)}`;
  } else if (cmd === 'create') {
    route += '/artifacts'; method = 'POST';
    data = { ...JSON.parse(await source()), actor, dryRun: !!values['dry-run'] };
  } else if (cmd === 'write') {
    route += `/artifacts/${segment(id)}`; method = 'PUT';
    const raw = await source();
    const markdown = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
    const fm = markdown.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
    const change = values.format === 'json' ? JSON.parse(raw) : fm ? { frontmatter: fm[1], body: markdown.slice(fm[0].length).replace(/^\n/, '') } : { body: markdown };
    data = { ...change, expectedRevision: requiredRevision(), expectedEtag: values.etag || change.expectedEtag, actor, dryRun: !!values['dry-run'] };
  } else if (cmd === 'graph') {
    route += '/graph';
  } else if (cmd === 'graph-write') {
    route += '/graph'; method = 'PUT';
    const graph = JSON.parse(await source());
    data = { nodes: graph.nodes, edges: graph.edges, expectedRevision: requiredRevision(), actor, dryRun: !!values['dry-run'] };
  } else if (cmd === 'context') {
    route += '/context';
    for (const [flag, name] of [['artifact', 'artifactId'], ['label', 'label'], ['node', 'nodeId'], ['depth', 'depth'], ['max-chars', 'maxChars']]) {
      if (values[flag]) scope.set(name, values[flag]);
    }
    if (values.format !== 'json') scope.set('format', 'markdown');
  } else if (cmd === 'events') {
    route += `/events${id ? `/${segment(id)}` : ''}`;
  } else if (cmd === 'restore') {
    route += `/events/${segment(id)}/restore`; method = 'POST';
    data = { expectedRevision: requiredRevision(), expectedEtag: values.etag, actor };
  } else if (cmd === 'scan') {
    route += '/scan'; method = 'POST';
    data = { sourcePath: values.source || '' };
  } else if (cmd === 'ignore') {
    route += '/ignore'; method = 'POST';
    data = { sourcePath: values.source || '', ignoredFolders: csv(values['ignore-dirs']), ignoredExtensions: csv(values['ignore-exts']), fileName: values.file || '.emberignore' };
  } else if (cmd === 'context-graph') {
    route += '/context-graph'; method = 'POST';
    data = { sourcePath: values.source || '', ignoredFolders: csv(values['ignore-dirs']), ignoredExtensions: csv(values['ignore-exts']), ...(values.apply ? { applyMode: values.apply } : {}) };
  } else if (cmd === 'git') {
    route += '/git';
    if (id && id !== 'status') { method = 'POST'; data = { action: id }; }
  }

  const response = await fetch(`${endpoint.href}${route}${scope.size ? `?${scope}` : ''}`, {
    method,
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
    headers: { Authorization: `Bearer ${info.token}`, ...(data ? { 'Content-Type': 'application/json' } : {}) },
    ...(data ? { body: JSON.stringify(data) } : {}),
  }).catch(e => { throw Error(`Couldn't reach the local service at ${endpoint.origin}. (${e.message})`); });

  if (!response.ok) {
    const err = await response.json().catch(() => ({ error: response.statusText }));
    console.error(JSON.stringify({ status: response.status, ...err }, null, 2));
    process.exitCode = response.status === 409 ? 3 : 1;
  } else if (rawText || (cmd === 'context' && values.format !== 'json')) {
    process.stdout.write(await response.text());
  } else if (cmd === 'brief' && values.harness) {
    const brief = await response.json();
    const h = values.harness === 'claude' ? 'claude' : values.harness === 'antigravity' ? 'antigravity' : 'cursor';
    process.stdout.write(`${JSON.stringify(harnessBrief(brief, h))}\n`);
  } else {
    const result = await response.json();
    if (cmd === 'read' && values.format === 'markdown') {
      process.stdout.write(`---\n${result.frontmatter}\n---\n\n${result.body}`);
    } else {
      console.log(JSON.stringify(result, null, 2));
    }
  }
} catch (error) {
  console.error(`ember: ${error.message}`);
  process.exitCode = 1;
}
