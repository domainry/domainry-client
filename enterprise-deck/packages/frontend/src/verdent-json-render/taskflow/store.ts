import type { TemplateSummary } from '@verdent/shared';
import { makeAutoObservable } from 'mobx';
import type { Spec } from '../core';

import { ipcEvent, ipcService } from '../../services/IPCService';
import type {
  TaskflowCanvasConfig,
  TaskflowRenderChangedPayload,
  TaskflowRenderValidationStatus,
} from './types';
import { envelopeToSpec, getEnvelopeCanvas } from './types';

export function buildTaskflowRenderSessionKey(templateId: string | null, spec: Spec): string {
  if (templateId) {
    return `template:${templateId}`;
  }

  const structureSignature = Object.entries(spec.elements)
    .map(([id, element]) => `${id}:${element.type}`)
    .sort()
    .join('|');

  return `live:${spec.root}:${structureSignature}`;
}

const TASKFLOW_PATCH_UPDATES_VIEWED_AT_KEY = 'taskflow-patch-updates-viewed-at';

function parseTimestampMs(value: string | null | undefined): number {
  if (!value) return 0;

  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function readViewedPatchUpdateAtMs(): number {
  if (typeof window === 'undefined') return 0;

  try {
    const raw = window.localStorage.getItem(TASKFLOW_PATCH_UPDATES_VIEWED_AT_KEY);
    if (!raw) return 0;

    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

function persistViewedPatchUpdateAtMs(timestamp: number): void {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(TASKFLOW_PATCH_UPDATES_VIEWED_AT_KEY, String(timestamp));
  } catch {
    // Ignore storage failures and keep the in-memory state.
  }
}

function logTaskflowRenderError(message: string, error: unknown): void {
  console.error(`[taskflow-render] ${message}`, error);
}

export class TaskflowRenderStore {
  spec: Spec | null = null;
  canvas: TaskflowCanvasConfig | null = null;
  validationStatus: TaskflowRenderValidationStatus = 'missing';
  /** templateId from the current envelope's meta (if any). */
  templateId: string | null = null;
  patchAuditUpdatedAt: string | null = null;
  patchAuditCount = 0;
  /** Whether the current template has a non-empty patch.json. */
  hasPendingPatch = false;
  /** Whether the live envelope differs from the saved template's assembled output. */
  hasUnsavedStyleChanges = false;
  /** Number of saved templates on disk. */
  templateCount = 0;
  /** Whether the initial templateCount load has completed. */
  templateCountReady = false;
  lastViewedPatchUpdateAtMs = readViewedPatchUpdateAtMs();

  private disposer: (() => void) | null = null;

  constructor() {
    makeAutoObservable(this);
  }

  init() {

    this.dispose();

    this.disposer = ipcEvent.on(
      'taskflow-render:changed',
      (_event, payload: TaskflowRenderChangedPayload) => {
        try {
          this.handlePayload(payload);
        } catch (error) {
          logTaskflowRenderError('Failed to handle taskflow render change event.', error);
          this.clearRenderState();
        }
      },
    );

    // Fetch current state on startup
    ipcService.taskflowRender
      .getEnvelope()
      .then((payload: TaskflowRenderChangedPayload) => {
        if (payload && this.spec === null) {
          this.handlePayload(payload);
        }
      })
      .catch(error => {
        logTaskflowRenderError('Failed to load initial taskflow render envelope.', error);
        this.clearRenderState();
      });

    this.refreshTemplateCount();
  }

  dispose() {
    this.disposer?.();
    this.disposer = null;
  }

  /**
   * Reset all in-memory state and local caches. Called on account switch
   * (login / logout) so the right-hand Pulse workbench does not leak data
   * from the previous account. Does not tear down the IPC subscription —
   * that remains active so the store can receive the first payload from
   * the main-process service after the workspace directory is re-bound.
   */
  reset() {
    this.spec = null;
    this.canvas = null;
    this.validationStatus = 'missing';
    this.templateId = null;
    this.patchAuditUpdatedAt = null;
    this.patchAuditCount = 0;
    this.hasPendingPatch = false;
    this.hasUnsavedStyleChanges = false;
    this.templateCount = 0;
    this.templateCountReady = false;
    this.lastViewedPatchUpdateAtMs = 0;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(TASKFLOW_PATCH_UPDATES_VIEWED_AT_KEY);
      } catch {
        // Ignore storage failures.
      }
    }
  }

  /**
   * Re-fetch current envelope and template count from the main process.
   * Called after an account switch once the main-process service has
   * re-bound its watcher to the new user's workspace directory.
   */
  refetch() {

    ipcService.taskflowRender
      .getEnvelope()
      .then((payload: TaskflowRenderChangedPayload) => {
        if (payload) {
          this.handlePayload(payload);
        } else {
          this.clearRenderState();
        }
      })
      .catch(error => {
        logTaskflowRenderError('Failed to refetch taskflow render envelope.', error);
        this.clearRenderState();
      });
    this.refreshTemplateCount();
  }

  get hasSpec(): boolean {
    return this.spec !== null;
  }

  get renderTitle(): string | null {
    if (!this.spec) {
      return null;
    }

    const rootElement = this.spec.elements[this.spec.root];
    const title = rootElement?.props?.title;
    return typeof title === 'string' && title.trim().length > 0 ? title.trim() : null;
  }

  get isValid(): boolean {
    return this.validationStatus === 'valid';
  }

  get hasUnreadPatchUpdate(): boolean {
    if (this.patchAuditCount <= 0) return false;

    const updatedAtMs = parseTimestampMs(this.patchAuditUpdatedAt);
    return updatedAtMs > 0 && updatedAtMs > this.lastViewedPatchUpdateAtMs;
  }

  /**
   * Card should show when render-template structure has changed:
   *
   * 1. Initial AI generation (no templateId yet) — unsaved template, always show.
   * 2. Saved template with render-structure patches (non-data ops in patch.json) — show.
   * 3. Data-only changes (e.g. /tasks/* patches, meta) — do NOT show.
   */
  get showNewStyleCard(): boolean {
    if (!this.hasSpec) return false;
    return !this.templateId;
  }

  refreshTemplateCount() {

    ipcService.taskflowRender
      .listTemplates()
      .then((list: TemplateSummary[]) => {
        this.templateCount = list.length;
        this.templateCountReady = true;
      })
      .catch(error => {
        logTaskflowRenderError('Failed to load taskflow render templates.', error);
        this.templateCount = 0;
        this.templateCountReady = true;
      });
  }

  markPatchUpdatesViewed() {
    if (this.patchAuditCount <= 0) return;

    const updatedAtMs = parseTimestampMs(this.patchAuditUpdatedAt);
    if (updatedAtMs <= 0 || updatedAtMs <= this.lastViewedPatchUpdateAtMs) return;

    this.lastViewedPatchUpdateAtMs = updatedAtMs;
    persistViewedPatchUpdateAtMs(updatedAtMs);
  }

  private handlePayload(payload: TaskflowRenderChangedPayload) {
    this.validationStatus = payload.validationStatus;
    if (payload.envelope && payload.validationStatus === 'valid') {
      this.spec = envelopeToSpec(payload.envelope);
      this.templateId = payload.envelope.meta.templateId ?? null;
      this.patchAuditUpdatedAt = payload.patchAudit?.updatedAt ?? null;
      this.patchAuditCount = payload.patchAudit?.count ?? 0;
      this.hasUnsavedStyleChanges = payload.hasUnsavedStyleChanges ?? false;
      this.refreshPendingPatch();
      this.canvas = getEnvelopeCanvas(payload.envelope);
    } else {
      this.spec = null;
      this.templateId = null;
      this.patchAuditUpdatedAt = null;
      this.patchAuditCount = 0;
      this.hasPendingPatch = false;
      this.hasUnsavedStyleChanges = false;
      this.canvas = null;
    }
  }

  private refreshPendingPatch() {
    if (!this.templateId) {
      this.hasPendingPatch = false;
      return;
    }

    ipcService.taskflowRender
      .hasPendingPatch(this.templateId)
      .then((result: boolean) => {
        this.hasPendingPatch = result;
      })
      .catch(error => {
        logTaskflowRenderError('Failed to load taskflow pending patch state.', error);
        this.hasPendingPatch = false;
      });
  }

  private clearRenderState() {
    this.spec = null;
    this.canvas = null;
    this.validationStatus = 'missing';
    this.templateId = null;
    this.patchAuditUpdatedAt = null;
    this.patchAuditCount = 0;
    this.hasPendingPatch = false;
    this.hasUnsavedStyleChanges = false;
  }
}

export const taskflowRenderStore = new TaskflowRenderStore();
