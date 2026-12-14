// Simple Domain — Git Worktree Sandbox (ediciones aisladas + diff previo a aprobación)
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const execFileAsync = promisify(execFile);

export async function createTempWorktree({ repoRoot, branchName = null } = {}) {
  const cleanRoot = path.resolve(repoRoot || process.cwd());
  const worktreePath = await fs.mkdtemp(path.join(os.tmpdir(), 'relic-wt-'));
  const args = branchName
    ? ['worktree', 'add', '-b', branchName, worktreePath, 'HEAD']
    : ['worktree', 'add', '--detach', worktreePath, 'HEAD'];

  await execFileAsync('git', args, { cwd: cleanRoot, timeout: 15000 });
  return { repoRoot: cleanRoot, worktreePath };
}

export async function diffWorktree({ worktreePath } = {}) {
  const { stdout } = await execFileAsync('git', ['diff', '--no-color'], {
    cwd: path.resolve(worktreePath),
    timeout: 10000,
  });
  return String(stdout || '');
}

export async function removeTempWorktree({ repoRoot, worktreePath } = {}) {
  try {
    await execFileAsync('git', ['worktree', 'remove', '--force', path.resolve(worktreePath)], {
      cwd: path.resolve(repoRoot || process.cwd()),
      timeout: 10000,
    });
  } catch (err) {
    console.warn('[WorktreeSandbox] git worktree remove fallback:', err?.message || err);
    await fs.rm(path.resolve(worktreePath), { recursive: true, force: true });
  }
}
