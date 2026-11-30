import { lstat, readdir, readFile, rm } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import type { AgentRuntimeConfig } from '../contracts/agent.js';
import { processAlive } from '../platform/retention.js';
import type { Storage } from '../storage/index.js';

type WorkspaceReader = {
  batches: Pick<Storage['batches'], 'prunable' | 'owner'>;
  tasks: Pick<Storage['tasks'], 'find'>;
};

const workspaceName = /^task-[0-9a-f-]{36}$/;
const optionalStat = (path: string) => lstat(path).catch(error => { if (error.code !== 'ENOENT') throw error; });

function directWorkspace(root: string, value: string): string | undefined {
  const path = resolve(value);
  if (dirname(path) === root && workspaceName.test(basename(path))) return path;
}

async function workspaceOwner(path: string): Promise<{ kind: 'task' | 'batch'; id: string; pid: number } | undefined> {
  const marker = join(path, '.feedgarden-workspace.json');
  const metadata = await optionalStat(marker);
  if (!metadata?.isFile() || metadata.size > 4096) return;
  let owner;
  try { owner = JSON.parse(await readFile(marker, 'utf8')); }
  catch (error) { if (error instanceof SyntaxError) return; throw error; }
  if (owner?.version !== 1) return;
  const pid = owner.pid ?? 0;
  if (typeof owner.batch === 'string' && owner.task === undefined) return { kind: 'batch', id: owner.batch, pid };
  if (typeof owner.task === 'string' && owner.batch === undefined) return { kind: 'task', id: owner.task, pid };
}

async function* workspaceCandidates(agent: AgentRuntimeConfig, store: WorkspaceReader, at: string) {
  if (!agent.workspaceRetentionDays) return;
  const root = resolve(agent.runtimeDirectory);
  if (!(await optionalStat(root))?.isDirectory()) return;
  const cutoff = new Date(Date.parse(at) - agent.workspaceRetentionDays * 86400_000).toISOString();
  // Deferred batches are not resumed: their pending jobs are re-batched on the
  // next run. Auxiliary pending/running tasks resume in place, so only accepted
  // and exhausted failed tasks may lose their directories. Keep all DB evidence.
  const known = new Map(store.batches.prunable(cutoff, cutoff).map(row => [resolve(row.workspace), row]));
  // Old preparation directories and superseded attempts retain ownership markers
  // even after the current DB pointer moves. Only prune old, proven, unreferenced
  // children; active pointers, unknown directories and links remain untouched.
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || !workspaceName.test(entry.name)) continue;
    const path = join(root, entry.name);
    const row = known.get(path), directory = await optionalStat(path);
    if (!directory?.isDirectory() || !row && directory.mtimeMs >= Date.parse(cutoff)) continue;
    const owner = await workspaceOwner(path);
    if (!owner) continue;
    const auxiliary = owner.kind === 'task';
    if (row) {
      if (row.id === owner.id && Boolean(row.auxiliary) === auxiliary) yield { ...row, path };
      continue;
    }
    const current = auxiliary ? store.tasks.find(owner.id) : store.batches.owner(owner.id);
    if (current && resolve(current.workspace) !== path) yield { id: owner.id, workspace: path, auxiliary, path };
  }
}

export async function previewWorkspaces(agent: AgentRuntimeConfig, store: WorkspaceReader, at: string): Promise<string[]> {
  const paths: string[] = [];
  for await (const row of workspaceCandidates(agent, store, at)) paths.push(row.path);
  return paths;
}

export async function pruneWorkspaces(agent: AgentRuntimeConfig, store: Storage, at: string): Promise<string[]> {
  const removed: string[] = [];
  for await (const row of workspaceCandidates(agent, store, at)) {
    store.assertLease();
    await rm(row.path, { recursive: true, force: true });
    store.assertLease();
    (row.auxiliary ? store.tasks.clearWorkspace : store.batches.clearWorkspace)(row.id, row.workspace);
    removed.push(row.path);
  }
  return removed;
}

export async function pruneWorkspaceReceipts(agent: AgentRuntimeConfig, store: Storage, signal: AbortSignal) {
  const root = resolve(agent.runtimeDirectory), files: string[] = [], skipped: string[] = [];
  for (const receipt of store.retention.files()) {
    signal.throwIfAborted();
    const path = directWorkspace(root, receipt.path);
    try {
      const parent = await optionalStat(root);
      if (path && (!parent || parent.isDirectory())) {
        const directory = parent ? await optionalStat(path) : undefined;
        const owner = directory?.isDirectory() ? await workspaceOwner(path) : undefined;
        if (!directory || owner?.id === receipt.owner && owner.kind === receipt.kind && !processAlive(owner.pid)) {
          signal.throwIfAborted();
          store.assertLease();
          if (directory) { await rm(path, { recursive: true, force: true }); files.push(path); }
          store.assertLease();
          store.retention.fileDone(receipt.path);
          continue;
        }
      }
      skipped.push(receipt.path);
    } catch (error) {
      signal.throwIfAborted();
      store.assertLease();
      skipped.push(receipt.path + ': ' + String(error));
    }
  }
  return { files, skipped };
}
