import { Problem } from './schema.mjs';

export const DEFAULT_HINDSIGHT_API_URL = '';
export const DEFAULT_HINDSIGHT_UI_URL = '';

function cleanUrl(raw, fallback) {
  const value = String(raw || fallback || '').trim().replace(/\/+$/, '');
  if (!value) return '';
  try {
    const u = new URL(value);
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) throw Error('invalid');
    return u.origin + u.pathname.replace(/\/+$/, '');
  } catch {
    throw new Problem(422, 'Enter a valid HTTP or HTTPS Hindsight URL.');
  }
}

export async function listHindsightBanks({ apiUrl, uiUrl, token } = {}) {
  const base = cleanUrl(apiUrl, DEFAULT_HINDSIGHT_API_URL);
  const controlUrl = cleanUrl(uiUrl, DEFAULT_HINDSIGHT_UI_URL);
  if (!base) {
    return { connected: false, apiUrl: '', controlUrl, needsToken: true, banks: [], error: 'Configure a Hindsight API URL and token in Settings to list banks live.' };
  }
  if (!token) {
    return { connected: false, apiUrl: base, controlUrl, needsToken: true, banks: [], error: 'Add a Hindsight API key in Settings to list banks live, or open the Control Plane.' };
  }
  try {
    const res = await fetch(`${base}/v1/default/banks`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      return { connected: false, apiUrl: base, controlUrl, needsToken: res.status === 401 || res.status === 403, banks: [], error: `Hindsight responded HTTP ${res.status}.` };
    }
    const payload = await res.json();
    const list = Array.isArray(payload) ? payload : Array.isArray(payload?.banks) ? payload.banks : Array.isArray(payload?.items) ? payload.items : [];
    const banks = list.map(b => ({
      bankId: String(b.bank_id || b.id || b.name || ''),
      name: String(b.name || b.bank_id || b.id || ''),
      mission: String(b.mission || b.description || ''),
    })).filter(b => b.bankId);
    return { connected: true, apiUrl: base, controlUrl, needsToken: false, banks };
  } catch (err) {
    return { connected: false, apiUrl: base, controlUrl, needsToken: false, banks: [], error: err?.name === 'TimeoutError' ? 'Hindsight request timed out.' : 'Could not reach Hindsight API.' };
  }
}

export async function createHindsightBank({ apiUrl, token, bankId, name, mission = '' } = {}) {
  const base = cleanUrl(apiUrl, DEFAULT_HINDSIGHT_API_URL);
  if (!base) throw new Problem(400, 'Configure a Hindsight API URL in Workspace Settings before creating a bank.');
  if (!token) throw new Problem(400, 'Add a Hindsight API key in Workspace Settings before creating a bank.');
  const id = String(bankId || '').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!id) throw new Problem(422, 'Enter a valid bank ID.');
  const res = await fetch(`${base}/v1/default/banks/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name: String(name || id), mission: String(mission || `Engineering memory bank for ${id}`) }),
    signal: AbortSignal.timeout(7000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Problem(422, body?.detail || body?.message || `Hindsight returned HTTP ${res.status}.`);
  return { bankId: id, name: String(name || id), mission };
}

export async function retainHindsight({ apiUrl, token, bankId, documentId, content, tags = [], metadata = {} } = {}) {
  const base = cleanUrl(apiUrl, DEFAULT_HINDSIGHT_API_URL);
  if (!token || !bankId || !base) return { retained: false, reason: 'Hindsight is not configured.' };
  const id = String(documentId || '').trim();
  const text = String(content || '').trim();
  if (!id || !text) return { retained: false, reason: 'Nothing to retain.' };
  try {
    const res = await fetch(`${base}/v1/default/banks/${encodeURIComponent(bankId)}/memories`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        items: [{ content: text.slice(0, 16000), document_id: id, tags, metadata }],
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return { retained: false, bankId, documentId: id, error: `Hindsight responded HTTP ${res.status}.` };
    return { retained: true, bankId, documentId: id };
  } catch (err) {
    return { retained: false, bankId, documentId: id, error: err?.name === 'TimeoutError' ? 'Hindsight request timed out.' : 'Could not reach Hindsight.' };
  }
}
