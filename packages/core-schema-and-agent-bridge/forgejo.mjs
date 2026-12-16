import { Problem } from './schema.mjs';

export const DEFAULT_FORGEJO_URL = '';
export const DEFAULT_HUB_URL = '';

function normalizeBaseUrl(raw) {
  const value = String(raw || '').trim().replace(/\/+$/, '');
  if (!value) return '';
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      throw Error('invalid');
    }
    return url.origin + url.pathname.replace(/\/+$/, '');
  } catch {
    throw new Problem(422, 'Enter a valid HTTP or HTTPS Forgejo URL.');
  }
}

export function cleanForgejoUrl(raw) {
  return normalizeBaseUrl(raw || DEFAULT_FORGEJO_URL);
}

export async function listForgejoRepos({ forgejoUrl, forgejoToken, query = '', limit = 40 } = {}) {
  const base = normalizeBaseUrl(forgejoUrl || DEFAULT_FORGEJO_URL);
  if (!base) return { connected: false, baseUrl: '', repos: [], error: 'Forgejo URL not configured.' };
  const headers = { Accept: 'application/json' };
  if (forgejoToken) headers.Authorization = `token ${forgejoToken}`;
  const params = new URLSearchParams({ limit: String(Math.min(100, Math.max(1, limit))), sort: 'updated', order: 'desc' });
  if (query.trim()) params.set('q', query.trim());

  const endpoint = forgejoToken && !query.trim()
    ? `${base}/api/v1/user/repos?limit=${params.get('limit')}`
    : `${base}/api/v1/repos/search?${params.toString()}`;

  try {
    const res = await fetch(endpoint, { headers, signal: AbortSignal.timeout(5500) });
    if (!res.ok) {
      return { connected: false, baseUrl: base, repos: [], error: `Forgejo responded HTTP ${res.status}.` };
    }
    const payload = await res.json();
    const rawList = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];
    const repos = rawList.map(r => ({
      id: r.id,
      name: String(r.name || ''),
      fullName: String(r.full_name || r.name || ''),
      owner: String(r.owner?.login || r.owner?.username || ''),
      description: String(r.description || ''),
      htmlUrl: String(r.html_url || `${base}/${r.full_name}`),
      sshUrl: String(r.ssh_url || ''),
      cloneUrl: String(r.clone_url || ''),
      defaultBranch: String(r.default_branch || 'main'),
      private: Boolean(r.private),
      updatedAt: String(r.updated_at || r.created_at || ''),
      stars: Number(r.stars_count || 0),
      openIssues: Number(r.open_issues_count || 0),
    }));
    return { connected: true, baseUrl: base, repos };
  } catch (err) {
    return {
      connected: false,
      baseUrl: base,
      repos: [],
      error: err?.name === 'TimeoutError' ? 'Forgejo request timed out.' : 'Could not reach Forgejo server.',
    };
  }
}

export async function createForgejoRepo({ forgejoUrl, forgejoToken, name, description = '', isPrivate = true } = {}) {
  const base = normalizeBaseUrl(forgejoUrl || DEFAULT_FORGEJO_URL);
  if (!base) {
    throw new Problem(400, 'Configure a Forgejo URL in Workspace Settings before creating repositories remotely.');
  }
  if (!forgejoToken) {
    throw new Problem(400, 'Add a Forgejo API token in Workspace Settings before creating repositories remotely.');
  }
  const cleanName = String(name || '').trim();
  if (!cleanName || !/^[a-zA-Z0-9._-]{1,100}$/.test(cleanName)) {
    throw new Problem(422, 'Repository name must use letters, numbers, dots, hyphens, or underscores.');
  }
  const res = await fetch(`${base}/api/v1/user/repos`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `token ${forgejoToken}`,
    },
    body: JSON.stringify({
      name: cleanName,
      description: String(description || '').slice(0, 500),
      private: Boolean(isPrivate),
      auto_init: false,
      default_branch: 'main',
    }),
    signal: AbortSignal.timeout(8000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Problem(res.status === 409 ? 409 : 422, body?.message || `Forgejo returned HTTP ${res.status}.`);
  }
  return {
    id: body.id,
    name: String(body.name || cleanName),
    fullName: String(body.full_name || cleanName),
    owner: String(body.owner?.login || ''),
    description: String(body.description || ''),
    htmlUrl: String(body.html_url || `${base}/${body.full_name}`),
    sshUrl: String(body.ssh_url || ''),
    cloneUrl: String(body.clone_url || ''),
    defaultBranch: String(body.default_branch || 'main'),
    private: Boolean(body.private),
    updatedAt: String(body.updated_at || new Date().toISOString()),
  };
}
