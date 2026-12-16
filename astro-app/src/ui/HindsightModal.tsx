'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowUpRight, Brain, Copy, Plus, RefreshCw, Search } from 'lucide-react';
import type {
  HindsightBanksResult,
  Project,
  WorkspaceSettings,
} from '../../../packages/core-schema-and-agent-bridge/types';
import {
  ForgeAnimatedList,
  ForgeIconButton,
  ForgeSpecularButton,
  ForgeTerminal,
} from './forge';
import { api, copyText, message, Modal, request } from './kit';

type Props = {
  project: Project | null;
  settings: WorkspaceSettings;
  local: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
  onNotify: (text: string) => void;
};

export function HindsightModal({ project, settings, local, onClose, onOpenSettings, onNotify }: Props) {
  const [data, setData] = useState<HindsightBanksResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [bankQuery, setBankQuery] = useState('');
  const [bankId, setBankId] = useState(project?.id || '');
  const [mission, setMission] = useState(project ? `Engineering memory bank for ${project.title}` : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await request<HindsightBanksResult>(`${api}/hindsight/banks`));
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      void load();
    });
    return () => cancelAnimationFrame(raf);
  }, [load]);

  async function createBank(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await request(`${api}/hindsight/banks`, { method: 'POST', data: { bankId, name: bankId, mission } });
      onNotify(`Created Hindsight bank "${bankId}"`);
      await load();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  const targetBank = project?.id || bankId || 'triage';
  const controlUrl = data?.controlUrl || settings.hindsightControlUrl || '';
  const recallSnippet = `Use Hindsight MCP: recall(bank_id="${targetBank}", query="architecture decisions and current status")`;

  const filteredBanks = useMemo(() => {
    const q = bankQuery.trim().toLowerCase();
    const list = data?.banks || [];
    if (!q) return list;
    return list.filter((b) => `${b.bankId} ${b.mission}`.toLowerCase().includes(q));
  }, [data?.banks, bankQuery]);

  return (
    <Modal title="Quick Hindsight Memory Bank" kicker="HINDSIGHT · PERSISTENT MEMORY" wide onClose={onClose}>
      <div className="forge-stack">
        <div className="forge-surface-card forge-row-between">
          <div>
            <strong style={{ display: 'block', fontSize: 13.5 }}>Hindsight Control Plane</strong>
            <small className="forge-muted">
              Browse memory banks, mental models, and documents. Distinct from Ember&rsquo;s local project records.
            </small>
          </div>
          {controlUrl ? (
            <a href={controlUrl} target="_blank" rel="noreferrer" className="forge-btn" data-variant="primary" data-size="sm">
              <span className="forge-btn-content">
                <Brain size={14} /> Open Control Plane <ArrowUpRight size={13} />
              </span>
            </a>
          ) : (
            <ForgeSpecularButton variant="secondary" size="sm" onClick={onOpenSettings}>
              Configure URL
            </ForgeSpecularButton>
          )}
        </div>

        <ForgeTerminal
          title={`AGENT RECALL SNIPPET · BANK "${targetBank}"`}
          command={recallSnippet}
          onCopied={() => onNotify(`Copied Hindsight prompt for "${targetBank}"`)}
        />

        {error ? (
          <div className="notice error" role="alert">
            {error}
          </div>
        ) : null}

        <div className="forge-surface-card forge-stack" style={{ gap: 10 }}>
          <div className="forge-row-between">
            <span className="forge-kicker">CONFIGURED BANKS</span>
            <div className="forge-row" style={{ gap: 6 }}>
              {data?.needsToken ? (
                <ForgeSpecularButton variant="ghost" size="sm" onClick={onOpenSettings}>
                  Add API key in Settings
                </ForgeSpecularButton>
              ) : null}
              <ForgeIconButton label="Refresh banks" size="sm" disabled={loading} onClick={() => void load()}>
                <RefreshCw size={13} className={loading ? 'forge-spin' : ''} />
              </ForgeIconButton>
            </div>
          </div>

          {data?.connected && data.banks.length > 3 ? (
            <label className="forge-search-bar" style={{ height: 32, minWidth: 0 }}>
              <Search size={13} />
              <input
                value={bankQuery}
                onChange={(e) => setBankQuery(e.target.value)}
                placeholder="Filter configured banks…"
                aria-label="Filter configured banks"
              />
            </label>
          ) : null}

          <div style={{ maxHeight: 190, overflow: 'auto' }}>
            {loading && !data ? (
              <p className="forge-muted" style={{ fontSize: 12 }}>Checking Hindsight API…</p>
            ) : data?.connected && filteredBanks.length ? (
              <ForgeAnimatedList
                items={filteredBanks.map((b) => ({
                  id: b.bankId,
                  content: (
                    <div className="forge-repo-item">
                      <div className="forge-repo-info">
                        <strong className="forge-mono">{b.bankId}</strong>
                        {b.mission ? <small>{b.mission}</small> : null}
                      </div>
                      <ForgeIconButton
                        label={`Copy recall snippet for ${b.bankId}`}
                        size="sm"
                        onClick={() =>
                          void copyText(
                            `Use Hindsight MCP: recall(bank_id="${b.bankId}", query="current state and decisions")`,
                          ).then(() => onNotify(`Copied recall for ${b.bankId}`))
                        }
                      >
                        <Copy size={13} />
                      </ForgeIconButton>
                    </div>
                  ),
                }))}
              />
            ) : (
              <p className="forge-muted" style={{ fontSize: 12 }}>
                {data?.error || (bankQuery ? 'No banks match that filter.' : 'No banks returned.')}
              </p>
            )}
          </div>
        </div>

        {local && data?.connected ? (
          <form className="forge-stack" onSubmit={createBank}>
            <span className="forge-kicker">CREATE PROJECT BANK</span>
            <div className="forge-form-grid-2">
              <div className="forge-field">
                <span className="forge-field-label">Bank ID</span>
                <input
                  className="forge-input forge-mono"
                  value={bankId}
                  onChange={(e) => setBankId(e.target.value)}
                  required
                  placeholder="my-project"
                />
              </div>
              <div className="forge-field">
                <span className="forge-field-label">Mission</span>
                <input
                  className="forge-input"
                  value={mission}
                  onChange={(e) => setMission(e.target.value)}
                  placeholder="Project engineering memory"
                />
              </div>
            </div>
            <div className="modal-actions">
              <ForgeSpecularButton type="submit" variant="primary" size="sm" loading={busy} disabled={!bankId.trim()} icon={<Plus size={14} />}>
                Create Bank
              </ForgeSpecularButton>
            </div>
          </form>
        ) : null}
      </div>
    </Modal>
  );
}
