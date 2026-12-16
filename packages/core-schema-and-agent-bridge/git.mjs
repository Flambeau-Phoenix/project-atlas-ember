import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { lstat } from 'node:fs/promises';
import path from 'node:path';
import { Problem } from './schema.mjs';
const exec = promisify(execFile);

function environment(network = false) {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.toUpperCase().startsWith('GIT_') && !['GIT_SSH', 'GIT_SSH_COMMAND'].includes(key.toUpperCase())) {
      delete env[key];
    }
  }
  if (!network) {
    delete env.GIT_SSH;
    delete env.GIT_SSH_COMMAND;
  }
  return {
    ...env,
    GIT_OPTIONAL_LOCKS: '0',
    GIT_TERMINAL_PROMPT: '0',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null',
    GIT_NO_REPLACE_OBJECTS: '1',
    LC_ALL: 'C',
  };
}

const trim = text => text.trim();

async function invoke(binary, cwd, args, network = false) {
  const opts = [
    '-c', `core.hooksPath=${process.platform === 'win32' ? 'NUL' : '/dev/null'}`,
    '-c', 'core.fsmonitor=false',
    '-c', 'core.quotePath=false',
    '-c', 'protocol.file.allow=never',
    '-c', 'protocol.ext.allow=never',
    '--no-pager',
  ];
  try {
    const r = await exec(binary, [...opts, ...args], {
      cwd,
      env: environment(network),
      timeout: network ? 20000 : 8500,
      windowsHide: true,
      maxBuffer: 2 * 1024 * 1024,
    });
    return r.stdout;
  } catch (error) {
    const message = String(error.stderr || error.message || 'Git command failed.').trim().slice(0, 1600);
    throw new Problem(422, message);
  }
}

export async function resolveGit(cwd, preferred, local) {
  const candidates = preferred && local ? [preferred, 'git'] : ['git'];
  let issue = '';
  for (const binary of candidates) {
    try {
      const version = trim(await invoke(binary, cwd, ['--version']));
      if (!version.includes('git version')) throw Error('The executable did not identify itself as Git.');
      return {
        available: true,
        binary,
        client: binary === 'git' ? 'Git' : 'Custom Git',
        version,
        diagnostic: binary === 'git'
          ? (issue ? `${issue} Using Git from PATH.` : 'Using standard Git.')
          : 'Using the configured Git executable.',
      };
    } catch {
      if (binary === preferred) issue = 'The configured Git executable could not be started.';
    }
  }
  return {
    available: false,
    client: 'Unavailable',
    diagnostic: 'Git was not found. Install Git for Windows or select a local git executable.',
  };
}

async function initialized(cwd) {
  try {
    const entry = await lstat(path.join(cwd, '.git'));
    return entry.isDirectory() && !entry.isSymbolicLink();
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

export async function repository(cwd, config = {}, local = false) {
  const located = await resolveGit(cwd, config.binary || process.env.EMBER_GIT_BINARY, local);
  const { binary: command, ...basic } = located;
  if (!basic.available || !await initialized(cwd)) {
    return {
      ...basic,
      initialized: false,
      binary: config.binary || '',
      endpoint: config.forgejoUrl || config.endpoint || '',
    };
  }
  const run = args => invoke(command, cwd, args).catch(() => '');
  const [status, branch, branches, log, remote] = await Promise.all([
    run(['status', '--porcelain=v1', '-z', '--untracked-files=all']),
    run(['symbolic-ref', '--quiet', '--short', 'HEAD']),
    run(['for-each-ref', '--format=%(refname:short)', 'refs/heads']),
    run(['log', '-25', '--format=%H%x00%h%x00%s%x00%an%x00%aI%x00']),
    run(['config', '--local', '--get', 'remote.origin.url']),
  ]);
  const changes = [];
  const files = status.split('\0');
  for (let i = 0; i < files.length; i++) {
    const line = files[i];
    if (!line) continue;
    changes.push({ index: line[0], worktree: line[1], path: line.slice(3) });
    if (line[0] === 'R' || line[0] === 'C' || line[1] === 'R' || line[1] === 'C') i++;
  }
  const commits = [];
  const fields = log.replace(/\0\n/g, '\0').split('\0');
  for (let i = 0; i + 4 < fields.length; i += 5) {
    if (fields[i]) {
      commits.push({ id: fields[i], short: fields[i + 1], title: fields[i + 2], author: fields[i + 3], date: fields[i + 4] });
    }
  }
  return {
    ...basic,
    initialized: true,
    binary: config.binary || '',
    endpoint: config.forgejoUrl || config.endpoint || '',
    branch: trim(branch) || 'main',
    branches: trim(branches).split('\n').filter(Boolean),
    changes,
    commits,
    remote: trim(remote),
  };
}

export async function bootRepository(cwd, seed = false, remoteUrl = '') {
  if (!await initialized(cwd)) {
    await invoke('git', cwd, ['init', '-b', 'main']);
  }
  if (remoteUrl) {
    const url = cleanRemote(remoteUrl);
    await invoke('git', cwd, ['config', '--local', 'remote.origin.url', url]);
    await invoke('git', cwd, ['config', '--local', 'remote.origin.fetch', '+refs/heads/*:refs/remotes/origin/*']);
  }
  if (seed) {
    await invoke('git', cwd, ['add', '--', 'project.json', 'artifacts', 'graph.json', 'files']);
    await invoke('git', cwd, ['-c', 'user.name=Ember Workspace', '-c', 'user.email=workspace@localhost', '-c', 'commit.gpgSign=false', 'commit', '-m', 'Initial workspace commit']);
  }
}

export function cleanRemote(value) {
  if (typeof value !== 'string' || value.length > 500 || /[\r\n\0\s]/.test(value)) {
    throw new Problem(422, 'Enter a Git HTTPS or SSH URL.');
  }
  try {
    const url = new URL(value);
    if (['https:', 'http:', 'ssh:'].includes(url.protocol) && url.hostname && !url.password && (url.protocol === 'ssh:' || !url.username)) {
      return url.toString();
    }
  } catch { /* check conventional SSH syntax */ }
  if (/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+:[a-zA-Z0-9._/-]+$/.test(value)) return value;
  throw new Problem(422, 'Use an HTTPS or SSH Git URL, without inline credentials.');
}

const safePath = value => {
  if (typeof value !== 'string' || value.length > 280 || !/^(?:(?:artifacts|files)\/[a-zA-Z0-9_.-]+|project\.json|graph\.json)$/.test(value) || /(?:^|\/)\.\.?$/.test(value)) {
    throw new Problem(422, 'Select a project artifact, graph, or attachment.');
  }
  return `:(literal)${value}`;
};

export async function gitAction(cwd, input, config, local) {
  const resolved = await resolveGit(cwd, config.binary || process.env.EMBER_GIT_BINARY, local);
  if (!resolved.available) throw new Problem(503, resolved.diagnostic);
  const action = input.action;
  const run = (args, network = false) => invoke(resolved.binary, cwd, args, network);

  if (action === 'init') {
    if (!await initialized(cwd)) {
      const entry = await lstat(path.join(cwd, '.git')).catch(e => { if (e.code === 'ENOENT') return null; throw e; });
      if (entry) throw new Problem(422, 'Existing .git must be a regular repository directory.');
      await run(['init', '-b', 'main']);
    }
    return { diagnostic: 'Repository initialized.' };
  }

  if (!await initialized(cwd)) throw new Problem(409, 'Initialize the project repository first.');

  if (action === 'stage') {
    const files = input.paths;
    if (!Array.isArray(files) || !files.length || files.length > 300) throw new Problem(422, 'Select at least one project change to stage.');
    await run(['add', '-A', '--', ...files.map(safePath)]);
    return { diagnostic: 'Selected changes staged.' };
  }

  if (action === 'commit') {
    const message = typeof input.message === 'string' ? input.message.trim() : '';
    if (!message || message.length > 500) throw new Problem(422, 'Enter a commit message (1–500 characters).');
    const author = typeof input.author === 'string' && input.author.trim() ? input.author.trim() : 'Ember Workspace';
    const email = typeof input.email === 'string' && input.email.trim() ? input.email.trim() : 'workspace@localhost';
    if (/[^\p{L}\p{N} ._'\p{Pd}]/u.test(author) || author.length > 90 || !/^[\w.+-]+@[\w.-]+$/.test(email) || email.length > 130) {
      throw new Problem(422, 'Invalid author name or email.');
    }
    return { diagnostic: trim(await run(['-c', `user.name=${author}`, '-c', `user.email=${email}`, '-c', 'commit.gpgSign=false', 'commit', '-m', message])) };
  }

  if (action === 'diff') {
    const file = input.path ? [safePath(input.path)] : [];
    if (input.commit) {
      if (typeof input.commit !== 'string' || !/^[a-f0-9]{7,64}$/.test(input.commit)) throw new Problem(422, 'Invalid commit object ID.');
      return { diff: (await run(['show', '--format=fuller', '--no-ext-diff', '--no-textconv', input.commit, '--', ...file])).slice(0, 60000) };
    }
    const args = ['--no-ext-diff', '--no-textconv'];
    const [a, b] = await Promise.all([
      run(['diff', '--cached', ...args, '--', ...file]),
      run(['diff', ...args, '--', ...file]),
    ]);
    let unknown = '';
    if (!a && !b && input.path) {
      const tracked = await run(['ls-files', '--', ...file]);
      if (!tracked) {
        try {
          await run(['diff', '--no-index', ...args, '--', '/dev/null', input.path]);
        } catch {
          const { readFile } = await import('node:fs/promises');
          const filename = path.join(cwd, input.path);
          const item = await lstat(filename).catch(() => null);
          if ((await lstat(path.dirname(filename)).catch(() => null))?.isDirectory() && item?.isFile() && !item.isSymbolicLink() && item.size < 180000) {
            const text = await readFile(filename, 'utf8');
            if (!text.includes('\0')) unknown = `+++ ${input.path}\n${text.split('\n').map(line => `+${line}`).join('\n')}`;
          }
        }
      }
    }
    return { diff: [a, b, unknown].filter(Boolean).join('\n').slice(0, 60000) };
  }

  if (action === 'remote') {
    const url = cleanRemote(input.remote);
    await run(['config', '--local', 'remote.origin.url', url]);
    await run(['config', '--local', 'remote.origin.fetch', '+refs/heads/*:refs/remotes/origin/*']);
    return { diagnostic: 'Saved origin remote.' };
  }

  if (action === 'test-remote') {
    if (!local) throw new Problem(403, 'Remote network checks are only enabled in local mode.');
    const remote = trim(await run(['config', '--local', '--get', 'remote.origin.url']));
    cleanRemote(remote);
    await run(['ls-remote', '--heads', '--', remote], true);
    return { diagnostic: 'Remote responded over Git.' };
  }

  if (action === 'push') {
    if (!local) throw new Problem(403, 'Git push is only enabled in local mode.');
    const remote = trim(await run(['config', '--local', '--get', 'remote.origin.url']));
    cleanRemote(remote);
    const branch = trim(await run(['symbolic-ref', '--quiet', '--short', 'HEAD'])) || 'main';
    const out = trim(await run(['push', '-u', 'origin', branch], true));
    return { diagnostic: out || `Pushed ${branch} to origin.` };
  }

  if (action === 'pull') {
    if (!local) throw new Problem(403, 'Git pull is only enabled in local mode.');
    const remote = trim(await run(['config', '--local', '--get', 'remote.origin.url']));
    cleanRemote(remote);
    const branch = trim(await run(['symbolic-ref', '--quiet', '--short', 'HEAD'])) || 'main';
    const out = trim(await run(['pull', '--ff-only', 'origin', branch], true));
    return { diagnostic: out || `Pulled ${branch} from origin.` };
  }

  throw new Problem(404, 'Unknown Git operation.');
}
