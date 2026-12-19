export interface ContextMenuItem {
  action: string;
  label: string;
  enabled?: boolean;
  danger?: boolean;
}

export interface ContextMenuRequest {
  items: ContextMenuItem[];
  x: number;
  y: number;
  container?: HTMLElement;
}

interface PendingRequest {
  request: ContextMenuRequest;
  resolve: (action: string | null) => void;
}

/**
 * Unified context menu service for both Desktop and Web.
 *
 * Usage:
 * ```typescript
 * const action = await contextMenuService.open({
 *   items: [
 *     { action: 'copy', label: 'Copy' },
 *     { action: '__separator__', label: '' },
 *     { action: 'delete', label: 'Delete', danger: true },
 *   ],
 *   x: event.clientX,
 *   y: event.clientY,
 * });
 * if (action === 'copy') { ... }
 * ```
 */
class ContextMenuService {
  private pendingRequest: PendingRequest | null = null;
  private listeners = new Set<() => void>();

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getRequest(): ContextMenuRequest | null {
    return this.pendingRequest?.request ?? null;
  }

  public open(request: ContextMenuRequest): Promise<string | null> {
    if (this.pendingRequest) {
      this.pendingRequest.resolve(null);
    }

    return new Promise(resolve => {
      this.pendingRequest = { request, resolve };
      this.emitChange();
    });
  }

  public select(action: string | null): void {
    if (!this.pendingRequest) {
      return;
    }

    this.pendingRequest.resolve(action);
    this.pendingRequest = null;
    this.emitChange();
  }

  private emitChange(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}

export const contextMenuService = new ContextMenuService();
