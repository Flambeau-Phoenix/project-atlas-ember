import * as fs from 'node:fs/promises';
import path from 'node:path';
import { Problem } from './schema.mjs';

const maxFacts = 40;
const categories = new Set(['preference', 'decision', 'context', 'convention']);

function file(root, projectId) {
  return path.join(root, '.ember', 'memory', `${projectId}.json`);
}

function categoryOf(value) {
  return categories.has(value) ? value : 'context';
}

function clean(facts) {
  if (!Array.isArray(facts)) return [];
  return facts.filter(item => item && typeof item.text === 'string' && item.text.trim()).slice(-maxFacts).map(item => ({
    id: String(item.id || '').slice(0, 40) || `fact-${Math.random().toString(36).slice(2, 8)}`,
    text: item.text.trim().replace(/\s+/g, ' ').slice(0, 280),
    category: categoryOf(item.category),
    at: typeof item.at === 'string' ? item.at : new Date().toISOString(),
  }));
}

async function writeFacts(root, projectId, facts) {
  const next = clean(facts);
  const dest = file(root, projectId);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.writeFile(dest, JSON.stringify({ facts: next }, null, 2), { mode: 0o600 });
  return next;
}

export async function readMemory(root, projectId) {
  try {
    const record = JSON.parse(await fs.readFile(file(root, projectId), 'utf8'));
    return clean(record.facts);
  } catch (error) {
    if (error?.code === 'ENOENT') return [];
    throw new Problem(422, 'Project memory could not be read.');
  }
}

export function memoryBrief(facts) {
  return facts.slice(-12).map(item => `- [${item.category}] ${item.text}`).join('\n').slice(0, 1500);
}

export async function rememberFact(root, projectId, text, category = 'context') {
  const fact = String(text || '').trim().replace(/\s+/g, ' ').slice(0, 280);
  if (!fact) throw new Problem(422, 'Memory needs a short fact.');
  const facts = await readMemory(root, projectId);
  if (facts.some(item => item.text === fact)) return facts;
  return writeFacts(root, projectId, [...facts, { id: `fact-${Date.now().toString(36)}`, text: fact, category: categoryOf(category), at: new Date().toISOString() }]);
}

export async function reviseFact(root, projectId, factId, text, category) {
  const id = String(factId || '').trim();
  const fact = String(text || '').trim().replace(/\s+/g, ' ').slice(0, 280);
  if (!id || !fact) throw new Problem(422, 'Editing a memory fact needs an id and text.');
  const facts = await readMemory(root, projectId);
  if (!facts.some(item => item.id === id)) throw new Problem(404, 'Memory fact not found.');
  return writeFacts(root, projectId, facts.map(item => item.id === id ? { ...item, text: fact, category: category ? categoryOf(category) : item.category, at: new Date().toISOString() } : item));
}

export async function forgetFact(root, projectId, factId) {
  const id = String(factId || '').trim();
  if (!id) throw new Problem(422, 'A memory fact id is required.');
  const facts = await readMemory(root, projectId);
  return writeFacts(root, projectId, facts.filter(item => item.id !== id));
}
