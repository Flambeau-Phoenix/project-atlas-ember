import * as fs from 'node:fs/promises';
import path from 'node:path';
import { Problem } from './schema.mjs';

const fileLimit = 512 * 1024;
const maxThreads = 40;
const maxMessages = 200;

function slugId(value, fallback) {
  const id = String(value || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-$/, '');
  return id || fallback;
}

function folder(root, projectId) {
  return path.join(root, '.ember', 'threads', projectId);
}

function cleanMessages(messages) {
  if (!Array.isArray(messages)) return [];
  return messages.slice(-maxMessages).filter(item => item && (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string').map(item => ({
    id: String(item.id || '').slice(0, 80) || `m-${Math.random().toString(36).slice(2, 10)}`,
    role: item.role,
    content: item.content.slice(0, 16000),
    createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
    toolCalls: Array.isArray(item.toolCalls) ? item.toolCalls.slice(0, 16).map(call => ({
      name: String(call?.name || 'tool').slice(0, 80),
      summary: String(call?.summary || '').slice(0, 240),
      ok: call?.ok !== false,
    })) : [],
  }));
}

function togglesOf(record) {
  const value = record?.toggles && typeof record.toggles === 'object' ? record.toggles : {};
  const skillIds = Array.isArray(value.skillIds) ? [...new Set(value.skillIds.map(id => String(id || '').slice(0, 48)).filter(Boolean))].slice(0, 8) : [];
  return {
    skills: value.skills !== false,
    mcp: value.mcp === true,
    memory: value.memory !== false,
    skillIds,
  };
}

function card(record) {
  const messages = cleanMessages(record.messages);
  const last = [...messages].reverse().find(item => item.content.trim());
  return {
    id: record.id,
    title: String(record.title || 'New thread').slice(0, 120),
    updatedAt: record.updatedAt,
    preview: last ? last.content.replace(/\s+/g, ' ').slice(0, 160) : 'Empty thread',
    pinned: record.pinned === true,
    toggles: togglesOf(record),
  };
}

async function readRecord(file) {
  const raw = await fs.readFile(file, 'utf8');
  const record = JSON.parse(raw);
  if (!record || typeof record.id !== 'string') throw new Problem(422, 'That thread file is not valid.');
  return record;
}

export async function listThreads(root, projectId) {
  const dir = folder(root, projectId);
  let names = [];
  try { names = await fs.readdir(dir); } catch (error) { if (error?.code !== 'ENOENT') throw error; }
  const cards = [];
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    try { cards.push(card(await readRecord(path.join(dir, name)))); } catch { /* skip a damaged thread */ }
  }
  return cards.sort((a, b) => Number(b.pinned === true) - Number(a.pinned === true) || String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

export async function readThread(root, projectId, threadId) {
  const file = path.join(folder(root, projectId), `${threadId}.json`);
  let record;
  try { record = await readRecord(file); }
  catch (error) { if (error?.code === 'ENOENT') throw new Problem(404, 'Thread not found.'); throw error; }
  const messages = cleanMessages(record.messages);
  return { ...card({ ...record, messages }), createdAt: record.createdAt, messages };
}

export async function createThread(root, projectId, input = {}) {
  const dir = folder(root, projectId);
  await fs.mkdir(dir, { recursive: true });
  const existing = await listThreads(root, projectId);
  if (existing.length >= maxThreads) throw new Problem(422, 'This project already has 40 threads. Remove one before starting another.');
  const now = new Date().toISOString();
  let id = slugId(input.id || input.title, `thread-${Date.now().toString(36)}`);
  const taken = new Set(existing.map(item => item.id));
  while (taken.has(id)) id = slugId(`${id}-2`, `thread-${Date.now().toString(36)}`);
  const record = { id, title: String(input.title || 'New thread').trim().slice(0, 120) || 'New thread', createdAt: now, updatedAt: now, pinned: false, toggles: togglesOf({}), messages: [] };
  const file = path.join(dir, `${id}.json`);
  const body = JSON.stringify(record, null, 2);
  if (Buffer.byteLength(body) > fileLimit) throw new Problem(413, 'Thread is too large.');
  await fs.writeFile(file, body, { mode: 0o600 });
  return { ...card(record), messages: [] };
}

export async function saveThread(root, projectId, threadId, input = {}) {
  const current = await readThread(root, projectId, threadId);
  const messages = Object.hasOwn(input, 'messages') ? cleanMessages(input.messages) : current.messages;
  const title = typeof input.title === 'string' && input.title.trim() ? input.title.trim().slice(0, 120) : current.title;
  const record = {
    id: threadId,
    title,
    createdAt: current.createdAt || current.updatedAt,
    updatedAt: new Date().toISOString(),
    pinned: Object.hasOwn(input, 'pinned') ? input.pinned === true : current.pinned === true,
    toggles: Object.hasOwn(input, 'toggles') ? togglesOf(input) : togglesOf(current),
    messages,
  };
  const body = JSON.stringify(record, null, 2);
  if (Buffer.byteLength(body) > fileLimit) throw new Problem(413, 'Thread is too large.');
  await fs.writeFile(path.join(folder(root, projectId), `${threadId}.json`), body, { mode: 0o600 });
  return { ...card(record), messages };
}

export async function deleteThread(root, projectId, threadId) {
  const file = path.join(folder(root, projectId), `${threadId}.json`);
  try { await fs.unlink(file); } catch (error) { if (error?.code !== 'ENOENT') throw error; }
  return { id: threadId, deleted: true };
}
