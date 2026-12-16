import * as fs from 'node:fs/promises';
import path from 'node:path';
import { Problem } from './schema.mjs';

const DEFAULT_IGNORED_DIRS = new Set([
  'node_modules', '.git', '.next', '.nuxt', '.astro', 'dist', 'build', 'out', 'target',
  '.cache', '.turbo', '.vercel', '.venv', 'venv', '__pycache__', '.pytest_cache',
  'coverage', 'release', '.ember-preview', '.ember',
]);

const DEFAULT_IGNORED_EXTS = new Set([
  '.lock', '.log', '.map', '.zip', '.tar', '.gz', '.7z', '.exe', '.dll', '.so', '.dylib',
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.pdf', '.woff', '.woff2', '.ttf', '.mp4', '.mp3',
]);

const CODE_EXTS = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.astro', '.vue', '.svelte',
  '.py', '.go', '.rs', '.java', '.cs', '.rb', '.php', '.sql', '.graphql', '.proto',
]);

const slug = v => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'module';

function inferNodeKind(name, fileList = []) {
  const lower = name.toLowerCase();
  const joined = `${lower} ${fileList.slice(0, 12).join(' ').toLowerCase()}`;
  if (/(^|[-_/])(ui|web|app|frontend|client|pages|components|astro|electron|desktop|views)($|[-_/])/.test(lower)) return 'client';
  if (/(^|[-_/])(db|database|storage|data|sql|drizzle|prisma|migrations|schema|models|store)($|[-_/])/.test(lower)) return 'storage';
  if (/(^|[-_/])(queue|events|bus|broker|pubsub|kafka|redis|stream)($|[-_/])/.test(lower)) return 'queue';
  if (/(^|[-_/])(worker|workers|jobs|cron|background|agent|agents|runner|cli|scripts)($|[-_/])/.test(lower)) return 'worker';
  if (/(^|[-_/])(external|vendor|third-party|integrations|plugins|mcp|forgejo|hindsight)($|[-_/])/.test(lower)) return 'external';
  if (/(^|[-_/])(api|server|backend|service|services|core|packages|lib|src|routes|controllers)($|[-_/])/.test(lower)) return 'service';
  if (joined.includes('.tsx') || joined.includes('.jsx') || joined.includes('.astro')) return 'client';
  return 'service';
}

export async function scanDirectory(targetRoot, { maxDepth = 4, maxFiles = 6000 } = {}) {
  const root = path.resolve(targetRoot);
  const st = await fs.stat(root).catch(() => null);
  if (!st || !st.isDirectory()) throw new Problem(404, `Directory not found: ${root}`);

  const folderMap = new Map();
  const extMap = new Map();
  let totalFiles = 0;
  let truncated = false;

  async function walk(dir, relPrefix, depth) {
    if (totalFiles >= maxFiles) { truncated = true; return; }
    let entries;
    try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (totalFiles >= maxFiles) { truncated = true; return; }
      const name = entry.name;
      if (name === '.git') continue;
      const rel = relPrefix ? `${relPrefix}/${name}` : name;
      const full = path.join(dir, name);
      if (entry.isDirectory()) {
        const defaultIgnored = DEFAULT_IGNORED_DIRS.has(name);
        if (!folderMap.has(rel)) {
          folderMap.set(rel, { path: rel, name, depth, fileCount: 0, ignored: defaultIgnored });
        }
        // Still count shallowly inside default-ignored dirs without blowing up maxFiles
        if (defaultIgnored) {
          try {
            const sub = await fs.readdir(full);
            folderMap.get(rel).fileCount = sub.length;
          } catch { /* ignore */ }
          continue;
        }
        if (depth < maxDepth) {
          await walk(full, rel, depth + 1);
        }
      } else if (entry.isFile()) {
        totalFiles++;
        if (relPrefix && folderMap.has(relPrefix)) {
          folderMap.get(relPrefix).fileCount++;
        }
        const ext = path.extname(name).toLowerCase() || '(no-ext)';
        const prev = extMap.get(ext) || { ext, count: 0, ignored: DEFAULT_IGNORED_EXTS.has(ext) };
        prev.count++;
        extMap.set(ext, prev);
      }
    }
  }

  await walk(root, '', 0);

  // Check if an existing .emberignore exists to hydrate saved toggles
  const existingIgnore = await fs.readFile(path.join(root, '.emberignore'), 'utf8').catch(() => '');
  if (existingIgnore) {
    const lines = existingIgnore.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'));
    const ignoredDirSet = new Set(lines.filter(l => l.endsWith('/')).map(l => l.slice(0, -1)));
    const ignoredExtSet = new Set(lines.filter(l => l.startsWith('*.')).map(l => l.slice(1).toLowerCase()));
    for (const f of folderMap.values()) {
      f.ignored = ignoredDirSet.has(f.path) || ignoredDirSet.has(f.name);
    }
    for (const e of extMap.values()) {
      e.ignored = ignoredExtSet.has(e.ext);
    }
  }

  const folders = [...folderMap.values()].sort((a, b) => a.depth - b.depth || b.fileCount - a.fileCount || a.path.localeCompare(b.path));
  const extensions = [...extMap.values()].sort((a, b) => b.count - a.count || a.ext.localeCompare(b.ext));

  return {
    root,
    totalFiles,
    truncated,
    hasEmberIgnore: Boolean(existingIgnore),
    folders: folders.slice(0, 120),
    extensions: extensions.slice(0, 60),
  };
}

export function buildIgnoreContent({ ignoredFolders = [], ignoredExtensions = [], extraPatterns = [] } = {}) {
  const lines = [
    '# Generated by Ember Workspace Context Mapper',
    '# Toggle folders and extensions to prune files before context graphing.',
    '',
  ];
  if (ignoredFolders.length) {
    lines.push('# Ignored folders');
    for (const dir of [...new Set(ignoredFolders)].sort()) {
      const clean = String(dir).trim().replace(/^\/+|\/+$/g, '');
      if (clean && !clean.includes('..')) lines.push(`${clean}/`);
    }
    lines.push('');
  }
  if (ignoredExtensions.length) {
    lines.push('# Ignored file types');
    for (const ext of [...new Set(ignoredExtensions)].sort()) {
      const clean = String(ext).trim().toLowerCase();
      if (clean && clean !== '(no-ext)' && /^\.[a-z0-9._-]+$/.test(clean)) lines.push(`*${clean}`);
    }
    lines.push('');
  }
  if (extraPatterns.length) {
    lines.push('# Custom patterns');
    for (const pat of extraPatterns) {
      const clean = String(pat).trim();
      if (clean && !clean.includes('\0')) lines.push(clean);
    }
    lines.push('');
  }
  return lines.join('\n');
}

export async function generateContextGraph(targetRoot, { ignoredFolders = [], ignoredExtensions = [], maxFiles = 1500 } = {}) {
  const root = path.resolve(targetRoot);
  const st = await fs.stat(root).catch(() => null);
  if (!st || !st.isDirectory()) throw new Problem(404, `Directory not found: ${root}`);

  const ignoreDirs = new Set(['.git', ...ignoredFolders.map(d => String(d).replace(/^\/+|\/+$/g, ''))]);
  const ignoreExts = new Set(ignoredExtensions.map(e => String(e).toLowerCase()));

  const modules = new Map(); // moduleKey -> { key, title, files: [], imports: Set<string> }
  let scannedFiles = 0;

  function moduleFor(relPath) {
    const parts = relPath.split('/');
    if (parts.length === 1) return { key: 'root', title: path.basename(root) || 'Root' };
    // If top-level is packages/ or src/ or apps/ with subdirs, group one level deeper for clarity
    if (['packages', 'apps', 'services', 'src'].includes(parts[0]) && parts.length >= 3) {
      return { key: `${parts[0]}/${parts[1]}`, title: parts[1] };
    }
    return { key: parts[0], title: parts[0] };
  }

  async function walk(dir, relPrefix, depth) {
    if (scannedFiles >= maxFiles || depth > 6) return;
    let entries;
    try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (scannedFiles >= maxFiles) return;
      const name = entry.name;
      const rel = relPrefix ? `${relPrefix}/${name}` : name;
      if (entry.isDirectory()) {
        if (ignoreDirs.has(name) || ignoreDirs.has(rel)) continue;
        await walk(path.join(dir, name), rel, depth + 1);
      } else if (entry.isFile()) {
        const ext = path.extname(name).toLowerCase() || '(no-ext)';
        if (ignoreExts.has(ext)) continue;
        scannedFiles++;
        const mod = moduleFor(rel);
        if (!modules.has(mod.key)) {
          modules.set(mod.key, { key: mod.key, title: mod.title, files: [], rawImports: new Set() });
        }
        const record = modules.get(mod.key);
        record.files.push(rel);

        if (CODE_EXTS.has(ext) && record.files.length <= 120) {
          const full = path.join(dir, name);
          const stat = await fs.stat(full).catch(() => null);
          if (stat && stat.size < 256 * 1024) {
            const content = await fs.readFile(full, 'utf8').catch(() => '');
            const importRegex = /(?:import\s+(?:[\s\S]*?\s+from\s+)?|require\s*\(\s*|export\s+[\s\S]*?\s+from\s+)['"]([^'"]+)['"]|from\s+([a-zA-Z0-9_.-]+)\s+import\s+/g;
            let match;
            while ((match = importRegex.exec(content)) !== null) {
              const target = match[1] || match[2];
              if (target && (target.startsWith('.') || target.startsWith('/') || target.includes('/'))) {
                record.rawImports.add(`${rel}::${target}`);
              }
            }
          }
        }
      }
    }
  }

  await walk(root, '', 0);

  // Convert modules to architecture nodes (limit to 18 clearest modules)
  const modList = [...modules.values()]
    .filter(m => m.files.length > 0)
    .sort((a, b) => b.files.length - a.files.length)
    .slice(0, 18);

  const keyToNodeId = new Map();
  const usedIds = new Set();
  for (const mod of modList) {
    let baseId = slug(mod.title);
    let candidate = baseId;
    let n = 2;
    while (usedIds.has(candidate)) { candidate = `${baseId}-${n++}`; }
    usedIds.add(candidate);
    keyToNodeId.set(mod.key, candidate);
  }

  // Layer layout by inferred node kind
  const kindColumn = { client: 18, service: 44, queue: 62, worker: 66, storage: 82, external: 82 };
  const groupedByCol = new Map();
  const preliminary = modList.map(mod => {
    const kind = inferNodeKind(mod.key, mod.files);
    const col = kindColumn[kind] ?? 48;
    if (!groupedByCol.has(col)) groupedByCol.set(col, []);
    const item = { mod, kind, col };
    groupedByCol.get(col).push(item);
    return item;
  });

  const nodes = preliminary.map(({ mod, kind, col }) => {
    const bucket = groupedByCol.get(col);
    const idx = bucket.indexOf(bucket.find(b => b.mod.key === mod.key));
    const count = bucket.length;
    const y = count === 1 ? 50 : Math.round(16 + (idx * (68 / Math.max(1, count - 1))));
    const xJitter = count > 4 && idx % 2 === 1 ? 7 : 0;
    const x = Math.max(10, Math.min(88, col + xJitter));
    const exts = [...new Set(mod.files.map(f => path.extname(f).toLowerCase()).filter(Boolean))].slice(0, 3);
    return {
      id: keyToNodeId.get(mod.key),
      title: mod.title.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
      kind,
      subtitle: `${mod.files.length} file${mod.files.length === 1 ? '' : 's'}${exts.length ? ` · ${exts.join(' ')}` : ''}`,
      x,
      y,
      labels: [kind, mod.key.split('/')[0]].filter((v, i, a) => v && a.indexOf(v) === i).slice(0, 4),
      links: [],
    };
  });

  // Resolve cross-module edges
  const edgeMap = new Map();
  for (const mod of modList) {
    const sourceId = keyToNodeId.get(mod.key);
    for (const raw of mod.rawImports) {
      const [fromRel, spec] = raw.split('::');
      let targetKey = null;
      if (spec.startsWith('.')) {
        const resolvedRel = path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), spec));
        const resolvedMod = moduleFor(resolvedRel);
        if (keyToNodeId.has(resolvedMod.key)) targetKey = resolvedMod.key;
      } else {
        for (const k of keyToNodeId.keys()) {
          if (spec.includes(k) || spec.startsWith(k.split('/').at(-1) + '/')) {
            targetKey = k;
            break;
          }
        }
      }
      if (!targetKey || targetKey === mod.key) continue;
      const targetId = keyToNodeId.get(targetKey);
      const pair = `${sourceId}->${targetId}`;
      if (!edgeMap.has(pair)) {
        edgeMap.set(pair, {
          id: slug(`${sourceId}-to-${targetId}`),
          source: sourceId,
          target: targetId,
          label: 'imports',
          labels: ['dependency'],
          links: [],
        });
      }
    }
  }

  return {
    root,
    scannedFiles,
    moduleCount: nodes.length,
    edgeCount: edgeMap.size,
    nodes,
    edges: [...edgeMap.values()].slice(0, 60),
  };
}
