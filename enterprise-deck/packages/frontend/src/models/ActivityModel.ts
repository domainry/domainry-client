import { i18n } from '@lingui/core';
import { t } from '@lingui/core/macro';
import { makeAutoObservable, observable, runInAction } from 'mobx';

import { ipcService } from '../services/IPCService';
import { safeGetStorage, safeSetStorage } from '../utils/storage';
import { DEFAULT_ACTIVITY_URL, type ActivityInfo, type ActivityStatus } from '../types/activity';

const TOAST_SHOWN_COUNT_MAX = 3;
const TOAST_AUTO_CLOSE_MS = 5000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function getLastStatusKey(userId: string, activityId: number): string {
  return `activity:last-status:${userId}:${activityId}`;
}

function getRedDotHiddenKey(userId: string, activityId: number, status: ActivityStatus): string {
  return `activity:red-dot-hidden:${userId}:${activityId}:${status}`;
}

function getToastFirstShownAtKey(userId: string, activityId: number): string {
  return `activity:toast-first-shown-at:${userId}:${activityId}`;
}

function getToastShownCountKey(userId: string, activityId: number): string {
  return `activity:toast-shown-count:${userId}:${activityId}`;
}

function getOpenedFromClientKey(userId: string, activityId: number): string {
  return `activity:opened-from-client:${userId}:${activityId}`;
}

function normalizeActivityStatus(status: string): ActivityStatus {
  if (
    status === 'now' ||
    status === 'reviewing' ||
    status === 'view result' ||
    status === 'unknown'
  ) {
    return status;
  }
  return 'unknown';
}

export class ActivityModel {
  activityInfo: ActivityInfo | null = null;

  userId: string | null = null;

  activeToastToken: string | null = null;

  private lastEmittedToastToken: string | null = null;

  private toastAutoCloseTimer: number | null = null;

  redDotVersion = 0;

  loading = false;

  constructor() {
    makeAutoObservable(this, {
      activityInfo: observable.ref,
      userId: observable,
      activeToastToken: observable,
      redDotVersion: observable,
      loading: observable,
    });
  }

  get shouldShowActivityUI(): boolean {
    return this.activityInfo?.show === true;
  }

  get normalizedStatus(): ActivityStatus {
    return normalizeActivityStatus(this.activityInfo?.activityStatus ?? 'unknown');
  }

  get shouldShowActivityEntry(): boolean {
    if (!this.activityInfo || !this.activityInfo.show) {
      return false;
    }
    return this.normalizedStatus === 'now' || this.activityInfo.hasSubmitted === true;
  }

  get activityButtonLabel(): string {
    const status = this.normalizedStatus;
    if (status === 'now') return i18n._(t`now`);
    if (status === 'reviewing') return i18n._(t`reviewing`);
    if (status === 'view result') return i18n._(t`view result`);
    return i18n._(t`unknown`);
  }

  get badgeText(): string {
    return this.activityButtonLabel;
  }

  get shouldShowActivityRedDot(): boolean {
    // Depend on redDotVersion so this computed is invalidated after markEntryOpened.
    const version = this.redDotVersion;
    void version;

    if (!this.shouldShowActivityEntry || !this.userId || !this.activityInfo) {
      return false;
    }

    const key = getRedDotHiddenKey(
      this.userId,
      this.activityInfo.activityId,
      this.normalizedStatus,
    );
    const hidden = safeGetStorage<boolean>(key, false);
    return !hidden;
  }

  private getServerNowMs(): number {
    const serverNow = this.activityInfo?.serverNow;
    if (typeof serverNow === 'number' && Number.isFinite(serverNow) && serverNow > 0) {
      return serverNow * 1000;
    }

    const fallbackNowMs = Date.now();
    return fallbackNowMs;
  }

  get redDotStateToken(): string {
    return `${this.userId ?? 'guest'}:${this.normalizedStatus}:${this.redDotVersion}`;
  }

  get shouldShowToast(): boolean {
    if (!this.shouldShowActivityEntry || !this.userId || !this.activityInfo) {
      return false;
    }

    const openedFromClient = safeGetStorage<boolean>(
      getOpenedFromClientKey(this.userId, this.activityInfo.activityId),
      false,
    );
    if (openedFromClient) {
      return false;
    }

    const shownCount = safeGetStorage<number>(
      getToastShownCountKey(this.userId, this.activityInfo.activityId),
      0,
    );
    if (shownCount >= TOAST_SHOWN_COUNT_MAX) {
      return false;
    }

    const serverNowMs = this.getServerNowMs();
    if (shownCount === 0) {
      return true;
    }

    const firstShownAtMs = safeGetStorage<number | null>(
      getToastFirstShownAtKey(this.userId, this.activityInfo.activityId),
      null,
    );

    if (shownCount === 1) {
      if (!firstShownAtMs) {
        return false;
      }
      return serverNowMs >= firstShownAtMs + 7 * ONE_DAY_MS;
    }

    if (shownCount === 2) {
      const endAtMs = this.activityInfo.activityEndTime * 1000;
      const thirdWindowStart = endAtMs - ONE_DAY_MS;
      return serverNowMs >= thirdWindowStart && serverNowMs < endAtMs;
    }

    return false;
  }

  get toastConfigToken(): string | null {
    return this.activeToastToken;
  }

  private startToastAutoCloseTimer(): void {
    this.clearToastAutoCloseTimer();
    this.toastAutoCloseTimer = window.setTimeout(() => {
      this.dismissToast();
    }, TOAST_AUTO_CLOSE_MS);
  }

  private clearToastAutoCloseTimer(): void {
    if (this.toastAutoCloseTimer !== null) {
      window.clearTimeout(this.toastAutoCloseTimer);
      this.toastAutoCloseTimer = null;
    }
  }

  scheduleToastIfNeeded(): void {
    if (!this.shouldShowToast || !this.activityInfo) {
      if (!this.activeToastToken) {
        this.dismissToast();
      }
      return;
    }

    const serverNowMs = this.getServerNowMs();
    const nextToken = `${this.activityInfo.activityId}:${serverNowMs}:${this.normalizedStatus}`;
    if (this.lastEmittedToastToken === nextToken) {
      return;
    }

    this.activeToastToken = nextToken;
    this.lastEmittedToastToken = nextToken;
    this.markToastShown();
    this.startToastAutoCloseTimer();
  }

  dismissToast(): void {
    this.clearToastAutoCloseTimer();
    this.activeToastToken = null;
  }

  markEntryOpened(): void {
    if (!this.userId || !this.activityInfo) {
      return;
    }

    safeSetStorage(
      getRedDotHiddenKey(this.userId, this.activityInfo.activityId, this.normalizedStatus),
      true,
    );
    this.redDotVersion += 1;
    safeSetStorage(getOpenedFromClientKey(this.userId, this.activityInfo.activityId), true);
    this.dismissToast();
  }

  markToastShown(): void {
    if (!this.userId || !this.activityInfo) {
      return;
    }

    const shownCountKey = getToastShownCountKey(this.userId, this.activityInfo.activityId);
    const firstShownAtKey = getToastFirstShownAtKey(this.userId, this.activityInfo.activityId);

    const currentCount = safeGetStorage<number>(shownCountKey, 0);
    if (currentCount >= TOAST_SHOWN_COUNT_MAX) {
      return;
    }

    const serverNowMs = this.getServerNowMs();
    if (currentCount === 0) {
      safeSetStorage(firstShownAtKey, serverNowMs);
    }

    const nextCount = Math.min(currentCount + 1, TOAST_SHOWN_COUNT_MAX);
    safeSetStorage(shownCountKey, nextCount);
  }

  private syncStatusSideEffects(nextStatus: ActivityStatus): void {
    if (!this.userId || !this.activityInfo) {
      return;
    }

    const activityId = this.activityInfo.activityId;
    const lastStatusKey = getLastStatusKey(this.userId, activityId);
    const lastStatus = safeGetStorage<ActivityStatus | null>(lastStatusKey, null);

    if (lastStatus !== nextStatus) {
      safeSetStorage(getRedDotHiddenKey(this.userId, activityId, nextStatus), false);
      safeSetStorage(lastStatusKey, nextStatus);
    }
  }

  resetSessionState(): void {
    this.clearToastAutoCloseTimer();
    this.activityInfo = null;
    this.userId = null;
    this.activeToastToken = null;
    this.lastEmittedToastToken = null;
    this.redDotVersion += 1;
  }

  async fetchActivityInfo(userId: string): Promise<void> {
    this.loading = true;
    runInAction(() => {
      if (this.userId !== userId) {
        this.clearToastAutoCloseTimer();
        this.activeToastToken = null;
        this.lastEmittedToastToken = null;
        this.redDotVersion += 1;
      }
      this.userId = userId;
    });

    try {
      const ipcUser = ipcService.user as Record<string, unknown>;
      const getUserActivityInfo = ipcUser.getUserActivityInfo;
      if (typeof getUserActivityInfo !== 'function') {
        throw new Error('IPC method user.getUserActivityInfo is unavailable');
      }
      const data = (await getUserActivityInfo()) as ActivityInfo;
      const status = normalizeActivityStatus(data.activityStatus);
      const normalizedData: ActivityInfo = {
        ...data,
        serverNow:
          typeof data.serverNow === 'number' &&
          Number.isFinite(data.serverNow) &&
          data.serverNow > 0
            ? data.serverNow
            : Math.floor(Date.now() / 1000),
      };

      runInAction(() => {
        this.activityInfo = {
          ...normalizedData,
          activityStatus: status,
        };
      });

      this.syncStatusSideEffects(status);
      this.scheduleToastIfNeeded();
    } catch {
      runInAction(() => {
        this.activityInfo = {
          show: false,
          activityId: 0,
          activityStatus: 'unknown',
          activityEndTime: 0,
          serverNow: Math.floor(Date.now() / 1000),
          hasSubmitted: false,
          activityUrl: DEFAULT_ACTIVITY_URL,
        };
      });
    } finally {
      runInAction(() => {
        this.loading = false;
      });
    }
  }
}
