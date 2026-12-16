'use client';

import { useState, type FormEvent } from 'react';
import { Layers, Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  artifactKinds,
  type Kind,
  type ProjectTemplate,
  type TemplateArtifact,
} from '../../../packages/core-schema-and-agent-bridge/types';
import {
  ForgeCombobox,
  ForgeIconButton,
  ForgeMagicBento,
  ForgeMagicCard,
  ForgeRubberSegment,
  ForgeSpecularButton,
} from './forge';
import { api, filenameId, kindDescriptions, kindIcons, kindLabels, message, Modal, request } from './kit';

type Props = {
  templates: ProjectTemplate[];
  onClose: () => void;
  onChanged: () => Promise<void>;
  onUseTemplate: (templateId: string) => void;
  onNotify: (text: string) => void;
};

type DraftArtifact = {
  title: string;
  id: string;
  kind: Kind;
  labels: string;
  body: string;
};

const emptyArtifact = (): DraftArtifact => ({
  title: 'Overview',
  id: 'overview',
  kind: 'note',
  labels: 'overview',
  body: '# {{projectTitle}}\n\n## Goals\n\n- \n',
});

export function TemplateBuilderModal({ templates, onClose, onChanged, onUseTemplate, onNotify }: Props) {
  const [mode, setMode] = useState<'list' | 'create'>('list');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Custom');
  const [description, setDescription] = useState('');
  const [items, setItems] = useState<DraftArtifact[]>([emptyArtifact()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function updateItem(idx: number, patch: Partial<DraftArtifact>) {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const next = { ...item, ...patch };
        if (patch.title !== undefined && item.id === filenameId(item.title)) {
          next.id = filenameId(patch.title);
        }
        return next;
      }),
    );
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const artifacts: TemplateArtifact[] = items
        .filter((i) => i.title.trim())
        .map((i) => ({
          id: i.id.trim() || filenameId(i.title),
          title: i.title.trim(),
          kind: i.kind,
          parentId: null,
          labels: i.labels
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          status: 'draft',
          body: i.body,
        }));
      await request<ProjectTemplate>(`${api}/templates`, {
        method: 'POST',
        data: {
          id: filenameId(name),
          name: name.trim(),
          category: category.trim() || 'Custom',
          description: description.trim(),
          artifacts,
        },
      });
      await onChanged();
      onNotify(`Template "${name.trim()}" saved`);
      setName('');
      setDescription('');
      setItems([emptyArtifact()]);
      setMode('list');
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setError('');
    setBusy(true);
    try {
      await request(`${api}/templates/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await onChanged();
      onNotify('Template deleted');
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Template Builder" kicker="PROJECT TEMPLATES" wide onClose={onClose}>
      <div className="forge-stack">
        <ForgeRubberSegment<'list' | 'create'>
          ariaLabel="Template builder mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'list', label: `Available Templates (${templates.length})`, icon: <Layers size={13} /> },
            { value: 'create', label: 'New Custom Template', icon: <Plus size={13} /> },
          ]}
        />

        {error ? (
          <div className="notice error" role="alert">
            {error}
          </div>
        ) : null}

        {mode === 'list' ? (
          <ForgeMagicBento columns="auto">
            {templates.map((tpl) => (
              <ForgeMagicCard key={tpl.id} className="forge-surface-card">
                <div className="forge-row-between">
                  <div>
                    <span className="forge-chip-mini">
                      {tpl.category}
                      {tpl.builtIn ? ' · Built-in' : ''}
                    </span>
                    <h3 style={{ fontFamily: 'var(--forge-font-display)', fontSize: 16, marginTop: 6 }}>{tpl.name}</h3>
                  </div>
                  {!tpl.builtIn ? (
                    <ForgeIconButton
                      label="Delete custom template"
                      size="sm"
                      disabled={busy}
                      onClick={() => void remove(tpl.id)}
                    >
                      <Trash2 size={14} />
                    </ForgeIconButton>
                  ) : null}
                </div>
                <p className="forge-muted" style={{ fontSize: 12.5 }}>
                  {tpl.description || 'Custom project starter template.'}
                </p>
                <div className="forge-row-between" style={{ paddingTop: 8, borderTop: '1px solid var(--forge-steel)' }}>
                  <span className="forge-mono forge-dim" style={{ fontSize: 11 }}>
                    {tpl.artifacts.length} starter doc{tpl.artifacts.length === 1 ? '' : 's'}
                    {tpl.nodes?.length ? ` · ${tpl.nodes.length} arch nodes` : ''}
                  </span>
                  <ForgeSpecularButton variant="primary" size="sm" icon={<Sparkles size={13} />} onClick={() => onUseTemplate(tpl.id)}>
                    Use template
                  </ForgeSpecularButton>
                </div>
              </ForgeMagicCard>
            ))}
          </ForgeMagicBento>
        ) : (
          <form className="forge-stack" onSubmit={save}>
            <div className="forge-form-grid-2">
              <div className="forge-field">
                <span className="forge-field-label">Template Name</span>
                <input
                  className="forge-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  maxLength={80}
                  placeholder="e.g. Microservice Spec"
                />
              </div>
              <div className="forge-field">
                <span className="forge-field-label">Category</span>
                <input
                  className="forge-input"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  maxLength={40}
                  placeholder="Engineering"
                />
              </div>
            </div>

            <div className="forge-field">
              <span className="forge-field-label">Description</span>
              <input
                className="forge-input"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={300}
                placeholder="What starter docs and structure does this template create?"
              />
            </div>

            <div className="forge-row-between">
              <span className="forge-kicker">STARTER ARTIFACTS ({items.length})</span>
              <ForgeSpecularButton
                variant="ghost"
                size="sm"
                icon={<Plus size={13} />}
                onClick={() =>
                  setItems((prev) => [
                    ...prev,
                    { title: `Doc ${prev.length + 1}`, id: `doc-${prev.length + 1}`, kind: 'note', labels: '', body: '# {{projectTitle}}\n\n' },
                  ])
                }
              >
                Add artifact
              </ForgeSpecularButton>
            </div>

            <div className="forge-stack">
              {items.map((item, idx) => (
                <div key={idx} className="forge-surface-card forge-stack" style={{ gap: 10 }}>
                  <div className="forge-form-grid-2">
                    <div className="forge-field">
                      <span className="forge-field-label">Title</span>
                      <input
                        className="forge-input"
                        value={item.title}
                        onChange={(e) => updateItem(idx, { title: e.target.value })}
                        required
                      />
                    </div>
                    <div className="forge-field">
                      <span className="forge-field-label">Type</span>
                      <ForgeCombobox
                        ariaLabel="Starter artifact type"
                        value={item.kind}
                        onChange={(v) => updateItem(idx, { kind: v as Kind })}
                        options={artifactKinds.map((k) => {
                          const Icon = kindIcons[k];
                          return {
                            value: k,
                            label: kindLabels[k],
                            description: kindDescriptions[k],
                            tag: k,
                            icon: <Icon size={14} />,
                          };
                        })}
                      />
                    </div>
                  </div>
                  <div className="forge-form-grid-2">
                    <div className="forge-field">
                      <span className="forge-field-label">Stable ID</span>
                      <input
                        className="forge-input forge-mono"
                        value={item.id}
                        onChange={(e) => updateItem(idx, { id: e.target.value })}
                        required
                        pattern="[a-z0-9]+(-[a-z0-9]+)*"
                      />
                    </div>
                    <div className="forge-field">
                      <span className="forge-field-label">
                        Labels <small>comma separated</small>
                      </span>
                      <input
                        className="forge-input"
                        value={item.labels}
                        onChange={(e) => updateItem(idx, { labels: e.target.value })}
                        placeholder="spec, backend"
                      />
                    </div>
                  </div>
                  <div className="forge-field">
                    <span className="forge-field-label">
                      Starter Markdown <small>supports {'{{projectTitle}}'} and {'{{projectId}}'}</small>
                    </span>
                    <textarea
                      rows={3}
                      className="forge-textarea forge-mono"
                      value={item.body}
                      onChange={(e) => updateItem(idx, { body: e.target.value })}
                    />
                  </div>
                  {items.length > 1 ? (
                    <div className="forge-row" style={{ justifyContent: 'flex-end' }}>
                      <ForgeSpecularButton
                        variant="danger"
                        size="sm"
                        icon={<Trash2 size={12} />}
                        onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        Remove artifact
                      </ForgeSpecularButton>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="modal-actions">
              <ForgeSpecularButton variant="secondary" onClick={() => setMode('list')}>
                Cancel
              </ForgeSpecularButton>
              <ForgeSpecularButton type="submit" variant="primary" loading={busy} disabled={!name.trim()}>
                Save template
              </ForgeSpecularButton>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
