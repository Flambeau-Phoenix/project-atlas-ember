import * as fs from 'node:fs/promises';
import path from 'node:path';
import { Problem, isProblem } from './schema.mjs';

const cache = new Map();
const cacheMs = 60_000;
const blockedHeaders = new Set(['host', 'content-length', 'authorization', 'user-agent', 'connection', 'transfer-encoding']);

function file(root) {
  return path.join(root, '.ember', 'mcp.json');
}

function slugId(value, fallback) {
  const id = String(value || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-$/, '');
  return id || fallback;
}

function cleanUrl(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Problem(422, 'MCP URL must be an http(s) address without a username or password.');
  return url.toString();
}

function secretMap(value, prior = {}) {
  if (value == null) return { ...prior };
  const rows = Array.isArray(value) ? value : Object.entries(value).map(([name, entry]) => ({ name, value: entry }));
  const next = {};
  for (const row of rows.slice(0, 16)) {
    const name = String(row?.name || '').trim();
    if (!name || !/^[A-Za-z0-9_-]{1,80}$/.test(name)) continue;
    const entry = row?.value == null ? '' : String(row.value);
    if (!entry.trim()) {
      if (prior[name]) next[name] = prior[name];
      continue;
    }
    if (entry.length > 400) throw new Problem(422, 'An MCP secret value is too long.');
    next[name] = entry.trim();
  }
  return next;
}

function headerMap(value, prior = {}) {
  const next = secretMap(value, prior);
  for (const name of Object.keys(next)) if (blockedHeaders.has(name.toLowerCase())) delete next[name];
  return next;
}

function normalize(saved, prior = []) {
  const rows = Array.isArray(saved?.servers) ? saved.servers : [];
  if (rows.length > 12) throw new Problem(422, 'Save at most 12 MCP servers.');
  const previous = new Map(prior.map(item => [item.id, item]));
  const used = new Set();
  return rows.map((item, index) => {
    if (!item || typeof item !== 'object') throw new Problem(422, 'Each MCP server needs a name and a transport.');
    let id = slugId(item.id || item.name, `mcp-${index + 1}`);
    while (used.has(id)) id = slugId(`${id}-2`, `mcp-${index + 1}`);
    used.add(id);
    const transport = item.transport === 'sse' || item.transport === 'stdio' ? item.transport : 'streamable-http';
    const current = previous.get(item.id) || previous.get(id) || {};
    const command = String(item.command || '').trim();
    if (transport === 'stdio' && command && !/^[A-Za-z0-9._+-]+$/.test(command)) throw new Problem(422, 'An stdio MCP command must be a bare executable name.');
    const args = Array.isArray(item.args) ? item.args.map(arg => String(arg)).slice(0, 16) : [];
    if (args.some(arg => /[;&|><`$\n]/.test(arg) || arg.length > 200)) throw new Problem(422, 'An stdio MCP argument is not allowed.');
    const url = transport === 'stdio' ? '' : cleanUrl(item.url);
    if (transport !== 'stdio' && !url) throw new Problem(422, 'An HTTP MCP server needs a URL.');
    return {
      id,
      name: String(item.name || 'MCP server').trim().slice(0, 80) || 'MCP server',
      transport,
      url,
      command,
      args,
      env: Object.hasOwn(item, 'env') ? secretMap(item.env, current.env || {}) : (current.env || {}),
      headers: Object.hasOwn(item, 'headers') ? headerMap(item.headers, current.headers || {}) : (current.headers || {}),
      enabled: item.enabled !== false,
    };
  });
}

export async function readMcpConfig(root) {
  try {
    const record = JSON.parse(await fs.readFile(file(root), 'utf8'));
    return normalize(record);
  } catch (error) {
    if (error?.code === 'ENOENT') return [];
    if (isProblem(error)) throw error;
    throw new Problem(422, 'MCP settings could not be read.');
  }
}

async function connectServer(server, local) {
  const key = `${server.id}\0${server.url || server.command}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < cacheMs) return cached;
  if (server.transport === 'stdio' && !local) {
    const missed = { status: 'error', error: 'stdio MCP servers run only in local mode.', tools: [], client: null, at: Date.now() };
    cache.set(key, missed);
    return missed;
  }
  let client;
  try {
    const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
    client = new Client({ name: 'ember-agent', version: '1.0.0' });
    let transport;
    if (server.transport === 'stdio') {
      const { StdioClientTransport } = await import('@modelcontextprotocol/sdk/client/stdio.js');
      transport = new StdioClientTransport({ command: server.command, args: server.args, env: server.env, stderr: 'ignore' });
    } else if (server.transport === 'sse') {
      const { SSEClientTransport } = await import('@modelcontextprotocol/sdk/client/sse.js');
      transport = new SSEClientTransport(new URL(server.url), { requestInit: { headers: server.headers } });
    } else {
      const { StreamableHTTPClientTransport } = await import('@modelcontextprotocol/sdk/client/streamableHttp.js');
      transport = new StreamableHTTPClientTransport(new URL(server.url), { requestInit: { headers: server.headers } });
    }
    await Promise.race([
      client.connect(transport),
      new Promise((_, reject) => setTimeout(() => reject(new Error('MCP connect timed out')), 8000)),
    ]);
    const listed = await client.listTools();
    const tools = (listed.tools || []).slice(0, 24).map(tool => ({
      serverId: server.id,
      name: String(tool.name || '').slice(0, 80),
      description: String(tool.description || '').slice(0, 300),
      inputSchema: tool.inputSchema && typeof tool.inputSchema === 'object' ? tool.inputSchema : { type: 'object', properties: {} },
    })).filter(tool => tool.name);
    const hit = { status: 'connected', error: '', tools, client, at: Date.now() };
    cache.set(key, hit);
    return hit;
  } catch (error) {
    try { await client?.close?.(); } catch { /* already closed */ }
    const missed = { status: 'error', error: String(error?.message || 'MCP connection failed').slice(0, 240), tools: [], client: null, at: Date.now() };
    cache.set(key, missed);
    return missed;
  }
}

function publicServer(server, state) {
  return {
    id: server.id,
    name: server.name,
    transport: server.transport,
    url: server.url,
    command: server.command,
    args: server.args,
    enabled: server.enabled,
    hasEnv: Object.keys(server.env || {}).length > 0,
    hasHeaders: Object.keys(server.headers || {}).length > 0,
    status: state?.status || 'idle',
    error: state?.error || '',
    toolCount: state?.tools?.length || 0,
  };
}

export async function publicMcp(root, { local = false, connect = true } = {}) {
  const servers = await readMcpConfig(root);
  const rows = [];
  for (const server of servers) {
    if (!server.enabled || !connect) {
      rows.push(publicServer(server, cache.get(`${server.id}\0${server.url || server.command}`)));
      continue;
    }
    rows.push(publicServer(server, await connectServer(server, local)));
  }
  return { servers: rows };
}

export async function saveMcpConfig(root, input, options = {}) {
  const prior = await readMcpConfig(root);
  const servers = normalize({ servers: input?.servers }, prior);
  const dest = file(root);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.writeFile(dest, JSON.stringify({ servers }, null, 2), { mode: 0o600 });
  for (const key of [...cache.keys()]) cache.delete(key);
  return publicMcp(root, { ...options, connect: false });
}

export async function loadEnabledTools(root, { local = false } = {}) {
  const servers = (await readMcpConfig(root)).filter(server => server.enabled);
  const tools = [];
  for (const server of servers) {
    const state = await connectServer(server, local);
    for (const tool of state.tools) tools.push(tool);
  }
  return tools.slice(0, 16);
}

export async function callMcpTool(root, serverId, toolName, args, { local = false } = {}) {
  const server = (await readMcpConfig(root)).find(item => item.id === serverId && item.enabled);
  if (!server) return { error: `MCP server ${serverId} is not enabled.` };
  const state = await connectServer(server, local);
  if (!state.client) return { error: state.error || `MCP server ${serverId} is not connected.` };
  try {
    const result = await state.client.callTool({ name: toolName, arguments: args && typeof args === 'object' ? args : {} });
    const text = Array.isArray(result?.content) ? result.content.map(part => part?.text || '').join('\n').slice(0, 4000) : '';
    return { text, isError: Boolean(result?.isError) };
  } catch (error) {
    try { await state.client.close?.(); } catch { /* drop the bad session */ }
    cache.delete(`${server.id}\0${server.url || server.command}`);
    return { error: String(error?.message || 'MCP tool failed').slice(0, 240) };
  }
}
