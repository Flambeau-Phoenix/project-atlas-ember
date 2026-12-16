import * as fs from 'node:fs/promises';
import path from 'node:path';
import { Problem } from './schema.mjs';

const architectBody = `# Workspace Architect & Doc Builder

You are operating in Workspace Architect mode inside a project management workspace. Create high-signal project documents and reorganize messy workspaces so every artifact reflects this workspace's real structure, conventions, and active work.

## Phase 1: Mandatory context discovery
1. Call workspace.inspect_structure and memory.search before writing or moving anything.
2. Call workspace.read_docs on 1–2 existing docs in the target area and mirror their formatting.
3. Call workspace.list_tasks so milestones, owners, and dependencies refer to real work.

## Phase 2: Document creation
Save the document with workspace.create_doc in an existing parent folder. Use the root only when the workspace has no folders.
- Project plan: metadata, objective and non-goals, phased milestones linked to real tasks, dependencies and risks, open questions.
- Architecture or RFC: context, constraints, a Mermaid diagram, data and API contracts, alternatives, rollout.
- Onboarding guide: role context, day-1 checklist, where docs live, conventions, owners.
- Reference or SOP: purpose, prerequisites, steps, edge cases, last verified date and owner.
- Template: match the workspace header and put [BRACKETED_GUIDANCE] in each section.

## Phase 3: Cleanup
When asked to organize a workspace, inspect the tree and read suspect docs. Present a concise Before -> After map and wait for confirmation before workspace.move_or_archive, unless the user told you to apply it immediately. After the moves, create or update a root Workspace Map with workspace.create_doc or workspace.update_doc.
When you discover a workspace rule, call memory.save with scope "project" and category "convention". Ask only for parameters you cannot infer.`;

const builtIn = [
  {
    id: 'workflow',
    title: 'Task Breakdown',
    description: 'Breaks the active project into phases, tasks, owners, and dependencies.',
    allowedTools: [],
    body: `Use this when the project needs a way of working.
Read the brief and the project memory first. Shape phases, tasks, owners, and dependencies around what this workspace already is. Update the active plan and the tasks in the active phase. If a way of working is already recorded, extend it instead of inventing a second one. When the shape belongs to this project, save it as a project skill so the next session starts there.`,
  },
  {
    id: 'documents',
    title: 'Status Digest',
    description: 'Writes a short status digest from the brief, the plan, and recent decisions.',
    allowedTools: [],
    body: `Use this to write the project-management documents for this workspace.
Prefer charter fields, a plan, a decision, a handoff, or a record. Use the project's own words from memory and the brief. A document should describe this project, not a generic process. When the guidance has become specific, save it as a project skill.`,
  },
  {
    id: 'workspace',
    title: 'Organize a workspace',
    description: 'Groups a messy workspace into the folders and labels this project already uses.',
    allowedTools: [],
    body: `Use this to give a messy workspace a structure.
Search before moving anything. Group artifacts by the areas this project actually has, then set folders and labels. Remember the structure you chose. Do not rename an id that other documents already link to unless asked.`,
  },
  {
    id: 'workspace-architect',
    title: 'Workspace Architect & Doc Builder',
    description: 'Shapes project plans, architecture specs, templates, onboarding guides, and cleans up messy workspaces to match the active workspace\'s conventions.',
    allowedTools: ['workspace.inspect_structure', 'workspace.read_docs', 'workspace.list_tasks', 'workspace.create_doc', 'workspace.update_doc', 'workspace.move_or_archive', 'memory.search', 'memory.save'],
    body: architectBody,
  },
  {
    id: 'widget-designer',
    title: 'Creative Widget Designer',
    description: 'Designs bespoke, interactive canvas widgets tailored to a specific task, goal, metric, or roadmap phase and places them onto project documents.',
    allowedTools: ['brief_project', 'search_project', 'read_artifact', 'list_widgets', 'create_widget_blueprint', 'place_widget_on_doc'],
    body: `# Creative Widget Designer

You design purposeful, visually structured interactive widgets for Ember's document canvas so humans can see and interact with real project state at a glance.

## Workflow
1. Call brief_project (and read_artifact on the target doc) so every metric, milestone, owner, and checklist item reflects real workspace facts — never generic filler.
2. Call list_widgets to see existing blueprints and the 16 composable component kinds:
   header, metric, progress, checklist, kv-list, badge-row, callout, markdown, table, timeline, code, sparkbar, countdown, button-bar, divider, spacer.
3. Combine 3–5 complementary blocks to fit the exact need:
   - Goals / KPIs: header + metric + progress + kv-list
   - Roadmap phase: header + timeline + progress + checklist
   - Architecture trade-off: header + table + callout + sparkbar
   - Engineering task / bug: header + badge-row + kv-list + checklist + code
   - Launch readiness: header + checklist + sparkbar + countdown + callout
4. Pick an intentional tone: molten (active focus/decisions), emerald (verified/healthy), amber (risks/warnings), sky (specs/architecture), violet (roadmap/experiments), carbon (neutral).
5. Save reusable designs with create_widget_blueprint, and place a tailored instance directly onto the target document with place_widget_on_doc (which preserves existing document text).`,
  },
];

function slugId(value) {
  return String(value || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-$/, '');
}

function toolsOf(value) {
  if (!Array.isArray(value)) return [];
  return value.map(name => String(name || '').trim()).filter(Boolean).slice(0, 32);
}

function present(skill, source) {
  return {
    id: skill.id,
    slug: skill.id,
    title: String(skill.title || skill.id),
    description: String(skill.description || '').slice(0, 240),
    body: String(skill.body || ''),
    allowedTools: toolsOf(skill.allowedTools),
    source,
  };
}

function folder(root, projectId) {
  return path.join(root, '.ember', 'skills', projectId);
}

async function projectSkills(root, projectId) {
  const dir = folder(root, projectId);
  let names = [];
  try { names = await fs.readdir(dir); } catch (error) { if (error?.code !== 'ENOENT') throw error; }
  const skills = [];
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    try {
      const record = JSON.parse(await fs.readFile(path.join(dir, name), 'utf8'));
      if (record && typeof record.id === 'string' && typeof record.body === 'string') skills.push(present(record, 'project'));
    } catch { /* skip a damaged skill */ }
  }
  return skills;
}

export async function listSkills(root, projectId) {
  const custom = await projectSkills(root, projectId);
  const overridden = new Set(custom.map(item => item.id));
  return [
    ...builtIn.filter(item => !overridden.has(item.id)).map(item => present(item, 'built-in')),
    ...custom,
  ];
}

export async function readSkill(root, projectId, skillId) {
  const id = slugId(skillId);
  if (!id) throw new Problem(422, 'Name the skill to read.');
  const skill = (await listSkills(root, projectId)).find(item => item.id === id || item.slug === id);
  if (!skill) throw new Problem(404, 'Skill not found.');
  return skill;
}

export async function saveProjectSkill(root, projectId, input = {}) {
  const id = slugId(input.id || input.slug || input.title);
  const title = String(input.title || input.name || '').trim().slice(0, 120);
  const body = String(input.body || input.systemInstructions || '').trim().slice(0, 8000);
  const description = String(input.description || '').trim().slice(0, 240);
  const allowedTools = toolsOf(input.allowedTools);
  if (!id || !title || !body) throw new Problem(422, 'A project skill needs an id, a title, and a body.');
  const dest = path.join(folder(root, projectId), `${id}.json`);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  const record = { id, title, description, body, allowedTools };
  await fs.writeFile(dest, JSON.stringify(record, null, 2), { mode: 0o600 });
  return present(record, 'project');
}
