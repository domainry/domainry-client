import type { IPCEventType } from '@verdent/main/types';
import type { ChatTurnData } from '@verdent/shared';

import { ipcEvent, type ipcService } from '../services/IPCService';
import type { ProjectSourceKind } from './projectSource';

export type ModelTransport = typeof ipcService;
export interface ModelEventSource {
  on<K extends keyof IPCEventType>(
    eventName: K,
    callback: (...args: Parameters<IPCEventType[K]>) => void,
  ): () => void;
}

export const localModelEventSource: ModelEventSource = {
  on: (eventName, callback) => ipcEvent.on(eventName, (_event, ...args) => callback(...args)),
};
export type SessionTransport = Pick<
  ModelTransport,
  'sessions' | 'messages' | 'disk' | 'messageQueue' | 'user'
>;

export interface SessionHistorySnapshot {
  turns: ChatTurnData[];
  seq: number;
  historyVersion?: number;
  hasMoreBefore: boolean;
  hasMoreAfter: boolean;
  anchorIndex: number;
  totalTurnCount?: number;
  loadedStartIndex?: number;
}

export interface SessionHistoryCacheScope {
  projectId: number;
  workspaceId: string;
  sessionId: string;
}

export interface SessionHistoryCache {
  read(scope: SessionHistoryCacheScope, revision: string): Promise<SessionHistorySnapshot | null>;
  write(
    scope: SessionHistoryCacheScope,
    revision: string,
    snapshot: SessionHistorySnapshot,
  ): Promise<void>;
  delete(scope: SessionHistoryCacheScope): Promise<void>;
}

export function toSessionHistoryRevision(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return '';
}

/** Always-ready, no-op lifecycle for local Electron-IPC sessions. */

/** Options threaded through ProjectModel → WorkspaceModel → SessionModel. */
export interface ModelSourceOptions {
  source?: ProjectSourceKind;
  transport?: ModelTransport;
  eventSource?: ModelEventSource;

  historyCache?: SessionHistoryCache;
}

/** Project identity must be explicit at its creation boundary. */
export type ProjectModelOptions = Omit<ModelSourceOptions, 'source'> & {
  source: ProjectSourceKind;
};

export interface SessionModelOptions {
  sourceKind?: ProjectSourceKind;
  transport?: SessionTransport;

  historyCache?: SessionHistoryCache;
  historyCacheScope?: Omit<SessionHistoryCacheScope, 'sessionId'>;
  /** Notifies the owning workspace when list-relevant metadata may have changed. */
  onMetadataChange?: (sessionId: string) => void;
}
