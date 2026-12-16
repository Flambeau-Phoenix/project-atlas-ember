'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ArrowUpRight, BookOpen, History, Layers, NotebookPen, Plus, Send } from 'lucide-react';
import type {
  Artifact,
  Brief,
  CharterStatus,
  PhaseStatus,
  Project,
  RecordGate,
  ScratchNote,
} from '../../../packages/core-schema-and-agent-bridge/types';
import { charterStatuses, phaseStatuses, recordGates } from '../../../packages/core-schema-and-agent-bridge/types';
import {
  ForgeAnimatedList,
  ForgeGlideSelect,
  ForgeMagicCard,
  ForgeSpecularButton,
  ForgeStepper,
  ForgeTerminal,
} from './forge';
import { message, projectApi, request } from './kit';

const charterLabel: Record<CharterStatus, string> = {
  exploring: 'Exploring',
  active: 'Active',
  paused: 'Paused',
  shipped: 'Shipped',
};

export function HubView({
  project,
  artifacts,
  onOpen,
  onMutated,
  onNotify,
}: {
  project: Project;
  artifacts: Artifact[];
  onOpen: (id: string) => void;
  onMutated: () => void;
  onNotify: (text: string) => void;
}) {
  const charter = project.charter;
  const [editingCharter, setEditingCharter] = useState(false);
  const [purpose, setPurpose] = useState(charter?.purpose || '');
  const [fn, setFn] = useState(charter?.function || '');
  const [strategy, setStrategy] = useState(charter?.strategy || '');
  const [repoPath, setRepoPath] = useState(charter?.repoPath || '');
  const [status, setStatus] = useState<CharterStatus>(charter?.status || 'exploring');
  const [brief, setBrief] = useState<Brief | null>(null);
  const [notes, setNotes] = useState<ScratchNote[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [tick, setTick] = useState(0);
  const [scratchTitle, setScratchTitle] = useState('');
  const [scratchBody, setScratchBody] = useState('');
  const [nextStep, setNextStep] = useState('');
  const [blockers, setBlockers] = useState('');
  const [recordTitle, setRecordTitle] = useState('');
  const [gate, setGate] = useState<RecordGate>('decision');
  const [recordWhat, setRecordWhat] = useState('');
  const [briefOpen, setBriefOpen] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setPurpose(project.charter?.purpose || '');
      setFn(project.charter?.function || '');
      setStrategy(project.charter?.strategy || '');
      setRepoPath(project.charter?.repoPath || '');
      setStatus(project.charter?.status || 'exploring');
    });
    return () => cancelAnimationFrame(raf);
  }, [project]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      request<Brief>(`${projectApi(project.id)}/brief`, { signal: controller.signal }),
      request<{ notes: ScratchNote[] }>(`${projectApi(project.id)}/scratch`, { signal: controller.signal }),
    ])
      .then(([nextBrief, scratch]) => {
        setBrief(nextBrief);
        setNotes(scratch.notes);
        setError('');
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(message(err));
      });
    return () => controller.abort();
  }, [project.id, tick]);

  const plan =
    artifacts.find((item) => item.id === (project.activePlanId || brief?.activePlanId)) ||
    artifacts.find((item) => item.kind === 'plan');
  const activePhase =
    plan?.phases?.find((phase) => phase.status === 'active') ||
    plan?.phases?.find((phase) => phase.id === brief?.phaseId);
  const activePhaseIdx = Math.max(
    0,
    plan?.phases?.findIndex((p) => p.id === activePhase?.id) ?? 0,
  );
  const allPlanTasks = artifacts.filter(
    (item) => item.kind === 'task' && item.status !== 'archived' && (!plan || !item.planId || item.planId === plan.id),
  );
  const openTasks = allPlanTasks.filter(
    (item) => item.status !== 'done' && (!activePhase || !item.phaseId || item.phaseId === activePhase.id),
  );
  const doneCount = allPlanTasks.filter((t) => t.status === 'done').length;
  const handoff = [...artifacts.filter((item) => item.kind === 'handoff')].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  )[0];
  const records = [...artifacts.filter((item) => item.kind === 'record')]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 6);

  async function run(label: string, action: () => Promise<void>, notice: string) {
    setBusy(label);
    setError('');
    try {
      await action();
      onMutated();
      setTick((value) => value + 1);
      onNotify(notice);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy('');
    }
  }

  function saveCharter(event: FormEvent) {
    event.preventDefault();
    void run(
      'charter',
      async () => {
        await request(`${projectApi(project.id)}/charter`, {
          method: 'PUT',
          data: { purpose, function: fn, strategy, repoPath, status, actor: 'Workspace' },
        });
        setEditingCharter(false);
      },
      'Charter saved',
    );
  }

  function setPhase(id: string, next: PhaseStatus) {
    if (!plan) return;
    void run(
      `phase-${id}`,
      async () => {
        const fresh = await request<{ meta: { revision: number }; etag: string }>(
          `${projectApi(project.id)}/artifacts/${plan.id}`,
        );
        await request(`${projectApi(project.id)}/plans/${plan.id}`, {
          method: 'PATCH',
          data: { expectedRevision: fresh.meta.revision, expectedEtag: fresh.etag, phases: [{ id, status: next }], actor: 'Workspace' },
        });
      },
      `Phase ${id} is ${next}`,
    );
  }

  const hasCharterCopy = Boolean(purpose || fn || strategy || repoPath);

  return (
    <div className="view-page">
      <div className="page-heading">
        <div>
          <span className="forge-kicker">
            <BookOpen size={13} /> LIVING OPERATIONAL NOTEBOOK
          </span>
          <h1>{project.title}</h1>
          <p>The same charter, plan, scratch, and handoff that coding agents read at the start of a session.</p>
        </div>
        <div className="row-actions">
          <span className="forge-chip-mini is-molten">{charterLabel[status]}</span>
          {plan ? (
            <ForgeSpecularButton variant="secondary" size="sm" trailingIcon={<ArrowUpRight size={13} />} onClick={() => onOpen(plan.id)}>
              {plan.title}
            </ForgeSpecularButton>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="notice error" role="alert">
          {error}
        </div>
      ) : null}

      <div className="forge-hub-grid">
        {/* Primary Column: Charter, Active Plan & Tasks, Agent Brief */}
        <div className="forge-stack">
          <ForgeMagicCard className="forge-surface-card">
            <div className="forge-row-between">
              <div className="forge-row">
                <span className="forge-kicker">PROJECT CHARTER</span>
                <span className="forge-chip-mini is-molten">{charterLabel[status]}</span>
              </div>
              <ForgeSpecularButton
                variant={editingCharter ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => setEditingCharter((v) => !v)}
              >
                {editingCharter ? 'Cancel' : hasCharterCopy ? 'Edit Charter' : 'Define Charter'}
              </ForgeSpecularButton>
            </div>

            {editingCharter ? (
              <form className="forge-stack" onSubmit={saveCharter}>
                <div className="forge-field">
                  <span className="forge-field-label">Status</span>
                  <ForgeGlideSelect
                    ariaLabel="Charter status"
                    value={status}
                    onChange={(v) => setStatus(v as CharterStatus)}
                    options={charterStatuses.map((item) => ({ value: item, label: charterLabel[item] }))}
                  />
                </div>
                <div className="forge-field">
                  <span className="forge-field-label">Purpose</span>
                  <textarea className="forge-textarea" value={purpose} onChange={(e) => setPurpose(e.target.value)} rows={2} maxLength={2000} />
                </div>
                <div className="forge-field">
                  <span className="forge-field-label">Function</span>
                  <textarea className="forge-textarea" value={fn} onChange={(e) => setFn(e.target.value)} rows={2} maxLength={2000} />
                </div>
                <div className="forge-field">
                  <span className="forge-field-label">Strategy</span>
                  <textarea className="forge-textarea" value={strategy} onChange={(e) => setStrategy(e.target.value)} rows={3} maxLength={4000} />
                </div>
                <div className="forge-field">
                  <span className="forge-field-label">Repository path</span>
                  <input
                    className="forge-input forge-mono"
                    value={repoPath}
                    onChange={(e) => setRepoPath(e.target.value)}
                    maxLength={500}
                    placeholder="Path agents should treat as the code repo"
                  />
                </div>
                <div className="forge-row" style={{ justifyContent: 'flex-end' }}>
                  <ForgeSpecularButton type="submit" variant="primary" size="sm" loading={busy === 'charter'}>
                    Save Charter
                  </ForgeSpecularButton>
                </div>
              </form>
            ) : hasCharterCopy ? (
              <div className="forge-stack" style={{ gap: 10 }}>
                {purpose ? (
                  <div>
                    <small className="forge-dim" style={{ fontSize: 10.5 }}>PURPOSE</small>
                    <p style={{ fontSize: 13.5, color: 'var(--forge-text-secondary)', marginTop: 2 }}>{purpose}</p>
                  </div>
                ) : null}
                {fn ? (
                  <div>
                    <small className="forge-dim" style={{ fontSize: 10.5 }}>FUNCTION</small>
                    <p style={{ fontSize: 13, color: 'var(--forge-muted)', marginTop: 2 }}>{fn}</p>
                  </div>
                ) : null}
                {strategy ? (
                  <div>
                    <small className="forge-dim" style={{ fontSize: 10.5 }}>STRATEGY</small>
                    <p style={{ fontSize: 13, color: 'var(--forge-muted)', marginTop: 2 }}>{strategy}</p>
                  </div>
                ) : null}
                {repoPath ? <code className="forge-chip-mini">{repoPath}</code> : null}
              </div>
            ) : (
              <p className="forge-muted" style={{ fontSize: 12.5 }}>
                No charter defined yet. Click <strong>Define Charter</strong> to give humans and agents a shared orientation.
              </p>
            )}
          </ForgeMagicCard>

          <section className="forge-surface-card forge-stack">
            <div className="forge-row-between">
              <div>
                <span className="forge-kicker"><Layers size={11} /> ACTIVE PLAN &amp; TASKS</span>
                <h3 style={{ fontFamily: 'var(--forge-font-display)', fontSize: 16, marginTop: 3 }}>
                  {plan ? plan.title : 'No phased plan yet'}
                </h3>
              </div>
              {allPlanTasks.length > 0 ? (
                <span className="forge-chip-mini is-success">
                  {doneCount}/{allPlanTasks.length} done ({Math.round((doneCount / allPlanTasks.length) * 100)}%)
                </span>
              ) : null}
            </div>

            {allPlanTasks.length > 0 ? (
              <div className="forge-progress-track">
                <div className="forge-progress-fill" style={{ width: `${Math.round((doneCount / allPlanTasks.length) * 100)}%` }} />
              </div>
            ) : null}

            {plan?.phases?.length ? (
              <>
                <ForgeStepper
                  mode="phases"
                  activeIndex={activePhaseIdx}
                  onStepChange={(idx) => {
                    const phase = plan.phases?.[idx];
                    if (phase && phase.status !== 'active') setPhase(phase.id, 'active');
                  }}
                  steps={plan.phases.map((p) => ({
                    id: p.id,
                    title: p.title,
                    subtitle: p.status,
                    status: p.status,
                  }))}
                />
                <div className="forge-stack" style={{ gap: 6 }}>
                  {plan.phases.map((phase) => (
                    <div className="forge-repo-item" key={phase.id}>
                      <div className="forge-repo-info">
                        <strong>{phase.title}</strong>
                        <small>{phase.summary || phase.id}</small>
                      </div>
                      <div className="phase-actions">
                        {phaseStatuses.map((item) => (
                          <button
                            type="button"
                            key={item}
                            className={phase.status === item ? 'active' : ''}
                            disabled={busy.startsWith('phase')}
                            onClick={() => setPhase(phase.id, item)}
                          >
                            {item}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="forge-muted" style={{ fontSize: 12.5 }}>
                Create a Plan artifact or initialize from the Agent Operating System template to track phases here.
              </p>
            )}

            <div className="forge-stack" style={{ gap: 6, paddingTop: 6, borderTop: '1px solid var(--forge-steel)' }}>
              <span className="forge-kicker">OPEN TASKS ({openTasks.length})</span>
              {openTasks.length ? (
                openTasks.map((task) => (
                  <button type="button" className="forge-repo-item" key={task.id} onClick={() => onOpen(task.id)}>
                    <div className="forge-repo-info">
                      <strong>{task.title}</strong>
                      <small>
                        {task.phaseId || 'unphased'} · {task.status}
                        {task.owner ? ` · ${task.owner}` : ''}
                      </small>
                    </div>
                    <ArrowUpRight size={13} className="forge-muted" />
                  </button>
                ))
              ) : (
                <p className="forge-muted" style={{ fontSize: 12 }}>No open tasks in the active phase.</p>
              )}
            </div>
          </section>

          {brief ? (
            <div className="forge-surface-card forge-stack">
              <div className="forge-row-between">
                <span className="forge-kicker">GENERATED AGENT BRIEF</span>
                <ForgeSpecularButton variant="ghost" size="sm" onClick={() => setBriefOpen((v) => !v)}>
                  {briefOpen ? 'Hide Brief' : 'Show Brief'}
                </ForgeSpecularButton>
              </div>
              {briefOpen ? (
                <ForgeTerminal
                  title="CLI & MCP BRIEF OUTPUT"
                  command={brief.markdown}
                  onCopied={() => onNotify('Agent brief copied')}
                />
              ) : (
                <p className="forge-muted" style={{ fontSize: 12 }}>
                  Exact Markdown summary served to coding agents via CLI and MCP.
                </p>
              )}
            </div>
          ) : null}
        </div>

        {/* Secondary Column: Latest Handoff, Scratch Notebook, Context Gate Timeline */}
        <div className="forge-stack">
          <ForgeMagicCard featured className="forge-surface-card">
            <div className="forge-row-between">
              <span className="forge-kicker"><Send size={11} /> LATEST HANDOFF</span>
              {handoff ? (
                <button type="button" className="subtle-link" onClick={() => onOpen(handoff.id)}>
                  {handoff.title} <ArrowUpRight size={11} />
                </button>
              ) : (
                <span className="forge-chip-mini">No handoff yet</span>
              )}
            </div>
            {handoff ? (
              <p style={{ fontSize: 13, color: 'var(--forge-text-secondary)' }}>
                {handoff.next || handoff.summary || 'Open the handoff for full details.'}
                {handoff.blockers ? ` · Blockers: ${handoff.blockers}` : ''}
              </p>
            ) : null}
            <form
              className="forge-stack"
              style={{ gap: 8 }}
              onSubmit={(event) => {
                event.preventDefault();
                void run(
                  'handoff',
                  () =>
                    request(`${projectApi(project.id)}/handoffs`, {
                      method: 'POST',
                      data: { next: nextStep, blockers, actor: 'Workspace' },
                    }).then(() => {
                      setNextStep('');
                      setBlockers('');
                    }),
                  'Handoff saved',
                );
              }}
            >
              <input
                className="forge-input"
                value={nextStep}
                onChange={(e) => setNextStep(e.target.value)}
                maxLength={500}
                placeholder="Next step for the next session…"
                aria-label="Next step"
              />
              <input
                className="forge-input"
                value={blockers}
                onChange={(e) => setBlockers(e.target.value)}
                maxLength={500}
                placeholder="Blockers (optional)"
                aria-label="Blockers"
              />
              <div className="forge-row" style={{ justifyContent: 'flex-end' }}>
                <ForgeSpecularButton type="submit" variant="primary" size="sm" loading={busy === 'handoff'}>
                  Leave Handoff
                </ForgeSpecularButton>
              </div>
            </form>
          </ForgeMagicCard>

          <section className="forge-surface-card forge-stack">
            <span className="forge-kicker"><NotebookPen size={11} /> SCRATCH NOTEBOOK</span>
            <form
              className="forge-stack"
              style={{ gap: 8 }}
              onSubmit={(event) => {
                event.preventDefault();
                void run(
                  'scratch',
                  async () => {
                    await request(`${projectApi(project.id)}/scratch`, {
                      method: 'POST',
                      data: { title: scratchTitle, body: scratchBody, actor: 'Workspace' },
                    });
                    setScratchTitle('');
                    setScratchBody('');
                  },
                  'Scratch note saved',
                );
              }}
            >
              <input
                className="forge-input"
                value={scratchTitle}
                onChange={(e) => setScratchTitle(e.target.value)}
                required
                maxLength={130}
                placeholder="Scratch title…"
                aria-label="Scratch title"
              />
              <textarea
                className="forge-textarea"
                value={scratchBody}
                onChange={(e) => setScratchBody(e.target.value)}
                rows={2}
                placeholder="Working note (kept distinct from canonical decisions)…"
                aria-label="Scratch note"
              />
              <div className="forge-row" style={{ justifyContent: 'flex-end' }}>
                <ForgeSpecularButton type="submit" variant="secondary" size="sm" icon={<Plus size={12} />} loading={busy === 'scratch'}>
                  Save Scratch
                </ForgeSpecularButton>
              </div>
            </form>

            <ForgeAnimatedList
              empty={<p className="forge-muted" style={{ fontSize: 12 }}>Scratch is empty.</p>}
              items={notes.map((note) => ({
                id: note.id,
                content: (
                  <div className="forge-repo-item">
                    <div className="forge-repo-info">
                      <strong>{note.title}</strong>
                      <small>{note.promotedTo ? `Promoted to ${note.promotedTo}` : note.body.slice(0, 80) || 'Empty note'}</small>
                    </div>
                    {!note.promotedTo ? (
                      <ForgeSpecularButton
                        variant="ghost"
                        size="sm"
                        disabled={busy === `promote-${note.id}`}
                        onClick={() =>
                          void run(
                            `promote-${note.id}`,
                            () =>
                              request(`${projectApi(project.id)}/scratch/${note.id}/promote`, {
                                method: 'POST',
                                data: { kind: 'note', actor: 'Workspace' },
                              }),
                            'Scratch note promoted',
                          )
                        }
                      >
                        Promote
                      </ForgeSpecularButton>
                    ) : null}
                  </div>
                ),
              }))}
            />
          </section>

          <section className="forge-surface-card forge-stack">
            <span className="forge-kicker"><History size={11} /> CONTEXT GATE RECORDS</span>
            <form
              className="forge-stack"
              style={{ gap: 8 }}
              onSubmit={(event) => {
                event.preventDefault();
                void run(
                  'record',
                  () =>
                    request(`${projectApi(project.id)}/records`, {
                      method: 'POST',
                      data: { title: recordTitle, gate, what: recordWhat, actor: 'Workspace' },
                    }).then(() => {
                      setRecordTitle('');
                      setRecordWhat('');
                    }),
                  'Context recorded',
                );
              }}
            >
              <div className="forge-row" style={{ gap: 8 }}>
                <input
                  className="forge-input"
                  style={{ flex: 1 }}
                  value={recordTitle}
                  onChange={(e) => setRecordTitle(e.target.value)}
                  required
                  maxLength={130}
                  placeholder="Milestone title…"
                  aria-label="Context record title"
                />
                <div style={{ width: 132 }}>
                  <ForgeGlideSelect
                    ariaLabel="Context gate type"
                    value={gate}
                    onChange={(v) => setGate(v as RecordGate)}
                    options={recordGates.map((item) => ({ value: item, label: item }))}
                  />
                </div>
              </div>
              <textarea
                className="forge-textarea"
                value={recordWhat}
                onChange={(e) => setRecordWhat(e.target.value)}
                rows={2}
                placeholder="What changed & verification evidence…"
                aria-label="Context record details"
              />
              <div className="forge-row" style={{ justifyContent: 'flex-end' }}>
                <ForgeSpecularButton type="submit" variant="secondary" size="sm" loading={busy === 'record'}>
                  Record Gate
                </ForgeSpecularButton>
              </div>
            </form>

            <ForgeAnimatedList
              empty={<p className="forge-muted" style={{ fontSize: 12 }}>Records are for gates, not every edit.</p>}
              items={records.map((item) => ({
                id: item.id,
                content: (
                  <button type="button" className="forge-repo-item" style={{ width: '100%', textAlign: 'left' }} onClick={() => onOpen(item.id)}>
                    <div className="forge-repo-info">
                      <div className="forge-row" style={{ gap: 6 }}>
                        <span className={`forge-chip-mini ${item.gate === 'win' ? 'is-success' : item.gate === 'decision' ? 'is-molten' : 'is-info'}`}>
                          {item.gate || 'record'}
                        </span>
                        <strong>{item.title}</strong>
                      </div>
                      <small>{item.status}</small>
                    </div>
                    <ArrowUpRight size={13} className="forge-muted" />
                  </button>
                ),
              }))}
            />
          </section>
        </div>
      </div>
    </div>
  );
}
