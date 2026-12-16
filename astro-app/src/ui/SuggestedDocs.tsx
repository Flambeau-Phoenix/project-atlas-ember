'use client';

import { Compass, FileCode2, FileText, Layers, LayoutGrid, Plus, Sparkles, X } from 'lucide-react';
import type { Artifact, Kind } from '../../../packages/core-schema-and-agent-bridge/types';
import { ForgeSpecularButton } from './forge';

export interface SuggestedDocPreset {
  id: string;
  title: string;
  kind: Kind;
  summary: string;
  reason: string;
  labels: string[];
  body: string;
  icon: typeof FileText;
  isBlankCanvas?: boolean;
}

const PRESETS: Record<'mission' | 'design' | 'roadmap' | 'spec' | 'canvas', SuggestedDocPreset> = {
  mission: {
    id: 'mission-statement',
    title: 'Mission Statement',
    kind: 'note',
    summary: 'North-star purpose, target users, non-goals, and success criteria.',
    reason: 'Start with a top-level mission statement so humans and agents share the same north star.',
    labels: ['mission', 'overview'],
    icon: Compass,
    body: `# Mission Statement

## Why this project exists
Describe the problem you are solving and who benefits most.

## Non-goals
- What we are deliberately NOT building in this milestone.

## Success criteria
- [ ] Primary outcome verified end-to-end
- [ ] Clean handoff ready for the next contributor`,
  },
  design: {
    id: 'design-doc',
    title: 'System Design Doc',
    kind: 'design',
    summary: 'Architecture boundaries, data flow, key trade-offs, and open questions.',
    reason: 'You have no Design Doc yet. Capture system boundaries and trade-offs before implementation.',
    labels: ['architecture', 'design'],
    icon: FileText,
    body: `# System Design Doc

## Problem & Context
What constraints shape the design?

## Architecture
<!-- ember:architecture -->

## Key Trade-offs
| Option | Pros | Cons |
| --- | --- | --- |
| Chosen approach | Simple, local-first | Manual sync |

## Open Questions
- [ ] Confirm data storage boundaries`,
  },
  roadmap: {
    id: 'project-roadmap',
    title: 'Project Roadmap',
    kind: 'plan',
    summary: 'Phased milestones, deliverables, and sequencing.',
    reason: 'Add a Roadmap plan so progress and active phases stay visible in the Hub and agent brief.',
    labels: ['planning', 'roadmap'],
    icon: Layers,
    body: `# Project Roadmap

## Phase 1 — Foundation
- [ ] Finalize mission & core constraints
- [ ] Establish architecture baseline

## Phase 2 — Build
- [ ] Implement core workflows in small verified slices

## Phase 3 — Verify & Ship
- [ ] Run end-to-end checks and record milestone handoff`,
  },
  spec: {
    id: 'technical-spec',
    title: 'Technical Specification',
    kind: 'spec',
    summary: 'Contracts, schemas, API surfaces, and invariants.',
    reason: 'Document concrete API/data contracts in a Specification to avoid ambiguity.',
    labels: ['spec', 'api'],
    icon: FileCode2,
    body: `# Technical Specification

## Interfaces & Contracts
Define inputs, outputs, and error cases.

## Data Model
Document schemas and persistence invariants.

## Verification
- [ ] Edge cases and failure modes tested`,
  },
  canvas: {
    id: 'workspace-canvas',
    title: 'Blank Widget Canvas',
    kind: 'note',
    summary: 'Freeform whiteboard canvas with draggable, resizable widgets.',
    reason: 'Start from a clean canvas and drag sticky notes, checklists, tables, or architecture maps side-by-side.',
    labels: ['canvas'],
    icon: LayoutGrid,
    isBlankCanvas: true,
    body: '',
  },
};

export function getSuggestedDocs(artifacts: Artifact[]): {
  primary: SuggestedDocPreset;
  all: SuggestedDocPreset[];
} {
  const hasMission = artifacts.some((a) => /mission|charter|overview|vision|readme/i.test(`${a.id} ${a.title}`));
  const hasDesign = artifacts.some((a) => a.kind === 'design');
  const hasPlan = artifacts.some((a) => a.kind === 'plan');
  const hasSpec = artifacts.some((a) => a.kind === 'spec');

  const missing: SuggestedDocPreset[] = [];
  if (!hasMission) missing.push(PRESETS.mission);
  if (!hasDesign) missing.push(PRESETS.design);
  if (!hasPlan) missing.push(PRESETS.roadmap);
  if (!hasSpec) missing.push(PRESETS.spec);

  const primary = missing[0] || PRESETS.canvas;
  const all = [...missing, PRESETS.canvas];
  return { primary, all };
}

export function ExplorerSuggestionCard({
  projectId,
  artifacts,
  dismissed,
  onDismiss,
  onCreatePreset,
}: {
  projectId: string;
  artifacts: Artifact[];
  dismissed: boolean;
  onDismiss: () => void;
  onCreatePreset: (preset: SuggestedDocPreset) => void;
}) {
  if (dismissed) return null;
  const { primary } = getSuggestedDocs(artifacts);
  if (primary.isBlankCanvas) return null;
  const Icon = primary.icon;

  return (
    <div className="forge-suggest-card" data-project={projectId}>
      <div className="forge-suggest-head">
        <span className="forge-kicker">
          <Sparkles size={11} /> SUGGESTED NEXT
        </span>
        <button type="button" className="forge-suggest-close" aria-label="Dismiss suggestion" onClick={onDismiss}>
          <X size={12} />
        </button>
      </div>
      <strong className="forge-suggest-title">
        <Icon size={13} /> {primary.title}
      </strong>
      <p className="forge-suggest-reason">{primary.reason}</p>
      <ForgeSpecularButton
        variant="secondary"
        size="sm"
        icon={<Plus size={12} />}
        style={{ width: '100%' }}
        onClick={() => onCreatePreset(primary)}
      >
        Create {primary.title}
      </ForgeSpecularButton>
    </div>
  );
}
