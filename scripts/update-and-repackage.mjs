#!/usr/bin/env node
/**
 * Lightweight Ember Workspace dependency updater & Electron repackager.
 * Supports bun or npm (auto-detected), fails fast if install/build fails,
 * and repackages the desktop bundle only when prior steps succeed.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const isWin = process.platform === 'win32';

const helpText = `Ember Workspace — update installs & repackage desktop app

Usage:
  node scripts/update-and-repackage.mjs [options]
  npm run repackage -- [options]

Options:
  --pm auto|bun|npm    Package manager to use (default: auto; prefers bun if bun.lock & bun exist)
  --upgrade            Run update (bun update / npm update) instead of install
  --skip-install       Skip dependency install/update and only rebuild + repackage
  --skip-checks        Skip TypeScript typecheck
  --platform <name>    Target platform for electron/package.mjs (win32|linux|darwin)
  --arch <name>        Target arch for electron/package.mjs (x64|arm64)
  -h, --help           Show this help
`;

const { values } = parseArgs({
  options: {
    pm: { type: 'string', default: 'auto' },
    upgrade: { type: 'boolean', default: false },
    'skip-install': { type: 'boolean', default: false },
    'skip-checks': { type: 'boolean', default: false },
    platform: { type: 'string' },
    arch: { type: 'string' },
    help: { type: 'boolean', short: 'h', default: false },
  },
});

if (values.help) {
  console.log(helpText);
  process.exit(0);
}

function hasBinary(cmd) {
  const res = spawnSync(cmd, ['--version'], {
    cwd: root,
    stdio: 'ignore',
    shell: isWin,
  });
  return res.status === 0;
}

function resolvePm(requested) {
  const mode = String(requested || 'auto').toLowerCase();
  if (!['auto', 'bun', 'npm'].includes(mode)) {
    throw new Error(`Invalid --pm "${requested}". Use auto, bun, or npm.`);
  }
  if (mode === 'bun') {
    if (!hasBinary('bun')) throw new Error('Requested --pm bun, but bun is not on PATH.');
    return 'bun';
  }
  if (mode === 'npm') {
    if (!hasBinary(isWin ? 'npm.cmd' : 'npm')) throw new Error('Requested --pm npm, but npm is not on PATH.');
    return 'npm';
  }
  if (existsSync(path.join(root, 'bun.lock')) && hasBinary('bun')) return 'bun';
  return 'npm';
}

function checkRunningDesktopApp() {
  if (!isWin) return;
  const check = spawnSync('tasklist', ['/FI', 'IMAGENAME eq Ember Workspace.exe', '/NH'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  if (check.status === 0 && /Ember Workspace\.exe/i.test(check.stdout || '')) {
    throw new Error(
      'Ember Workspace.exe is currently running. Close it first so release/ can be safely overwritten.',
    );
  }
}

function runStep(label, cmd, args) {
  const started = Date.now();
  console.log(`\n==> ${label}`);
  console.log(`    ${cmd} ${args.join(' ')}`);
  const res = spawnSync(cmd, args, {
    cwd: root,
    stdio: 'inherit',
    shell: isWin,
  });
  const sec = ((Date.now() - started) / 1000).toFixed(1);
  if (res.error) {
    throw new Error(`${label} failed to launch (${res.error.message}).`);
  }
  if (res.status !== 0) {
    throw new Error(`${label} failed with exit code ${res.status} after ${sec}s. Aborting repackage.`);
  }
  console.log(`    OK (${sec}s)`);
  return sec;
}

const totalStart = Date.now();

try {
  const pm = resolvePm(values.pm);
  const pmBin = pm === 'bun' ? 'bun' : isWin ? 'npm.cmd' : 'npm';
  const execBin = pm === 'bun' ? 'bunx' : isWin ? 'npx.cmd' : 'npx';
  console.log(`Ember repackage pipeline · package manager: ${pm}`);

  const timings = [];

  if (!values['skip-install']) {
    const installCmd = values.upgrade ? 'update' : 'install';
    timings.push([
      `Dependencies (${pm} ${installCmd})`,
      runStep(`Updating dependencies with ${pm} ${installCmd}`, pmBin, [installCmd]),
    ]);
  } else {
    console.log('\n==> Skipping dependency install (--skip-install)');
  }

  if (!values['skip-checks']) {
    timings.push([
      'TypeScript check',
      runStep('Typechecking workspace', pmBin, ['run', 'typecheck']),
    ]);
  }

  timings.push([
    'Astro static UI build',
    runStep('Building Astro desktop UI', execBin, ['astro', 'build', '--root', 'astro-app']),
  ]);

  checkRunningDesktopApp();

  const pkgArgs = ['electron/package.mjs'];
  if (values.platform) pkgArgs.push('--platform', values.platform);
  if (values.arch) pkgArgs.push('--arch', values.arch);
  timings.push([
    'Electron desktop package',
    runStep('Packaging Electron app', process.execPath, pkgArgs),
  ]);

  const totalSec = ((Date.now() - totalStart) / 1000).toFixed(1);
  const platform = values.platform || process.platform;
  const arch = values.arch || process.arch;
  const outDir = path.join(root, 'release', `Ember Workspace-${platform}-${arch}`);
  console.log('\n=== Repackage Complete ===');
  for (const [name, sec] of timings) console.log(`  - ${name}: ${sec}s`);
  console.log(`  Total: ${totalSec}s`);
  console.log(`  Output: ${outDir}`);
} catch (error) {
  console.error(`\n[repackage] ${error.message}`);
  process.exit(1);
}
