import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ModelTransport } from '@/models/modelTransport';
import { resolveFilePath } from '@/platform/common/path';
import { ipcService } from '@/services/IPCService';
import { isSubPath, normalizePathForComparison } from '@/utils/filePath';

export interface SkillWorkspaceContext {
  workspacePath?: string;
  isRemote?: boolean;
  projectId?: number;
}

interface SkillOpenabilityRecord {
  name: string;
  path: string;
  isBuiltin: boolean;
}

const CACHE_TTL_MS = 30_000;
const cache = new Map<string, { checkedAt: number; skills: SkillOpenabilityRecord[] }>();
const inflight = new Map<string, Promise<SkillOpenabilityRecord[]>>();

function keyForContext(ctx: SkillWorkspaceContext, cacheNamespace = 'local'): string {
  return `${cacheNamespace}:${ctx.projectId ?? ''}:${ctx.isRemote === true ? 'remote' : 'local'}:${ctx.workspacePath ?? ''}`;
}

function resolveForCompare(filePath: string, workspacePath: string | undefined): string {
  if (!workspacePath) return normalizePathForComparison(filePath);
  return normalizePathForComparison(resolveFilePath(workspacePath, filePath));
}

function isPathInsideDir(filePath: string, dirPath: string): boolean {
  return isSubPath(filePath, dirPath);
}

function getCachedRecords(key: string): SkillOpenabilityRecord[] | undefined {
  const cached = cache.get(key);
  if (!cached) return undefined;
  if (Date.now() - cached.checkedAt <= CACHE_TTL_MS) return cached.skills;
  cache.delete(key);
  return undefined;
}

async function getSkillOpenabilityRecords(
  ctx: SkillWorkspaceContext,
  options: {
    refresh?: boolean;
    transport?: Pick<ModelTransport, 'skills'>;
    cacheNamespace?: string;
  } = {},
): Promise<SkillOpenabilityRecord[]> {
  const key = keyForContext(ctx, options.cacheNamespace);
  if (!options?.refresh) {
    const cached = getCachedRecords(key);
    if (cached) return cached;
  }

  const existing = inflight.get(key);
  if (existing) return existing;

  const transport = options.transport ?? ipcService;
  const request = transport.skills.getSkills(ctx, { includeHiddenBuiltin: true }).then(skills => {
    const records = skills
      .filter(skill => skill.name && skill.path)
      .map(skill => ({
        name: skill.name,
        path: resolveForCompare(skill.path, ctx.workspacePath),
        isBuiltin: skill.isBuiltin === true,
      }));

    cache.set(key, { checkedAt: Date.now(), skills: records });
    return records;
  });

  inflight.set(key, request);
  try {
    return await request;
  } finally {
    inflight.delete(key);
  }
}

function findSkill(records: SkillOpenabilityRecord[], skillName: string | undefined) {
  if (!skillName || skillName === 'unknown') return undefined;
  return records.find(skill => skill.name === skillName);
}

function getOpenableSkillFromRecords(
  records: SkillOpenabilityRecord[] | undefined,
  skillName: string | undefined,
): SkillOpenabilityRecord | undefined {
  const skill = records ? findSkill(records, skillName) : undefined;
  if (!skill?.path || skill.isBuiltin === true) return undefined;
  return skill;
}

function canOpenFileFromRecords(
  records: SkillOpenabilityRecord[] | undefined,
  filePath: string | undefined,
  workspacePath: string | undefined,
): boolean {
  if (!records || !filePath) return false;
  const absoluteFilePath = resolveForCompare(filePath, workspacePath);
  return !records
    .filter(skill => skill.isBuiltin)
    .some(skill => isPathInsideDir(absoluteFilePath, skill.path));
}

export function invalidateSkillMetadataOpenability(ctx?: SkillWorkspaceContext): void {
  if (!ctx) {
    cache.clear();
    return;
  }
  cache.delete(keyForContext(ctx));
}

export function useSkillMetadataOpenability(
  ctx: SkillWorkspaceContext,
  options: {
    transport?: Pick<ModelTransport, 'skills'>;
    cacheNamespace?: string;
  } = {},
): {
  canOpenSkill(skillName: string | undefined): boolean;
  getOpenableSkillPath(skillName: string | undefined): string | undefined;
  ensureCanOpenSkill(
    skillName: string | undefined,
  ): Promise<{ canOpen: boolean; path?: string }>;
  canOpenFile(filePath: string | undefined): boolean;
  ensureCanOpenFile(filePath: string | undefined): Promise<boolean>;
} {
  const key = keyForContext(ctx, options.cacheNamespace);
  const [records, setRecords] = useState<SkillOpenabilityRecord[] | undefined>(() =>
    getCachedRecords(key),
  );

  useEffect(() => {
    let canceled = false;
    setRecords(getCachedRecords(key));

    getSkillOpenabilityRecords(ctx, options)
      .then(nextRecords => {
        if (!canceled) setRecords(nextRecords);
      })
      .catch(() => {
        if (!canceled) setRecords(undefined);
      });

    return () => {
      canceled = true;
    };
  }, [key, ctx.workspacePath, ctx.isRemote, ctx.projectId, options.transport]);

  const canOpenSkill = useCallback(
    (skillName: string | undefined) => Boolean(getOpenableSkillFromRecords(records, skillName)),
    [records],
  );

  const getOpenableSkillPath = useCallback(
    (skillName: string | undefined) => getOpenableSkillFromRecords(records, skillName)?.path,
    [records],
  );

  const ensureCanOpenSkill = useCallback(
    async (skillName: string | undefined) => {
      try {
        const nextRecords = await getSkillOpenabilityRecords(ctx, { ...options, refresh: true });
        const skill = getOpenableSkillFromRecords(nextRecords, skillName);
        return { canOpen: Boolean(skill), path: skill?.path };
      } catch {
        return { canOpen: false };
      }
    },
    [ctx.workspacePath, ctx.isRemote, ctx.projectId, options.transport, options.cacheNamespace],
  );

  const canOpenFile = useCallback(
    (filePath: string | undefined) => canOpenFileFromRecords(records, filePath, ctx.workspacePath),
    [records, ctx.workspacePath],
  );

  const ensureCanOpenFile = useCallback(
    async (filePath: string | undefined) => {
      try {
        const nextRecords = await getSkillOpenabilityRecords(ctx, { ...options, refresh: true });
        return canOpenFileFromRecords(nextRecords, filePath, ctx.workspacePath);
      } catch {
        return false;
      }
    },
    [ctx.workspacePath, ctx.isRemote, ctx.projectId, options.transport, options.cacheNamespace],
  );

  return useMemo(
    () => ({
      canOpenSkill,
      getOpenableSkillPath,
      ensureCanOpenSkill,
      canOpenFile,
      ensureCanOpenFile,
    }),
    [canOpenSkill, getOpenableSkillPath, ensureCanOpenSkill, canOpenFile, ensureCanOpenFile],
  );
}
