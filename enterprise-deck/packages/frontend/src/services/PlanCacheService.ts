import { PlanFileItem, PlanListChangeEvent } from '@verdent/main/types';
import dayjs from 'dayjs';
import { makeAutoObservable, observable } from 'mobx';
import type { ModelTransport } from '../models/modelTransport';
import type { ProjectSourceKind } from '../models/projectSource';
import { ipcEvent, ipcService } from './IPCService';

export interface PlanFileInfo {
  id: string;
  path: string;
  name: string;
  fullName: string;
  sessionId?: string;
  toolReqId?: string;
  mtimeMs?: string;
}

const TOOL_ID_PATTERN = '(?:toolu|call|fc)_[a-zA-Z0-9]+(?:_[a-zA-Z0-9]+)*';

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function extractPlanDisplayName(filename: string): string {
  const nameWithoutExt = filename.replace(/\.md$/, '');
  const pattern = new RegExp(`^.+-${TOOL_ID_PATTERN}-(.+)$`);
  const match = nameWithoutExt.match(pattern);
  if (match && match[1]) {
    return safeDecode(match[1]);
  }
  const legacyPattern = new RegExp(`^${TOOL_ID_PATTERN}-?(.+)$`);
  const legacyMatch = nameWithoutExt.match(legacyPattern);
  if (legacyMatch && legacyMatch[1]) {
    return safeDecode(legacyMatch[1]);
  }
  return safeDecode(nameWithoutExt);
}

function extractSessionId(filename: string): string | undefined {
  const nameWithoutExt = filename.replace(/\.md$/, '');
  const pattern = new RegExp(`^(.+)-${TOOL_ID_PATTERN}-`);
  const match = nameWithoutExt.match(pattern);
  return match ? match[1] : undefined;
}

function extractToolReqId(filename: string): string | undefined {
  const nameWithoutExt = filename.replace(/\.md$/, '');
  const pattern = new RegExp(`(${TOOL_ID_PATTERN})`);
  const match = nameWithoutExt.match(pattern);
  return match ? match[1] : undefined;
}

class PlanCacheService {
  private static instance: PlanCacheService;
  private plansByProject = observable.map<string, PlanFileInfo[]>();
  private cleanupBySource = new Map<ProjectSourceKind, () => void>();
  private refreshTimerIds = new Map<ProjectSourceKind, ReturnType<typeof setTimeout>>();
  private refreshPromises = new Map<ProjectSourceKind, Promise<void>>();
  private loadedSources = new Set<ProjectSourceKind>();

  private constructor() {
    makeAutoObservable(this);
    this.setupPlanListChangeListener();
  }

  static getInstance(): PlanCacheService {
    if (!PlanCacheService.instance) {
      PlanCacheService.instance = new PlanCacheService();
    }
    return PlanCacheService.instance;
  }

  private setupPlanListChangeListener(): void {
    this.setupPlanListChangeListenerForSource('local', ipcEvent);
  }

  private setupPlanListChangeListenerForSource(
    source: ProjectSourceKind,
    eventSource: Pick<typeof ipcEvent, 'on'>,
  ): void {
    if (this.cleanupBySource.has(source)) return;
    const cleanup = eventSource.on('file:plan-list-changed', (_event, data: PlanListChangeEvent) => {
      const { projectId, files } = data;
      const plans: PlanFileInfo[] = files.map((file: PlanFileItem) => {
        const displayName = extractPlanDisplayName(file.filename);
        const fullName = safeDecode(file.filename.replace(/\.md$/, ''));
        return {
          id: file.path,
          path: file.path,
          name: displayName,
          fullName,
          sessionId: extractSessionId(file.filename),
          mtimeMs: file.mtimeMs ? `_${dayjs(file.mtimeMs).format('YYYY-MM-DD-HH:mm:ss')}` : '',
          toolReqId: extractToolReqId(file.filename),
        };
      });
      this.plansByProject.set(this.cacheKey(source, projectId), plans);
    });
    this.cleanupBySource.set(source, cleanup);
  }

  private cacheKey(source: ProjectSourceKind, projectId: number | string): string {
    return `${source}:${projectId}`;
  }

  getPlans(projectId: number | string, source: ProjectSourceKind = 'local'): PlanFileInfo[] {
    const plans = this.plansByProject.get(this.cacheKey(source, projectId)) || [];
    return plans;
  }

  async ensureLoaded(options: {
    source?: ProjectSourceKind;
    transport?: Pick<ModelTransport, 'client'>;
  } = {}): Promise<void> {
    const source = options.source ?? 'local';
    if (this.loadedSources.has(source)) return;

    return this.refreshPlanList(options).catch(() => {
      // Silently swallow so callers don't crash; loaded stays false for retry
    });
  }

  refreshPlanList(options: {
    source?: ProjectSourceKind;
    transport?: Pick<ModelTransport, 'client'>;
  } = {}): Promise<void> {
    const source = options.source ?? 'local';
    const transport = options.transport ?? ipcService;
    const existingPromise = this.refreshPromises.get(source);
    if (existingPromise) return existingPromise;
    const refreshPromise = new Promise<void>((resolve, reject) => {
      const timerId = setTimeout(() => {
        void transport.client.refreshPlanList().then(
          () => {
            this.loadedSources.add(source);
            resolve();
          },
          (err: unknown) => {
            reject(err);
          },
        );
        this.refreshTimerIds.delete(source);
      }, 1000);
      this.refreshTimerIds.set(source, timerId);
    }).finally(() => {
      this.refreshPromises.delete(source);
    });
    this.refreshPromises.set(source, refreshPromise);
    return refreshPromise;
  }

  refreshPlanListSoon(options: {
    source?: ProjectSourceKind;
    transport?: Pick<ModelTransport, 'client'>;
  } = {}): void {
    const source = options.source ?? 'local';
    const transport = options.transport ?? ipcService;
    if (this.refreshTimerIds.has(source) || this.refreshPromises.has(source)) return;
    const timerId = setTimeout(() => {
      void transport.client.refreshPlanList();
      this.refreshTimerIds.delete(source);
    }, 1000);
    this.refreshTimerIds.set(source, timerId);
  }

  dispose(): void {
    for (const cleanup of this.cleanupBySource.values()) cleanup();
    this.cleanupBySource.clear();
    for (const timerId of this.refreshTimerIds.values()) {
      clearTimeout(timerId);
    }
    this.refreshTimerIds.clear();
  }
}

export const planCacheService = PlanCacheService.getInstance();
