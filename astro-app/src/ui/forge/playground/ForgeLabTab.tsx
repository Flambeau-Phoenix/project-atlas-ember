'use client';

import { useState } from 'react';
import {
  Braces,
  Check,
  Code2,
  Copy,
  FileText,
  Folder,
  Image as ImageIcon,
  Layers,
  Link2,
  ListTodo,
  MoreHorizontal,
  NotebookPen,
  Plus,
  RefreshCw,
  Scale,
  Search,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { artifactKinds, type Kind } from '../../../../../packages/core-schema-and-agent-bridge/types';
import {
  ElectricEmberReveal,
  EmberMark,
  EmberWordmark,
  ForgeAnimatedList,
  ForgeBranchedMenu,
  ForgeChipInput,
  ForgeCombobox,
  ForgeDynamicToolbar,
  ForgeGlideSelect,
  ForgeIconButton,
  ForgeJellyRadio,
  ForgeMagicCard,
  ForgeMorphDialog,
  ForgeRubberSegment,
  ForgeScrubField,
  ForgeSpecularButton,
  ForgeSpringCheck,
  ForgeSquishSwitch,
  ForgeTreeSelect,
  ForgeWarmTooltip,
} from '../index';
import { ARTIFACT_KIND_META, INITIAL_ARTIFACTS } from './fixtures';

const KIND_ICONS: Record<Kind, React.ReactNode> = {
  folder: <Folder size={14} />,
  note: <FileText size={14} />,
  design: <Layers size={14} />,
  spec: <Braces size={14} />,
  task: <ListTodo size={14} />,
  visual: <ImageIcon size={14} />,
  office: <FileText size={14} />,
  plan: <Layers size={14} />,
  decision: <Scale size={14} />,
  handoff: <Send size={14} />,
  record: <NotebookPen size={14} />,
};

const SWATCHES = [
  { name: 'Void', hex: '#070809' },
  { name: 'Obsidian', hex: '#0B0C0E' },
  { name: 'Carbon', hex: '#101114' },
  { name: 'Graphite', hex: '#17191D' },
  { name: 'Raised', hex: '#1E2024' },
  { name: 'Steel', hex: '#25282D' },
  { name: 'Border', hex: '#3F4248' },
  { name: 'Molten', hex: '#FF7029' },
  { name: 'Heated', hex: '#FF965A' },
  { name: 'Copper', hex: '#C88055' },
  { name: 'Ash White', hex: '#F5F3F0' },
  { name: 'Muted', hex: '#A2A4AA' },
];

export function ForgeLabTab({
  onNotify,
  onOpenPalette,
}: {
  onNotify: (msg: string) => void;
  onOpenPalette: () => void;
}) {
  const [revealTick, setRevealTick] = useState(0);
  const [btnLoading, setBtnLoading] = useState(false);
  const [btnSuccess, setBtnSuccess] = useState(false);
  const [segMode, setSegMode] = useState<'edit' | 'split' | 'preview'>('split');
  const [checkA, setCheckA] = useState(true);
  const [checkB, setCheckB] = useState(false);
  const [switchA, setSwitchA] = useState(true);
  const [switchB, setSwitchB] = useState(false);
  const [radioVal, setRadioVal] = useState<'compact' | 'balanced' | 'spacious'>('balanced');
  const [zoomPct, setZoomPct] = useState(100);
  const [widthPx, setWidthPx] = useState(780);
  const [scopeVal, setScopeVal] = useState('project');
  const [kindVal, setKindVal] = useState<string>('design');
  const [parentVal, setParentVal] = useState<string>('design');
  const [chips, setChips] = useState<string[]>(['architecture', 'v2', 'molten']);
  const [morphOpen, setMorphOpen] = useState(false);
  const [listItems, setListItems] = useState([
    { id: 'ev-1', label: 'Saved system-architecture · r7', actor: 'Workspace' },
    { id: 'ev-2', label: 'Generated scoped context bundle', actor: 'Agent CLI' },
  ]);

  function triggerSaveDemo() {
    if (btnLoading) return;
    setBtnLoading(true);
    setBtnSuccess(false);
    setTimeout(() => {
      setBtnLoading(false);
      setBtnSuccess(true);
      onNotify('Revision r8 saved cleanly');
      setTimeout(() => setBtnSuccess(false), 1600);
    }, 650);
  }

  return (
    <div className="forge-stack">
      <div className="forge-row-between">
        <div>
          <span className="forge-kicker">EMBER FORGE · COMPONENT SYSTEM LAB</span>
          <h2 style={{ fontFamily: 'var(--forge-font-display)', fontSize: 24, letterSpacing: '-0.03em', marginTop: 4 }}>
            Brand, Tokens &amp; Interactive Primitives
          </h2>
        </div>
        <ForgeSpecularButton variant="secondary" size="sm" icon={<Search size={13} />} onClick={onOpenPalette}>
          Open Command Palette (Ctrl+K)
        </ForgeSpecularButton>
      </div>

      {/* Brand + Swatches */}
      <div className="forge-lab-grid">
        <ForgeMagicCard className="forge-surface-card">
          <div className="forge-row-between" style={{ marginBottom: 14 }}>
            <div>
              <span className="forge-kicker">ORIGINAL BRAND IDENTITY</span>
              <h3 style={{ fontFamily: 'var(--forge-font-display)', fontSize: 16, marginTop: 3 }}>
                Geometric Faceted Ember Mark
              </h3>
            </div>
            <ForgeSpecularButton
              variant="secondary"
              size="sm"
              icon={<RefreshCw size={12} />}
              onClick={() => setRevealTick((t) => t + 1)}
            >
              Replay Reveal
            </ForgeSpecularButton>
          </div>
          <div className="forge-row" style={{ gap: 18, alignItems: 'center', marginBottom: 16 }}>
            <ElectricEmberReveal size={60} replayKey={revealTick} />
            <EmberMark size={40} />
            <EmberMark size={24} />
            <EmberMark size={16} />
            <span style={{ color: 'var(--forge-text)' }}>
              <EmberMark size={32} variant="mono" />
            </span>
          </div>
          <div className="forge-row-between" style={{ paddingTop: 12, borderTop: '1px solid var(--forge-steel)' }}>
            <EmberWordmark size={30} subtitle="WORKSPACE" badge="FORGE" />
            <EmberWordmark size={26} subtitle="MONOCHROME" variant="mono" />
          </div>
        </ForgeMagicCard>

        <ForgeMagicCard className="forge-surface-card">
          <span className="forge-kicker">NEAR-BLACK &amp; MOLTEN ORANGE PALETTE</span>
          <h3 style={{ fontFamily: 'var(--forge-font-display)', fontSize: 16, margin: '3px 0 12px' }}>
            Scoped [data-ember-forge] Tokens
          </h3>
          <div className="forge-swatch-grid">
            {SWATCHES.map((s) => (
              <div key={s.name} className="forge-swatch">
                <div className="forge-swatch-color" style={{ backgroundColor: s.hex }} />
                <div className="forge-swatch-meta">
                  <strong>{s.name}</strong>
                  <small>{s.hex}</small>
                </div>
              </div>
            ))}
          </div>
        </ForgeMagicCard>
      </div>

      {/* Buttons, Segments, Tooltips, Branched Menu */}
      <div className="forge-lab-grid">
        <div className="forge-surface-card forge-stack">
          <span className="forge-kicker">SPECULAR BUTTONS &amp; RUBBER SEGMENTS</span>
          <div className="forge-row">
            <ForgeSpecularButton
              variant="primary"
              loading={btnLoading}
              success={btnSuccess}
              icon={<Sparkles size={14} />}
              onClick={triggerSaveDemo}
            >
              {btnLoading ? 'Saving…' : btnSuccess ? 'Saved' : 'Save Revision'}
            </ForgeSpecularButton>
            <ForgeSpecularButton variant="secondary" onClick={() => onNotify('Secondary action triggered')}>
              Secondary
            </ForgeSpecularButton>
            <ForgeSpecularButton variant="ghost" onClick={() => onNotify('Ghost action triggered')}>
              Ghost
            </ForgeSpecularButton>
            <ForgeSpecularButton variant="danger" icon={<Trash2 size={13} />} onClick={() => onNotify('Danger confirmation')}>
              Remove
            </ForgeSpecularButton>
          </div>
          <div className="forge-row-between">
            <ForgeRubberSegment
              ariaLabel="Editor view mode"
              value={segMode}
              onChange={setSegMode}
              options={[
                { value: 'edit', label: 'Edit', icon: <Code2 size={13} /> },
                { value: 'split', label: 'Split', icon: <Layers size={13} /> },
                { value: 'preview', label: 'Preview', icon: <FileText size={13} /> },
              ]}
            />
            <div className="forge-row">
              <ForgeWarmTooltip label="Copy artifact ID" shortcut="Ctrl+Shift+C">
                <ForgeIconButton label="Copy artifact ID" onClick={() => onNotify('Copied artifact ID')}>
                  <Copy size={15} />
                </ForgeIconButton>
              </ForgeWarmTooltip>
              <ForgeWarmTooltip label="Insert link" shortcut="[[">
                <ForgeIconButton label="Insert link" onClick={() => onNotify('Insert link shortcut')}>
                  <Link2 size={15} />
                </ForgeIconButton>
              </ForgeWarmTooltip>
              <ForgeBranchedMenu
                ariaLabel="Demo branched actions"
                trigger={
                  <span className="forge-icon-btn" data-size="md">
                    <MoreHorizontal size={15} />
                  </span>
                }
                items={[
                  { id: 'copy', label: 'Copy Markdown link', icon: <Copy size={13} />, shortcut: '⌘L', onSelect: () => onNotify('Link copied') },
                  {
                    id: 'export',
                    label: 'Export artifact',
                    icon: <Send size={13} />,
                    children: [
                      { id: 'md', label: 'Plain Markdown (.md)', onSelect: () => onNotify('Exported Markdown') },
                      { id: 'ctx', label: 'Scoped Context Bundle', onSelect: () => onNotify('Exported Context Bundle') },
                    ],
                  },
                  { id: 'del', label: 'Archive artifact', icon: <Trash2 size={13} />, danger: true, onSelect: () => onNotify('Archived artifact') },
                ]}
              />
            </div>
          </div>
        </div>

        {/* Spring Check, Squish Switch, Jelly Radio, Scrub Field */}
        <div className="forge-surface-card forge-stack">
          <span className="forge-kicker">TACTILE MICRO-CONTROLS</span>
          <div className="forge-form-grid-2">
            <div className="forge-stack" style={{ gap: 8 }}>
              <ForgeSpringCheck
                checked={checkA}
                onChange={setCheckA}
                label="Preserve line endings"
                description="Exact CRLF/LF round-trip"
              />
              <ForgeSpringCheck
                checked={checkB}
                indeterminate={!checkB && checkA}
                onChange={setCheckB}
                label="Indeterminate batch select"
                description="Click to toggle checked"
              />
            </div>
            <div className="forge-stack" style={{ gap: 10 }}>
              <ForgeSquishSwitch
                checked={switchA}
                onChange={setSwitchA}
                label="Explorer sidebar"
                description="Persist width locally"
              />
              <ForgeSquishSwitch
                checked={switchB}
                onChange={setSwitchB}
                label="Focus mode"
                description="Hide auxiliary rails"
              />
            </div>
          </div>
          <div className="forge-row" style={{ gap: 10 }}>
            <ForgeScrubField label="Canvas zoom" value={zoomPct} onChange={setZoomPct} min={50} max={180} step={5} unit="%" />
            <ForgeScrubField label="Reading width" value={widthPx} onChange={setWidthPx} min={620} max={1040} step={20} unit="px" />
          </div>
        </div>
      </div>

      {/* Selects: Glide Select, 11-Kind Combobox, TreeSelect, ChipInput */}
      <div className="forge-lab-grid">
        <div className="forge-surface-card forge-stack">
          <span className="forge-kicker">SEARCHABLE SELECTORS (ZERO NATIVE DROPDOWNS)</span>
          <div className="forge-field">
            <span className="forge-field-label">Artifact Type Combobox <small>All 11 Ember kinds</small></span>
            <ForgeCombobox
              value={kindVal}
              onChange={setKindVal}
              placeholder="Filter 11 artifact kinds…"
              options={artifactKinds.map((k) => ({
                value: k,
                label: ARTIFACT_KIND_META[k].label,
                description: ARTIFACT_KIND_META[k].desc,
                tag: ARTIFACT_KIND_META[k].tag,
                icon: KIND_ICONS[k],
              }))}
            />
          </div>
          <div className="forge-field">
            <span className="forge-field-label">Parent Artifact TreeSelect <small>Supports non-folder parents</small></span>
            <ForgeTreeSelect
              value={parentVal}
              onChange={setParentVal}
              nodes={INITIAL_ARTIFACTS.map((a) => ({
                id: a.id,
                title: a.title,
                parentId: a.parentId,
                kindLabel: ARTIFACT_KIND_META[a.kind].label,
                icon: KIND_ICONS[a.kind],
              }))}
            />
          </div>
          <div className="forge-field">
            <span className="forge-field-label">Glide Select <small>Context scope</small></span>
            <ForgeGlideSelect
              value={scopeVal}
              onChange={setScopeVal}
              options={[
                { value: 'project', label: 'Entire project', tag: '16 docs' },
                { value: 'artifact', label: 'Artifact & descendants', tag: 'tree' },
                { value: 'label', label: 'Filtered by label', tag: 'tag' },
                { value: 'node', label: 'Architecture subgraph', tag: 'graph' },
              ]}
            />
          </div>
        </div>

        <div className="forge-surface-card forge-stack">
          <span className="forge-kicker">CHIPS, JELLY RADIO, TOOLBAR &amp; ANIMATED LIST</span>
          <div className="forge-field">
            <span className="forge-field-label">Label Chips <small>Enter or comma to add · Backspace removes</small></span>
            <ForgeChipInput
              values={chips}
              onChange={setChips}
              suggestions={['backend', 'ops', 'security', 'planning', 'api']}
            />
          </div>
          <ForgeJellyRadio
            ariaLabel="Workspace density"
            layout="inline"
            value={radioVal}
            onChange={setRadioVal}
            options={[
              { value: 'compact', label: 'Compact', badge: 'IDE' },
              { value: 'balanced', label: 'Balanced', badge: 'Default' },
              { value: 'spacious', label: 'Spacious' },
            ]}
          />
          <div className="forge-row-between">
            <ForgeDynamicToolbar
              actions={[
                { id: 'bold', label: 'Format', icon: <Code2 size={13} />, onClick: () => onNotify('Applied Markdown format') },
                {
                  id: 'link',
                  label: 'Insert [[Link]]',
                  icon: <Link2 size={13} />,
                  panel: (close) => (
                    <div className="forge-row" style={{ gap: 6 }}>
                      <span className="forge-mono" style={{ fontSize: 11.5, color: 'var(--forge-orange-hover)' }}>
                        [[system-architecture]]
                      </span>
                      <ForgeSpecularButton
                        variant="primary"
                        size="sm"
                        icon={<Check size={12} />}
                        onClick={() => {
                          onNotify('Inserted [[system-architecture]]');
                          close();
                        }}
                      >
                        Insert
                      </ForgeSpecularButton>
                    </div>
                  ),
                },
                { id: 'morph', label: 'Morph Dialog', icon: <Sparkles size={13} />, onClick: () => setMorphOpen(true) },
              ]}
            />
            <ForgeSpecularButton
              variant="secondary"
              size="sm"
              icon={<Plus size={12} />}
              onClick={() =>
                setListItems((prev) => [
                  { id: `ev-${Date.now()}`, label: `Recorded revision r${prev.length + 7}`, actor: 'Workspace' },
                  ...prev,
                ])
              }
            >
              Add Event
            </ForgeSpecularButton>
          </div>
          <ForgeAnimatedList
            items={listItems.slice(0, 4).map((item) => ({
              id: item.id,
              content: (
                <div className="forge-repo-item">
                  <div className="forge-repo-info">
                    <strong>{item.label}</strong>
                    <small>{item.actor}</small>
                  </div>
                  <ForgeIconButton
                    label="Remove event"
                    size="sm"
                    onClick={() => setListItems((prev) => prev.filter((x) => x.id !== item.id))}
                  >
                    <Trash2 size={12} />
                  </ForgeIconButton>
                </div>
              ),
            }))}
          />
        </div>
      </div>

      <ForgeMorphDialog
        open={morphOpen}
        onClose={() => setMorphOpen(false)}
        title="Morphing Spatial Inspector"
        kicker="MOTION PRIMITIVES PATTERN"
      >
        <p style={{ color: 'var(--forge-muted)', marginBottom: 14 }}>
          Spatial dialogs expand cleanly from triggering cards or toolbars with Escape dismissal, backdrop blur, and automatic focus restoration.
        </p>
        <div className="forge-row" style={{ justifyContent: 'flex-end' }}>
          <ForgeSpecularButton variant="primary" size="sm" onClick={() => setMorphOpen(false)}>
            Done
          </ForgeSpecularButton>
        </div>
      </ForgeMorphDialog>
    </div>
  );
}
