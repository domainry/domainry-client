import {
  DEFAULT_PRESET_AVATAR,
  normalizePresetAvatarKey,
  type AvatarColor,
} from '@/components/SettingsPage/PresetAvatar';
import { ipcService } from '@/services/IPCService';
import type { ManagerPersonalizationUpdatedPayload } from '@verdent/main/types';
import { makeAutoObservable, observable, runInAction } from 'mobx';

export type EntryPosition = 'floating' | 'fixed';

export interface PersonalizationConfig {
  roleName?: string;
  entryPosition?: EntryPosition;
  avatar?: string;
  customAvatar?: string;
  soulContent?: string;
}

export type PersonalizationUpdatePayload =
  | PersonalizationConfig
  | ManagerPersonalizationUpdatedPayload;

type SessionPersonalizationSnapshot = Awaited<
  ReturnType<typeof ipcService.file.readManagerPersonalizationForSession>
>;

class PersonalizationStore {
  roleName = 'Manager';
  entryPosition: EntryPosition = 'floating';
  avatarColor: AvatarColor | 'custom' = DEFAULT_PRESET_AVATAR;
  customAvatar = '';

  sessionAvatarMap = observable.map<string, { avatarColor: string; customAvatar: string }>();
  sessionRoleNameMap = observable.map<string, string>();
  sessionDescriptionMap = observable.map<string, string>();
  sessionIdentityMap = observable.map<string, ManagerPersonalizationUpdatedPayload>();

  private syncChannel = new BroadcastChannel('personalization-sync');
  private sessionSnapshotCache = new Map<string, SessionPersonalizationSnapshot>();
  private sessionSnapshotRequests = new Map<string, Promise<SessionPersonalizationSnapshot>>();
  private sessionSnapshotRevisions = new Map<string, number>();

  constructor() {
    makeAutoObservable<
      this,
      'sessionSnapshotCache' | 'sessionSnapshotRequests' | 'sessionSnapshotRevisions'
    >(this, {
      sessionSnapshotCache: false,
      sessionSnapshotRequests: false,
      sessionSnapshotRevisions: false,
    });
  }

  setSessionAvatar(sessionId: string, avatarColor: string, customAvatar: string) {
    const current = this.sessionAvatarMap.get(sessionId);
    if (current?.avatarColor === avatarColor && current.customAvatar === customAvatar) return;
    this.sessionAvatarMap.set(sessionId, { avatarColor, customAvatar });
    const snapshot = this.sessionSnapshotCache.get(sessionId);
    if (snapshot) {
      this.sessionSnapshotCache.set(sessionId, {
        ...snapshot,
        avatar: avatarColor,
        customAvatar,
        avatarFromFallback: false,
      });
    }
  }

  getSessionAvatar(sessionId: string) {
    return this.sessionAvatarMap.get(sessionId);
  }

  setSessionRoleName(sessionId: string, roleName: string) {
    const nextRoleName = roleName || 'Manager';
    if (this.sessionRoleNameMap.get(sessionId) === nextRoleName) return;
    this.sessionRoleNameMap.set(sessionId, nextRoleName);
    const snapshot = this.sessionSnapshotCache.get(sessionId);
    if (snapshot) {
      this.sessionSnapshotCache.set(sessionId, { ...snapshot, roleName: nextRoleName });
    }
  }

  getSessionRoleName(sessionId: string): string {
    return this.sessionRoleNameMap.get(sessionId) ?? this.roleName;
  }

  setSessionDescription(sessionId: string, description: string) {
    if (this.sessionDescriptionMap.get(sessionId) === description) return;
    this.sessionDescriptionMap.set(sessionId, description);
    const snapshot = this.sessionSnapshotCache.get(sessionId);
    if (snapshot) {
      this.sessionSnapshotCache.set(sessionId, { ...snapshot, description });
    }
  }

  getSessionDescription(sessionId: string): string {
    return this.sessionDescriptionMap.get(sessionId) ?? '';
  }

  loadSessionPersonalization(sessionId: string): Promise<SessionPersonalizationSnapshot> {
    const cached = this.sessionSnapshotCache.get(sessionId);
    if (cached) {
      return Promise.resolve(cached);
    }
    const activeRequest = this.sessionSnapshotRequests.get(sessionId);
    if (activeRequest) {
      return activeRequest;
    }

    const request = (async () => {
      while (true) {
        const revision = this.sessionSnapshotRevisions.get(sessionId) ?? 0;
        const snapshot = await ipcService.file.readManagerPersonalizationForSession(sessionId);
        // An event can land while the IPC read is in flight; retry instead of publishing stale state.
        if (revision !== (this.sessionSnapshotRevisions.get(sessionId) ?? 0)) {
          continue;
        }

        return runInAction(() => {
          const currentAvatar = this.getSessionAvatar(sessionId);
          const resolvedSnapshot =
            snapshot.avatarFromFallback && currentAvatar
              ? {
                  ...snapshot,
                  avatar: currentAvatar.avatarColor,
                  customAvatar: currentAvatar.customAvatar,
                  avatarFromFallback: false,
                }
              : {
                  ...snapshot,
                  avatar: snapshot.avatar || DEFAULT_PRESET_AVATAR,
                };

          if (!snapshot.avatarFromFallback || !currentAvatar) {
            this.setSessionAvatar(
              sessionId,
              resolvedSnapshot.avatar,
              resolvedSnapshot.customAvatar,
            );
          }
          this.setSessionRoleName(sessionId, resolvedSnapshot.roleName);
          this.setSessionDescription(sessionId, resolvedSnapshot.description ?? '');
          this.sessionSnapshotCache.set(sessionId, resolvedSnapshot);
          return resolvedSnapshot;
        });
      }
    })().finally(() => {
        if (this.sessionSnapshotRequests.get(sessionId) === request) {
          this.sessionSnapshotRequests.delete(sessionId);
        }
      });
    this.sessionSnapshotRequests.set(sessionId, request);
    return request;
  }

  applySessionConfig(config: ManagerPersonalizationUpdatedPayload) {
    this.sessionSnapshotRevisions.set(
      config.sessionId,
      (this.sessionSnapshotRevisions.get(config.sessionId) ?? 0) + 1,
    );
    this.sessionSnapshotCache.delete(config.sessionId);
    this.sessionIdentityMap.set(config.sessionId, { ...config });
    if (config.roleName !== undefined) {
      this.setSessionRoleName(config.sessionId, config.roleName);
    }
    if (config.description !== undefined) {
      this.setSessionDescription(config.sessionId, config.description);
    }
    if (config.avatar !== undefined || config.customAvatar !== undefined) {
      const avatarColor =
        config.avatar === 'custom' && config.customAvatar
          ? 'custom'
          : normalizePresetAvatarKey(config.avatar);
      this.setSessionAvatar(
        config.sessionId,
        avatarColor,
        avatarColor === 'custom' ? config.customAvatar ?? '' : '',
      );
    }
  }

  getSessionIdentity(sessionId: string): ManagerPersonalizationUpdatedPayload | undefined {
    return this.sessionIdentityMap.get(sessionId);
  }

  async init() {
    this.syncChannel.onmessage = (event: MessageEvent<PersonalizationConfig>) => {
      runInAction(() => {
        this.applyConfig(event.data);
      });
    };
    await this.loadConfig();
  }

  private async loadConfig() {
    try {
      const snapshot = await ipcService.file.readManagerPersonalization();
      runInAction(() => {
        this.applyConfig(snapshot);
      });
    } catch (e) {
      console.error('[PersonalizationStore] Failed to load personalization config:', e);
      if (import.meta.env.DEV) {
        throw e;
      }
      // keep defaults
    }
  }

  applyConfig(config: PersonalizationUpdatePayload) {
    if ('roleName' in config) this.roleName = config.roleName || 'Manager';
    if ('entryPosition' in config && config.entryPosition)
      this.entryPosition = config.entryPosition;
    if (config.customAvatar !== undefined) this.customAvatar = config.customAvatar;
    if (config.avatar) {
      if (config.avatar === 'custom') {
        this.avatarColor = this.customAvatar ? 'custom' : DEFAULT_PRESET_AVATAR;
      } else {
        this.avatarColor = normalizePresetAvatarKey(config.avatar);
        this.customAvatar = '';
      }
    }
    if (this.avatarColor === 'custom' && !this.customAvatar) {
      this.avatarColor = DEFAULT_PRESET_AVATAR;
    }
  }

  broadcastConfig(config: PersonalizationConfig) {
    this.syncChannel.postMessage(config);
  }
}

export const personalizationStore = new PersonalizationStore();
