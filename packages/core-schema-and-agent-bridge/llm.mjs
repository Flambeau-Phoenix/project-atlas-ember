import { Problem, isProblem } from './schema.mjs';
import { DEFAULT_LLM_BASE_URL, DEFAULT_LLM_MODEL } from './chat.mjs';

const docks = new Set(['hidden', 'bubble', 'open']);
const blockedHeaders = new Set(['host', 'content-length', 'authorization', 'user-agent', 'connection', 'transfer-encoding', 'keep-alive', 'te', 'trailer', 'upgrade']);
export const AGENT_USER_AGENT = 'pm-workspace-agent/1.0';

function storedHeaders(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const headers = {};
  for (const [name, entry] of Object.entries(value)) {
    if (!/^[A-Za-z0-9-]{1,80}$/.test(name) || blockedHeaders.has(name.toLowerCase())) continue;
    if (typeof entry === 'string' && entry.trim()) headers[name] = entry.trim().slice(0, 400);
  }
  return headers;
}

function mergeHeaders(prior = {}, input) {
  if (input == null) return { ...prior };
  const rows = Array.isArray(input) ? input : Object.entries(input).map(([name, value]) => ({ name, value }));
  const next = {};
  for (const row of rows.slice(0, 16)) {
    const name = String(row?.name || '').trim();
    if (!/^[A-Za-z0-9-]{1,80}$/.test(name) || blockedHeaders.has(name.toLowerCase())) continue;
    const value = row?.value == null ? '' : String(row.value);
    if (!value.trim()) {
      if (prior[name]) next[name] = prior[name];
      continue;
    }
    if (value.length > 400) throw new Problem(422, 'A provider header value is too long.');
    next[name] = value.trim();
  }
  return next;
}

function hostOf(baseUrl) {
  try { return new URL(baseUrl).hostname.toLowerCase(); } catch { return ''; }
}

function slugId(value, fallback) {
  const id = String(value || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-$/, '');
  return id || fallback;
}

function cleanUrl(raw) {
  const value = String(raw || '').trim().replace(/\/+$/, '');
  if (!value) throw new Problem(422, 'Enter the provider base URL, including /v1 when the host uses it.');
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw Error('invalid');
    return url.origin + url.pathname.replace(/\/+$/, '');
  } catch (error) {
    if (isProblem(error)) throw error;
    throw new Problem(422, 'Provider URL must be an absolute http or https URL.');
  }
}

function storedProviders(saved) {
  return Array.isArray(saved.llmProviders) ? saved.llmProviders.filter(item => item && typeof item.id === 'string' && typeof item.baseUrl === 'string') : [];
}

function storedRoutes(saved) {
  return Array.isArray(saved.llmRoutes) ? saved.llmRoutes.filter(item => item && typeof item.id === 'string' && typeof item.providerId === 'string' && typeof item.model === 'string') : [];
}

function cleanModelList(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(item => (typeof item === 'string' ? item.trim().slice(0, 120) : '')).filter(Boolean))].slice(0, 200);
}

export function llmDirectory(saved = {}) {
  const legacyUrl = typeof saved.llmBaseUrl === 'string' && saved.llmBaseUrl ? String(saved.llmBaseUrl).replace(/\/+$/, '') : DEFAULT_LLM_BASE_URL;
  const legacyModel = typeof saved.llmModel === 'string' && saved.llmModel ? saved.llmModel : DEFAULT_LLM_MODEL;
  const legacyKey = typeof saved.llmApiKey === 'string' ? saved.llmApiKey : '';
  let providers = storedProviders(saved).map(item => ({
    id: item.id,
    name: String(item.name || 'Provider'),
    baseUrl: String(item.baseUrl).replace(/\/+$/, ''),
    apiKey: typeof item.apiKey === 'string' ? item.apiKey : '',
    headers: storedHeaders(item.headers),
    sendSessionHeader: item.sendSessionHeader === true,
    resolvedModels: cleanModelList(item.resolvedModels),
    resolvedAt: typeof item.resolvedAt === 'string' ? item.resolvedAt : '',
  }));
  let routes = storedRoutes(saved).map(item => ({ id: item.id, label: String(item.label || item.model), providerId: item.providerId, model: item.model }));
  if (!providers.length) {
    providers = [{ id: 'local', name: 'Local', baseUrl: legacyUrl, apiKey: legacyKey, headers: {}, sendSessionHeader: false, resolvedModels: [], resolvedAt: '' }];
    routes = [{ id: 'local-model', label: legacyModel, providerId: 'local', model: legacyModel }];
  }
  routes = routes.filter(route => providers.some(provider => provider.id === route.providerId));
  if (!routes.length) routes = [{ id: 'local-model', label: legacyModel, providerId: providers[0].id, model: legacyModel }];
  const activeRouteId = routes.some(route => route.id === saved.activeRouteId) ? saved.activeRouteId : routes[0].id;
  const chatDock = docks.has(saved.chatDock) ? saved.chatDock : 'bubble';
  const active = routes.find(route => route.id === activeRouteId);
  const provider = providers.find(item => item.id === active.providerId) || providers[0];
  return { providers, routes, activeRouteId, chatDock, llmBaseUrl: provider.baseUrl, llmModel: active.model, llmApiKey: provider.apiKey || '' };
}

export function publicLlm(saved = {}) {
  const dir = llmDirectory(saved);
  return {
    llmProviders: dir.providers.map(item => ({
      id: item.id,
      name: item.name,
      baseUrl: item.baseUrl,
      hasApiKey: Boolean(item.apiKey.trim()),
      models: dir.routes.filter(route => route.providerId === item.id).map(route => route.model),
      resolvedModels: item.resolvedModels || [],
      resolvedAt: item.resolvedAt || '',
      isDefault: item.id === (dir.providers.find(provider => provider.id === dir.routes.find(route => route.id === dir.activeRouteId)?.providerId) || dir.providers[0]).id,
      headerNames: Object.keys(item.headers || {}),
      sendSessionHeader: Boolean(item.sendSessionHeader),
    })),
    llmRoutes: dir.routes.map(item => ({ id: item.id, label: item.label, providerId: item.providerId, model: item.model })),
    activeRouteId: dir.activeRouteId,
    chatDock: dir.chatDock,
    llmBaseUrl: dir.llmBaseUrl,
    llmModel: dir.llmModel,
    hasLlmApiKey: Boolean(dir.llmApiKey.trim()),
  };
}

export function resolveRoute(saved = {}, routeId) {
  const dir = llmDirectory(saved);
  const route = dir.routes.find(item => item.id === routeId) || dir.routes.find(item => item.id === dir.activeRouteId);
  const provider = dir.providers.find(item => item.id === route.providerId) || dir.providers[0];
  return {
    routeId: route.id,
    llmBaseUrl: provider.baseUrl,
    llmModel: route.model,
    llmApiKey: provider.apiKey || '',
    headers: provider.headers || {},
    sendSessionHeader: Boolean(provider.sendSessionHeader),
  };
}

export function applyLlm(next, input) {
  const current = llmDirectory(next);
  let providers = current.providers.map(item => ({ ...item }));
  let routes = current.routes.map(item => ({ ...item }));
  let activeRouteId = current.activeRouteId;
  let chatDock = current.chatDock;

  if (Object.hasOwn(input, 'llmProviders')) {
    if (!Array.isArray(input.llmProviders) || !input.llmProviders.length) throw new Problem(422, 'Save at least one model provider.');
    if (input.llmProviders.length > 12) throw new Problem(422, 'Save at most 12 providers.');
    const previous = new Map(providers.map(item => [item.id, item]));
    const used = new Set();
    providers = input.llmProviders.map((item, index) => {
      if (!item || typeof item !== 'object') throw new Problem(422, 'Each provider needs a name and a URL.');
      let id = slugId(item.id || item.name, `provider-${index + 1}`);
      while (used.has(id)) id = slugId(`${id}-${used.size + 1}`, `provider-${index + 1}`);
      used.add(id);
      const name = String(item.name || 'Provider').trim().slice(0, 80) || 'Provider';
      const baseUrl = cleanUrl(item.baseUrl);
      const prior = previous.get(item.id) || previous.get(id);
      let apiKey = prior?.apiKey || '';
      if (item.apiKey === null) apiKey = '';
      else if (typeof item.apiKey === 'string' && item.apiKey.trim()) {
        const key = item.apiKey.trim();
        if (key.length > 400) throw new Problem(422, 'Provider API key is too long.');
        apiKey = key;
      }
      const headers = Object.hasOwn(item, 'headers') ? mergeHeaders(prior?.headers || {}, item.headers) : (prior?.headers || {});
      const sendSessionHeader = Object.hasOwn(item, 'sendSessionHeader') ? item.sendSessionHeader === true : Boolean(prior?.sendSessionHeader);
      const sameUrl = prior && prior.baseUrl === baseUrl;
      const resolvedModels = Object.hasOwn(item, 'resolvedModels')
        ? cleanModelList(item.resolvedModels)
        : sameUrl
          ? cleanModelList(prior.resolvedModels)
          : [];
      const resolvedAt = Object.hasOwn(item, 'resolvedAt')
        ? String(item.resolvedAt || '')
        : sameUrl
          ? String(prior.resolvedAt || '')
          : '';
      return { id, name, baseUrl, apiKey, headers, sendSessionHeader, resolvedModels, resolvedAt };
    });
  }

  if (Object.hasOwn(input, 'llmRoutes')) {
    if (!Array.isArray(input.llmRoutes)) throw new Problem(422, 'Routes must be a list.');
    if (input.llmRoutes.length > 24) throw new Problem(422, 'Save at most 24 model routes.');
    const ids = new Set(providers.map(item => item.id));
    const used = new Set();
    routes = input.llmRoutes.map((item, index) => {
      if (!item || typeof item !== 'object') throw new Problem(422, 'Each route needs a provider and a model.');
      if (!ids.has(item.providerId)) throw new Problem(422, 'A route points at a provider that is not saved.');
      const model = String(item.model || '').trim().slice(0, 120);
      if (!model) throw new Problem(422, 'Each route needs a model id.');
      let id = slugId(item.id || item.label || model, `route-${index + 1}`);
      while (used.has(id)) id = slugId(`${id}-${used.size + 1}`, `route-${index + 1}`);
      used.add(id);
      const label = String(item.label || model).trim().slice(0, 80) || model;
      return { id, label, providerId: item.providerId, model };
    });
    if (!routes.length) throw new Problem(422, 'Keep at least one model route.');
  } else {
    routes = routes.filter(route => providers.some(item => item.id === route.providerId));
    if (!routes.length) routes = [{ id: 'default-route', label: providers[0].name, providerId: providers[0].id, model: DEFAULT_LLM_MODEL }];
  }

  if (Object.hasOwn(input, 'activeRouteId')) {
    if (typeof input.activeRouteId !== 'string' || !routes.some(route => route.id === input.activeRouteId)) throw new Problem(422, 'Choose a saved model route.');
    activeRouteId = input.activeRouteId;
  } else if (!routes.some(route => route.id === activeRouteId)) activeRouteId = routes[0].id;

  if (Object.hasOwn(input, 'chatDock')) {
    if (!docks.has(input.chatDock)) throw new Problem(422, 'Chat dock must be hidden, bubble, or open.');
    chatDock = input.chatDock;
  }

  const active = () => routes.find(route => route.id === activeRouteId) || routes[0];
  if (Object.hasOwn(input, 'llmBaseUrl') && !Object.hasOwn(input, 'llmProviders')) {
    const url = typeof input.llmBaseUrl === 'string' && input.llmBaseUrl.trim() ? cleanUrl(input.llmBaseUrl) : DEFAULT_LLM_BASE_URL;
    const provider = providers.find(item => item.id === active().providerId);
    if (provider) provider.baseUrl = url;
  }
  if (Object.hasOwn(input, 'llmModel') && !Object.hasOwn(input, 'llmRoutes')) {
    const model = String(input.llmModel || '').trim().slice(0, 120) || DEFAULT_LLM_MODEL;
    const route = active();
    route.model = model;
    route.label = model;
  }
  if (Object.hasOwn(input, 'llmApiKey') && !Object.hasOwn(input, 'llmProviders')) {
    const key = typeof input.llmApiKey === 'string' ? input.llmApiKey.trim() : '';
    if (key.length > 400) throw new Problem(422, 'LLM API key is too long.');
    const provider = providers.find(item => item.id === active().providerId);
    if (provider) provider.apiKey = key;
  }

  const chosen = active();
  const provider = providers.find(item => item.id === chosen.providerId) || providers[0];
  next.llmProviders = providers;
  next.llmRoutes = routes;
  next.activeRouteId = chosen.id;
  next.chatDock = chatDock;
  next.llmBaseUrl = provider.baseUrl;
  next.llmModel = chosen.model;
  next.llmApiKey = provider.apiKey || '';
}

export async function listProviderModels(saved, providerId) {
  const dir = llmDirectory(saved);
  const provider = dir.providers.find(item => item.id === providerId);
  if (!provider) throw new Problem(404, 'Provider not found.');
  const headers = requestHeaders(provider, { threadId: sessionRequired(provider) ? 'model-list' : '' });
  let response;
  try {
    response = await fetch(`${provider.baseUrl}/models`, { headers, signal: AbortSignal.timeout(12000) });
  } catch (error) {
    throw new Problem(502, `Could not reach ${provider.baseUrl}: ${error?.message || 'connection failed'}.`);
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Problem(502, body?.error?.message || body?.message || `Model list returned HTTP ${response.status}.`);
  const rows = Array.isArray(body.data) ? body.data : Array.isArray(body.models) ? body.models : [];
  const models = [...new Set(rows.map(row => (typeof row === 'string' ? row : row?.id || row?.name || row?.model)).filter(id => typeof id === 'string' && id.trim()))].slice(0, 200);
  return { providerId: provider.id, models };
}

export function recordResolvedModels(saved, providerId, models) {
  const dir = llmDirectory(saved);
  const resolvedAt = new Date().toISOString();
  const clean = cleanModelList(models);
  const providers = dir.providers.map(item =>
    item.id === providerId ? { ...item, resolvedModels: clean, resolvedAt } : item
  );
  return {
    next: { ...saved, llmProviders: providers, llmRoutes: dir.routes, activeRouteId: dir.activeRouteId, chatDock: dir.chatDock },
    resolvedAt,
  };
}

export function sessionRequired(route = {}) {
  const host = hostOf(route.baseUrl || route.llmBaseUrl || '');
  return Boolean(route.sendSessionHeader) || host === 'opencode.ai' || host.endsWith('.opencode.ai');
}

export function requestHeaders(provider, { threadId = '' } = {}) {
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'User-Agent': AGENT_USER_AGENT,
  };
  if (provider.apiKey) headers.Authorization = `Bearer ${provider.apiKey}`;
  for (const [name, value] of Object.entries(provider.headers || {})) {
    if (blockedHeaders.has(name.toLowerCase()) || typeof value !== 'string' || !value) continue;
    headers[name] = value;
  }
  if (sessionRequired(provider)) {
    const session = String(threadId || '').trim();
    if (!session) throw new Problem(422, 'This route needs a thread id for x-opencode-session.');
    headers['x-opencode-session'] = session.slice(0, 80);
  }
  return headers;
}
